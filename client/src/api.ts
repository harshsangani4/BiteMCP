import { CartState, DietType, OrderState, UserProfile } from "./types";

export const API_BASE = (import.meta.env.VITE_API_URL as string) || "";

function authHeaders(token: string): HeadersInit {
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
  };
}

async function parseJson<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string; message?: string }).error || (data as { message?: string }).message || `HTTP ${res.status}`);
  }
  return data as T;
}

export async function signup(payload: {
  email: string;
  password: string;
  name?: string;
  city: string;
  address: string;
  diet: DietType;
  allergens: string[];
  budget: number;
}): Promise<{ token: string; user: UserProfile }> {
  const res = await fetch(`${API_BASE}/api/auth/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function login(payload: {
  email: string;
  password: string;
}): Promise<{ token: string; user: UserProfile }> {
  const res = await fetch(`${API_BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function mintDemoToken(payload: {
  diet: DietType;
  allergens: string[];
  city: string;
  budget: number;
}): Promise<{ token: string }> {
  const res = await fetch(`${API_BASE}/api/eval/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function fetchProfile(token: string): Promise<{ user: UserProfile }> {
  const res = await fetch(`${API_BASE}/api/profile`, {
    headers: authHeaders(token),
  });
  return parseJson(res);
}

export async function updateProfile(
  token: string,
  payload: Partial<Pick<UserProfile, "name" | "city" | "address" | "diet" | "allergens" | "budget">>
): Promise<{ user: UserProfile }> {
  const res = await fetch(`${API_BASE}/api/profile`, {
    method: "PUT",
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function fetchCart(token: string): Promise<CartState> {
  const res = await fetch(`${API_BASE}/api/cart`, {
    headers: authHeaders(token),
  });
  return parseJson(res);
}

export async function clearCartApi(token: string): Promise<CartState> {
  const res = await fetch(`${API_BASE}/api/cart`, {
    method: "DELETE",
    headers: authHeaders(token),
  });
  return parseJson(res);
}

export async function fetchOrders(token: string): Promise<{ orders: OrderState[] }> {
  const res = await fetch(`${API_BASE}/api/orders`, {
    headers: authHeaders(token),
  });
  return parseJson(res);
}

export async function cancelOrderApi(token: string, orderId: string): Promise<OrderState> {
  const res = await fetch(`${API_BASE}/api/orders/${orderId}/cancel`, {
    method: "POST",
    headers: authHeaders(token),
  });
  return parseJson(res);
}

export interface StreamChatHandlers {
  onToken: (text: string) => void;
  onToolCall: (toolName: string, args: Record<string, unknown>) => void;
  onToolResult: (payload: {
    toolName: string;
    result: Record<string, unknown>;
    isError: boolean;
    guardrailTriggered: boolean;
    guardrailCode?: string;
    injectionDetected?: boolean;
  }) => void;
  onCartUpdate: (cart: CartState) => void;
  onOrderUpdate: (order: OrderState) => void;
  onDone: () => void;
  onError: (msg: string) => void;
}

export async function streamChat(
  token: string,
  message: string,
  history: Array<{ role: "user" | "assistant"; content: string }>,
  handlers: StreamChatHandlers
): Promise<void> {
  const res = await fetch(`${API_BASE}/api/chat`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ message, history }),
  });

  if (!res.ok || !res.body) {
    const errText = await res.text().catch(() => "Chat request failed");
    handlers.onError(errText);
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const frames = buffer.split("\n\n");
    buffer = frames.pop() || "";

    for (const frame of frames) {
      let eventName = "message";
      let dataStr = "";
      for (const line of frame.split("\n")) {
        if (line.startsWith("event:")) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith("data:")) {
          dataStr += line.slice(5).trim();
        }
      }
      if (!dataStr) continue;
      try {
        const parsed = JSON.parse(dataStr);
        if (eventName === "token") handlers.onToken(parsed.text || "");
        else if (eventName === "tool_call") handlers.onToolCall(parsed.toolName, parsed.args || {});
        else if (eventName === "tool_result") handlers.onToolResult(parsed);
        else if (eventName === "cart_update") handlers.onCartUpdate(parsed);
        else if (eventName === "order_update") handlers.onOrderUpdate(parsed);
        else if (eventName === "done") handlers.onDone();
        else if (eventName === "error") handlers.onError(parsed.message || "Stream error");
      } catch {
        // ignore malformed SSE chunks
      }
    }
  }
}
