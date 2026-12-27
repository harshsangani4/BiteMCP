# Twiggy Genie — Architecture & Contracts

> Modular technical reference. Read only the section relevant to your current phase.

## System Overview
```
[Client: React + Vite]
   ├── REST/SSE: /api/auth/*, /api/profile, /api/cart, /api/orders/:id/stream, /api/chat
   └── Auth: Bearer JWT
          │
          ▼
[Express Server (/server)]
   ├── /api/chat ──► Gemini (@google/genai, gemini-2.5-flash)
   │                    └── Invokes the same 8 MCP tool handlers
   ├── /mcp ───────► StreamableHTTPServerTransport (JWT authenticated)
   │                    └── 8 MCP Tools (Zod validated)
   └── Shared Services
        ├── guardrails.ts (deterministic safety checks + prompt injection sanitizer)
        ├── commerce.ts   (search, menu, cart, preview, place, track, cancel)
        └── simulator.ts  (EventEmitter + timer state machine for orders)
          │
          ▼
[MongoDB Atlas (Mongoose)]
   Collections: users, restaurants, dishes, carts, orderconfirmations, orders
```

## Key Invariants
1. **Single Source of Truth**: Both REST endpoints, `/mcp` tools, and Genie Agent execute the exact same `commerce.ts` + `guardrails.ts` functions.
2. **Code-Level Guardrails**: Diet, allergen, closed-restaurant, high-value (> ₹2,000), and prompt-injection checks run deterministically in TypeScript, never relying solely on LLM prompts.
3. **Server-Side Confirmation Binding**: `confirmation_id` is stored in MongoDB (`OrderConfirmation`) bound to `user_id`, `cart_hash` (SHA-256), `total_amount`, `requires_high_value_confirm`, `used`, and a 5-minute TTL.
4. **Eval Contract**: `POST /api/eval/token` creates an isolated user with exact `{ diet, allergens, city, budget }` and returns `{ token }` valid on `/mcp` and `/api/*`.
