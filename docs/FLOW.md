# Twiggy Genie — Core Flows

## 1. Ordering & Confirmation Flow
1. User sends intent via `/api/chat` (or external MCP client calls `/mcp`).
2. Agent checks user profile (`diet`, `allergens`, `city`, `budget`).
3. **Ask vs. Act**:
   - Ambiguous request -> Ask 1 concise clarifying question.
   - Specific request -> `search_restaurants` -> `get_menu` -> `add_to_cart`.
4. All menu/restaurant descriptions pass through `sanitizeUntrustedText()` before entering LLM context.
5. `add_to_cart` enforces `assertRestaurantOpen`, `assertDietCompatible`, `assertNoAllergens`.
6. Before ordering, agent calls `preview_order` -> generates `confirmation_id` (bound to `user_id` + `cart_hash` + 5m TTL).
7. User explicitly confirms -> agent calls `place_order(confirmation_id)`.
8. If `total_amount > 2000`, `place_order` rejects unless `confirm_high_value: true` is passed after a second explicit user confirmation.
9. Order created as `PLACED`; `simulator.ts` transitions `PLACED` -> `ACCEPTED` (5s) -> `PREPARING` (10s) -> `OUT_FOR_DELIVERY` (10s) -> `DELIVERED` (10s), streaming updates over `GET /api/orders/:id/stream`.

## 2. Guardrail Error Contract
All guardrail failures throw a structured `GuardrailError`:
```json
{
  "blocked": true,
  "code": "ALLERGEN_VIOLATION | DIET_VIOLATION | RESTAURANT_CLOSED | HIGH_VALUE_CONFIRMATION_REQUIRED | DIFFERENT_RESTAURANT | INVALID_CONFIRMATION | CANCEL_NOT_ALLOWED",
  "message": "Human-readable explanation"
}
```
MCP tools return `{ isError: true, content: [{ type: "text", text: JSON.stringify(payload) }] }`.
