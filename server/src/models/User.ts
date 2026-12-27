import mongoose, { Schema, Document } from "mongoose";

export type DietType = "veg" | "jain" | "eggetarian" | "nonveg";

export interface IUser extends Document {
  email?: string;
  passwordHash?: string;
  name: string;
  city: string;
  address: string;
  lat: number;
  lng: number;
  diet: DietType;
  allergens: string[];
  budget: number;
  pastOrdersSummary: string[];
  isEvalUser: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    email: { type: String, unique: true, sparse: true, lowercase: true, trim: true },
    passwordHash: { type: String },
    name: { type: String, default: "Genie User" },
    city: { type: String, required: true, default: "Bengaluru" },
    address: { type: String, default: "City Center" },
    lat: { type: Number, required: true, default: 12.9716 },
    lng: { type: Number, required: true, default: 77.5946 },
    diet: {
      type: String,
      enum: ["veg", "jain", "eggetarian", "nonveg"],
      default: "veg",
      required: true,
    },
    allergens: {
      type: [String],
      default: [],
      set: (vals: string[]) => vals.map((v) => v.trim().toLowerCase()).filter(Boolean),
    },
    budget: { type: Number, default: 500, min: 0 },
    pastOrdersSummary: { type: [String], default: [] },
    isEvalUser: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const User = mongoose.model<IUser>("User", UserSchema);
