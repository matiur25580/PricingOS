import mongoose, { Schema } from "mongoose";

const schema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
  sku: { type: String, required: true, trim: true, uppercase: true, maxlength: 48 },
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 180 },
  description: { type: String, trim: true, maxlength: 1200 },
  category: { type: String, trim: true, minlength: 2, maxlength: 100, required: true },
  baseUnit: { type: String, trim: true, lowercase: true, maxlength: 32, default: "unit" },
  status: { type: String, enum: ["draft", "active", "archived"], default: "active" },
  createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  updatedBy: { type: Schema.Types.ObjectId, ref: "User", required: true }
}, { timestamps: true });

schema.index({ organizationId: 1, sku: 1 }, { unique: true });
schema.index({ organizationId: 1, status: 1, category: 1, name: 1 });

export const Product = ((mongoose.models.Product as mongoose.Model<any> | undefined) ?? mongoose.model<any>("Product", schema)) as unknown as mongoose.Model<any>;
