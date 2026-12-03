import { describe, expect, it, vi } from "vitest";
import { confirmTask, PENDING_TTL_MS } from "@/lib/agent/confirm";
import { createLessonPlan } from "@/lib/tools/lessonPlans";
import { fakeDb, memoryDeps, validPlanInput } from "./helpers";

const pending = { tool: "create_lesson_plan", input: validPlanInput, preview: createLessonPlan.preview(validPlanInput) };

describe("confirm-before-write", () => {
  it("executes a confirmed write once and audits it", async () => {
    const { db } = fakeDb({ data: { id: "plan-1" }, error: null });
    const { deps, row, audit } = memoryDeps({ pending_action: pending });

    const first = await confirmTask({ db, userId: "u1" }, "t1", deps);
    expect(first.status).toBe("done");
    expect(row.status).toBe("done");
    expect(audit).toEqual([expect.objectContaining({ action: "create_lesson_plan", outcome: "success", targetId: "plan-1" })]);

    // A double click / replay can't run it again.
    const second = await confirmTask({ db, userId: "u1" }, "t1", deps);
    expect(second.status).toBe("conflict");
    expect(audit).toHaveLength(1);
  });

  it("re-validates stored input before running", async () => {
    const run = vi.spyOn(createLessonPlan, "run");
    const { db } = fakeDb({ data: null, error: null });
    const { deps, row, audit } = memoryDeps({ pending_action: { ...pending, input: { title: "x" } } });

    const out = await confirmTask({ db, userId: "u1" }, "t1", deps);
    expect(out.status).toBe("failed");
    expect(run).not.toHaveBeenCalled();
    expect(row.status).toBe("failed");
    expect(audit[0]).toMatchObject({ outcome: "error" });
    run.mockRestore();
  });

  it("records a permission denial from the database", async () => {
    const { db } = fakeDb({ data: null, error: { code: "42501", message: "new row violates row-level security policy" } });
    const { deps, audit } = memoryDeps({ pending_action: pending });

    const out = await confirmTask({ db, userId: "u1" }, "t1", deps);
    expect(out).toMatchObject({ status: "failed", denied: true });
    expect(audit[0]).toMatchObject({ outcome: "denied" });
  });

  it("refuses an expired proposal", async () => {
    const { db } = fakeDb({ data: { id: "plan-1" }, error: null });
    const created = new Date(Date.now() - PENDING_TTL_MS - 1000).toISOString();
    const { deps, row } = memoryDeps({ pending_action: pending, created_at: created });

    const out = await confirmTask({ db, userId: "u1" }, "t1", deps);
    expect(out.status).toBe("failed");
    expect(row.status).toBe("cancelled");
  });

  it("only runs tools from the registry", async () => {
    const { db } = fakeDb({ data: null, error: null });
    const { deps } = memoryDeps({ pending_action: { ...pending, tool: "drop_all_tables" } });
    const out = await confirmTask({ db, userId: "u1" }, "t1", deps);
    expect(out.status).toBe("failed");
  });
});
