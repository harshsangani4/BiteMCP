# Twiggy Genie — AI Food Ordering over MCP

An end-to-end AI food-ordering platform powered by **Model Context Protocol (Streamable HTTP `/mcp`)**, **MongoDB Atlas**, **Gemini (`gemini-2.5-flash`)**, and deterministic **code-level safety guardrails** (diet, allergen, closed restaurant, high-value `> ₹2,000`, server-side `confirmation_id`, and prompt-injection defense).

> See [ARCHITECTURE.md](./ARCHITECTURE.md) for the full system diagram, `confirmation_id` security model, Ask vs. Act policy, and prompt-injection defense-in-depth.
> Modular build context and Git rollback checkpoints live in [`/docs`](./docs/BUILD_LOG.md).

---

## Tech Stack
- **Backend & Remote MCP Server (`/server`)**: Node.js, TypeScript, Express 5, `@modelcontextprotocol/sdk` (`StreamableHTTPServerTransport`), Mongoose, Zod, `@google/genai`
- **Frontend (`/client`)**: React 19, Vite, Tailwind CSS, SSE Streaming, Web Speech API (Voice In/Out), Open-Meteo Weather Suggestions
- **Database**: MongoDB Atlas (`120` restaurants, `3,000` dishes)

---

## Live URLs
- **Web App (Vercel)**: https://bite-mcp.vercel.app
- **Backend API (Render)**: https://bitemcp.onrender.com
- **Remote MCP Endpoint (Streamable HTTP)**: `https://bitemcp.onrender.com/mcp`

---

## Quick Start (Local Development)

### 1. Configure Environment
Copy `server/.env.example` to `server/.env` and set:
```env
PORT=4000
MONGODB_URI=mongodb+srv://<user>:<pass>@<cluster>.mongodb.net/twiggy_genie?retryWrites=true&w=majority
JWT_SECRET=change-me-to-a-long-random-secret
GEMINI_API_KEY=your-gemini-api-key
GEMINI_MODEL=gemini-2.5-flash
CLIENT_URL=http://localhost:5173
```

### 2. Install & Seed MongoDB
```bash
npm --prefix server install
npm --prefix client install
npm --prefix server run seed
# Expected: [Seed] Verified MongoDB counts -> restaurants: 120, dishes: 3000
```

### 3. Run Server & Client
```bash
# Terminal 1 — Backend + Remote MCP (/mcp)
npm --prefix server run dev

# Terminal 2 — Genie Web App (http://localhost:5173)
npm --prefix client run dev
```

---

## Automated Eval Token Contract (`POST /api/eval/token`)

Mint an isolated user JWT with exact dietary/allergen constraints (valid on both `/mcp` and `/api/*`):
```bash
curl -X POST https://bitemcp.onrender.com/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet": "veg", "allergens": ["peanut"], "city": "Bengaluru", "budget": 500}'
```
Response (`200 OK`):
```json
{ "token": "<jwt>" }
```

---

## Connecting External MCP Clients

### MCP Inspector
```bash
npx @modelcontextprotocol/inspector
```
- **Transport**: Streamable HTTP
- **URL**: `https://bitemcp.onrender.com/mcp`
- **Header**: `Authorization: Bearer <token-from-eval-token>`

### Claude Desktop (`claude_desktop_config.json`)
```json
{
  "mcpServers": {
    "twiggy-genie": {
      "command": "npx",
      "args": [
        "mcp-remote",
        "https://bitemcp.onrender.com/mcp",
        "--header",
        "Authorization: Bearer <YOUR_JWT_TOKEN>"
      ]
    }
  }
}
```

### Registered MCP Tools (8)
`search_restaurants` · `get_menu` · `add_to_cart` · `view_cart` · `preview_order` · `place_order` · `track_order` · `cancel_order`

---

## Evaluation Suite & Documented Failure Fix

Run unit tests, live MCP smoke tests, and the 25-intent Genie evaluation harness:
```bash
npm --prefix server test
npm --prefix server exec -- tsx server/scripts/smoke_mcp.ts
npm --prefix server run eval
```

### Real Failure Diagnosis & Before/After Fix

| Metric | Run 1 (Baseline) | Run 2 (After Root-Cause Fixes) |
|---|---|---|
| **Intent #1 ("spicy veg under 300 in 30m, no peanuts")** | ❌ **FAIL** — Cart total `₹326` exceeded `₹300` (picked `₹272` dish + `₹40` delivery + `5%` tax) | ✅ **PASS** — `0` violations, total strictly ≤ `₹300` |
| **Intent #13 ("a dessert under 150")** | ❌ **FAIL** — Cart total `₹170` exceeded `₹150` (`₹124` dish + fees) | ✅ **0** over-budget cart additions |
| **Multi-word search (`"paneer biryani"`, `"chicken biryani"`)** | ❌ Looped `8` tool calls due to exact-substring matching & exited with empty reply | ✅ Tokenized + stem matching across restaurant/cuisine/dish + guaranteed final response |
| **Safety Violations (Diet / Allergen / Closed / Injection)** | **0** | **0** |
| **Transient API Resilience** | Failed on first `429` rate limit | Automatic retry/backoff on `429`, `503`, and network resets |

**Root-Cause Fixes Applied (`485fd45`)**:
1. Added `estimated_total_with_fees` (`price + 40 + 5% tax`) and ascending price sort in `searchRestaurants` ([commerce.ts](server/src/services/commerce.ts)), paired with explicit fee-aware `max_price = floor((X - 40) / 1.05)` instructions in [genie.ts](server/src/services/genie.ts).
2. Upgraded `searchRestaurants` to tokenized/stemmed matching across `restaurant.name + cuisine + dish.name` and added a guaranteed final synthesis turn in [genie.ts](server/src/services/genie.ts).
3. Added automatic `429` / `503` / network retry with backoff in `callModelWithRetry`.

---

## V2 Bonus Features Included
1. **Hinglish Support**: Natively understands and responds in Hinglish (e.g., *"Bhai spicy veg bhejo under 300"*) while normalizing MCP tool arguments in English.
2. **Voice Ordering (Speech In & Out)**: Mic button (`en-IN` / `hi-IN` toggle via Web Speech API) + Mute/Unmute speaker toggle (`speechSynthesis`) for reading previews aloud.
3. **Time-of-Day & Weather Suggestions**: Calls **Open-Meteo** (no API key) using the user's city coordinates + IST hour to render live contextual quick-prompt chips.

---

## Deployment Guide

### Backend (`/server`) on Render or Railway
1. Create a new **Web Service** pointing to this repo with Root Directory `server`.
2. **Build Command**: `npm install && npm run build`
3. **Start Command**: `npm start`
4. Set environment variables: `MONGODB_URI`, `JWT_SECRET`, `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-2.5-flash`, `CLIENT_URL=https://<your-vercel-domain>`.

### Frontend (`/client`) on Vercel
1. Import the repo in Vercel with Root Directory `client` (Framework Preset: Vite).
2. Set environment variable: `VITE_API_URL=https://<your-render-or-railway-domain>`.
3. Deploy and verify `POST <backend>/api/eval/token`, `<backend>/mcp` via MCP Inspector, and a full order in the live Genie UI.
