import { Router, Response } from "express";
import { z } from "zod";
import { AuthenticatedRequest, requireAuth } from "../middleware/auth.js";
import { runGenieTurn } from "../services/genie.js";

export const chatRouter = Router();

const ChatRequestSchema = z.object({
  message: z.string().min(1).max(2000),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string(),
      })
    )
    .default([]),
});

chatRouter.post("/api/chat", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const parsed = ChatRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid chat request", details: parsed.error.flatten() });
    return;
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  const send = (event: string, data: unknown) => {
    if (!res.writableEnded) {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    }
  };

  try {
    const result = await runGenieTurn(
      req.user!,
      parsed.data.history,
      parsed.data.message,
      {
        onToken: (text) => send("token", { text }),
        onToolCall: (toolName, args) => send("tool_call", { toolName, args }),
        onToolResult: (toolName, toolResult) =>
          send("tool_result", {
            toolName,
            result: toolResult.data,
            isError: toolResult.isError,
            guardrailTriggered: toolResult.guardrailTriggered,
            guardrailCode: toolResult.guardrailCode,
            injectionDetected: toolResult.injectionDetected,
          }),
        onCartUpdate: (cart) => send("cart_update", cart),
        onOrderUpdate: (order) => send("order_update", order),
      }
    );

    send("done", {
      reply: result.reply,
      latencyMs: result.latencyMs,
      inputTokens: result.inputTokens,
      outputTokens: result.outputTokens,
    });
  } catch (err) {
    console.error("[Chat] SSE error:", err);
    send("error", {
      message: err instanceof Error ? err.message : "Failed to process chat message",
    });
  } finally {
    if (!res.writableEnded) {
      res.end();
    }
  }
});
