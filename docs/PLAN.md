# Twiggy Genie — Modular Implementation Plan

> Keep this file concise. Each phase is built, verified, logged in `BUILD_LOG.md`, and committed to Git.

## Stack Decisions
- **Backend / MCP**: Node.js + TypeScript + Express + `@modelcontextprotocol/sdk` (Streamable HTTP) + Zod
- **Database**: MongoDB Atlas (Mongoose)
- **Frontend**: React + Vite + Tailwind CSS
- **AI Agent**: `gemini-2.5-flash` via `@google/genai` + SSE streaming
- **Checkpoints**: Git commits per verified milestone + `/docs/BUILD_LOG.md`

## Phases
- [x] **Phase 1**: Repo setup, `/docs`, dataset download & inspection, `/server/scripts/seed.ts`
- [x] **Phase 2**: Mongoose models (`User`, `Restaurant`, `Dish`, `Cart`, `OrderConfirmation`, `Order`) + Seed verified (`120` restaurants, `3,000` dishes)
- [x] **Phase 3**: Code-level guardrails (`guardrails.ts`), commerce service (`commerce.ts`), order simulator (`simulator.ts`) + Unit tests (`5/5` pass)
- [x] **Phase 4**: Auth (`/api/auth/*`), Profile (`/api/profile`), Required Eval Token (`/api/eval/token`), Order & Cart REST routes + SSE Order Stream
- [x] **Phase 5**: Remote MCP server on `/mcp` (Streamable HTTP, JWT auth, 8 tools) + Live MCP smoke test verified
- [x] **Phase 6**: Genie Agent Backend (`POST /api/chat` SSE streaming + Gemini tool-calling + 429/503 retry)
- [x] **Phase 7**: Genie Web App (`/client` 3-panel UI: Header/Profile, Streaming Chat + Tool Trace + Guardrail Badges, Live Cart & SSE Order Tracker)
- [x] **Phase 8**: Evaluation Suite (`/server/scripts/run_evals.ts`, 25 intents, real failure diagnosed & fixed)
- [x] **Phase 9**: Deployment guide, root `README.md`, and `ARCHITECTURE.md`
- [x] **Phase 10 (V2 Bonus)**: Hinglish support, Voice Ordering (Web Speech API In/Out), Time-of-day & Weather suggestions (Open-Meteo)
