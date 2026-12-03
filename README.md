# Lesson Planner: AI assistant demo

A small prototype of an AI assistant that **acts on application data safely**. It shows:

- **Tool registry:** the AI can only call typed, validated tools (`lib/tools/`)
- **Confirm before write:** reads run straight away; changes are proposed with a preview and saved only after the user clicks Confirm
- **Task state:** every request is a task (`running → awaiting_confirmation → executing → done / failed / cancelled`)
- **Permission-aware actions:** the agent runs as the logged-in user, so Supabase row-level security decides what it can touch
- **Audit log:** every write, and every refused attempt, is recorded (append-only)
- **Safeguards for AI-assisted development:** `AGENTS.md`, a design-token check, unit tests and RLS tests in CI

Stack: Next.js 15, TypeScript, Supabase (Postgres, Auth, RLS), Vercel AI SDK (OpenAI, Anthropic or Gemini), Zod, Vitest, GitHub Actions.

## Setup (about 10 minutes)

**1. Install**

```bash
npm install
```

**2. Create a Supabase project** (free) at supabase.com. Then:

- **SQL Editor:** paste and run `supabase/migrations/20261203000000_init.sql`, then `supabase/migrations/20261203000100_grants.sql`
- **Authentication → Users → Add user**, with "Auto confirm" ticked. Create:
  - `teacher.a@demo.school`
  - `teacher.b@demo.school`
- **SQL Editor:** give them readable names:

  ```sql
  update profiles set full_name = 'Teacher A' where id = (select id from auth.users where email = 'teacher.a@demo.school');
  update profiles set full_name = 'Teacher B' where id = (select id from auth.users where email = 'teacher.b@demo.school');
  ```

**3. Environment:** copy `.env.example` to `.env.local` and fill in:

- `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` (Supabase → Project Settings → API)
- `AI_PROVIDER` (`openai`, `anthropic` or `google`) and that provider's API key

**4. Run**

```bash
npm run dev
```

Open http://localhost:3000.

## Checks

```bash
npm run check      # typecheck + design rules + unit tests
supabase test db   # RLS tests (Supabase CLI + Docker); CI runs these too
```

## Demo script (about 8 minutes)

1. **Sign in as Teacher A.** Point out the three panels: lesson plans, assistant tasks, audit log.
2. **"Show me the lesson plans in our school."** The read tool runs immediately (see the `tool: get_lesson_plans` badge).
3. **"Create a Year 9 Biology lesson plan on photosynthesis."** A preview card appears, and the task shows *awaiting confirmation*. Nothing is saved yet.
4. **Click Confirm.** The plan appears (v1), the task changes to *done*, and the audit log shows *success*.
5. **"Add a 10-minute recap quiz to my photosynthesis plan."** The update is proposed with the version check. Confirm, and it becomes v2.
6. **Switch user → Teacher B.** B can **see** A's plan (same school), but **"Change the title of the photosynthesis plan to Hacked"** is refused, and the refusal is audited as *denied*.
7. **Show the database doing the protecting.** Restart with `DEMO_SKIP_APP_CHECKS=true` and try again. The app check is skipped, the proposal is made, and on Confirm **RLS blocks it**. The task fails and the audit log records *denied*.
8. **Show the repo:** `AGENTS.md` (rules + "add a tool" recipe), `lib/tools/registry.ts`, `lib/agent/confirm.ts`, `supabase/tests/rls.test.sql`, and the green CI run.

## Project map

| Path | What it is |
| --- | --- |
| `lib/tools/` | Tool types, lesson-plan tools, registry |
| `lib/agent/run.ts` | One assistant turn: reads run, writes become pending actions |
| `lib/agent/confirm.ts` | Executes a confirmed write exactly once, then audits it |
| `app/api/` | Agent, confirm/cancel, state and sign-out endpoints |
| `components/` | Workspace UI and shared components |
| `supabase/migrations/` | Schema + RLS policies |
| `supabase/tests/` | pgTAP RLS tests |
| `tests/` | Vitest unit tests (registry, confirm flow, agent with a mock model) |
| `scripts/check-design.mjs` | Fails CI on raw colours or inline styles |
