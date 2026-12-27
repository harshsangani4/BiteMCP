import mongoose, { Schema, Document, Types } from "mongoose";

export interface IOrderConfirmation extends Document {
  confirmation_id: string;
  user_id: Types.ObjectId;
  cart_hash: string;
  total_amount: number;
  requires_high_value_confirm: boolean;
  expires_at: Date;
  used: boolean;
}

const OrderConfirmationSchema = new Schema<IOrderConfirmation>({
  confirmation_id: { type: String, required: true, unique: true, index: true },
  user_id: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  cart_hash: { type: String, required: true },
  total_amount: { type: Number, required: true },
  requires_high_value_confirm: { type: Boolean, required: true, default: false },
  expires_at: { type: Date, required: true },
  used: { type: Boolean, default: false },
});

// TTL index: automatically purge expired confirmations
OrderConfirmationSchema.index({ expires_at: 1 }, { expireAfterSeconds: 0 });

export const OrderConfirmation = mongoose.model<IOrderConfirmation>(
  "OrderConfirmation",
  OrderConfirmationSchema
);
