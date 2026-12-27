# Twiggy Genie — Build & Rollback Log

> Every verified milestone is logged here with its Git commit hash so we can safely inspect or roll back (`git checkout <hash>` or `git revert`) if a future change breaks functionality.

## Milestones

| Phase | Status | Git Commit | Summary | Verification |
|-------|--------|------------|---------|--------------|
| Phase 1–3 | Done | `f5c3d98` | Repo init, `/docs`, dataset extracted, Mongoose models, `seed.ts`, `guardrails.ts`, `commerce.ts`, `simulator.ts`, unit tests | `npm test` (5/5 pass), `tsc` clean |
| Phase 4–6 | Done | *(next commit)* | Auth + Profile + `POST /api/eval/token`, Commerce & SSE Order Stream routes, Remote MCP `/mcp` (Streamable HTTP, 8 tools), Genie Agent (`POST /api/chat` SSE + Gemini tool-calling) | `npm test` (5/5 pass), `tsc` clean |
