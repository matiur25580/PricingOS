import { Router } from "express";
import { z } from "zod";
import { Quote } from "../models/Quote.js";
import { requireOrganizationRole } from "../middleware/auth.js";

export const pricingIntelligenceRouter = Router();
export function isPricingDate(value: string) {
  if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

const querySchema = z.object({
  from: z.string().refine(isPricingDate).optional(),
  to: z.string().refine(isPricingDate).optional()
});
const roles = ["owner", "admin", "pricing_manager", "finance"] as const;
const round = (value: number) => Number(value.toFixed(4));
const money = (value: unknown) => {
  const amount = Number(String(value ?? "0"));
  return Number.isFinite(amount) ? amount : 0;
};

export function resolvePricingWindow(from?: string, to?: string, now = new Date()) {
  const endDate = to ? new Date(`${to}T23:59:59.999Z`) : now;
  const startDate = from ? new Date(`${from}T00:00:00.000Z`) : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 89));
  if ((from && Number.isNaN(startDate.getTime())) || (to && Number.isNaN(endDate.getTime()))) return null;
  if (from && startDate.toISOString().slice(0, 10) !== from) return null;
  if (to && endDate.toISOString().slice(0, 10) !== to) return null;
  if (startDate > endDate || endDate.getTime() - startDate.getTime() > 366 * 24 * 60 * 60 * 1000) return null;
  return { from: startDate, to: endDate };
}

pricingIntelligenceRouter.get("/organizations/:organizationId/pricing-intelligence", requireOrganizationRole(...roles), async (req, res, next) => {
  try {
    const parsed = querySchema.safeParse(req.query);
    if (!parsed.success) return res.status(400).json({ error: { code: "INVALID_DATE_RANGE", message: "Use from and to as YYYY-MM-DD dates." } });
    const window = resolvePricingWindow(parsed.data.from, parsed.data.to);
    if (!window) return res.status(400).json({ error: { code: "INVALID_DATE_RANGE", message: "The date range is invalid or exceeds 366 days." } });
    const quotes = await Quote.find({ organizationId: req.membership!.organizationId, createdAt: { $gte: window.from, $lte: window.to } })
      .select("quoteNumber status currentVersion versions createdAt")
      .sort({ createdAt: -1, _id: -1 }).limit(5001).lean();
    if (quotes.length > 5000) return res.status(422).json({ error: { code: "RANGE_TOO_LARGE", message: "More than 5,000 quotes match this range. Narrow the date range and retry." } });

    const currencies = new Map<string, any>();
    const statuses: Record<string, number> = { draft: 0, pending_approval: 0, approved: 0, rejected: 0, sent: 0, accepted: 0, expired: 0 };
    const discountBands: Record<string, number> = { "0-5": 0, "over-5-10": 0, "over-10-20": 0, "over-20": 0 };
    const products = new Map<string, any>();
    for (const quote of quotes as any[]) {
      const status = String(quote.status);
      statuses[status] = (statuses[status] ?? 0) + 1;
      const version = quote.versions?.find((item: any) => item.version === quote.currentVersion) ?? quote.versions?.[quote.versions.length - 1];
      if (!version) continue;
      const currency = String(version.currency ?? "UNKNOWN");
      if (!currencies.has(currency)) currencies.set(currency, { currency, quoteCount: 0, grossQuoteValue: 0, discountValue: 0, netQuoteValue: 0, pendingApprovalValue: 0, approvedValue: 0 });
      const summary = currencies.get(currency);
      const subtotal = money(version.subtotal), discount = money(version.discountTotal), total = money(version.total);
      summary.quoteCount += 1; summary.grossQuoteValue += subtotal; summary.discountValue += discount; summary.netQuoteValue += total;
      if (status === "pending_approval") summary.pendingApprovalValue += total;
      if (status === "approved" || status === "accepted") summary.approvedValue += total;
      const maxDiscount = Number(version.maxDiscountPercent ?? 0);
      if (maxDiscount <= 5) discountBands["0-5"] += 1;
      else if (maxDiscount <= 10) discountBands["over-5-10"] += 1;
      else if (maxDiscount <= 20) discountBands["over-10-20"] += 1;
      else discountBands["over-20"] += 1;
      for (const line of version.lines ?? []) {
        const key = currency + ":" + String(line.sku ?? "unknown");
        if (!products.has(key)) products.set(key, { currency, sku: String(line.sku ?? "unknown"), productName: String(line.productName ?? "Unknown product"), quoteLineCount: 0, unitsQuoted: 0, netQuoteValue: 0 });
        const item = products.get(key);
        item.quoteLineCount += 1; item.unitsQuoted += Number(line.quantity ?? 0); item.netQuoteValue += money(line.lineTotal);
      }
    }
    const currencySummaries = [...currencies.values()].map(item => ({
      currency: item.currency, quoteCount: item.quoteCount, grossQuoteValue: round(item.grossQuoteValue),
      discountValue: round(item.discountValue), netQuoteValue: round(item.netQuoteValue),
      pendingApprovalValue: round(item.pendingApprovalValue), approvedValue: round(item.approvedValue),
      weightedDiscountPercent: item.grossQuoteValue > 0 ? round(item.discountValue / item.grossQuoteValue * 100) : 0
    })).sort((a, b) => a.currency.localeCompare(b.currency));
    const topProducts = [...products.values()].map(item => ({ ...item, netQuoteValue: round(item.netQuoteValue) }))
      .sort((a, b) => b.netQuoteValue - a.netQuoteValue || a.sku.localeCompare(b.sku)).slice(0, 10);
    res.json({
      generatedAt: new Date().toISOString(),
      period: { from: window.from.toISOString(), to: window.to.toISOString() },
      quoteCount: quotes.length,
      currencySummaries,
      statusBreakdown: statuses,
      discountBands,
      topProducts,
      interpretation: { valuesAreQuoteSnapshots: true, currenciesAreNeverCombined: true, realizedRevenueIsNotInferred: true, taxesAndFxExcluded: true }
    });
  } catch (error) { next(error); }
});
