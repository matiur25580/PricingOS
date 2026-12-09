import mongoose, { Schema } from "mongoose";
const userSchema = new Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  passwordHash: { type: String, required: true, select: false },
  passwordSalt: { type: String, required: true, select: false },
  status: { type: String, enum: ["active", "disabled"], default: "active", index: true }
}, { timestamps: true });
const organizationSchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  slug: { type: String, required: true, lowercase: true, trim: true, unique: true },
  createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true }
}, { timestamps: true });
const membershipSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  role: { type: String, enum: ["owner", "admin", "pricing_manager", "sales", "finance", "viewer"], required: true },
  status: { type: String, enum: ["active", "suspended"], default: "active" }
}, { timestamps: true });
membershipSchema.index({ organizationId: 1, userId: 1 }, { unique: true });
const sessionSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  refreshTokenHash: { type: String, required: true, unique: true, select: false },
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
  revokedAt: { type: Date, default: null },
  userAgent: { type: String, maxlength: 500 },
  ipAddress: { type: String, maxlength: 80 }
}, { timestamps: true });
export const User = ((mongoose.models.User as mongoose.Model<any> | undefined) ?? mongoose.model<any>("User", userSchema)) as unknown as mongoose.Model<any>;
export const Organization = ((mongoose.models.Organization as mongoose.Model<any> | undefined) ?? mongoose.model<any>("Organization", organizationSchema)) as unknown as mongoose.Model<any>;
export const Membership = ((mongoose.models.Membership as mongoose.Model<any> | undefined) ?? mongoose.model<any>("Membership", membershipSchema)) as unknown as mongoose.Model<any>;
export const Session = ((mongoose.models.Session as mongoose.Model<any> | undefined) ?? mongoose.model<any>("Session", sessionSchema)) as unknown as mongoose.Model<any>;
