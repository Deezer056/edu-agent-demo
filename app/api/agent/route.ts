import { NextResponse } from "next/server";
import { z } from "zod";
import { getModels, isTemporaryError } from "@/lib/agent/model";
import { runAgent } from "@/lib/agent/run";
import { requireUser } from "@/lib/auth";

const Body = z.object({
  message: z.string().min(1).max(2000),
  history: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(4000) }))
    .max(20)
    .default([]),
});

export async function POST(req: Request) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const { db, userId } = auth;

  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const { message, history } = parsed.data;

  // 1. Every request becomes a task, so its progress is visible and recorded.
  const { data: task, error } = await db.from("tasks").insert({ request: message }).select("id").single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  try {
    // Try each configured model in turn; move on only for temporary provider errors.
    const models = getModels();
    let run: Awaited<ReturnType<typeof runAgent>> | undefined;
    for (const [i, model] of models.entries()) {
      try {
        run = await runAgent({
          ctx: { db, userId },
          model,
          messages: [...history, { role: "user", content: message }],
          skipAppChecks: process.env.DEMO_SKIP_APP_CHECKS === "true",
        });
        break;
      } catch (e) {
        if (i === models.length - 1 || !isTemporaryError(e)) throw e;
      }
    }
    if (!run) throw new Error("No model available");

    // Refusals at proposal time are audited too.
    for (const d of run.denied) {
      await db.from("audit_log").insert({ task_id: task.id, action: d.tool, outcome: "denied", details: { reason: d.reason } });
    }

    // 2. A write was proposed: park the task until the teacher confirms.
    if (run.pending) {
      await db
        .from("tasks")
        .update({ status: "awaiting_confirmation", pending_action: run.pending, updated_at: new Date().toISOString() })
        .eq("id", task.id);
    } else {
      await db
        .from("tasks")
        .update({ status: "done", result: { reply: run.text }, updated_at: new Date().toISOString() })
        .eq("id", task.id);
    }

    return NextResponse.json({ taskId: task.id, reply: run.text, pending: run.pending, steps: run.steps });
  } catch (e) {
    // 3. Failures are recorded on the task instead of disappearing.
    const message = e instanceof Error ? e.message : "Unexpected error";
    await db.from("tasks").update({ status: "failed", error: message, updated_at: new Date().toISOString() }).eq("id", task.id);
    return NextResponse.json({ taskId: task.id, error: "The assistant hit a problem. The task is marked as failed." }, { status: 500 });
  }
}
