import { MockLanguageModelV2 } from "ai/test";
import { describe, expect, it, vi } from "vitest";
import { runAgent } from "@/lib/agent/run";
import { createLessonPlan, getLessonPlans } from "@/lib/tools/lessonPlans";
import { fakeDb, validPlanInput } from "./helpers";

const usage = { inputTokens: 10, outputTokens: 10, totalTokens: 20 };

function modelThatCalls(toolName: string, input: unknown, finalText: string) {
  return new MockLanguageModelV2({
    doGenerate: [
      {
        content: [{ type: "tool-call", toolCallId: "c1", toolName, input: JSON.stringify(input) }],
        finishReason: "tool-calls",
        usage,
        warnings: [],
      },
      { content: [{ type: "text", text: finalText }], finishReason: "stop", usage, warnings: [] },
    ],
  });
}

describe("agent", () => {
  it("captures a write as a pending action instead of executing it", async () => {
    const run = vi.spyOn(createLessonPlan, "run");
    const { db } = fakeDb({ data: null, error: null });

    const out = await runAgent({
      ctx: { db, userId: "u1" },
      model: modelThatCalls("create_lesson_plan", validPlanInput, "I've drafted it. Please confirm."),
      messages: [{ role: "user", content: "Make a photosynthesis plan" }],
    });

    expect(run).not.toHaveBeenCalled(); // nothing saved
    expect(out.pending?.tool).toBe("create_lesson_plan");
    expect(out.pending?.preview.title).toContain("Photosynthesis basics");
    expect(out.text).toContain("confirm");
    run.mockRestore();
  });

  it("runs read tools straight away", async () => {
    const run = vi.spyOn(getLessonPlans, "run");
    const { db } = fakeDb({ data: [], error: null });

    const out = await runAgent({
      ctx: { db, userId: "u1" },
      model: modelThatCalls("get_lesson_plans", {}, "There are no plans yet."),
      messages: [{ role: "user", content: "What plans do we have?" }],
    });

    expect(run).toHaveBeenCalledOnce();
    expect(out.pending).toBeNull();
    run.mockRestore();
  });
});
