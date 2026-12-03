import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";

/** Everything the workspace screen shows, read as the logged-in user. */
export async function GET() {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const { db, userId } = auth;

  const [me, people, plans, tasks, audit] = await Promise.all([
    db.from("profiles").select("id, full_name, role, schools(name)").eq("id", userId).single(),
    db.from("profiles").select("id, full_name"),
    db.from("lesson_plans").select("id, title, subject, year_group, objectives, activities, owner_id, version, updated_at").order("updated_at", { ascending: false }),
    db.from("tasks").select("id, request, status, pending_action, error, created_at, updated_at").order("created_at", { ascending: false }).limit(8),
    db.from("audit_log").select("id, user_id, action, outcome, target_id, details, created_at").order("created_at", { ascending: false }).limit(12),
  ]);

  const names = Object.fromEntries((people.data ?? []).map((p) => [p.id, p.full_name]));
  return NextResponse.json({
    me: me.data,
    plans: (plans.data ?? []).map((p) => ({ ...p, owner_name: names[p.owner_id] ?? "Unknown", mine: p.owner_id === userId })),
    tasks: tasks.data ?? [],
    audit: (audit.data ?? []).map((a) => ({ ...a, user_name: names[a.user_id] ?? "Unknown" })),
  });
}
