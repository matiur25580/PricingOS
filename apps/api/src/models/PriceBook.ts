import mongoose, { Schema } from "mongoose";

const schema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
  code: { type: String, required: true, trim: true, uppercase: true, maxlength: 48 },
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 180 },
  description: { type: String, trim: true, maxlength: 1200 },
  currency: { type: String, required: true, uppercase: true, match: /^[A-Z]{3}$/ },
  region: { type: String, trim: true, uppercase: true, maxlength: 32 },
  status: { type: String, enum: ["draft", "active", "archived"], default: "draft" },
  effectiveFrom: { type: Date, required: true },
  effectiveTo: { type: Date, default: null },
  createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  updatedBy: { type: Schema.Types.ObjectId, ref: "User", required: true }
}, { timestamps: true });

schema.index({ organizationId: 1, code: 1 }, { unique: true });
schema.index({ organizationId: 1, status: 1, currency: 1, effectiveFrom: 1, effectiveTo: 1 });

export const PriceBook = ((mongoose.models.PriceBook as mongoose.Model<any> | undefined) ?? mongoose.model<any>("PriceBook", schema)) as unknown as mongoose.Model<any>;
