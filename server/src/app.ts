import express from "express";
import cors from "cors";
import { env } from "./config/env.js";
import { authRouter } from "./routes/auth.js";
import { commerceRouter } from "./routes/commerce.js";
import { chatRouter } from "./routes/chat.js";
import { mcpRouter } from "./mcp/server.js";

export function createApp() {
  const app = express();

  app.use(
    cors({
      origin: (origin, callback) => {
        // Allow configured client, localhost dev ports, and non-browser MCP/eval clients
        if (
          !origin ||
          origin === env.CLIENT_URL ||
          origin.startsWith("http://localhost:") ||
          origin.startsWith("http://127.0.0.1:")
        ) {
          callback(null, true);
          return;
        }
        callback(null, true);
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: "2mb" }));

  app.get("/health", (_req, res) => {
    res.json({
      status: "ok",
      service: "twiggy-genie-server",
      mcp_endpoint: "/mcp",
      timestamp: new Date().toISOString(),
    });
  });

  app.use(authRouter);
  app.use(commerceRouter);
  app.use(chatRouter);
  app.use(mcpRouter);

  return app;
}
