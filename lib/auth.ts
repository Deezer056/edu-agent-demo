import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Returns the user's Supabase client and id, or a 401 response. */
export async function requireUser() {
  const db = await createClient();
  const { data } = await db.auth.getUser();
  if (!data.user) {
    return { error: NextResponse.json({ error: "Not signed in" }, { status: 401 }) } as const;
  }
  return { db, userId: data.user.id } as const;
}
