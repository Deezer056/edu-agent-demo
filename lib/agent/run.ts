import { generateText, stepCountIs, tool, type LanguageModel, type ModelMessage, type Tool } from "ai";
import { tools as registry } from "@/lib/tools/registry";
import type { AnyTool, PendingAction, ToolContext } from "@/lib/tools/types";

const SYSTEM_PROMPT = `You are a teaching assistant inside a school's lesson-planning app.
- Use the tools to read and change app data. Never claim you changed something unless a tool did it.
- Read tools run immediately. Write tools only PROPOSE a change: the teacher must click Confirm before anything is saved. After proposing, say briefly what you proposed and that it is waiting for their confirmation.
- Propose at most one change per request.
- If a tool says permission is denied, explain that plainly and do not try another way around it.
- Keep answers short and friendly. Use British school terms (Year 9, lesson plan).`;

export type AgentRun = {
  text: string;
  pending: PendingAction | null;
  denied: { tool: string; reason: string }[];
  steps: { tool: string; input: unknown }[];
};

/**
 * Runs one assistant turn. Read tools execute; write tools are captured as a
 * pending action instead of executing. Returns the reply plus any proposal.
 */
export async function runAgent(opts: {
  ctx: ToolContext;
  model: LanguageModel;
  messages: ModelMessage[];
  registry?: AnyTool[];
  skipAppChecks?: boolean;
}): Promise<AgentRun> {
  const list = opts.registry ?? registry;
  let pending: PendingAction | null = null;
  const denied: AgentRun["denied"] = [];

  const aiTools: Record<string, Tool> = {};
  for (const t of list) {
    aiTools[t.name] = tool({
      description:
        t.kind === "write"
          ? `${t.description} (WRITE: proposes a change that the teacher must confirm; nothing is saved until then.)`
          : t.description,
      inputSchema: t.input,
      execute: async (input: unknown) => {
        if (t.kind === "read") return t.run(opts.ctx, input);

        if (pending) return { ok: false, error: "A change is already waiting for confirmation." };
        if (t.check && !opts.skipAppChecks) {
          const reason = await t.check(opts.ctx, input);
          if (reason) {
            denied.push({ tool: t.name, reason });
            return { ok: false, denied: true, error: reason };
          }
        }
        pending = { tool: t.name, input, preview: t.preview(input) };
        return { ok: true, status: "awaiting_confirmation", note: "Proposed only. Nothing saved yet." };
      },
    });
  }

  const result = await generateText({
    model: opts.model,
    system: SYSTEM_PROMPT,
    messages: opts.messages,
    tools: aiTools,
    stopWhen: stepCountIs(6),
    // One quick retry per model; if it is still busy, the route falls back to the next model.
    maxRetries: 1,
  });

  return {
    text: result.text,
    pending,
    denied,
    steps: result.steps.flatMap((s) => s.toolCalls.map((c) => ({ tool: c.toolName, input: c.input }))),
  };
}
