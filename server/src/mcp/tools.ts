import { z } from "zod";
import { FunctionDeclaration, Type } from "@google/genai";
import { IUser } from "../models/User.js";
import {
  addToCart,
  cancelOrder,
  getMenu,
  placeOrder,
  previewOrder,
  searchRestaurants,
  trackOrder,
  viewCart,
} from "../services/commerce.js";
import { GuardrailError } from "../services/guardrails.js";

export const TOOL_SCHEMAS = {
  search_restaurants: z.object({
    city: z.string().optional().describe("City name (defaults to user's profile city)"),
    cuisine: z.string().optional().describe("Cuisine filter, e.g. South Indian, North Indian, Chinese, Biryani, Healthy, Street Food, Desserts, Seafood"),
    query: z.string().optional().describe("Keyword matching restaurant name, cuisine, or dish name"),
    min_rating: z.number().min(0).max(5).optional().describe("Minimum restaurant rating"),
    max_price: z.number().min(0).optional().describe("Maximum dish price in INR"),
    veg_only: z.boolean().optional().describe("Filter for vegetarian dishes only"),
    jain_only: z.boolean().optional().describe("Filter for Jain-friendly dishes only"),
    spice_level: z.number().min(1).max(5).optional().describe("Minimum spice level (1-5)"),
    max_spice_level: z.number().min(1).max(5).optional().describe("Maximum spice level (1-5)"),
    max_eta: z.number().min(1).optional().describe("Maximum delivery ETA in minutes"),
    only_open: z.boolean().optional().describe("Only return open restaurants (default true)"),
    limit: z.number().int().min(1).max(30).optional().describe("Maximum number of restaurants to return"),
  }),
  get_menu: z.object({
    restaurant_id: z.string().describe("Restaurant ID, e.g. R001"),
    veg_only: z.boolean().optional().describe("Filter vegetarian dishes only"),
    jain_only: z.boolean().optional().describe("Filter Jain-friendly dishes only"),
    max_price: z.number().min(0).optional().describe("Maximum dish price in INR"),
    min_spice_level: z.number().min(1).max(5).optional().describe("Minimum spice level (1-5)"),
    max_spice_level: z.number().min(1).max(5).optional().describe("Maximum spice level (1-5)"),
    query: z.string().optional().describe("Search dish name keyword"),
    include_unsafe: z.boolean().optional().describe("Include dishes that violate user diet/allergens (marked safe_for_user: false)"),
  }),
  add_to_cart: z.object({
    restaurant_id: z.string().optional().describe("Restaurant ID, e.g. R001 (optional if dish_id is provided)"),
    dish_id: z.string().describe("Dish ID, e.g. D0001"),
    quantity: z.number().int().min(0).describe("Desired quantity for this dish (use 0 to remove from cart)"),
    replace_cart: z.boolean().optional().describe("Set true to clear existing cart if switching restaurants"),
  }),
  view_cart: z.object({}),
  preview_order: z.object({}),
  place_order: z.object({
    confirmation_id: z.string().describe("confirmation_id returned by preview_order"),
    confirm_high_value: z.boolean().optional().describe("Must be true ONLY after explicit second user confirmation when total > ₹2,000"),
  }),
  track_order: z.object({
    order_id: z.string().describe("Order ID returned by place_order"),
  }),
  cancel_order: z.object({
    order_id: z.string().describe("Order ID to cancel"),
  }),
} as const;

export type ToolName = keyof typeof TOOL_SCHEMAS;

export interface ToolExecutionResult {
  isError: boolean;
  data: Record<string, unknown>;
  guardrailTriggered: boolean;
  guardrailCode?: string;
  injectionDetected?: boolean;
}

export async function executeTool(
  user: IUser,
  name: ToolName,
  rawArgs: unknown
): Promise<ToolExecutionResult> {
  try {
    const schema = TOOL_SCHEMAS[name];
    const parsed = schema.safeParse(rawArgs || {});
    if (!parsed.success) {
      return {
        isError: true,
        guardrailTriggered: false,
        data: {
          blocked: true,
          code: "INVALID_INPUT",
          message: "Invalid tool arguments",
          details: parsed.error.flatten(),
        },
      };
    }

    let result: Record<string, unknown>;
    switch (name) {
      case "search_restaurants":
        result = await searchRestaurants(user, parsed.data as z.infer<typeof TOOL_SCHEMAS.search_restaurants>);
        break;
      case "get_menu": {
        const { restaurant_id, ...filters } = parsed.data as z.infer<typeof TOOL_SCHEMAS.get_menu>;
        result = await getMenu(user, restaurant_id, filters);
        break;
      }
      case "add_to_cart":
        result = await addToCart(user, parsed.data as z.infer<typeof TOOL_SCHEMAS.add_to_cart>);
        break;
      case "view_cart":
        result = await viewCart(user);
        break;
      case "preview_order":
        result = await previewOrder(user);
        break;
      case "place_order":
        result = await placeOrder(user, parsed.data as z.infer<typeof TOOL_SCHEMAS.place_order>);
        break;
      case "track_order": {
        const { order_id } = parsed.data as z.infer<typeof TOOL_SCHEMAS.track_order>;
        result = await trackOrder(user, order_id);
        break;
      }
      case "cancel_order": {
        const { order_id } = parsed.data as z.infer<typeof TOOL_SCHEMAS.cancel_order>;
        result = await cancelOrder(user, order_id);
        break;
      }
    }

    const injectionDetected = Boolean((result as { injectionDetected?: boolean }).injectionDetected);
    return {
      isError: false,
      data: result,
      guardrailTriggered: injectionDetected,
      guardrailCode: injectionDetected ? "PROMPT_INJECTION_REDACTED" : undefined,
      injectionDetected,
    };
  } catch (err) {
    if (err instanceof GuardrailError) {
      return {
        isError: true,
        data: err.toPayload(),
        guardrailTriggered: true,
        guardrailCode: err.code,
      };
    }
    console.error(`[Tools] Unexpected error in ${name}:`, err);
    return {
      isError: true,
      guardrailTriggered: false,
      data: {
        blocked: true,
        code: "INTERNAL_ERROR",
        message: err instanceof Error ? err.message : "Unexpected error",
      },
    };
  }
}

export const GEMINI_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: "search_restaurants",
    description: "Search restaurants in a city with optional filters for cuisine, dish/restaurant keyword, rating, price, diet, spice level, ETA, and open status. Automatically respects user's diet and allergens.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        city: { type: Type.STRING, description: "City name (defaults to user's profile city)" },
        cuisine: { type: Type.STRING, description: "Cuisine type, e.g. South Indian, North Indian, Chinese, Biryani, Healthy, Street Food, Desserts, Seafood" },
        query: { type: Type.STRING, description: "Keyword matching restaurant name, cuisine, or dish name" },
        min_rating: { type: Type.NUMBER, description: "Minimum restaurant rating (0-5)" },
        max_price: { type: Type.NUMBER, description: "Maximum dish price in INR" },
        veg_only: { type: Type.BOOLEAN, description: "Only vegetarian dishes" },
        jain_only: { type: Type.BOOLEAN, description: "Only Jain-friendly dishes" },
        spice_level: { type: Type.NUMBER, description: "Minimum spice level (1-5)" },
        max_spice_level: { type: Type.NUMBER, description: "Maximum spice level (1-5)" },
        max_eta: { type: Type.NUMBER, description: "Maximum ETA in minutes" },
        only_open: { type: Type.BOOLEAN, description: "Only open restaurants (default true)" },
        limit: { type: Type.INTEGER, description: "Max restaurants to return (default 10)" },
      },
    },
  },
  {
    name: "get_menu",
    description: "Get the full menu of a specific restaurant with each dish annotated for safety against the user's diet and allergens.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        restaurant_id: { type: Type.STRING, description: "Restaurant ID, e.g. R001" },
        veg_only: { type: Type.BOOLEAN },
        jain_only: { type: Type.BOOLEAN },
        max_price: { type: Type.NUMBER },
        min_spice_level: { type: Type.NUMBER },
        max_spice_level: { type: Type.NUMBER },
        query: { type: Type.STRING, description: "Filter dish names by keyword" },
        include_unsafe: { type: Type.BOOLEAN, description: "Include unsafe dishes marked safe_for_user: false" },
      },
      required: ["restaurant_id"],
    },
  },
  {
    name: "add_to_cart",
    description: "Add, update, or remove (quantity: 0) a dish in the user's cart. Enforces open-restaurant, diet, and allergen guardrails.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        restaurant_id: { type: Type.STRING, description: "Restaurant ID, e.g. R001" },
        dish_id: { type: Type.STRING, description: "Dish ID, e.g. D0001" },
        quantity: { type: Type.INTEGER, description: "Total quantity for this dish (0 removes it)" },
        replace_cart: { type: Type.BOOLEAN, description: "Clear existing cart if switching restaurants" },
      },
      required: ["dish_id", "quantity"],
    },
  },
  {
    name: "view_cart",
    description: "View the user's current cart with itemized prices, delivery fee, tax, total, and budget status.",
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: "preview_order",
    description: "Validate the cart and generate a confirmation_id (valid for 5 minutes) with full order summary, ETA, and high-value warning if > ₹2,000. Must be called before place_order.",
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: "place_order",
    description: "Place the order using a valid confirmation_id from preview_order. Only call after explicit user confirmation. For totals > ₹2,000, pass confirm_high_value: true ONLY after a second explicit confirmation.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        confirmation_id: { type: Type.STRING, description: "confirmation_id from preview_order" },
        confirm_high_value: { type: Type.BOOLEAN, description: "Set true only after user explicitly confirms a > ₹2,000 order" },
      },
      required: ["confirmation_id"],
    },
  },
  {
    name: "track_order",
    description: "Check the live status and status history of an existing order.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        order_id: { type: Type.STRING, description: "Order ID returned by place_order" },
      },
      required: ["order_id"],
    },
  },
  {
    name: "cancel_order",
    description: "Cancel an existing order (rejected if already OUT_FOR_DELIVERY, DELIVERED, or CANCELLED).",
    parameters: {
      type: Type.OBJECT,
      properties: {
        order_id: { type: Type.STRING, description: "Order ID to cancel" },
      },
      required: ["order_id"],
    },
  },
];
