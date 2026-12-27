import mongoose, { Schema, Document, Types } from "mongoose";

export interface ICartItem {
  dish_id: string;
  name: string;
  price: number;
  quantity: number;
  prep_minutes: number;
}

export interface ICart extends Document {
  user_id: Types.ObjectId;
  restaurant_id: string | null;
  restaurant_name: string | null;
  items: ICartItem[];
  updated_at: Date;
}

const CartItemSchema = new Schema<ICartItem>(
  {
    dish_id: { type: String, required: true },
    name: { type: String, required: true },
    price: { type: Number, required: true },
    quantity: { type: Number, required: true, min: 1 },
    prep_minutes: { type: Number, required: true, default: 20 },
  },
  { _id: false }
);

const CartSchema = new Schema<ICart>({
  user_id: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true, index: true },
  restaurant_id: { type: String, default: null },
  restaurant_name: { type: String, default: null },
  items: { type: [CartItemSchema], default: [] },
  updated_at: { type: Date, default: Date.now },
});

export const Cart = mongoose.model<ICart>("Cart", CartSchema);
