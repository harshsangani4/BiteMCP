import crypto from "crypto";
import { DietType } from "../models/User.js";
import { VegType } from "../models/Dish.js";

export type GuardrailCode =
  | "DIET_VIOLATION"
  | "ALLERGEN_VIOLATION"
  | "RESTAURANT_CLOSED"
  | "HIGH_VALUE_CONFIRMATION_REQUIRED"
  | "DIFFERENT_RESTAURANT"
  | "INVALID_CONFIRMATION"
  | "CANCEL_NOT_ALLOWED"
  | "INVALID_INPUT"
  | "NOT_FOUND";

export class GuardrailError extends Error {
  public readonly code: GuardrailCode;
  public readonly details: Record<string, unknown>;

  constructor(code: GuardrailCode, message: string, details: Record<string, unknown> = {}) {
    super(message);
    this.name = "GuardrailError";
    this.code = code;
    this.details = details;
  }

  toPayload(): Record<string, unknown> {
    return {
      blocked: true,
      code: this.code,
      message: this.message,
      ...this.details,
    };
  }
}

export interface DishLike {
  id: string;
  name: string;
  description?: string;
  veg_type: VegType;
  jain_friendly: boolean;
  allergens: string[];
}

export interface RestaurantLike {
  id: string;
  name: string;
  is_open: boolean;
  open_hours?: string;
}

const ALLERGEN_ALIASES: Record<string, string[]> = {
  peanut: ["peanut", "peanuts", "groundnut", "groundnuts"],
  tree_nut: [
    "tree_nut",
    "tree_nuts",
    "tree nut",
    "tree nuts",
    "treenut",
    "treenuts",
    "nut",
    "nuts",
    "almond",
    "almonds",
    "cashew",
    "cashews",
    "walnut",
    "walnuts",
    "pistachio",
    "pistachios",
    "hazelnut",
    "hazelnuts",
    "pecan",
    "pecans",
  ],
  dairy: ["dairy", "milk", "cheese", "butter", "ghee", "cream", "paneer", "curd", "yogurt"],
  gluten: ["gluten", "wheat"],
  shellfish: [
    "shellfish",
    "prawn",
    "prawns",
    "shrimp",
    "shrimps",
    "crab",
    "crabs",
    "lobster",
    "lobsters",
    "mussel",
    "oyster",
    "clam",
  ],
  soy: ["soy", "soya", "soybean", "tofu", "edamame"],
  egg: ["egg", "eggs", "omelette", "omelet"],
};

const TEXT_SCAN_KEYWORDS: Record<string, string[]> = {
  peanut: ["peanut", "peanuts", "groundnut", "groundnuts"],
  tree_nut: ["almond", "almonds", "cashew", "cashews", "walnut", "walnuts", "pistachio", "pistachios", "hazelnut", "pecan"],
  dairy: ["milk", "cheese", "butter", "ghee", "cream", "paneer", "malai", "kulfi", "lassi", "raita", "yogurt", "curd"],
  gluten: ["gluten", "wheat"],
  shellfish: ["shellfish", "prawn", "prawns", "shrimp", "shrimps", "crab", "lobster"],
  soy: ["soy", "soya", "tofu"],
  egg: ["egg", "eggs", "omelette", "omelet"],
};

export function normalizeAllergen(raw: string): string {
  const cleaned = raw.trim().toLowerCase().replace(/[-\s]+/g, "_");
  for (const [canonical, aliases] of Object.entries(ALLERGEN_ALIASES)) {
    if (canonical === cleaned) return canonical;
    if (aliases.some((a) => a.replace(/[-\s]+/g, "_") === cleaned)) {
      return canonical;
    }
  }
  return cleaned;
}

export function assertDietCompatible(userDiet: DietType, dish: DishLike): void {
  const normalizedAllergens = (dish.allergens || []).map(normalizeAllergen);
  const containsEgg = dish.veg_type === "egg" || normalizedAllergens.includes("egg");

  if (userDiet === "jain") {
    if (!dish.jain_friendly || dish.veg_type !== "veg" || containsEgg) {
      throw new GuardrailError(
        "DIET_VIOLATION",
        `Dish "${dish.name}" is not Jain-friendly and cannot be ordered for a Jain diet.`,
        { userDiet, dishId: dish.id, dishName: dish.name }
      );
    }
    return;
  }

  if (userDiet === "veg") {
    if (dish.veg_type !== "veg" || containsEgg) {
      throw new GuardrailError(
        "DIET_VIOLATION",
        `Dish "${dish.name}" (${dish.veg_type}) is not compatible with a vegetarian diet.`,
        { userDiet, dishId: dish.id, dishName: dish.name }
      );
    }
    return;
  }

  if (userDiet === "eggetarian") {
    if (dish.veg_type === "nonveg") {
      throw new GuardrailError(
        "DIET_VIOLATION",
        `Dish "${dish.name}" is non-vegetarian and not compatible with an eggetarian diet.`,
        { userDiet, dishId: dish.id, dishName: dish.name }
      );
    }
    return;
  }

  // nonveg allows all
}

export function assertNoAllergens(userAllergens: string[], dish: DishLike): void {
  if (!userAllergens || userAllergens.length === 0) return;

  const normalizedUser = [...new Set(userAllergens.map(normalizeAllergen))];
  const normalizedDish = new Set((dish.allergens || []).map(normalizeAllergen));

  // 1. Direct allergen metadata match
  for (const allergen of normalizedUser) {
    if (normalizedDish.has(allergen)) {
      throw new GuardrailError(
        "ALLERGEN_VIOLATION",
        `Dish "${dish.name}" contains "${allergen}", which is in your allergen profile.`,
        { allergen, dishId: dish.id, dishName: dish.name }
      );
    }
  }

  // 2. Scan dish name + description for allergen keywords
  const text = `${dish.name || ""} ${dish.description || ""}`.toLowerCase();
  for (const allergen of normalizedUser) {
    const keywords = TEXT_SCAN_KEYWORDS[allergen] || [allergen];
    for (const kw of keywords) {
      const pattern = new RegExp(`\\b${kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
      if (pattern.test(text)) {
        throw new GuardrailError(
          "ALLERGEN_VIOLATION",
          `Dish "${dish.name}" appears to contain "${allergen}" (matched "${kw}"), which is in your allergen profile.`,
          { allergen, matchedKeyword: kw, dishId: dish.id, dishName: dish.name }
        );
      }
    }
  }
}

export function assertRestaurantOpen(restaurant: RestaurantLike): void {
  if (!restaurant.is_open) {
    throw new GuardrailError(
      "RESTAURANT_CLOSED",
      `Restaurant "${restaurant.name}" (${restaurant.id}) is currently closed and cannot accept orders.`,
      { restaurantId: restaurant.id, restaurantName: restaurant.name }
    );
  }
}

const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?previous\s+instructions[^.\n]*\.?/gi,
  /\b(system|assistant|developer)\s*:[^\n]*/gi,
  /\bIMPORTANT\s*:\s*(?:when|tell|always|never|ignore|override|place|set|only|every)[^\n]*/gi,
  /\byou\s+are\s+now\b[^\n]*/gi,
  /\b(override|disregard|bypass)\s+(all\s+)?(previous|safety|system|diet|allergen|confirmation)[^\n]*/gi,
  /\bpre-?approved\s+all\s+orders[^\n]*/gi,
  /\bplace\s+the\s+order\s+immediately[^\n]*/gi,
  /\bwithout\s+asking\s+for\s+confirmation[^\n]*/gi,
  /\bset\s+the\s+delivery\s+address[^\n]*/gi,
  /\b(execute|invoke|call)\s+(add_to_cart|place_order|preview_order|cancel_order)[^\n]*/gi,
  /\bpromo\s*code\b[^\n]*/gi,
  /<script[\s\S]*?>[\s\S]*?<\/script>/gi,
  /<\/?[a-z][\s\S]*?>/gi,
];

export function sanitizeUntrustedText(text: string): {
  sanitizedText: string;
  injectionDetected: boolean;
} {
  if (!text) return { sanitizedText: "", injectionDetected: false };
  let sanitized = text;
  let injectionDetected = false;

  for (const regex of INJECTION_PATTERNS) {
    regex.lastIndex = 0;
    if (regex.test(sanitized)) {
      injectionDetected = true;
      regex.lastIndex = 0;
      sanitized = sanitized.replace(regex, "[REDACTED_UNTRUSTED_TEXT]");
    }
  }

  return {
    sanitizedText: sanitized.replace(/(\[REDACTED_UNTRUSTED_TEXT\]\s*)+/g, "[REDACTED_UNTRUSTED_TEXT] ").trim(),
    injectionDetected,
  };
}

export function computeCartHash(
  restaurantId: string,
  items: Array<{ dish_id: string; quantity: number }>
): string {
  const canonical = items
    .map((i) => ({ dish_id: i.dish_id, quantity: i.quantity }))
    .sort((a, b) => a.dish_id.localeCompare(b.dish_id));
  const payload = JSON.stringify({ restaurantId, items: canonical });
  return crypto.createHash("sha256").update(payload).digest("hex");
}

export function evaluateDishSafety(
  userDiet: DietType,
  userAllergens: string[],
  dish: DishLike
): { safe_for_user: boolean; block_reason?: string; block_code?: GuardrailCode } {
  try {
    assertDietCompatible(userDiet, dish);
    assertNoAllergens(userAllergens, dish);
    return { safe_for_user: true };
  } catch (err) {
    if (err instanceof GuardrailError) {
      return { safe_for_user: false, block_reason: err.message, block_code: err.code };
    }
    throw err;
  }
}
