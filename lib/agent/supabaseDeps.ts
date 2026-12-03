import type { SupabaseClient } from "@supabase/supabase-js";
import { getTool } from "@/lib/tools/registry";
import type { ConfirmDeps, TaskRow } from "./confirm";

/** The confirm flow's storage, backed by Supabase as the logged-in user. */
export function supabaseConfirmDeps(db: SupabaseClient): ConfirmDeps {
  return {
    async claimTask(taskId) {
      const { data } = await db
        .from("tasks")
        .update({ status: "executing", updated_at: new Date().toISOString() })
        .eq("id", taskId)
        .eq("status", "awaiting_confirmation")
        .select("id, status, pending_action, created_at")
        .maybeSingle();
      return (data as TaskRow | null) ?? null;
    },
    async finishTask(taskId, patch) {
      await db
        .from("tasks")
        .update({ ...patch, updated_at: new Date().toISOString() })
        .eq("id", taskId);
    },
    async writeAudit(entry) {
      await db.from("audit_log").insert({
        task_id: entry.taskId,
        action: entry.action,
        outcome: entry.outcome,
        target_id: entry.targetId ?? null,
        details: entry.details ?? null,
      });
    },
    getTool,
  };
}
