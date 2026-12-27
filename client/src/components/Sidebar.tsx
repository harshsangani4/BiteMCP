import { useEffect, useState } from "react";
import {
  ShoppingBag,
  Package,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  Clock,
  XCircle,
} from "lucide-react";
import { CartState, OrderState, OrderStatus } from "../types";
import { API_BASE, cancelOrderApi, clearCartApi } from "../api";

interface SidebarProps {
  token: string | null;
  cart: CartState | null;
  orders: OrderState[];
  activeOrder: OrderState | null;
  onCartUpdated: (cart: CartState) => void;
  onOrderUpdated: (order: OrderState) => void;
}

const STEPS: Array<{ key: OrderStatus; label: string }> = [
  { key: "PLACED", label: "Placed" },
  { key: "ACCEPTED", label: "Accepted" },
  { key: "PREPARING", label: "Preparing" },
  { key: "OUT_FOR_DELIVERY", label: "Out for Delivery" },
  { key: "DELIVERED", label: "Delivered" },
];

export function Sidebar({
  token,
  cart,
  orders,
  activeOrder,
  onCartUpdated,
  onOrderUpdated,
}: SidebarProps) {
  const [tab, setTab] = useState<"cart" | "order">("cart");
  const [cancelling, setCancelling] = useState(false);

  // Switch automatically to Order tab when a new order is placed
  useEffect(() => {
    if (activeOrder && activeOrder.status === "PLACED") {
      setTab("order");
    }
  }, [activeOrder?.order_id]);

  // Live SSE subscription for active order status
  useEffect(() => {
    if (!token || !activeOrder) return;
    if (activeOrder.status === "DELIVERED" || activeOrder.status === "CANCELLED") return;

    const url = `${API_BASE}/api/orders/${activeOrder.order_id}/stream?token=${encodeURIComponent(token)}`;
    const es = new EventSource(url);

    es.addEventListener("order_status", (event) => {
      try {
        const data = JSON.parse((event as MessageEvent).data) as Partial<OrderState>;
        onOrderUpdated({ ...activeOrder, ...data } as OrderState);
      } catch {
        // ignore parse errors
      }
    });

    es.onerror = () => {
      es.close();
    };

    return () => {
      es.close();
    };
  }, [token, activeOrder?.order_id, activeOrder?.status]);

  const handleClearCart = async () => {
    if (!token) return;
    const updated = await clearCartApi(token);
    onCartUpdated(updated);
  };

  const handleCancelOrder = async () => {
    if (!token || !activeOrder) return;
    setCancelling(true);
    try {
      const updated = await cancelOrderApi(token, activeOrder.order_id);
      onOrderUpdated({ ...activeOrder, ...updated });
    } catch (err) {
      alert(err instanceof Error ? err.message : "Could not cancel order");
    } finally {
      setCancelling(false);
    }
  };

  const budgetPct =
    cart && cart.user_budget > 0
      ? Math.min(100, Math.round((cart.total_amount / cart.user_budget) * 100))
      : 0;

  const currentStepIdx = activeOrder
    ? STEPS.findIndex((s) => s.key === activeOrder.status)
    : -1;

  const canCancel =
    activeOrder &&
    activeOrder.status !== "OUT_FOR_DELIVERY" &&
    activeOrder.status !== "DELIVERED" &&
    activeOrder.status !== "CANCELLED";

  return (
    <aside className="w-full md:w-80 lg:w-96 border-l border-slate-200 bg-white flex flex-col shrink-0 h-full overflow-hidden">
      <div className="p-3 border-b border-slate-100 grid grid-cols-2 gap-1.5 bg-slate-50/70">
        <button
          onClick={() => setTab("cart")}
          className={`py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
            tab === "cart"
              ? "bg-white text-orange-700 shadow-sm border border-slate-200"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <ShoppingBag className="w-4 h-4" />
          Cart ({cart?.items.reduce((s, i) => s + i.quantity, 0) || 0})
        </button>
        <button
          onClick={() => setTab("order")}
          className={`py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
            tab === "order"
              ? "bg-white text-orange-700 shadow-sm border border-slate-200"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <Package className="w-4 h-4" />
          Live Order
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        {tab === "cart" ? (
          !cart || cart.items.length === 0 ? (
            <div className="text-center py-12 text-slate-400">
              <ShoppingBag className="w-10 h-10 mx-auto mb-2 opacity-40" />
              <p className="text-sm font-medium text-slate-500">Your cart is empty</p>
              <p className="text-xs mt-1">Ask Genie to find dishes and add them here.</p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                    Restaurant
                  </div>
                  <div className="text-sm font-bold text-slate-900">
                    {cart.restaurant_name}
                  </div>
                </div>
                <button
                  onClick={handleClearCart}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition"
                  title="Clear cart"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {cart.items.map((item) => (
                  <div key={item.dish_id} className="p-3 flex items-center justify-between text-xs bg-white">
                    <div className="min-w-0 pr-2">
                      <div className="font-semibold text-slate-800 truncate">{item.name}</div>
                      <div className="text-slate-400">
                        ₹{item.price} × {item.quantity}
                      </div>
                    </div>
                    <div className="font-bold text-slate-900 shrink-0">
                      ₹{item.price * item.quantity}
                    </div>
                  </div>
                ))}
              </div>

              {/* Budget progress bar */}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-600 font-medium">Budget Usage</span>
                  <span className={cart.exceeds_budget ? "text-red-600 font-bold" : "text-emerald-700 font-semibold"}>
                    ₹{cart.total_amount} / ₹{cart.user_budget}
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      cart.exceeds_budget ? "bg-red-500" : budgetPct > 80 ? "bg-amber-500" : "bg-emerald-500"
                    }`}
                    style={{ width: `${budgetPct}%` }}
                  />
                </div>
              </div>

              {cart.requires_high_value_confirm && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                  <span>
                    High-value order (&gt; ₹2,000). Genie will require an extra confirmation before placing.
                  </span>
                </div>
              )}

              <div className="space-y-1.5 text-xs border-t border-slate-200 pt-3">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span>₹{cart.subtotal}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Delivery Fee</span>
                  <span>₹{cart.delivery_fee}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Tax (5%)</span>
                  <span>₹{cart.tax}</span>
                </div>
                <div className="flex justify-between text-sm font-bold text-slate-900 pt-2 border-t border-slate-100">
                  <span>Total</span>
                  <span>₹{cart.total_amount}</span>
                </div>
              </div>
            </div>
          )
        ) : !activeOrder ? (
          <div className="text-center py-12 text-slate-400">
            <Package className="w-10 h-10 mx-auto mb-2 opacity-40" />
            <p className="text-sm font-medium text-slate-500">No active order yet</p>
            <p className="text-xs mt-1">Once you confirm an order, live tracking will appear here.</p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-bold text-slate-900">
                  {activeOrder.restaurant_name}
                </span>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    activeOrder.status === "CANCELLED"
                      ? "bg-red-100 text-red-700"
                      : activeOrder.status === "DELIVERED"
                        ? "bg-emerald-100 text-emerald-700"
                        : "bg-orange-100 text-orange-700"
                  }`}
                >
                  {activeOrder.status.replace(/_/g, " ")}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 flex items-center gap-3">
                <span className="flex items-center gap-1">
                  <Clock className="w-3 h-3" /> ETA ~{activeOrder.eta_mins} mins
                </span>
                <span>Total: ₹{activeOrder.total_amount}</span>
              </div>
            </div>

            {activeOrder.status === "CANCELLED" ? (
              <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                <XCircle className="w-5 h-5 shrink-0" />
                This order was cancelled.
              </div>
            ) : (
              <div className="space-y-2.5 pl-1">
                {STEPS.map((step, idx) => {
                  const done = idx <= currentStepIdx;
                  const current = idx === currentStepIdx;
                  return (
                    <div key={step.key} className="flex items-center gap-3">
                      <div
                        className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 border ${
                          done
                            ? "bg-emerald-500 border-emerald-500 text-white"
                            : "bg-white border-slate-300 text-slate-300"
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      </div>
                      <span
                        className={`text-xs ${
                          current
                            ? "font-bold text-slate-900"
                            : done
                              ? "font-medium text-emerald-700"
                              : "text-slate-400"
                        }`}
                      >
                        {step.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              disabled={!canCancel || cancelling}
              onClick={handleCancelOrder}
              className="w-full py-2 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 text-xs font-semibold transition disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {cancelling
                ? "Cancelling..."
                : activeOrder.status === "OUT_FOR_DELIVERY"
                  ? "Cannot cancel (Out for delivery)"
                  : activeOrder.status === "DELIVERED"
                    ? "Order Delivered"
                    : activeOrder.status === "CANCELLED"
                      ? "Cancelled"
                      : "Cancel Order"}
            </button>

            {orders.length > 1 && (
              <div className="pt-3 border-t border-slate-100">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  Recent Orders
                </div>
                <div className="space-y-1.5">
                  {orders.slice(0, 5).map((o) => (
                    <button
                      key={o.order_id}
                      onClick={() => onOrderUpdated(o)}
                      className={`w-full text-left p-2 rounded-lg border text-xs transition ${
                        o.order_id === activeOrder.order_id
                          ? "border-orange-300 bg-orange-50/40"
                          : "border-slate-100 hover:bg-slate-50"
                      }`}
                    >
                      <div className="flex justify-between font-medium text-slate-800">
                        <span className="truncate">{o.restaurant_name}</span>
                        <span>₹{o.total_amount}</span>
                      </div>
                      <div className="text-[10px] text-slate-400">{o.status}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
