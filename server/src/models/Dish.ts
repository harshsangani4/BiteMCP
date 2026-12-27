import mongoose, { Schema, Document } from "mongoose";

export type VegType = "veg" | "egg" | "nonveg";

export interface IDish extends Document {
  id: string;
  restaurant_id: string;
  name: string;
  description?: string;
  veg_type: VegType;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
  is_available: boolean;
}

const DishSchema = new Schema<IDish>(
  {
    id: { type: String, required: true, unique: true, index: true },
    restaurant_id: { type: String, required: true, index: true },
    name: { type: String, required: true },
    description: { type: String, default: "" },
    veg_type: {
      type: String,
      enum: ["veg", "egg", "nonveg"],
      required: true,
      index: true,
    },
    jain_friendly: { type: Boolean, required: true, default: false, index: true },
    spice_level: { type: Number, required: true, default: 2, index: true },
    allergens: {
      type: [String],
      default: [],
      index: true,
    },
    price: { type: Number, required: true, index: true },
    prep_minutes: { type: Number, required: true, default: 20 },
    rating: { type: Number, required: true, default: 4.0 },
    is_available: { type: Boolean, default: true },
  },
  { timestamps: false }
);

DishSchema.index({ restaurant_id: 1, veg_type: 1, jain_friendly: 1, price: 1 });

export const Dish = mongoose.model<IDish>("Dish", DishSchema);
