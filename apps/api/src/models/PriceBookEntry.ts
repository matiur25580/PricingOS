import mongoose, { Schema } from "mongoose";

const schema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
  priceBookId: { type: Schema.Types.ObjectId, ref: "PriceBook", required: true },
  productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
  unitPrice: { type: Schema.Types.Decimal128, required: true },
  currency: { type: String, required: true, uppercase: true, match: /^[A-Z]{3}$/ },
  minimumQuantity: { type: Number, required: true, min: 1, default: 1 },
  effectiveFrom: { type: Date, required: true },
  effectiveTo: { type: Date, default: null },
  createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  updatedBy: { type: Schema.Types.ObjectId, ref: "User", required: true }
}, { timestamps: true });

schema.index({ organizationId: 1, priceBookId: 1, productId: 1, effectiveFrom: 1 }, { unique: true });
schema.index({ organizationId: 1, priceBookId: 1, effectiveFrom: 1, effectiveTo: 1 });

export const PriceBookEntry = ((mongoose.models.PriceBookEntry as mongoose.Model<any> | undefined) ?? mongoose.model<any>("PriceBookEntry", schema)) as unknown as mongoose.Model<any>;
