import { Router, Response } from "express";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { AuthenticatedRequest, requireAuth } from "../middleware/auth.js";
import { IUser } from "../models/User.js";
import { executeTool, TOOL_SCHEMAS, ToolName } from "./tools.js";

export const mcpRouter = Router();

function createMcpServerForUser(user: IUser): McpServer {
  const server = new McpServer({
    name: "twiggy-genie-mcp",
    version: "1.0.0",
  });

  const registerTool = (
    name: ToolName,
    description: string
  ) => {
    const zodShape = TOOL_SCHEMAS[name].shape;
    server.tool(name, description, zodShape, async (args: unknown) => {
      const result = await executeTool(user, name, args);
      return {
        isError: result.isError,
        content: [
          {
            type: "text" as const,
            text: JSON.stringify(result.data, null, 2),
          },
        ],
      };
    });
  };

  registerTool(
    "search_restaurants",
    "Search restaurants by city, cuisine, keyword, rating, price, diet, spice level, ETA, and open status."
  );
  registerTool(
    "get_menu",
    "Get a restaurant's menu with dishes annotated for safety against the user's diet and allergens."
  );
  registerTool(
    "add_to_cart",
    "Add, update, or remove (quantity: 0) a dish in the cart. Enforces open-restaurant, diet, and allergen guardrails."
  );
  registerTool(
    "view_cart",
    "View the current cart, itemized totals, tax, delivery fee, and budget status."
  );
  registerTool(
    "preview_order",
    "Validate the cart and create a server-side confirmation_id bound to user_id and cart_hash (5 min TTL)."
  );
  registerTool(
    "place_order",
    "Place an order using a valid confirmation_id from preview_order (requires confirm_high_value: true if total > ₹2,000)."
  );
  registerTool("track_order", "Track the live status and status history of an order.");
  registerTool(
    "cancel_order",
    "Cancel an order if it has not yet reached OUT_FOR_DELIVERY or DELIVERED."
  );

  return server;
}

/**
 * Streamable HTTP MCP endpoint at /mcp.
 * Authenticated via Bearer JWT (works identically with user JWTs and POST /api/eval/token JWTs).
 */
mcpRouter.post("/mcp", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const server = createMcpServerForUser(req.user!);
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
  });

  res.on("close", () => {
    transport.close().catch(() => {});
    server.close().catch(() => {});
  });

  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    console.error("[MCP] Error handling POST /mcp:", err);
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: "2.0",
        error: { code: -32603, message: "Internal MCP server error" },
        id: null,
      });
    }
  }
});

// Stateless Streamable HTTP: return 405 for GET/DELETE per MCP spec when SSE notifications are not needed
mcpRouter.get("/mcp", requireAuth, (_req: AuthenticatedRequest, res: Response) => {
  res.status(405).json({
    jsonrpc: "2.0",
    error: { code: -32000, message: "Method not allowed in stateless Streamable HTTP mode" },
    id: null,
  });
});

mcpRouter.delete("/mcp", requireAuth, (_req: AuthenticatedRequest, res: Response) => {
  res.status(405).json({
    jsonrpc: "2.0",
    error: { code: -32000, message: "Method not allowed in stateless Streamable HTTP mode" },
    id: null,
  });
});
