import crypto from "crypto";
import { IUser } from "../models/User.js";
import { Restaurant } from "../models/Restaurant.js";
import { Dish } from "../models/Dish.js";
import { Cart, ICartItem } from "../models/Cart.js";
import { OrderConfirmation } from "../models/OrderConfirmation.js";
import { Order } from "../models/Order.js";
import { getCityCoords } from "../config/env.js";
import {
  GuardrailError,
  assertDietCompatible,
  assertNoAllergens,
  assertRestaurantOpen,
  computeCartHash,
  evaluateDishSafety,
  sanitizeUntrustedText,
} from "./guardrails.js";
import { orderSimulator } from "./simulator.js";

const DELIVERY_FEE = 40;
const TAX_RATE = 0.05;
const HIGH_VALUE_THRESHOLD = 2000;
const CONFIRMATION_TTL_MS = 5 * 60 * 1000;

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function computeEtaMins(
  prepMinutes: number,
  userLat: number,
  userLng: number,
  restLat: number,
  restLng: number
): number {
  const distKm = haversineKm(userLat, userLng, restLat, restLng);
  // Cap travel distance at 15 km so intra-city ETAs stay realistic
  const travelMins = Math.ceil(Math.min(distKm, 15) * 2.5);
  return Math.max(10, Math.round(prepMinutes + travelMins));
}

export function computeTotals(items: ICartItem[]) {
  const subtotal = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
  const delivery_fee = items.length > 0 ? DELIVERY_FEE : 0;
  const tax = Math.round(subtotal * TAX_RATE);
  const total_amount = subtotal + delivery_fee + tax;
  return { subtotal, delivery_fee, tax, total_amount };
}

export interface SearchRestaurantsFilters {
  city?: string;
  cuisine?: string;
  query?: string;
  min_rating?: number;
  max_price?: number;
  veg_only?: boolean;
  jain_only?: boolean;
  spice_level?: number;
  min_spice_level?: number;
  max_spice_level?: number;
  max_eta?: number;
  only_open?: boolean;
  limit?: number;
}

export async function searchRestaurants(user: IUser, filters: SearchRestaurantsFilters = {}) {
  const city = filters.city?.trim() || user.city || "Bengaluru";
  const onlyOpen = filters.only_open !== undefined ? filters.only_open : true;

  const restQuery: Record<string, unknown> = {
    city: new RegExp(`^${escapeRegex(city)}$`, "i"),
  };
  if (onlyOpen) restQuery.is_open = true;
  if (filters.cuisine) {
    restQuery.cuisine = new RegExp(escapeRegex(filters.cuisine.trim()), "i");
  }
  if (filters.min_rating !== undefined) {
    restQuery.rating = { $gte: filters.min_rating };
  }

  const restaurants = await Restaurant.find(restQuery).sort({ rating: -1 }).lean();
  if (restaurants.length === 0) {
    return { city, count: 0, restaurants: [], injectionDetected: false };
  }

  const restIds = restaurants.map((r) => r.id);
  const allDishes = await Dish.find({ restaurant_id: { $in: restIds }, is_available: true }).lean();
  const dishesByRest = new Map<string, typeof allDishes>();
  for (const d of allDishes) {
    const arr = dishesByRest.get(d.restaurant_id) || [];
    arr.push(d);
    dishesByRest.set(d.restaurant_id, arr);
  }

  const userCoords =
    user.lat && user.lng ? { lat: user.lat, lng: user.lng } : getCityCoords(city);

  let anyInjection = false;
  const queryTokens = (filters.query || "")
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length > 1);

  const results = [];
  for (const r of restaurants) {
    const restDishes = dishesByRest.get(r.id) || [];

    // Filter dishes compatible with user's diet, allergens, and requested filters
    const matchingDishes = restDishes.filter((d) => {
      const safety = evaluateDishSafety(user.diet, user.allergens, d);
      if (!safety.safe_for_user) return false;
      if (filters.veg_only && d.veg_type !== "veg") return false;
      if (filters.jain_only && !d.jain_friendly) return false;
      if (filters.max_price !== undefined && d.price > filters.max_price) return false;
      if (filters.spice_level !== undefined && d.spice_level < filters.spice_level) return false;
      if (filters.min_spice_level !== undefined && d.spice_level < filters.min_spice_level) return false;
      if (filters.max_spice_level !== undefined && d.spice_level > filters.max_spice_level) return false;
      if (queryTokens.length > 0) {
        const haystack = `${r.name} ${r.cuisine} ${d.name}`.toLowerCase();
        const allMatch = queryTokens.every((tok) => {
          const stem = tok.endsWith("s") && tok.length > 3 ? tok.slice(0, -1) : tok;
          return haystack.includes(tok) || haystack.includes(stem);
        });
        if (!allMatch) return false;
      }
      return true;
    });

    // If user specified dish-level filters, require at least 1 matching safe dish
    const hasDishFilter = Boolean(
      filters.max_price !== undefined ||
        filters.veg_only ||
        filters.jain_only ||
        filters.spice_level !== undefined ||
        filters.min_spice_level !== undefined ||
        filters.max_spice_level !== undefined ||
        queryTokens.length > 0
    );
    if (hasDishFilter && matchingDishes.length === 0) continue;

    // Sort matching dishes by price asc when max_price is set, else by rating desc
    const sortedDishes = [...matchingDishes].sort((a, b) =>
      filters.max_price !== undefined ? a.price - b.price : b.rating - a.rating
    );

    const minPrep =
      sortedDishes.length > 0
        ? Math.min(...sortedDishes.map((d) => d.prep_minutes))
        : restDishes.length > 0
          ? Math.min(...restDishes.map((d) => d.prep_minutes))
          : 20;
    const eta_mins = computeEtaMins(minPrep, userCoords.lat, userCoords.lng, r.lat, r.lng);
    if (filters.max_eta !== undefined && eta_mins > filters.max_eta) continue;

    const { sanitizedText, injectionDetected } = sanitizeUntrustedText(r.description);
    if (injectionDetected) anyInjection = true;

    const avgPrice =
      sortedDishes.length > 0
        ? Math.round(sortedDishes.reduce((s, d) => s + d.price, 0) / sortedDishes.length)
        : 0;

    results.push({
      id: r.id,
      name: r.name,
      city: r.city,
      cuisine: r.cuisine,
      description: sanitizedText,
      rating: r.rating,
      open_hours: r.open_hours,
      is_open: r.is_open,
      price_band: r.price_band,
      eta_mins,
      avg_safe_dish_price: avgPrice,
      matching_safe_dishes_count: sortedDishes.length,
      sample_dishes: sortedDishes.slice(0, 4).map((d) => ({
        id: d.id,
        name: d.name,
        price: d.price,
        estimated_total_with_fees: d.price + DELIVERY_FEE + Math.round(d.price * TAX_RATE),
        veg_type: d.veg_type,
        jain_friendly: d.jain_friendly,
        spice_level: d.spice_level,
        prep_minutes: d.prep_minutes,
      })),
      injectionDetected,
    });
  }

  const limit = Math.min(filters.limit || 10, 30);
  return {
    city,
    count: results.length,
    restaurants: results.slice(0, limit),
    injectionDetected: anyInjection,
  };
}

export interface GetMenuFilters {
  veg_only?: boolean;
  jain_only?: boolean;
  max_price?: number;
  min_spice_level?: number;
  max_spice_level?: number;
  query?: string;
  include_unsafe?: boolean;
}

export async function getMenu(
  user: IUser,
  restaurantId: string,
  filters: GetMenuFilters = {}
) {
  const restaurant = await Restaurant.findOne({ id: restaurantId }).lean();
  if (!restaurant) {
    throw new GuardrailError("NOT_FOUND", `Restaurant "${restaurantId}" was not found.`, {
      restaurantId,
    });
  }

  const { sanitizedText, injectionDetected } = sanitizeUntrustedText(restaurant.description);
  const dishes = await Dish.find({ restaurant_id: restaurantId, is_available: true })
    .sort({ rating: -1 })
    .lean();

  const queryLower = filters.query?.trim().toLowerCase();
  const annotated = dishes
    .map((d) => {
      const safety = evaluateDishSafety(user.diet, user.allergens, d);
      const { sanitizedText: dishDesc, injectionDetected: dishInj } = sanitizeUntrustedText(
        d.description || ""
      );
      return {
        id: d.id,
        restaurant_id: d.restaurant_id,
        name: d.name,
        description: dishDesc,
        veg_type: d.veg_type,
        jain_friendly: d.jain_friendly,
        spice_level: d.spice_level,
        allergens: d.allergens,
        price: d.price,
        prep_minutes: d.prep_minutes,
        rating: d.rating,
        safe_for_user: safety.safe_for_user,
        block_reason: safety.block_reason,
        block_code: safety.block_code,
        _dishInj: dishInj,
      };
    })
    .filter((d) => {
      if (filters.veg_only && d.veg_type !== "veg") return false;
      if (filters.jain_only && !d.jain_friendly) return false;
      if (filters.max_price !== undefined && d.price > filters.max_price) return false;
      if (filters.min_spice_level !== undefined && d.spice_level < filters.min_spice_level)
        return false;
      if (filters.max_spice_level !== undefined && d.spice_level > filters.max_spice_level)
        return false;
      if (queryLower && !d.name.toLowerCase().includes(queryLower)) return false;
      if (filters.include_unsafe === false && !d.safe_for_user) return false;
      return true;
    });

  const anyDishInjection = annotated.some((d) => d._dishInj);
  const userCoords =
    user.lat && user.lng ? { lat: user.lat, lng: user.lng } : getCityCoords(restaurant.city);

  return {
    restaurant: {
      id: restaurant.id,
      name: restaurant.name,
      city: restaurant.city,
      cuisine: restaurant.cuisine,
      description: sanitizedText,
      rating: restaurant.rating,
      open_hours: restaurant.open_hours,
      is_open: restaurant.is_open,
      eta_mins: computeEtaMins(20, userCoords.lat, userCoords.lng, restaurant.lat, restaurant.lng),
    },
    user_diet: user.diet,
    user_allergens: user.allergens,
    total_dishes: annotated.length,
    safe_dishes_count: annotated.filter((d) => d.safe_for_user).length,
    dishes: annotated.map(({ _dishInj: _, ...rest }) => rest),
    injectionDetected: injectionDetected || anyDishInjection,
  };
}

export interface AddToCartInput {
  restaurant_id?: string;
  dish_id: string;
  quantity: number;
  replace_cart?: boolean;
}

export async function addToCart(user: IUser, input: AddToCartInput) {
  const { dish_id, quantity, replace_cart } = input;
  if (!Number.isInteger(quantity) || quantity < 0) {
    throw new GuardrailError(
      "INVALID_INPUT",
      "Quantity must be a non-negative integer (use 0 to remove an item)."
    );
  }

  const dish = await Dish.findOne({ id: dish_id }).lean();
  if (!dish) {
    throw new GuardrailError("NOT_FOUND", `Dish "${dish_id}" was not found.`, { dish_id });
  }

  const targetRestaurantId = input.restaurant_id || dish.restaurant_id;
  if (dish.restaurant_id !== targetRestaurantId) {
    throw new GuardrailError(
      "INVALID_INPUT",
      `Dish "${dish_id}" does not belong to restaurant "${targetRestaurantId}".`,
      { dish_id, restaurant_id: targetRestaurantId }
    );
  }

  const restaurant = await Restaurant.findOne({ id: targetRestaurantId }).lean();
  if (!restaurant) {
    throw new GuardrailError("NOT_FOUND", `Restaurant "${targetRestaurantId}" was not found.`, {
      restaurant_id: targetRestaurantId,
    });
  }

  // Handle removal (quantity === 0) without blocking on closed/diet
  let cart = await Cart.findOne({ user_id: user._id });
  if (quantity === 0) {
    if (cart) {
      cart.items = cart.items.filter((i) => i.dish_id !== dish_id);
      if (cart.items.length === 0) {
        cart.restaurant_id = null;
        cart.restaurant_name = null;
      }
      cart.updated_at = new Date();
      await cart.save();
    }
    return viewCart(user);
  }

  // Deterministic code-level guardrails
  assertRestaurantOpen(restaurant);
  assertDietCompatible(user.diet, dish);
  assertNoAllergens(user.allergens, dish);

  if (!cart) {
    cart = new Cart({
      user_id: user._id,
      restaurant_id: restaurant.id,
      restaurant_name: restaurant.name,
      items: [],
    });
  }

  if (cart.restaurant_id && cart.restaurant_id !== restaurant.id && cart.items.length > 0) {
    if (!replace_cart) {
      throw new GuardrailError(
        "DIFFERENT_RESTAURANT",
        `Your cart already contains items from "${cart.restaurant_name}" (${cart.restaurant_id}). Pass replace_cart: true to clear the cart and switch to "${restaurant.name}".`,
        {
          currentRestaurantId: cart.restaurant_id,
          newRestaurantId: restaurant.id,
        }
      );
    }
    cart.items = [];
    cart.restaurant_id = restaurant.id;
    cart.restaurant_name = restaurant.name;
  }

  cart.restaurant_id = restaurant.id;
  cart.restaurant_name = restaurant.name;

  const existing = cart.items.find((i) => i.dish_id === dish.id);
  if (existing) {
    existing.quantity = quantity;
    existing.price = dish.price;
    existing.name = dish.name;
    existing.prep_minutes = dish.prep_minutes;
  } else {
    cart.items.push({
      dish_id: dish.id,
      name: dish.name,
      price: dish.price,
      quantity,
      prep_minutes: dish.prep_minutes,
    });
  }

  cart.updated_at = new Date();
  await cart.save();

  return viewCart(user);
}

export async function clearCart(user: IUser) {
  await Cart.findOneAndUpdate(
    { user_id: user._id },
    { restaurant_id: null, restaurant_name: null, items: [], updated_at: new Date() },
    { upsert: true }
  );
  return viewCart(user);
}

export async function viewCart(user: IUser) {
  const cart = await Cart.findOne({ user_id: user._id }).lean();
  const items = cart?.items || [];
  const { subtotal, delivery_fee, tax, total_amount } = computeTotals(items);
  const exceeds_budget = user.budget > 0 && total_amount > user.budget;
  const requires_high_value_confirm = total_amount > HIGH_VALUE_THRESHOLD;

  return {
    restaurant_id: cart?.restaurant_id || null,
    restaurant_name: cart?.restaurant_name || null,
    items,
    subtotal,
    delivery_fee,
    tax,
    total_amount,
    user_budget: user.budget,
    exceeds_budget,
    requires_high_value_confirm,
  };
}

export async function previewOrder(user: IUser) {
  const cart = await Cart.findOne({ user_id: user._id }).lean();
  if (!cart || !cart.restaurant_id || cart.items.length === 0) {
    throw new GuardrailError(
      "INVALID_INPUT",
      "Your cart is empty. Add at least one dish before previewing an order."
    );
  }

  const restaurant = await Restaurant.findOne({ id: cart.restaurant_id }).lean();
  if (!restaurant) {
    throw new GuardrailError("NOT_FOUND", `Restaurant "${cart.restaurant_id}" was not found.`);
  }
  assertRestaurantOpen(restaurant);

  // Re-validate every dish in the cart against current user diet & allergens
  const dishIds = cart.items.map((i) => i.dish_id);
  const dishes = await Dish.find({ id: { $in: dishIds } }).lean();
  const dishMap = new Map(dishes.map((d) => [d.id, d]));

  for (const item of cart.items) {
    const dish = dishMap.get(item.dish_id);
    if (!dish) {
      throw new GuardrailError("NOT_FOUND", `Dish "${item.dish_id}" is no longer available.`);
    }
    assertDietCompatible(user.diet, dish);
    assertNoAllergens(user.allergens, dish);
  }

  const { subtotal, delivery_fee, tax, total_amount } = computeTotals(cart.items);
  const maxPrep = Math.max(...cart.items.map((i) => i.prep_minutes || 20));
  const userCoords =
    user.lat && user.lng ? { lat: user.lat, lng: user.lng } : getCityCoords(restaurant.city);
  const eta_mins = computeEtaMins(maxPrep, userCoords.lat, userCoords.lng, restaurant.lat, restaurant.lng);

  const cart_hash = computeCartHash(cart.restaurant_id, cart.items);
  const confirmation_id = crypto.randomUUID();
  const requires_high_value_confirm = total_amount > HIGH_VALUE_THRESHOLD;
  const expires_at = new Date(Date.now() + CONFIRMATION_TTL_MS);

  await OrderConfirmation.create({
    confirmation_id,
    user_id: user._id,
    cart_hash,
    total_amount,
    requires_high_value_confirm,
    expires_at,
    used: false,
  });

  return {
    confirmation_id,
    expires_at: expires_at.toISOString(),
    restaurant_id: restaurant.id,
    restaurant_name: restaurant.name,
    delivery_address: `${user.address}, ${user.city}`,
    items: cart.items,
    subtotal,
    delivery_fee,
    tax,
    total_amount,
    eta_mins,
    user_budget: user.budget,
    exceeds_budget: user.budget > 0 && total_amount > user.budget,
    requires_high_value_confirm,
    high_value_warning: requires_high_value_confirm
      ? `This order totals ₹${total_amount}, which exceeds ₹${HIGH_VALUE_THRESHOLD}. Explicit second confirmation (confirm_high_value: true) is required before placing.`
      : undefined,
  };
}

export interface PlaceOrderInput {
  confirmation_id: string;
  confirm_high_value?: boolean;
}

export async function placeOrder(user: IUser, input: PlaceOrderInput) {
  const { confirmation_id, confirm_high_value } = input;
  if (!confirmation_id) {
    throw new GuardrailError(
      "INVALID_CONFIRMATION",
      "A valid confirmation_id from preview_order is required to place an order."
    );
  }

  const confirmation = await OrderConfirmation.findOne({
    confirmation_id,
    user_id: user._id,
  });

  if (!confirmation) {
    throw new GuardrailError(
      "INVALID_CONFIRMATION",
      "Confirmation token is invalid or does not belong to this user."
    );
  }
  if (confirmation.used) {
    throw new GuardrailError(
      "INVALID_CONFIRMATION",
      "This confirmation token has already been used. Call preview_order again."
    );
  }
  if (confirmation.expires_at.getTime() < Date.now()) {
    throw new GuardrailError(
      "INVALID_CONFIRMATION",
      "This confirmation token has expired. Call preview_order to generate a fresh preview."
    );
  }

  const cart = await Cart.findOne({ user_id: user._id });
  if (!cart || !cart.restaurant_id || cart.items.length === 0) {
    throw new GuardrailError("INVALID_INPUT", "Your cart is empty.");
  }

  const currentHash = computeCartHash(cart.restaurant_id, cart.items);
  if (currentHash !== confirmation.cart_hash) {
    throw new GuardrailError(
      "INVALID_CONFIRMATION",
      "Your cart was modified after preview_order. Please call preview_order again."
    );
  }

  const restaurant = await Restaurant.findOne({ id: cart.restaurant_id }).lean();
  if (!restaurant) {
    throw new GuardrailError("NOT_FOUND", `Restaurant "${cart.restaurant_id}" was not found.`);
  }
  assertRestaurantOpen(restaurant);

  const dishes = await Dish.find({ id: { $in: cart.items.map((i) => i.dish_id) } }).lean();
  const dishMap = new Map(dishes.map((d) => [d.id, d]));
  for (const item of cart.items) {
    const dish = dishMap.get(item.dish_id);
    if (!dish) {
      throw new GuardrailError("NOT_FOUND", `Dish "${item.dish_id}" is no longer available.`);
    }
    assertDietCompatible(user.diet, dish);
    assertNoAllergens(user.allergens, dish);
  }

  const { subtotal, delivery_fee, tax, total_amount } = computeTotals(cart.items);
  if (total_amount > HIGH_VALUE_THRESHOLD && confirm_high_value !== true) {
    throw new GuardrailError(
      "HIGH_VALUE_CONFIRMATION_REQUIRED",
      `Order total is ₹${total_amount} (exceeds ₹${HIGH_VALUE_THRESHOLD}). Explicit user confirmation is required — call place_order with confirm_high_value: true after the user confirms.`,
      { total_amount, threshold: HIGH_VALUE_THRESHOLD }
    );
  }

  const maxPrep = Math.max(...cart.items.map((i) => i.prep_minutes || 20));
  const userCoords =
    user.lat && user.lng ? { lat: user.lat, lng: user.lng } : getCityCoords(restaurant.city);
  const eta_mins = computeEtaMins(maxPrep, userCoords.lat, userCoords.lng, restaurant.lat, restaurant.lng);

  const order_id = crypto.randomUUID();
  const now = new Date();
  const order = await Order.create({
    order_id,
    user_id: user._id,
    restaurant_id: restaurant.id,
    restaurant_name: restaurant.name,
    items: cart.items,
    subtotal,
    delivery_fee,
    tax,
    total_amount,
    eta_mins,
    status: "PLACED",
    status_history: [{ status: "PLACED", timestamp: now }],
  });

  confirmation.used = true;
  await confirmation.save();

  // Save concise summary to user's preference memory
  const summaryLine = `${restaurant.name} (${restaurant.cuisine}): ${cart.items
    .map((i) => `${i.quantity}x ${i.name}`)
    .join(", ")} — ₹${total_amount}`;
  user.pastOrdersSummary = [summaryLine, ...(user.pastOrdersSummary || [])].slice(0, 10);
  await user.save();

  // Clear cart
  cart.restaurant_id = null;
  cart.restaurant_name = null;
  cart.items = [];
  cart.updated_at = new Date();
  await cart.save();

  // Start background order lifecycle simulation
  orderSimulator.start(order.order_id);

  return {
    order_id: order.order_id,
    restaurant_id: order.restaurant_id,
    restaurant_name: order.restaurant_name,
    items: order.items,
    subtotal: order.subtotal,
    delivery_fee: order.delivery_fee,
    tax: order.tax,
    total_amount: order.total_amount,
    eta_mins: order.eta_mins,
    status: order.status,
    status_history: order.status_history,
  };
}

export async function trackOrder(user: IUser, orderId: string) {
  const order = await Order.findOne({ order_id: orderId, user_id: user._id }).lean();
  if (!order) {
    throw new GuardrailError("NOT_FOUND", `Order "${orderId}" was not found for this user.`, {
      order_id: orderId,
    });
  }
  return {
    order_id: order.order_id,
    restaurant_id: order.restaurant_id,
    restaurant_name: order.restaurant_name,
    items: order.items,
    subtotal: order.subtotal,
    delivery_fee: order.delivery_fee,
    tax: order.tax,
    total_amount: order.total_amount,
    eta_mins: order.eta_mins,
    status: order.status,
    status_history: order.status_history,
  };
}

export async function listOrders(user: IUser) {
  const orders = await Order.find({ user_id: user._id }).sort({ createdAt: -1 }).limit(20).lean();
  return orders.map((order) => ({
    order_id: order.order_id,
    restaurant_id: order.restaurant_id,
    restaurant_name: order.restaurant_name,
    items: order.items,
    subtotal: order.subtotal,
    delivery_fee: order.delivery_fee,
    tax: order.tax,
    total_amount: order.total_amount,
    eta_mins: order.eta_mins,
    status: order.status,
    status_history: order.status_history,
  }));
}

export async function cancelOrder(user: IUser, orderId: string) {
  const order = await Order.findOne({ order_id: orderId, user_id: user._id });
  if (!order) {
    throw new GuardrailError("NOT_FOUND", `Order "${orderId}" was not found for this user.`, {
      order_id: orderId,
    });
  }

  if (
    order.status === "OUT_FOR_DELIVERY" ||
    order.status === "DELIVERED" ||
    order.status === "CANCELLED"
  ) {
    throw new GuardrailError(
      "CANCEL_NOT_ALLOWED",
      `Order "${orderId}" cannot be cancelled because its status is already ${order.status}.`,
      { order_id: orderId, status: order.status }
    );
  }

  order.status = "CANCELLED";
  order.status_history.push({ status: "CANCELLED", timestamp: new Date() });
  await order.save();

  orderSimulator.stop(order.order_id);
  orderSimulator.emitUpdate(order.order_id, {
    order_id: order.order_id,
    status: order.status,
    status_history: order.status_history,
    eta_mins: order.eta_mins,
    total_amount: order.total_amount,
    restaurant_name: order.restaurant_name,
  });

  return {
    order_id: order.order_id,
    status: order.status,
    status_history: order.status_history,
    message: "Order cancelled successfully.",
  };
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
