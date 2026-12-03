import type { ConfirmDeps, TaskRow } from "@/lib/agent/confirm";
import { getTool } from "@/lib/tools/registry";
import type { PendingAction } from "@/lib/tools/types";

/** In-memory stand-in for the tasks + audit_log tables. */
export function memoryDeps(task: Partial<TaskRow> & { pending_action: PendingAction | null }) {
  const row: TaskRow = { id: "t1", status: "awaiting_confirmation", created_at: new Date().toISOString(), ...task };
  const audit: Parameters<ConfirmDeps["writeAudit"]>[0][] = [];
  const deps: ConfirmDeps = {
    async claimTask(id) {
      if (id !== row.id || row.status !== "awaiting_confirmation") return null;
      row.status = "executing";
      return { ...row };
    },
    async finishTask(_id, patch) {
      Object.assign(row, patch);
    },
    async writeAudit(entry) {
      audit.push(entry);
    },
    getTool,
  };
  return { deps, row, audit };
}

/** A fake Supabase client that records calls and returns canned results. */
export function fakeDb(result: { data: unknown; error: unknown }) {
  const calls: { method: string; args: unknown[] }[] = [];
  const chain: Record<string, unknown> = {};
  for (const m of ["from", "insert", "update", "select", "eq", "ilike", "order", "limit", "single", "maybeSingle"]) {
    chain[m] = (...args: unknown[]) => {
      calls.push({ method: m, args });
      return chain;
    };
  }
  chain.then = (resolve: (v: unknown) => void) => resolve(result);
  return { db: chain as never, calls };
}

export const validPlanInput = {
  title: "Photosynthesis basics",
  subject: "Biology",
  yearGroup: "Year 9",
  objectives: ["Explain how plants make glucose"],
  activities: ["Starter quiz", "Leaf experiment"],
};
