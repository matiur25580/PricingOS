import { Router } from "express";
import mongoose from "mongoose";
import { z } from "zod";
import { Quote } from "../models/Quote.js";
import { Product } from "../models/Product.js";
import { PriceBook } from "../models/PriceBook.js";
import { PriceBookEntry } from "../models/PriceBookEntry.js";
import { AuditEvent } from "../models/AuditEvent.js";
import { requireOrganizationRole } from "../middleware/auth.js";
import {
  quoteDecisionCompareAndSetFilter,
  quoteVersionCompareAndSetFilter
} from "../quote-concurrency.js";
import {
  assertQuoteAmountsSupported,
  calculateQuoteLineAmounts,
  formatQuoteAmount
} from "../quote-money.js";
import { withMongoTransaction } from "../mongo-transaction.js";

export const quotesRouter = Router();

const writers = ["owner", "admin", "pricing_manager"] as const;
const lineInput = z.object({
  productId: z.string().refine(mongoose.isValidObjectId),
  quantity: z.number().int().min(1).max(1_000_000),
  discountPercent: z.number().min(0).max(100).default(0)
});
const quoteInput = z.object({
  title: z.string().trim().min(2).max(180),
  customerReference: z.string().trim().max(180).optional(),
  priceBookId: z.string().refine(mongoose.isValidObjectId),
  effectiveAt: z.string().datetime({ offset: true }),
  lines: z.array(lineInput).min(1).max(100)
});

type QuoteInput = z.infer<typeof quoteInput>;
type RouteError = Error & { status: number; code: string };

function routeError(status: number, code: string, message: string): RouteError {
  return Object.assign(new Error(message), { status, code });
}

function sendRouteError(error: unknown, response: Parameters<Parameters<typeof quotesRouter.post>[1]>[1], next: (error?: unknown) => void): void {
  if (error instanceof z.ZodError) {
    response.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: "Request input is invalid.",
        issues: error.issues
      }
    });
    return;
  }
  const candidate = error as Partial<RouteError> | null;
  if (candidate?.status && candidate.code && candidate.message) {
    response.status(candidate.status).json({
      error: { code: candidate.code, message: candidate.message }
    });
    return;
  }
  next(error);
}

const view = (quote: any) => ({
  id: String(quote._id),
  quoteNumber: quote.quoteNumber,
  title: quote.title,
  customerReference: quote.customerReference,
  status: quote.status,
  currentVersion: quote.currentVersion,
  approval: quote.approval,
  versions: quote.versions.map((version: any) => ({
    version: version.version,
    priceBookCode: version.priceBookCode,
    currency: version.currency,
    lines: version.lines.map((line: any) => ({
      ...(typeof line.toObject === "function" ? line.toObject() : line),
      productId: String(line.productId),
      unitPrice: String(line.unitPrice),
      lineTotal: String(line.lineTotal)
    })),
    subtotal: String(version.subtotal),
    discountTotal: String(version.discountTotal),
    total: String(version.total),
    maxDiscountPercent: version.maxDiscountPercent,
    createdAt: version.createdAt
  })),
  createdAt: quote.createdAt,
  updatedAt: quote.updatedAt
});

/**
 * Read the catalog snapshot in the same transaction as the quote write. This
 * prevents a quote from mixing price-book/product records observed at
 * different points in time while its durable audit event is being committed.
 */
async function buildVersion(
  organizationId: string,
  userId: string,
  input: QuoteInput,
  version: number,
  session: mongoose.ClientSession
) {
  const effectiveAt = new Date(input.effectiveAt);
  const book = await PriceBook.findOne({
    _id: input.priceBookId,
    organizationId,
    status: "active",
    effectiveFrom: { $lte: effectiveAt },
    $or: [{ effectiveTo: null }, { effectiveTo: { $gte: effectiveAt } }]
  }).session(session);

  if (!book) {
    throw routeError(
      422,
      "PRICE_BOOK_UNAVAILABLE",
      "An active price book valid for the selected date is required."
    );
  }

  const lines = [];
  let subtotalUnits = 0n;
  let discountTotalUnits = 0n;
  let maxDiscountPercent = 0;

  for (const line of input.lines) {
    const [product, entry] = await Promise.all([
      Product.findOne({
        _id: line.productId,
        organizationId,
        status: "active"
      }).select("sku name").session(session),
      PriceBookEntry.findOne({
        organizationId,
        priceBookId: book._id,
        productId: line.productId,
        effectiveFrom: { $lte: effectiveAt },
        $or: [{ effectiveTo: null }, { effectiveTo: { $gte: effectiveAt } }],
        minimumQuantity: { $lte: line.quantity }
      }).sort({ minimumQuantity: -1, effectiveFrom: -1 }).session(session)
    ]);

    if (!product || !entry) {
      throw routeError(
        422,
        "PRICE_ENTRY_UNAVAILABLE",
        "Every line must reference an active organization product with an effective price."
      );
    }

    let amounts;
    try {
      amounts = calculateQuoteLineAmounts(
        entry.unitPrice.toString(),
        line.quantity,
        line.discountPercent
      );
    } catch {
      throw routeError(422, "INVALID_AMOUNT", "Quote line amount is outside supported precision.");
    }

    subtotalUnits += amounts.grossUnits;
    discountTotalUnits += amounts.discountUnits;
    try {
      assertQuoteAmountsSupported(subtotalUnits, discountTotalUnits);
    } catch {
      throw routeError(422, "INVALID_AMOUNT", "Quote total is outside supported precision.");
    }

    maxDiscountPercent = Math.max(maxDiscountPercent, line.discountPercent);
    lines.push({
      productId: product._id,
      sku: product.sku,
      productName: product.name,
      quantity: line.quantity,
      unitPrice: entry.unitPrice,
      discountPercent: line.discountPercent,
      lineTotal: mongoose.Types.Decimal128.fromString(formatQuoteAmount(amounts.totalUnits))
    });
  }

  return {
    version,
    priceBookId: book._id,
    priceBookCode: book.code,
    currency: book.currency,
    lines,
    subtotal: mongoose.Types.Decimal128.fromString(formatQuoteAmount(subtotalUnits)),
    discountTotal: mongoose.Types.Decimal128.fromString(formatQuoteAmount(discountTotalUnits)),
    total: mongoose.Types.Decimal128.fromString(formatQuoteAmount(subtotalUnits - discountTotalUnits)),
    maxDiscountPercent,
    createdBy: userId,
    createdAt: new Date()
  };
}

quotesRouter.get(
  "/organizations/:organizationId/quotes",
  requireOrganizationRole(),
  async (request, response, next) => {
    try {
      const page = Math.max(1, Number(request.query.page) || 1);
      const limit = Math.min(100, Math.max(1, Number(request.query.limit) || 25));
      const filter: Record<string, unknown> = {
        organizationId: request.membership!.organizationId
      };
      if (["draft", "pending_approval", "approved", "rejected", "sent", "accepted", "expired"].includes(String(request.query.status))) {
        filter.status = String(request.query.status);
      }
      const [items, total] = await Promise.all([
        Quote.find(filter).sort({ updatedAt: -1 }).skip((page - 1) * limit).limit(limit),
        Quote.countDocuments(filter)
      ]);
      response.json({ items: items.map(view), total, page, limit });
    } catch (error) {
      next(error);
    }
  }
);

quotesRouter.post(
  "/organizations/:organizationId/quotes",
  requireOrganizationRole(...writers),
  async (request, response, next) => {
    try {
      const input = quoteInput.parse(request.body);
      const organizationId = request.membership!.organizationId;
      const userId = request.auth!.userId;

      const quote = await withMongoTransaction(async (session) => {
        const version = await buildVersion(organizationId, userId, input, 1, session);
        const quoteNumber = "Q-" + new Date().getUTCFullYear() + "-" +
          new mongoose.Types.ObjectId().toString().slice(-8).toUpperCase();
        const needsApproval = version.maxDiscountPercent > 10;
        const [created] = await Quote.create([{
          organizationId,
          quoteNumber,
          title: input.title,
          customerReference: input.customerReference,
          status: needsApproval ? "pending_approval" : "draft",
          currentVersion: 1,
          versions: [version],
          approval: {
            status: needsApproval ? "pending" : "not_required",
            requestedBy: needsApproval ? userId : undefined
          },
          createdBy: userId,
          updatedBy: userId
        }], { session });

        await AuditEvent.create([{
          organizationId,
          actorUserId: userId,
          action: "quote.created",
          targetType: "quote",
          targetId: String(created._id),
          metadata: { quoteNumber, version: 1, approvalRequired: needsApproval }
        }], { session });

        return created;
      });

      response.status(201).json({ quote: view(quote), approvalThresholdPercent: 10 });
    } catch (error) {
      sendRouteError(error, response, next);
    }
  }
);

quotesRouter.post(
  "/organizations/:organizationId/quotes/:quoteId/versions",
  requireOrganizationRole(...writers),
  async (request, response, next) => {
    try {
      if (!mongoose.isValidObjectId(request.params.quoteId)) {
        response.status(400).json({
          error: { code: "INVALID_QUOTE", message: "Invalid quote identifier." }
        });
        return;
      }

      const input = quoteInput.parse(request.body);
      const organizationId = request.membership!.organizationId;
      const userId = request.auth!.userId;

      const updated = await withMongoTransaction(async (session) => {
        const quote = await Quote.findOne({
          _id: request.params.quoteId,
          organizationId
        }).session(session);

        if (!quote) {
          throw routeError(404, "QUOTE_NOT_FOUND", "Quote not found.");
        }
        if (["accepted", "expired"].includes(quote.status)) {
          throw routeError(409, "QUOTE_LOCKED", "Accepted or expired quotes cannot be revised.");
        }

        const version = await buildVersion(
          organizationId,
          userId,
          input,
          quote.currentVersion + 1,
          session
        );
        const needsApproval = version.maxDiscountPercent > 10;
        const nextStatus = needsApproval ? "pending_approval" : "draft";
        const result = await Quote.findOneAndUpdate(
          quoteVersionCompareAndSetFilter(
            String(quote._id),
            organizationId,
            quote.currentVersion,
            quote.status
          ),
          {
            $push: { versions: version },
            $set: {
              currentVersion: version.version,
              title: input.title,
              customerReference: input.customerReference,
              status: nextStatus,
              approval: {
                status: needsApproval ? "pending" : "not_required",
                requestedBy: needsApproval ? userId : undefined
              },
              updatedBy: userId
            }
          },
          { new: true, runValidators: true, session }
        );

        if (!result) {
          throw routeError(
            409,
            "QUOTE_CHANGED_CONCURRENTLY",
            "The quote changed while this revision was being prepared. Reload the latest quote and retry."
          );
        }

        await AuditEvent.create([{
          organizationId,
          actorUserId: userId,
          action: "quote.version_created",
          targetType: "quote",
          targetId: String(result._id),
          metadata: { version: version.version, approvalRequired: needsApproval }
        }], { session });

        return result;
      });

      response.status(201).json({ quote: view(updated), approvalThresholdPercent: 10 });
    } catch (error) {
      sendRouteError(error, response, next);
    }
  }
);

quotesRouter.post(
  "/organizations/:organizationId/quotes/:quoteId/decision",
  requireOrganizationRole(...writers),
  async (request, response, next) => {
    try {
      if (!mongoose.isValidObjectId(request.params.quoteId)) {
        response.status(400).json({
          error: { code: "INVALID_QUOTE", message: "Invalid quote identifier." }
        });
        return;
      }

      const body = z.object({
        decision: z.enum(["approve", "reject"]),
        note: z.string().trim().max(1000).optional()
      }).parse(request.body);
      const organizationId = request.membership!.organizationId;
      const userId = request.auth!.userId;

      const updated = await withMongoTransaction(async (session) => {
        const quote = await Quote.findOne({
          _id: request.params.quoteId,
          organizationId
        }).session(session);

        if (!quote) {
          throw routeError(404, "QUOTE_NOT_FOUND", "Quote not found.");
        }
        if (quote.status !== "pending_approval" || quote.approval?.status !== "pending") {
          throw routeError(409, "NO_PENDING_APPROVAL", "This quote has no pending approval.");
        }
        if (String(quote.approval.requestedBy) === userId) {
          throw routeError(403, "SELF_APPROVAL_BLOCKED", "The requester cannot approve their own quote.");
        }

        const decidedAt = new Date();
        const result = await Quote.findOneAndUpdate(
          quoteDecisionCompareAndSetFilter(
            String(quote._id),
            organizationId,
            quote.currentVersion,
            userId
          ),
          {
            $set: {
              approval: {
                status: body.decision === "approve" ? "approved" : "rejected",
                requestedBy: quote.approval.requestedBy,
                decidedBy: userId,
                decidedAt,
                note: body.note
              },
              status: body.decision === "approve" ? "approved" : "rejected",
              updatedBy: userId
            }
          },
          { new: true, runValidators: true, session }
        );

        if (!result) {
          throw routeError(
            409,
            "QUOTE_CHANGED_CONCURRENTLY",
            "The quote or its approval state changed before this decision was recorded. Reload it and retry."
          );
        }

        await AuditEvent.create([{
          organizationId,
          actorUserId: userId,
          action: "quote." + body.decision + "d",
          targetType: "quote",
          targetId: String(result._id),
          metadata: { version: result.currentVersion, note: body.note }
        }], { session });

        return result;
      });

      response.json({ quote: view(updated) });
    } catch (error) {
      sendRouteError(error, response, next);
    }
  }
);
