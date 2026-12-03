import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const { id } = await params;

  const { data } = await auth.db
    .from("tasks")
    .update({ status: "cancelled", updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("status", "awaiting_confirmation")
    .select("id");
  if (!data?.length) return NextResponse.json({ error: "Nothing to cancel" }, { status: 409 });
  return NextResponse.json({ status: "cancelled" });
}
