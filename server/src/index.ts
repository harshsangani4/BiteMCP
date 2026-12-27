import { connectDB } from "./config/db.js";
import { env } from "./config/env.js";
import { createApp } from "./app.js";

async function main() {
  await connectDB();
  const app = createApp();

  app.listen(env.PORT, () => {
    console.log(`[Server] Twiggy Genie running on http://localhost:${env.PORT}`);
    console.log(`[Server] Remote MCP endpoint: http://localhost:${env.PORT}/mcp`);
  });
}

main().catch((err) => {
  console.error("[Server] Fatal startup error:", err);
  process.exit(1);
});
