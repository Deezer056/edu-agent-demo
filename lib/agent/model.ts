import { anthropic } from "@ai-sdk/anthropic";
import { google } from "@ai-sdk/google";
import { openai } from "@ai-sdk/openai";
import type { LanguageModel } from "ai";

/**
 * Models to try, in order. AI_MODEL can hold a comma-separated list, e.g.
 * "gemini-3.6-flash,gemini-2.5-flash-lite": if the first is overloaded the
 * next one is used, so a busy provider doesn't break a live session.
 */
export function getModels(): LanguageModel[] {
  const names = (process.env.AI_MODEL ?? "").split(",").map((m) => m.trim()).filter(Boolean);
  return names.length ? names.map((n) => getModel(n)) : [getModel()];
}

/** True for provider errors worth trying the next model for: overloaded, rate-limited, or model retired/not found. */
export function isTemporaryError(e: unknown): boolean {
  const text = e instanceof Error ? `${e.message} ${String((e as { cause?: unknown }).cause ?? "")}` : String(e);
  return /high demand|overloaded|unavailable|rate limit|resource_exhausted|no longer available|not found|not supported|429|404|503|529/i.test(text);
}

/** A thin model layer: switch provider with AI_PROVIDER, no other code changes. */
export function getModel(name?: string): LanguageModel {
  const provider = process.env.AI_PROVIDER ?? "openai";
  const override = name || undefined;
  switch (provider) {
    case "anthropic":
      return anthropic(override ?? "claude-haiku-4-5");
    case "google":
      return google(override ?? "gemini-2.5-flash");
    case "openai":
      return openai(override ?? "gpt-4o-mini");
    default:
      throw new Error(`Unknown AI_PROVIDER "${provider}". Use openai, anthropic or google.`);
  }
}
