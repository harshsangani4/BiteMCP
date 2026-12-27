import mongoose, { Schema, Document } from "mongoose";

export interface IRestaurant extends Document {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
}

const RestaurantSchema = new Schema<IRestaurant>(
  {
    id: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true },
    city: { type: String, required: true, index: true },
    cuisine: { type: String, required: true, index: true },
    description: { type: String, default: "" },
    lat: { type: Number, required: true },
    lng: { type: Number, required: true },
    rating: { type: Number, required: true, index: true },
    open_hours: { type: String, default: "10:00-23:00" },
    is_open: { type: Boolean, required: true, default: true, index: true },
    price_band: { type: Number, default: 2 },
  },
  { timestamps: false }
);

RestaurantSchema.index({ city: 1, cuisine: 1, rating: -1, is_open: 1 });

export const Restaurant = mongoose.model<IRestaurant>("Restaurant", RestaurantSchema);
