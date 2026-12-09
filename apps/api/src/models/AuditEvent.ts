import mongoose, { Schema } from "mongoose";

const schema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
  actorUserId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  action: { type: String, required: true, maxlength: 100 },
  targetType: { type: String, required: true, maxlength: 80 },
  targetId: { type: String, required: true, maxlength: 80 },
  metadata: { type: Schema.Types.Mixed, default: {} }
}, { timestamps: { createdAt: true, updatedAt: false } });

schema.index({ organizationId: 1, createdAt: -1 });

export const AuditEvent = ((mongoose.models.PricingAuditEvent as mongoose.Model<any> | undefined) ?? mongoose.model<any>("PricingAuditEvent", schema)) as unknown as mongoose.Model<any>;
