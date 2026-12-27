import { EventEmitter } from "events";
import { Order, OrderStatus } from "../models/Order.js";

const TRANSITIONS: Array<{ status: OrderStatus; delayMs: number }> = [
  { status: "ACCEPTED", delayMs: 5_000 },
  { status: "PREPARING", delayMs: 10_000 },
  { status: "OUT_FOR_DELIVERY", delayMs: 10_000 },
  { status: "DELIVERED", delayMs: 10_000 },
];

class OrderSimulator {
  private emitter = new EventEmitter();
  private timers = new Map<string, NodeJS.Timeout>();

  constructor() {
    this.emitter.setMaxListeners(100);
  }

  public start(orderId: string): void {
    this.stop(orderId);
    this.scheduleNext(orderId, 0);
  }

  public stop(orderId: string): void {
    const existing = this.timers.get(orderId);
    if (existing) {
      clearTimeout(existing);
      this.timers.delete(orderId);
    }
  }

  public emitUpdate(orderId: string, payload: unknown): void {
    this.emitter.emit(`order:${orderId}`, payload);
  }

  public subscribe(orderId: string, listener: (payload: unknown) => void): () => void {
    const channel = `order:${orderId}`;
    this.emitter.on(channel, listener);
    return () => {
      this.emitter.off(channel, listener);
    };
  }

  private scheduleNext(orderId: string, stepIndex: number): void {
    if (stepIndex >= TRANSITIONS.length) {
      this.timers.delete(orderId);
      return;
    }

    const { status, delayMs } = TRANSITIONS[stepIndex];
    const timer = setTimeout(async () => {
      try {
        const order = await Order.findOne({ order_id: orderId });
        if (!order || order.status === "CANCELLED" || order.status === "DELIVERED") {
          this.stop(orderId);
          return;
        }

        order.status = status;
        order.status_history.push({ status, timestamp: new Date() });
        await order.save();

        this.emitUpdate(orderId, {
          order_id: order.order_id,
          status: order.status,
          status_history: order.status_history,
          eta_mins: order.eta_mins,
          total_amount: order.total_amount,
          restaurant_name: order.restaurant_name,
        });

        this.scheduleNext(orderId, stepIndex + 1);
      } catch (err) {
        console.error(`[Simulator] Error advancing order ${orderId}:`, err);
        this.stop(orderId);
      }
    }, delayMs);

    // Don't keep CLI scripts/tests alive solely for order simulation timers
    timer.unref();
    this.timers.set(orderId, timer);
  }
}

export const orderSimulator = new OrderSimulator();
