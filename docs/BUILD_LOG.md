# Twiggy Genie — Build & Rollback Log

> Every verified milestone is logged here with its Git commit hash so we can safely inspect or roll back (`git checkout <hash>` or `git revert`) if a future change breaks functionality.

## Milestones

| Phase | Status | Git Commit | Summary | Verification |
|-------|--------|------------|---------|--------------|
| Phase 1–3 | Done | `f5c3d98` | Repo init, `/docs`, dataset extracted, Mongoose models, `seed.ts`, `guardrails.ts`, `commerce.ts`, `simulator.ts`, unit tests | `npm test` (5/5 pass), `tsc` clean |
| Phase 4–6 | Done | `4b459f7` | Auth + Profile + `POST /api/eval/token`, Commerce & SSE Order Stream routes, Remote MCP `/mcp` (Streamable HTTP, 8 tools), Genie Agent (`POST /api/chat` SSE + Gemini tool-calling) | `npm test` (5/5 pass), `tsc` clean |
| Phase 7–8 | Done | `7485191` | Genie React + Vite + Tailwind 3-panel Web App (`/client`), `run_evals.ts` (25-intent harness), root `ARCHITECTURE.md` | `client` `tsc && vite build` clean (0 errors) |
| Phase 8b | Done | `485fd45` | MongoDB Atlas seeded (`120` restaurants, `3,000` dishes), live MCP smoke test (`smoke_mcp.ts`), root-cause eval fixes (fee-aware total cap, tokenized search, 429 retry, guaranteed final reply) | `smoke_mcp.ts` all pass, `npm test` (5/5 pass), `tsc` clean |
| Phase 9–10 | Done | *(final commit)* | V2 Bonus features (Hinglish, Web Speech Voice In/Out `en-IN`/`hi-IN`, Open-Meteo Weather & IST Time-of-Day suggestions), 503/network retry, root `README.md` | `server` `tsc` + `5/5` tests pass, `client` `tsc && vite build` clean |
