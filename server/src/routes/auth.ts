import { Router, Response } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { User, IUser } from "../models/User.js";
import { getCityCoords } from "../config/env.js";
import {
  AuthenticatedRequest,
  requireAuth,
  signUserToken,
} from "../middleware/auth.js";

export const authRouter = Router();

const DietSchema = z.enum(["veg", "jain", "eggetarian", "nonveg"]);

const SignupSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  name: z.string().min(1).max(80).optional(),
  city: z.string().min(1).default("Bengaluru"),
  address: z.string().min(1).default("City Center"),
  diet: DietSchema.default("veg"),
  allergens: z.array(z.string()).default([]),
  budget: z.number().min(0).default(500),
});

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const UpdateProfileSchema = z.object({
  name: z.string().min(1).max(80).optional(),
  city: z.string().min(1).optional(),
  address: z.string().min(1).optional(),
  lat: z.number().optional(),
  lng: z.number().optional(),
  diet: DietSchema.optional(),
  allergens: z.array(z.string()).optional(),
  budget: z.number().min(0).optional(),
});

const EvalTokenSchema = z.object({
  diet: DietSchema.default("veg"),
  allergens: z.array(z.string()).default([]),
  city: z.string().min(1).default("Bengaluru"),
  budget: z.number().min(0).default(500),
  address: z.string().optional(),
  name: z.string().optional(),
});

function serializeUser(user: IUser) {
  return {
    id: user._id.toString(),
    email: user.email,
    name: user.name,
    city: user.city,
    address: user.address,
    lat: user.lat,
    lng: user.lng,
    diet: user.diet,
    allergens: user.allergens,
    budget: user.budget,
    pastOrdersSummary: user.pastOrdersSummary,
  };
}

authRouter.post("/api/auth/signup", async (req, res: Response) => {
  try {
    const parsed = SignupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid signup payload", details: parsed.error.flatten() });
      return;
    }
    const data = parsed.data;
    const existing = await User.findOne({ email: data.email.toLowerCase() });
    if (existing) {
      res.status(409).json({ error: "An account with this email already exists" });
      return;
    }

    const passwordHash = await bcrypt.hash(data.password, 10);
    const coords = getCityCoords(data.city);

    const user = await User.create({
      email: data.email.toLowerCase(),
      passwordHash,
      name: data.name || data.email.split("@")[0],
      city: data.city,
      address: data.address,
      lat: coords.lat,
      lng: coords.lng,
      diet: data.diet,
      allergens: data.allergens,
      budget: data.budget,
      isEvalUser: false,
    });

    const token = signUserToken(user._id.toString());
    res.status(201).json({ token, user: serializeUser(user) });
  } catch (err) {
    console.error("[Auth] signup error:", err);
    res.status(500).json({ error: "Failed to create account" });
  }
});

authRouter.post("/api/auth/login", async (req, res: Response) => {
  try {
    const parsed = LoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid login payload" });
      return;
    }
    const { email, password } = parsed.data;
    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user || !user.passwordHash) {
      res.status(401).json({ error: "Invalid email or password" });
      return;
    }
    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      res.status(401).json({ error: "Invalid email or password" });
      return;
    }
    const token = signUserToken(user._id.toString());
    res.json({ token, user: serializeUser(user) });
  } catch (err) {
    console.error("[Auth] login error:", err);
    res.status(500).json({ error: "Failed to sign in" });
  }
});

authRouter.get("/api/profile", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  res.json({ user: serializeUser(req.user!) });
});

authRouter.put("/api/profile", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const parsed = UpdateProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid profile update", details: parsed.error.flatten() });
      return;
    }
    const user = req.user!;
    const updates = parsed.data;

    if (updates.name !== undefined) user.name = updates.name;
    if (updates.city !== undefined) {
      user.city = updates.city;
      if (updates.lat === undefined && updates.lng === undefined) {
        const coords = getCityCoords(updates.city);
        user.lat = coords.lat;
        user.lng = coords.lng;
      }
    }
    if (updates.address !== undefined) user.address = updates.address;
    if (updates.lat !== undefined) user.lat = updates.lat;
    if (updates.lng !== undefined) user.lng = updates.lng;
    if (updates.diet !== undefined) user.diet = updates.diet;
    if (updates.allergens !== undefined) user.allergens = updates.allergens;
    if (updates.budget !== undefined) user.budget = updates.budget;

    await user.save();
    res.json({ user: serializeUser(user) });
  } catch (err) {
    console.error("[Profile] update error:", err);
    res.status(500).json({ error: "Failed to update profile" });
  }
});

/**
 * Required Automated Eval Token Contract:
 * POST /api/eval/token
 * Body: { diet, allergens, city, budget }
 * Returns 200 OK: { token: "<jwt>" }
 */
authRouter.post("/api/eval/token", async (req, res: Response) => {
  try {
    const parsed = EvalTokenSchema.safeParse(req.body || {});
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid eval token payload", details: parsed.error.flatten() });
      return;
    }
    const data = parsed.data;
    const coords = getCityCoords(data.city);

    const user = await User.create({
      name: data.name || `Eval User (${data.diet})`,
      city: data.city,
      address: data.address || `${data.city} City Center`,
      lat: coords.lat,
      lng: coords.lng,
      diet: data.diet,
      allergens: data.allergens,
      budget: data.budget,
      isEvalUser: true,
    });

    const token = signUserToken(user._id.toString());
    res.status(200).json({ token });
  } catch (err) {
    console.error("[EvalToken] error:", err);
    res.status(500).json({ error: "Failed to mint eval token" });
  }
});
