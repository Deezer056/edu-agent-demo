import type { AnyTool } from "./types";
import { createLessonPlan, getLessonPlans, updateLessonPlan } from "./lessonPlans";

/**
 * The single list of actions the assistant can take.
 * To add a capability: write the tool (see AGENTS.md), add it here, add tests.
 * Nothing outside this list can be called by the AI model.
 */
export const tools: AnyTool[] = [getLessonPlans, createLessonPlan, updateLessonPlan];

export function getTool(name: string): AnyTool | undefined {
  return tools.find((t) => t.name === name);
}
