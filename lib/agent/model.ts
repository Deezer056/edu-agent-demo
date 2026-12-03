import { anthropic } from "@ai-sdk/anthropic";
import { google } from "@ai-sdk/google";
import { openai } from "@ai-sdk/openai";
import type { LanguageModel } from "ai";

/** A thin model layer: switch provider with AI_PROVIDER, no other code changes. */
export function getModel(): LanguageModel {
  const provider = process.env.AI_PROVIDER ?? "openai";
  const override = process.env.AI_MODEL || undefined;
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
