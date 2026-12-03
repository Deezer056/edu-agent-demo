import { NextResponse } from "next/server";
import { confirmTask } from "@/lib/agent/confirm";
import { supabaseConfirmDeps } from "@/lib/agent/supabaseDeps";
import { requireUser } from "@/lib/auth";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const { id } = await params;

  const outcome = await confirmTask({ db: auth.db, userId: auth.userId }, id, supabaseConfirmDeps(auth.db));
  const status = outcome.status === "done" ? 200 : outcome.status === "conflict" ? 409 : 422;
  return NextResponse.json(outcome, { status });
}
