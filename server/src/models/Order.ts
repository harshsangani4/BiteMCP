import mongoose, { Schema, Document, Types } from "mongoose";
import { ICartItem } from "./Cart.js";

export type OrderStatus =
  | "PLACED"
  | "ACCEPTED"
  | "PREPARING"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "CANCELLED";

export interface IStatusHistoryEntry {
  status: OrderStatus;
  timestamp: Date;
}

export interface IOrder extends Document {
  order_id: string;
  user_id: Types.ObjectId;
  restaurant_id: string;
  restaurant_name: string;
  items: ICartItem[];
  subtotal: number;
  delivery_fee: number;
  tax: number;
  total_amount: number;
  eta_mins: number;
  status: OrderStatus;
  status_history: IStatusHistoryEntry[];
  createdAt: Date;
  updatedAt: Date;
}

const OrderSchema = new Schema<IOrder>(
  {
    order_id: { type: String, required: true, unique: true, index: true },
    user_id: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    restaurant_id: { type: String, required: true },
    restaurant_name: { type: String, required: true },
    items: [
      {
        dish_id: { type: String, required: true },
        name: { type: String, required: true },
        price: { type: Number, required: true },
        quantity: { type: Number, required: true },
        prep_minutes: { type: Number, required: true },
      },
    ],
    subtotal: { type: Number, required: true },
    delivery_fee: { type: Number, required: true },
    tax: { type: Number, required: true },
    total_amount: { type: Number, required: true },
    eta_mins: { type: Number, required: true },
    status: {
      type: String,
      enum: ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"],
      default: "PLACED",
      required: true,
    },
    status_history: [
      {
        status: {
          type: String,
          enum: ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"],
          required: true,
        },
        timestamp: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

export const Order = mongoose.model<IOrder>("Order", OrderSchema);
