import { describe, expect, it } from "vitest";
import { getTool, tools } from "@/lib/tools/registry";
import { validPlanInput } from "./helpers";

describe("tool registry", () => {
  it("has unique snake_case tool names", () => {
    const names = tools.map((t) => t.name);
    expect(new Set(names).size).toBe(names.length);
    for (const n of names) expect(n).toMatch(/^[a-z]+(_[a-z]+)*$/);
  });

  it("gives every tool a useful description", () => {
    for (const t of tools) expect(t.description.length).toBeGreaterThan(40);
  });

  it("gives every write tool a preview", () => {
    for (const t of tools.filter((t) => t.kind === "write")) {
      expect(typeof (t as { preview?: unknown }).preview).toBe("function");
    }
  });

  it("validates create_lesson_plan input", () => {
    const t = getTool("create_lesson_plan")!;
    expect(t.input.safeParse(validPlanInput).success).toBe(true);
    expect(t.input.safeParse({ ...validPlanInput, objectives: [] }).success).toBe(false);
    expect(t.input.safeParse({ title: "x" }).success).toBe(false);
  });

  it("requires a real id and version to update a plan", () => {
    const t = getTool("update_lesson_plan")!;
    expect(t.input.safeParse({ id: "not-a-uuid", expectedVersion: 1 }).success).toBe(false);
    expect(t.input.safeParse({ id: crypto.randomUUID(), expectedVersion: 1, title: "New title" }).success).toBe(true);
  });
});

describe("model fallback", async () => {
  const { isTemporaryError } = await import("@/lib/agent/model");
  it("treats overload and rate limits as temporary", () => {
    expect(isTemporaryError(new Error("This model is currently experiencing high demand"))).toBe(true);
    expect(isTemporaryError(new Error("429 RESOURCE_EXHAUSTED"))).toBe(true);
    expect(isTemporaryError(new Error("This model models/x is no longer available to new users"))).toBe(true);
    expect(isTemporaryError(new Error("Invalid API key"))).toBe(false);
  });
});
