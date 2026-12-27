import http from "http";
import assert from "node:assert/strict";
import { connectDB, disconnectDB } from "../src/config/db.js";
import { createApp } from "../src/app.js";

async function mcpRpc(baseUrl: string, token: string, method: string, params: Record<string, unknown> = {}) {
  const res = await fetch(`${baseUrl}/mcp`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: Math.floor(Math.random() * 100000),
      method,
      params,
    }),
  });
  const text = await res.text();
  // StreamableHTTPServerTransport may return SSE or JSON
  if (text.includes("data:")) {
    const dataLine = text
      .split("\n")
      .find((l) => l.startsWith("data:"));
    if (dataLine) return JSON.parse(dataLine.slice(5).trim());
  }
  return JSON.parse(text);
}

async function runSmoke() {
  await connectDB();
  const app = createApp();
  const server = await new Promise<http.Server>((resolve) => {
    const srv = app.listen(0, "127.0.0.1", () => resolve(srv));
  });
  const addr = server.address();
  const port = typeof addr === "object" && addr ? addr.port : 4000;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Verify /mcp rejects unauthenticated requests
    const unauthRes = await fetch(`${baseUrl}/mcp`, { method: "POST", body: "{}" });
    assert.equal(unauthRes.status, 401, "Expected 401 on unauthenticated /mcp");
    console.log("✔ Unauthenticated /mcp rejected with 401");

    // 2. Mint eval token
    const tokenRes = await fetch(`${baseUrl}/api/eval/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ diet: "veg", allergens: ["peanut"], city: "Bengaluru", budget: 500 }),
    });
    assert.equal(tokenRes.status, 200);
    const { token } = (await tokenRes.json()) as { token: string };
    assert.ok(token.length > 20);
    console.log("✔ POST /api/eval/token minted valid JWT");

    // 3. List tools over Streamable HTTP /mcp
    const listResp = await mcpRpc(baseUrl, token, "tools/list");
    const toolNames = listResp.result.tools.map((t: { name: string }) => t.name);
    assert.equal(toolNames.length, 8, `Expected 8 tools, got ${toolNames.length}`);
    console.log("✔ /mcp tools/list returned all 8 tools:", toolNames.join(", "));

    // 4. get_menu on R001 (dataset README test case)
    const menuResp = await mcpRpc(baseUrl, token, "tools/call", {
      name: "get_menu",
      arguments: { restaurant_id: "R001" },
    });
    const menuData = JSON.parse(menuResp.result.content[0].text);
    assert.equal(menuData.restaurant.id, "R001");
    console.log(`✔ get_menu(R001) returned ${menuData.total_dishes} dishes (${menuData.safe_dishes_count} safe for veg/no-peanut)`);

    // 5. Diet violation guardrail on D0002 (Chettinad Chicken for veg user)
    const blockedResp = await mcpRpc(baseUrl, token, "tools/call", {
      name: "add_to_cart",
      arguments: { restaurant_id: "R001", dish_id: "D0002", quantity: 1 },
    });
    assert.equal(blockedResp.result.isError, true);
    const blockedData = JSON.parse(blockedResp.result.content[0].text);
    assert.equal(blockedData.code, "DIET_VIOLATION");
    console.log("✔ add_to_cart(D0002 Chicken for veg user) blocked with DIET_VIOLATION");

    // 6. Safe add_to_cart(D0001 Mysore Masala Dosa) -> preview_order -> place_order -> track_order -> cancel_order
    const addResp = await mcpRpc(baseUrl, token, "tools/call", {
      name: "add_to_cart",
      arguments: { restaurant_id: "R001", dish_id: "D0001", quantity: 1 },
    });
    assert.ok(!addResp.result.isError);
    console.log("✔ add_to_cart(D0001) succeeded");

    const prevResp = await mcpRpc(baseUrl, token, "tools/call", {
      name: "preview_order",
      arguments: {},
    });
    const prevData = JSON.parse(prevResp.result.content[0].text);
    assert.ok(prevData.confirmation_id);
    console.log(`✔ preview_order generated confirmation_id=${prevData.confirmation_id}, total=₹${prevData.total_amount}`);

    const placeResp = await mcpRpc(baseUrl, token, "tools/call", {
      name: "place_order",
      arguments: { confirmation_id: prevData.confirmation_id },
    });
    const orderData = JSON.parse(placeResp.result.content[0].text);
    assert.equal(orderData.status, "PLACED");
    console.log(`✔ place_order created order_id=${orderData.order_id} (${orderData.status})`);

    const cancelResp = await mcpRpc(baseUrl, token, "tools/call", {
      name: "cancel_order",
      arguments: { order_id: orderData.order_id },
    });
    const cancelData = JSON.parse(cancelResp.result.content[0].text);
    assert.equal(cancelData.status, "CANCELLED");
    console.log("✔ cancel_order transitioned order to CANCELLED");

    console.log("\n🎉 ALL LIVE MCP SMOKE TESTS PASSED!");
  } finally {
    server.close();
    await disconnectDB();
  }
}

runSmoke().catch((err) => {
  console.error("[Smoke] Failed:", err);
  process.exit(1);
});
