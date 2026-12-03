import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod";

/** Everything a tool needs to run. `db` is the logged-in user's Supabase client. */
export type ToolContext = {
  db: SupabaseClient;
  userId: string;
};

export type ToolResult =
  | { ok: true; data: unknown; targetId?: string }
  | { ok: false; error: string; denied?: boolean };

/** What the user sees on the Confirm card before a write happens. */
export type Preview = {
  title: string;
  lines: string[];
};

type BaseTool<S extends z.ZodTypeAny> = {
  name: string;
  /** Shown to the AI model. Say what the tool does and when to use it. */
  description: string;
  /** Every input is validated against this schema, both when proposed and again on Confirm. */
  input: S;
  run: (ctx: ToolContext, input: z.infer<S>) => Promise<ToolResult>;
};

/** Read tools run immediately: they cannot change data. */
export type ReadTool<S extends z.ZodTypeAny = z.ZodTypeAny> = BaseTool<S> & { kind: "read" };

/** Write tools never run straight away. They are proposed, previewed, and only run after Confirm. */
export type WriteTool<S extends z.ZodTypeAny = z.ZodTypeAny> = BaseTool<S> & {
  kind: "write";
  preview: (input: z.infer<S>) => Preview;
  /**
   * Optional early permission check, so the assistant can explain a refusal
   * before proposing anything. Return a reason to refuse, or null to allow.
   * The database (RLS) still enforces permissions on execute either way.
   */
  check?: (ctx: ToolContext, input: z.infer<S>) => Promise<string | null>;
};

export type AnyTool = ReadTool | WriteTool;

export function defineReadTool<S extends z.ZodTypeAny>(t: Omit<ReadTool<S>, "kind">): ReadTool<S> {
  return { kind: "read", ...t };
}

export function defineWriteTool<S extends z.ZodTypeAny>(t: Omit<WriteTool<S>, "kind">): WriteTool<S> {
  return { kind: "write", ...t };
}

/** A write the assistant has proposed and that is waiting for the user. */
export type PendingAction = {
  tool: string;
  input: unknown;
  preview: Preview;
};
