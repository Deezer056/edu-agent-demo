import type { AnyTool, PendingAction, ToolContext, ToolResult } from "@/lib/tools/types";

/** How long a proposal stays valid. Old approvals can't be replayed later. */
export const PENDING_TTL_MS = 15 * 60 * 1000;

export type TaskRow = {
  id: string;
  status: string;
  pending_action: PendingAction | null;
  created_at: string;
};

/** Storage the confirm flow needs. Supabase in the app, in-memory fakes in tests. */
export type ConfirmDeps = {
  /** Atomically move a task from awaiting_confirmation to executing. Null if it wasn't awaiting. */
  claimTask: (taskId: string) => Promise<TaskRow | null>;
  finishTask: (taskId: string, patch: { status: "done" | "failed" | "cancelled"; result?: unknown; error?: string }) => Promise<void>;
  writeAudit: (entry: { taskId: string; action: string; outcome: "success" | "denied" | "error"; targetId?: string; details?: unknown }) => Promise<void>;
  getTool: (name: string) => AnyTool | undefined;
  now?: () => number;
};

export type ConfirmOutcome =
  | { status: "done"; result: ToolResult }
  | { status: "failed"; error: string; denied?: boolean }
  | { status: "conflict"; error: string };

/**
 * Executes a confirmed write exactly once.
 * 1. Claim the task (only one Confirm can win, so a double click can't run it twice).
 * 2. Reject expired proposals.
 * 3. Re-validate the stored input against the tool's schema.
 * 4. Run the tool as the logged-in user (RLS applies).
 * 5. Record the outcome in the audit log and on the task.
 */
export async function confirmTask(ctx: ToolContext, taskId: string, deps: ConfirmDeps): Promise<ConfirmOutcome> {
  const task = await deps.claimTask(taskId);
  if (!task || !task.pending_action) {
    return { status: "conflict", error: "This action was already handled or is not waiting for confirmation." };
  }
  const action = task.pending_action;
  const now = deps.now?.() ?? Date.now();

  if (now - new Date(task.created_at).getTime() > PENDING_TTL_MS) {
    await deps.finishTask(taskId, { status: "cancelled", error: "Proposal expired. Please ask again." });
    return { status: "failed", error: "Proposal expired. Please ask again." };
  }

  const t = deps.getTool(action.tool);
  if (!t || t.kind !== "write") {
    await deps.finishTask(taskId, { status: "failed", error: `Unknown write tool: ${action.tool}` });
    return { status: "failed", error: `Unknown write tool: ${action.tool}` };
  }

  const parsed = t.input.safeParse(action.input);
  if (!parsed.success) {
    const error = "The proposed change is no longer valid.";
    await deps.writeAudit({ taskId, action: t.name, outcome: "error", details: { reason: "invalid_input" } });
    await deps.finishTask(taskId, { status: "failed", error });
    return { status: "failed", error };
  }

  let result: ToolResult;
  try {
    result = await t.run(ctx, parsed.data);
  } catch (e) {
    result = { ok: false, error: e instanceof Error ? e.message : "Unexpected error" };
  }

  if (result.ok) {
    await deps.writeAudit({ taskId, action: t.name, outcome: "success", targetId: result.targetId, details: { input: parsed.data } });
    await deps.finishTask(taskId, { status: "done", result: result.data });
    return { status: "done", result };
  }

  await deps.writeAudit({
    taskId,
    action: t.name,
    outcome: result.denied ? "denied" : "error",
    details: { input: parsed.data, error: result.error },
  });
  await deps.finishTask(taskId, { status: "failed", error: result.error });
  return { status: "failed", error: result.error, denied: result.denied };
}
