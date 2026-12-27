export type DietType = "veg" | "jain" | "eggetarian" | "nonveg";

export interface UserProfile {
  id: string;
  email?: string;
  name: string;
  city: string;
  address: string;
  lat: number;
  lng: number;
  diet: DietType;
  allergens: string[];
  budget: number;
  pastOrdersSummary?: string[];
}

export interface CartItem {
  dish_id: string;
  name: string;
  price: number;
  quantity: number;
  prep_minutes: number;
}

export interface CartState {
  restaurant_id: string | null;
  restaurant_name: string | null;
  items: CartItem[];
  subtotal: number;
  delivery_fee: number;
  tax: number;
  total_amount: number;
  user_budget: number;
  exceeds_budget: boolean;
  requires_high_value_confirm: boolean;
}

export type OrderStatus =
  | "PLACED"
  | "ACCEPTED"
  | "PREPARING"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "CANCELLED";

export interface OrderState {
  order_id: string;
  restaurant_id: string;
  restaurant_name: string;
  items: CartItem[];
  subtotal: number;
  delivery_fee: number;
  tax: number;
  total_amount: number;
  eta_mins: number;
  status: OrderStatus;
  status_history: Array<{ status: OrderStatus; timestamp: string }>;
}

export interface ToolTraceItem {
  id: string;
  toolName: string;
  args: Record<string, unknown>;
  result?: Record<string, unknown>;
  isError?: boolean;
  guardrailTriggered?: boolean;
  guardrailCode?: string;
  injectionDetected?: boolean;
  pending?: boolean;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  toolTraces?: ToolTraceItem[];
  streaming?: boolean;
}
