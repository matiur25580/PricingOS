import { Router, type NextFunction, type Response } from "express";
import mongoose from "mongoose";
import { z } from "zod";
import { Product } from "../models/Product.js";
import { PriceBook } from "../models/PriceBook.js";
import { PriceBookEntry } from "../models/PriceBookEntry.js";
import { AuditEvent } from "../models/AuditEvent.js";
import { requireOrganizationRole } from "../middleware/auth.js";

export const catalogRouter = Router();
const writers = ["owner", "admin", "pricing_manager"] as const;
const dateInput = z.string().datetime({ offset: true }).transform(value => new Date(value));
const period = <T extends z.ZodTypeAny>(schema: T) => schema.refine((value: any) => !value.effectiveFrom || !value.effectiveTo || value.effectiveFrom <= value.effectiveTo, { message: "Effective start must not be after effective end", path: ["effectiveTo"] });

const productCreate = z.object({
  sku: z.string().trim().toUpperCase().min(2).max(48).regex(/^[A-Z0-9][A-Z0-9._-]*$/),
  name: z.string().trim().min(2).max(180),
  description: z.string().trim().max(1200).optional(),
  category: z.string().trim().min(2).max(100),
  baseUnit: z.string().trim().toLowerCase().min(1).max(32).default("unit"),
  status: z.enum(["draft", "active", "archived"]).default("active")
});
const productUpdate = z.object({
  name: z.string().trim().min(2).max(180).optional(),
  description: z.string().trim().max(1200).optional(),
  category: z.string().trim().min(2).max(100).optional(),
  baseUnit: z.string().trim().toLowerCase().min(1).max(32).optional(),
  status: z.enum(["draft", "active", "archived"]).optional()
}).refine(value => Object.keys(value).length > 0);

const bookCreate = period(z.object({
  code: z.string().trim().toUpperCase().min(2).max(48).regex(/^[A-Z0-9][A-Z0-9._-]*$/),
  name: z.string().trim().min(2).max(180),
  description: z.string().trim().max(1200).optional(),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/),
  region: z.string().trim().toUpperCase().max(32).optional(),
  status: z.enum(["draft", "active", "archived"]).default("draft"),
  effectiveFrom: dateInput,
  effectiveTo: dateInput.nullable().optional()
}));
const bookUpdate = period(z.object({
  name: z.string().trim().min(2).max(180).optional(),
  description: z.string().trim().max(1200).optional(),
  region: z.string().trim().toUpperCase().max(32).optional(),
  status: z.enum(["draft", "active", "archived"]).optional(),
  effectiveFrom: dateInput.optional(),
  effectiveTo: dateInput.nullable().optional()
})).refine(value => Object.keys(value).length > 0);

const priceAmount = z.string().trim().regex(/^(?:0|[1-9]\d{0,11})(?:\.\d{1,4})?$/, "Enter a non-negative amount with up to four decimal places");
const entryCreate = period(z.object({
  productId: z.string().refine(mongoose.isValidObjectId),
  unitPrice: priceAmount,
  minimumQuantity: z.number().int().min(1).max(100000000).default(1),
  effectiveFrom: dateInput,
  effectiveTo: dateInput.nullable().optional()
}));
const entryUpdate = period(z.object({
  unitPrice: priceAmount.optional(),
  minimumQuantity: z.number().int().min(1).max(100000000).optional(),
  effectiveFrom: dateInput.optional(),
  effectiveTo: dateInput.nullable().optional()
})).refine(value => Object.keys(value).length > 0);

const productView = (item: any) => ({ id: String(item._id), sku: item.sku, name: item.name, description: item.description, category: item.category, baseUnit: item.baseUnit, status: item.status, createdAt: item.createdAt, updatedAt: item.updatedAt });
const bookView = (item: any) => ({ id: String(item._id), code: item.code, name: item.name, description: item.description, currency: item.currency, region: item.region, status: item.status, effectiveFrom: item.effectiveFrom, effectiveTo: item.effectiveTo, createdAt: item.createdAt, updatedAt: item.updatedAt });
const entryView = (item: any) => ({ id: String(item._id), productId: String(item.productId), priceBookId: String(item.priceBookId), unitPrice: String(item.unitPrice), currency: item.currency, minimumQuantity: item.minimumQuantity, effectiveFrom: item.effectiveFrom, effectiveTo: item.effectiveTo, createdAt: item.createdAt, updatedAt: item.updatedAt });
const pagination = (query: any) => ({ page: Math.max(1, Number(query.page) || 1), limit: Math.min(100, Math.max(1, Number(query.limit) || 25)) });
const duplicate = (error: unknown) => !!error && typeof error === "object" && "code" in error && (error as { code?: number }).code === 11000;

function handleCatalogError(error: unknown, response: Response, next: NextFunction): void {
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
  next(error);
}

async function audit(organizationId: string, actorUserId: string, action: string, targetType: string, targetId: string, metadata: Record<string, unknown> = {}) {
  await AuditEvent.create({ organizationId, actorUserId, action, targetType, targetId, metadata });
}

catalogRouter.get("/organizations/:organizationId/products", requireOrganizationRole(), async (req, res, next) => {
  try {
    const { page, limit } = pagination(req.query);
    const filter: Record<string, unknown> = { organizationId: req.membership!.organizationId };
    if (["draft", "active", "archived"].includes(String(req.query.status))) filter.status = String(req.query.status);
    if (req.query.category) filter.category = String(req.query.category);
    if (req.query.q) filter.$or = [{ sku: { $regex: String(req.query.q).slice(0, 80), $options: "i" } }, { name: { $regex: String(req.query.q).slice(0, 80), $options: "i" } }];
    const [items, total] = await Promise.all([Product.find(filter).sort({ name: 1 }).skip((page - 1) * limit).limit(limit).lean(), Product.countDocuments(filter)]);
    res.json({ items: items.map(productView), total, page, limit });
  } catch (error) { handleCatalogError(error, res, next); }
});

catalogRouter.post("/organizations/:organizationId/products", requireOrganizationRole(...writers), async (req, res, next) => {
  try {
    const data = productCreate.parse(req.body);
    const product = await Product.create({ ...data, organizationId: req.membership!.organizationId, createdBy: req.auth!.userId, updatedBy: req.auth!.userId });
    await audit(req.membership!.organizationId, req.auth!.userId, "product.created", "product", String(product._id), { sku: product.sku });
    res.status(201).json({ product: productView(product) });
  } catch (error) {
    if (duplicate(error)) { res.status(409).json({ error: { code: "SKU_IN_USE", message: "A product with this SKU already exists in this organization." } }); return; }
    handleCatalogError(error, res, next);
  }
});

catalogRouter.patch("/organizations/:organizationId/products/:productId", requireOrganizationRole(...writers), async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.productId)) return res.status(400).json({ error: { code: "INVALID_PRODUCT", message: "Invalid product identifier." } });
    const data = productUpdate.parse(req.body);
    const product = await Product.findOne({ _id: req.params.productId, organizationId: req.membership!.organizationId });
    if (!product) return res.status(404).json({ error: { code: "PRODUCT_NOT_FOUND", message: "Product not found." } });
    Object.assign(product, data, { updatedBy: req.auth!.userId });
    await product.save();
    await audit(req.membership!.organizationId, req.auth!.userId, "product.updated", "product", String(product._id), { changedFields: Object.keys(data) });
    res.json({ product: productView(product) });
  } catch (error) { handleCatalogError(error, res, next); }
});

catalogRouter.get("/organizations/:organizationId/price-books", requireOrganizationRole(), async (req, res, next) => {
  try {
    const { page, limit } = pagination(req.query);
    const filter: Record<string, unknown> = { organizationId: req.membership!.organizationId };
    if (["draft", "active", "archived"].includes(String(req.query.status))) filter.status = String(req.query.status);
    if (req.query.currency) filter.currency = String(req.query.currency).toUpperCase();
    const [items, total] = await Promise.all([PriceBook.find(filter).sort({ effectiveFrom: -1, name: 1 }).skip((page - 1) * limit).limit(limit).lean(), PriceBook.countDocuments(filter)]);
    res.json({ items: items.map(bookView), total, page, limit });
  } catch (error) { handleCatalogError(error, res, next); }
});

catalogRouter.post("/organizations/:organizationId/price-books", requireOrganizationRole(...writers), async (req, res, next) => {
  try {
    const data = bookCreate.parse(req.body);
    const book = await PriceBook.create({ ...data, organizationId: req.membership!.organizationId, createdBy: req.auth!.userId, updatedBy: req.auth!.userId });
    await audit(req.membership!.organizationId, req.auth!.userId, "price_book.created", "price_book", String(book._id), { code: book.code, currency: book.currency });
    res.status(201).json({ priceBook: bookView(book) });
  } catch (error) {
    if (duplicate(error)) { res.status(409).json({ error: { code: "PRICE_BOOK_CODE_IN_USE", message: "A price book with this code already exists in this organization." } }); return; }
    handleCatalogError(error, res, next);
  }
});

catalogRouter.patch("/organizations/:organizationId/price-books/:priceBookId", requireOrganizationRole(...writers), async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.priceBookId)) return res.status(400).json({ error: { code: "INVALID_PRICE_BOOK", message: "Invalid price book identifier." } });
    const data = bookUpdate.parse(req.body);
    const book = await PriceBook.findOne({ _id: req.params.priceBookId, organizationId: req.membership!.organizationId });
    if (!book) return res.status(404).json({ error: { code: "PRICE_BOOK_NOT_FOUND", message: "Price book not found." } });
    const effectiveFrom = data.effectiveFrom ?? book.effectiveFrom;
    const effectiveTo = data.effectiveTo === undefined ? book.effectiveTo : data.effectiveTo;
    if (effectiveTo && effectiveFrom > effectiveTo) return res.status(422).json({ error: { code: "INVALID_BOOK_PERIOD", message: "Price book effective start must not be after its effective end." } });
    if (data.effectiveFrom !== undefined || data.effectiveTo !== undefined) {
      const outsidePeriod = await PriceBookEntry.findOne({
        organizationId: req.membership!.organizationId, priceBookId: book._id,
        $or: [
          { effectiveFrom: { $lt: effectiveFrom } },
          ...(effectiveTo ? [{ effectiveTo: null }, { effectiveTo: { $gt: effectiveTo } }] : [])
        ]
      }).select("_id");
      if (outsidePeriod) return res.status(409).json({ error: { code: "BOOK_PERIOD_CONFLICT", message: "The new book period would exclude one or more existing price entries." } });
    }
    Object.assign(book, data, { updatedBy: req.auth!.userId });
    await book.save();
    await audit(req.membership!.organizationId, req.auth!.userId, "price_book.updated", "price_book", String(book._id), { changedFields: Object.keys(data), status: book.status });
    res.json({ priceBook: bookView(book) });
  } catch (error) { handleCatalogError(error, res, next); }
});

catalogRouter.get("/organizations/:organizationId/price-books/:priceBookId/entries", requireOrganizationRole(), async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.priceBookId)) return res.status(400).json({ error: { code: "INVALID_PRICE_BOOK", message: "Invalid price book identifier." } });
    const book = await PriceBook.findOne({ _id: req.params.priceBookId, organizationId: req.membership!.organizationId }).select("currency");
    if (!book) return res.status(404).json({ error: { code: "PRICE_BOOK_NOT_FOUND", message: "Price book not found." } });
    const { page, limit } = pagination(req.query);
    const filter: Record<string, unknown> = { organizationId: req.membership!.organizationId, priceBookId: book._id };
    if (req.query.effectiveAt) {
      const effectiveAt = new Date(String(req.query.effectiveAt));
      if (Number.isNaN(effectiveAt.getTime())) return res.status(400).json({ error: { code: "INVALID_EFFECTIVE_DATE", message: "effectiveAt must be a valid date." } });
      filter.effectiveFrom = { $lte: effectiveAt };
      filter.$or = [{ effectiveTo: null }, { effectiveTo: { $gte: effectiveAt } }];
    }
    const [items, total] = await Promise.all([PriceBookEntry.find(filter).sort({ effectiveFrom: -1 }).skip((page - 1) * limit).limit(limit).lean(), PriceBookEntry.countDocuments(filter)]);
    res.json({ items: items.map(entryView), total, page, limit, currency: book.currency });
  } catch (error) { handleCatalogError(error, res, next); }
});

catalogRouter.post("/organizations/:organizationId/price-books/:priceBookId/entries", requireOrganizationRole(...writers), async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.priceBookId)) return res.status(400).json({ error: { code: "INVALID_PRICE_BOOK", message: "Invalid price book identifier." } });
    const data = entryCreate.parse(req.body);
    const [book, product] = await Promise.all([
      PriceBook.findOne({ _id: req.params.priceBookId, organizationId: req.membership!.organizationId }),
      Product.findOne({ _id: data.productId, organizationId: req.membership!.organizationId, status: "active" }).select("_id")
    ]);
    if (!book || book.status === "archived") return res.status(404).json({ error: { code: "PRICE_BOOK_NOT_FOUND", message: "An editable price book in this organization was not found." } });
    if (!product) return res.status(422).json({ error: { code: "INVALID_PRODUCT", message: "Choose an active product from this organization." } });
    const end = data.effectiveTo ?? null;
    if (data.effectiveFrom < book.effectiveFrom || (book.effectiveTo && (!end || end > book.effectiveTo))) {
      return res.status(422).json({ error: { code: "ENTRY_OUTSIDE_BOOK_PERIOD", message: "Price entry dates must fit inside the price book effective period." } });
    }
    const overlap = await PriceBookEntry.findOne({
      organizationId: req.membership!.organizationId, priceBookId: book._id, productId: data.productId,
      effectiveFrom: { $lte: end ?? new Date("9999-12-31T23:59:59.999Z") },
      $or: [{ effectiveTo: null }, { effectiveTo: { $gte: data.effectiveFrom } }]
    }).select("_id");
    if (overlap) return res.status(409).json({ error: { code: "PRICE_PERIOD_OVERLAP", message: "This product already has a price entry covering part of that effective period." } });
    const entry = await PriceBookEntry.create({
      organizationId: req.membership!.organizationId, priceBookId: book._id, productId: data.productId,
      unitPrice: mongoose.Types.Decimal128.fromString(data.unitPrice), currency: book.currency,
      minimumQuantity: data.minimumQuantity, effectiveFrom: data.effectiveFrom, effectiveTo: end,
      createdBy: req.auth!.userId, updatedBy: req.auth!.userId
    });
    await audit(req.membership!.organizationId, req.auth!.userId, "price_book_entry.created", "price_book_entry", String(entry._id), { priceBookId: String(book._id), productId: String(product._id), currency: book.currency });
    res.status(201).json({ entry: entryView(entry) });
  } catch (error) {
    if (duplicate(error)) { res.status(409).json({ error: { code: "PRICE_PERIOD_CONFLICT", message: "An entry already exists for this product and effective start date." } }); return; }
    handleCatalogError(error, res, next);
  }
});

catalogRouter.patch("/organizations/:organizationId/price-books/:priceBookId/entries/:entryId", requireOrganizationRole(...writers), async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.priceBookId) || !mongoose.isValidObjectId(req.params.entryId)) return res.status(400).json({ error: { code: "INVALID_PRICE_ENTRY", message: "Invalid price book or entry identifier." } });
    const data = entryUpdate.parse(req.body);
    const [book, entry] = await Promise.all([
      PriceBook.findOne({ _id: req.params.priceBookId, organizationId: req.membership!.organizationId }),
      PriceBookEntry.findOne({ _id: req.params.entryId, priceBookId: req.params.priceBookId, organizationId: req.membership!.organizationId })
    ]);
    if (!book || book.status === "archived" || !entry) return res.status(404).json({ error: { code: "PRICE_ENTRY_NOT_FOUND", message: "Editable price entry not found." } });
    const start = data.effectiveFrom ?? entry.effectiveFrom;
    const end = data.effectiveTo === undefined ? entry.effectiveTo : data.effectiveTo;
    if (end && start > end) return res.status(422).json({ error: { code: "INVALID_ENTRY_PERIOD", message: "Price entry effective start must not be after its effective end." } });
    if (start < book.effectiveFrom || (book.effectiveTo && (!end || end > book.effectiveTo))) return res.status(422).json({ error: { code: "ENTRY_OUTSIDE_BOOK_PERIOD", message: "Price entry dates must fit inside the price book effective period." } });
    const overlap = await PriceBookEntry.findOne({
      _id: { $ne: entry._id }, organizationId: req.membership!.organizationId, priceBookId: book._id, productId: entry.productId,
      effectiveFrom: { $lte: end ?? new Date("9999-12-31T23:59:59.999Z") },
      $or: [{ effectiveTo: null }, { effectiveTo: { $gte: start } }]
    }).select("_id");
    if (overlap) return res.status(409).json({ error: { code: "PRICE_PERIOD_OVERLAP", message: "This product already has a price entry covering part of that effective period." } });
    if (data.unitPrice !== undefined) entry.unitPrice = mongoose.Types.Decimal128.fromString(data.unitPrice);
    if (data.minimumQuantity !== undefined) entry.minimumQuantity = data.minimumQuantity;
    if (data.effectiveFrom !== undefined) entry.effectiveFrom = data.effectiveFrom;
    if (data.effectiveTo !== undefined) entry.effectiveTo = data.effectiveTo;
    entry.updatedBy = new mongoose.Types.ObjectId(req.auth!.userId);
    await entry.save();
    await audit(req.membership!.organizationId, req.auth!.userId, "price_book_entry.updated", "price_book_entry", String(entry._id), { changedFields: Object.keys(data) });
    res.json({ entry: entryView(entry) });
  } catch (error) { handleCatalogError(error, res, next); }
});

export default catalogRouter;
