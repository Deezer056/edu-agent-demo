"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Badge, Button, Card, StatusBadge } from "./ui";

type Preview = { title: string; lines: string[] };
type Plan = {
  id: string;
  title: string;
  subject: string;
  year_group: string;
  objectives: string[];
  activities: string[];
  owner_name: string;
  mine: boolean;
  version: number;
};
type Task = { id: string; request: string; status: string; error: string | null; created_at: string };
type Audit = { id: number; user_name: string; action: string; outcome: string; created_at: string; details: { reason?: string; error?: string } | null };
type State = {
  me: { full_name: string; role: string; schools: { name: string } | null } | null;
  plans: Plan[];
  tasks: Task[];
  audit: Audit[];
};
type ChatMessage = {
  role: "user" | "assistant";
  content: string;
  taskId?: string;
  pending?: Preview | null;
  outcome?: "confirmed" | "cancelled" | "failed";
  steps?: { tool: string }[];
};

const SUGGESTIONS = [
  "Show me the lesson plans in our school",
  "Create a Year 9 Biology lesson plan on photosynthesis",
  "Add a 10-minute recap quiz to my photosynthesis plan",
];

const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

export function Workspace() {
  const [state, setState] = useState<State | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  const refresh = useCallback(async () => {
    const res = await fetch("/api/state");
    if (res.ok) setState(await res.json());
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function send(text: string) {
    if (!text.trim() || busy) return;
    const history = messages.slice(-10).map(({ role, content }) => ({ role, content }));
    setMessages((m) => [...m, { role: "user", content: text }]);
    setInput("");
    setBusy(true);
    try {
      const res = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, history }),
      });
      const data = await res.json();
      setMessages((m) => [
        ...m,
        {
          role: "assistant",
          content: data.reply || data.error || "No reply.",
          taskId: data.taskId,
          pending: data.pending?.preview ?? null,
          steps: data.steps,
        },
      ]);
    } finally {
      setBusy(false);
      void refresh();
    }
  }

  async function decide(index: number, taskId: string, choice: "confirm" | "cancel") {
    setBusy(true);
    try {
      const res = await fetch(`/api/tasks/${taskId}/${choice}`, { method: "POST" });
      const data = await res.json();
      const outcome: ChatMessage["outcome"] = choice === "cancel" ? "cancelled" : res.ok ? "confirmed" : "failed";
      setMessages((m) => {
        const next = m.map((msg, i) => (i === index ? { ...msg, outcome } : msg));
        if (outcome === "failed") next.push({ role: "assistant", content: `Not saved: ${data.error ?? "something went wrong"}` });
        if (outcome === "confirmed") next.push({ role: "assistant", content: "Done. The change is saved and logged." });
        return next;
      });
    } finally {
      setBusy(false);
      void refresh();
    }
  }

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-4 p-4 lg:h-screen">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold text-[#e11d48]">Lesson Planner · AI assistant demo</h1>
          <p className="text-sm text-muted">
            {state?.me ? `${state.me.full_name} · ${state.me.role} · ${state.me.schools?.name ?? ""}` : "Loading…"}
          </p>
        </div>
        <form action="/api/signout" method="post">
          <Button variant="secondary" type="submit">Switch user</Button>
        </form>
      </header>

      <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[1.1fr_1fr]">
        {/* Chat */}
        <section className="flex min-h-[28rem] flex-col rounded-card border border-line bg-surface">
          <div className="flex-1 space-y-3 overflow-y-auto p-4">
            {messages.length === 0 && (
              <div className="space-y-2">
                <p className="text-sm text-muted">Ask the assistant to read or change lesson plans. Changes always need your confirmation.</p>
                {SUGGESTIONS.map((s) => (
                  <button key={s} onClick={() => send(s)} className="block rounded-control border border-line px-3 py-2 text-left text-sm hover:bg-canvas">
                    {s}
                  </button>
                ))}
              </div>
            )}
            {messages.map((m, i) => (
              <div key={i} className={m.role === "user" ? "flex justify-end" : ""}>
                <div className={`max-w-[85%] space-y-2 rounded-card px-3 py-2 text-sm ${m.role === "user" ? "bg-brand text-surface" : "bg-canvas"}`}>
                  <p className="whitespace-pre-wrap">{m.content}</p>
                  {!!m.steps?.length && (
                    <div className="flex flex-wrap gap-1">
                      {m.steps.map((s, j) => (
                        <Badge key={j}>tool: {s.tool}</Badge>
                      ))}
                    </div>
                  )}
                  {m.pending && m.taskId && (
                    <div className="rounded-control border border-line bg-surface p-3">
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <p className="font-semibold">{m.pending.title}</p>
                        <Badge tone={m.outcome === "confirmed" ? "good" : m.outcome ? "bad" : "warn"}>
                          {m.outcome ?? "waiting for you"}
                        </Badge>
                      </div>
                      <ul className="mb-3 list-disc space-y-0.5 pl-5 text-muted">
                        {m.pending.lines.map((l, j) => (
                          <li key={j}>{l}</li>
                        ))}
                      </ul>
                      {!m.outcome && (
                        <div className="flex gap-2">
                          <Button disabled={busy} onClick={() => decide(i, m.taskId!, "confirm")}>Confirm</Button>
                          <Button disabled={busy} variant="secondary" onClick={() => decide(i, m.taskId!, "cancel")}>Cancel</Button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {busy && <p className="text-sm text-muted">Working…</p>}
            <div ref={endRef} />
          </div>
          <form
            className="flex gap-2 border-t border-line p-3"
            onSubmit={(e) => {
              e.preventDefault();
              void send(input);
            }}
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="e.g. Create a Year 7 maths lesson on fractions"
              className="flex-1 rounded-control border border-line px-3 py-2 text-sm outline-none focus:border-brand"
            />
            <Button disabled={busy || !input.trim()} type="submit">Send</Button>
          </form>
        </section>

        {/* App data */}
        <div className="flex min-h-0 flex-col gap-4 overflow-y-auto">
          <Card title={`Lesson plans (${state?.plans.length ?? 0})`}>
            <div className="space-y-2">
              {state?.plans.length === 0 && <p className="text-sm text-muted">No plans yet.</p>}
              {state?.plans.map((p) => (
                <details key={p.id} className="rounded-control border border-line p-3">
                  <summary className="flex cursor-pointer items-center justify-between gap-2 text-sm">
                    <span className="font-medium">{p.title}</span>
                    <span className="flex items-center gap-1">
                      <Badge tone={p.mine ? "brand" : "neutral"}>{p.mine ? "yours" : p.owner_name}</Badge>
                      <Badge>v{p.version}</Badge>
                    </span>
                  </summary>
                  <div className="mt-2 space-y-1 text-sm text-muted">
                    <p>{p.subject} · {p.year_group}</p>
                    {p.objectives.map((o, i) => <p key={`o${i}`}>• {o}</p>)}
                    {p.activities.map((a, i) => <p key={`a${i}`}>{i + 1}. {a}</p>)}
                  </div>
                </details>
              ))}
            </div>
          </Card>

          <Card title="Assistant tasks" action={<Badge>task state</Badge>}>
            <ul className="space-y-2 text-sm">
              {state?.tasks.length === 0 && <li className="text-muted">No tasks yet.</li>}
              {state?.tasks.map((t) => (
                <li key={t.id} className="flex items-start justify-between gap-2">
                  <span className="min-w-0">
                    <span className="block truncate">{t.request}</span>
                    {t.error && <span className="block text-xs text-bad">{t.error}</span>}
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <span className="text-xs text-muted">{time(t.created_at)}</span>
                    <StatusBadge status={t.status} />
                  </span>
                </li>
              ))}
            </ul>
          </Card>

          <Card title="Audit log" action={<Badge>append-only</Badge>}>
            <ul className="space-y-2 text-sm">
              {state?.audit.length === 0 && <li className="text-muted">Nothing logged yet.</li>}
              {state?.audit.map((a) => (
                <li key={a.id} className="flex items-start justify-between gap-2">
                  <span className="min-w-0">
                    <span className="font-medium">{a.user_name}</span> · {a.action}
                    {(a.details?.reason || a.details?.error) && (
                      <span className="block text-xs text-muted">{a.details.reason ?? a.details.error}</span>
                    )}
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <span className="text-xs text-muted">{time(a.created_at)}</span>
                    <StatusBadge status={a.outcome} />
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
