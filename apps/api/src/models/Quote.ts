import mongoose, { Schema } from "mongoose";
const lineSchema = new Schema({
  productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
  sku: { type: String, required: true }, productName: { type: String, required: true },
  quantity: { type: Number, required: true, min: 1 },
  unitPrice: { type: Schema.Types.Decimal128, required: true },
  discountPercent: { type: Number, required: true, min: 0, max: 100 },
  lineTotal: { type: Schema.Types.Decimal128, required: true }
}, { _id: false });
const versionSchema = new Schema({
  version: { type: Number, required: true }, priceBookId: { type: Schema.Types.ObjectId, ref: "PriceBook", required: true },
  priceBookCode: { type: String, required: true }, currency: { type: String, required: true },
  lines: { type: [lineSchema], required: true }, subtotal: { type: Schema.Types.Decimal128, required: true },
  discountTotal: { type: Schema.Types.Decimal128, required: true }, total: { type: Schema.Types.Decimal128, required: true },
  maxDiscountPercent: { type: Number, required: true }, createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  createdAt: { type: Date, default: Date.now }
}, { _id: false });
const schema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
  quoteNumber: { type: String, required: true }, customerReference: { type: String, trim: true, maxlength: 180 },
  title: { type: String, required: true, trim: true, maxlength: 180 },
  status: { type: String, enum: ["draft","pending_approval","approved","rejected","sent","accepted","expired"], default: "draft" },
  currentVersion: { type: Number, required: true, default: 1 }, versions: { type: [versionSchema], required: true },
  approval: { status: { type: String, enum: ["not_required","pending","approved","rejected"], default: "not_required" }, requestedBy: Schema.Types.ObjectId, decidedBy: Schema.Types.ObjectId, decidedAt: Date, note: { type: String, maxlength: 1000 } },
  createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true }, updatedBy: { type: Schema.Types.ObjectId, ref: "User", required: true }
}, { timestamps: true });
schema.index({ organizationId: 1, quoteNumber: 1 }, { unique: true });
schema.index({ organizationId: 1, status: 1, updatedAt: -1 });
export const Quote = ((mongoose.models.Quote as mongoose.Model<any> | undefined) ?? mongoose.model<any>("Quote", schema)) as unknown as mongoose.Model<any>;
