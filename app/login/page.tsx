"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Card } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";

const DEMO_USERS = [
  { label: "Teacher A", email: "teacher.a@demo.school" },
  { label: "Teacher B", email: "teacher.b@demo.school" },
];

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function signIn(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await createClient().auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) return setError(error.message);
    router.replace("/");
    router.refresh();
  }

  return (
    <main className="mx-auto mt-24 max-w-sm p-4">
      <Card title="Sign in">
        <form onSubmit={signIn} className="space-y-3">
          <div className="flex gap-2">
            {DEMO_USERS.map((u) => (
              <Button key={u.email} type="button" variant="secondary" onClick={() => setEmail(u.email)}>
                {u.label}
              </Button>
            ))}
          </div>
          <input
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email"
            type="email"
            className="w-full rounded-control border border-line px-3 py-2 text-sm outline-none focus:border-brand"
          />
          <input
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password"
            type="password"
            className="w-full rounded-control border border-line px-3 py-2 text-sm outline-none focus:border-brand"
          />
          {error && <p className="text-sm text-bad">{error}</p>}
          <Button disabled={busy} type="submit" className="w-full">
            {busy ? "Signing in…" : "Sign in"}
          </Button>
        </form>
      </Card>
    </main>
  );
}
