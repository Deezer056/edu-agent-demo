# AGENTS.md

Instructions for AI coding tools (Claude Code, Cursor, Copilot, Codex) and for people working on this repo.
Read this before changing anything.

## What this app is

A lesson-planning app with an AI assistant. The assistant reads and changes app data **only** through typed tools, and **never writes without the user's confirmation**.

```
Teacher → chat → /api/agent → runAgent (LLM + tool registry)
                                  ├─ read tool  → runs now (as the user)
                                  └─ write tool → saved as a pending action on the task
Teacher clicks Confirm → /api/tasks/:id/confirm → confirmTask → tool.run (as the user) → audit_log
```

## Non-negotiable rules

1. **The AI can only use tools in `lib/tools/registry.ts`.** No direct database calls from the agent.
2. **Writes are `defineWriteTool` tools.** They need a `preview()` and are only run by `confirmTask` after the user confirms.
3. **Run as the user.** Use the Supabase client from `lib/supabase/server.ts`. Never use the service-role key in app code.
4. **Permissions live in the database.** Every new table enables RLS with explicit policies in a new migration under `supabase/migrations/`. App checks (`check()`) are a friendly extra, not the protection.
5. **Every write is audited.** `confirmTask` does this; don't bypass it.
6. **Validate all input with Zod.** Tool inputs are validated when proposed and again on confirm.
7. **Design tokens only.** Colours, radii and fonts come from `app/globals.css`. Use the components in `components/ui.tsx`. No hex colours, inline styles or arbitrary Tailwind values (`npm run lint:design` enforces this).

## Recipe: add a new tool

1. Create it in `lib/tools/<area>.ts` with `defineReadTool` or `defineWriteTool`:
   - `name`: snake_case verb_noun, e.g. `create_worksheet`
   - `description`: what it does and when to use it (the AI reads this)
   - `input`: a Zod schema with `.describe()` on non-obvious fields
   - write tools: `preview(input)` returning `{ title, lines }`, optional `check()`
2. Add it to the array in `lib/tools/registry.ts`.
3. If it touches a new table: add a migration with RLS policies, and add pgTAP tests in `supabase/tests/`.
4. Add unit tests in `tests/` (valid input, invalid input, and a permission case).
5. Run `npm run check` and make sure CI is green.

## Recipe: add a screen or component

Compose `Card`, `Button`, `Badge` and `StatusBadge` from `components/ui.tsx`. If you need a new colour or size, add a token to `app/globals.css` first, then use its class.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the app on http://localhost:3000 |
| `npm run check` | Typecheck + design rules + unit tests (run before every commit) |
| `supabase test db` | Row-level security tests (needs the Supabase CLI + Docker) |

## Definition of done

Typecheck, design check, unit tests and RLS tests all pass in CI; new tools have tests; no new table without RLS.
