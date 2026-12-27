import { Router, Response } from "express";
import { AuthenticatedRequest, requireAuth } from "../middleware/auth.js";
import {
  addToCart,
  cancelOrder,
  clearCart,
  listOrders,
  trackOrder,
  viewCart,
} from "../services/commerce.js";
import { GuardrailError } from "../services/guardrails.js";
import { orderSimulator } from "../services/simulator.js";

export const commerceRouter = Router();

commerceRouter.get("/api/cart", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const cart = await viewCart(req.user!);
    res.json(cart);
  } catch (err) {
    handleRouteError(res, err);
  }
});

commerceRouter.post("/api/cart/items", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const cart = await addToCart(req.user!, req.body);
    res.json(cart);
  } catch (err) {
    handleRouteError(res, err);
  }
});

commerceRouter.delete("/api/cart", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const cart = await clearCart(req.user!);
    res.json(cart);
  } catch (err) {
    handleRouteError(res, err);
  }
});

commerceRouter.get("/api/orders", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const orders = await listOrders(req.user!);
    res.json({ orders });
  } catch (err) {
    handleRouteError(res, err);
  }
});

commerceRouter.get("/api/orders/:id", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const order = await trackOrder(req.user!, String(req.params.id));
    res.json(order);
  } catch (err) {
    handleRouteError(res, err);
  }
});

commerceRouter.post("/api/orders/:id/cancel", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const result = await cancelOrder(req.user!, String(req.params.id));
    res.json(result);
  } catch (err) {
    handleRouteError(res, err);
  }
});

commerceRouter.get("/api/orders/:id/stream", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const orderId = String(req.params.id);
  try {
    const order = await trackOrder(req.user!, orderId);

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    const sendEvent = (event: string, data: unknown) => {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    // Immediately push current state
    sendEvent("order_status", order);

    if (order.status === "DELIVERED" || order.status === "CANCELLED") {
      res.end();
      return;
    }

    const unsubscribe = orderSimulator.subscribe(orderId, (payload: unknown) => {
      sendEvent("order_status", payload);
      const status = (payload as { status?: string })?.status;
      if (status === "DELIVERED" || status === "CANCELLED") {
        cleanup();
        res.end();
      }
    });

    const heartbeat = setInterval(() => {
      res.write(": ping\n\n");
    }, 15_000);

    const cleanup = () => {
      clearInterval(heartbeat);
      unsubscribe();
    };

    req.on("close", cleanup);
  } catch (err) {
    handleRouteError(res, err);
  }
});

function handleRouteError(res: Response, err: unknown) {
  if (err instanceof GuardrailError) {
    const status = err.code === "NOT_FOUND" ? 404 : 400;
    res.status(status).json(err.toPayload());
    return;
  }
  console.error("[CommerceRoute] unexpected error:", err);
  res.status(500).json({ error: "Internal server error" });
}
