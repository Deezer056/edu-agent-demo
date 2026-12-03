import { z } from "zod";
import { defineReadTool, defineWriteTool } from "./types";

const PLAN_COLUMNS = "id, title, subject, year_group, objectives, activities, owner_id, version, updated_at";

export const getLessonPlans = defineReadTool({
  name: "get_lesson_plans",
  description:
    "List lesson plans in the teacher's school. Use it to find a plan before editing it, or when the teacher asks what plans exist. Can filter by subject or a word in the title.",
  input: z.object({
    subject: z.string().optional().describe("Filter by subject, e.g. Biology"),
    search: z.string().optional().describe("A word that appears in the title"),
    onlyMine: z.boolean().optional().describe("Only plans owned by the current teacher"),
  }),
  async run({ db, userId }, input) {
    let query = db.from("lesson_plans").select(PLAN_COLUMNS).order("updated_at", { ascending: false }).limit(20);
    if (input.subject) query = query.ilike("subject", input.subject);
    if (input.search) query = query.ilike("title", `%${input.search}%`);
    if (input.onlyMine) query = query.eq("owner_id", userId);
    const { data, error } = await query;
    if (error) return { ok: false, error: error.message };
    return {
      ok: true,
      data: data.map((p) => ({ ...p, ownedByCurrentUser: p.owner_id === userId })),
    };
  },
});

const planFields = {
  title: z.string().min(3).max(120),
  subject: z.string().min(2).max(60),
  yearGroup: z.string().min(2).max(30).describe("e.g. Year 9"),
  objectives: z.array(z.string().min(3).max(200)).min(1).max(6),
  activities: z.array(z.string().min(3).max(300)).min(1).max(8),
};

export const createLessonPlan = defineWriteTool({
  name: "create_lesson_plan",
  description:
    "Create a new lesson plan owned by the current teacher. Draft clear learning objectives and a short sequence of activities.",
  input: z.object(planFields),
  preview: (input) => ({
    title: `Create lesson plan: ${input.title}`,
    lines: [
      `${input.subject} · ${input.yearGroup}`,
      ...input.objectives.map((o) => `Objective: ${o}`),
      ...input.activities.map((a, i) => `Activity ${i + 1}: ${a}`),
    ],
  }),
  async run({ db }, input) {
    const { data, error } = await db
      .from("lesson_plans")
      .insert({
        title: input.title,
        subject: input.subject,
        year_group: input.yearGroup,
        objectives: input.objectives,
        activities: input.activities,
      })
      .select("id")
      .single();
    if (error) return { ok: false, error: error.message, denied: error.code === "42501" };
    return { ok: true, data: { id: data.id }, targetId: data.id };
  },
});

export const updateLessonPlan = defineWriteTool({
  name: "update_lesson_plan",
  description:
    "Change an existing lesson plan's title, objectives or activities. Look the plan up with get_lesson_plans first to get its id and current version. Send the full new list when changing objectives or activities.",
  input: z.object({
    id: z.string().uuid(),
    expectedVersion: z.number().int().positive().describe("The plan's current version, from get_lesson_plans"),
    title: planFields.title.optional(),
    objectives: planFields.objectives.optional(),
    activities: planFields.activities.optional(),
  }),
  preview: (input) => ({
    title: `Update lesson plan`,
    lines: [
      ...(input.title ? [`New title: ${input.title}`] : []),
      ...(input.objectives ?? []).map((o) => `Objective: ${o}`),
      ...(input.activities ?? []).map((a, i) => `Activity ${i + 1}: ${a}`),
    ],
  }),
  async check({ db, userId }, input) {
    const { data } = await db.from("lesson_plans").select("owner_id").eq("id", input.id).maybeSingle();
    if (!data) return "I can't find that lesson plan.";
    if (data.owner_id !== userId) {
      const { data: me } = await db.from("profiles").select("role").eq("id", userId).single();
      if (me?.role !== "admin") return "You don't have permission to edit this plan: it belongs to another teacher.";
    }
    return null;
  },
  async run({ db }, input) {
    const changes: Record<string, unknown> = { updated_at: new Date().toISOString(), version: input.expectedVersion + 1 };
    if (input.title) changes.title = input.title;
    if (input.objectives) changes.objectives = input.objectives;
    if (input.activities) changes.activities = input.activities;

    // The version check stops two edits silently overwriting each other.
    // RLS makes the update match zero rows if this user may not edit the plan.
    const { data, error } = await db
      .from("lesson_plans")
      .update(changes)
      .eq("id", input.id)
      .eq("version", input.expectedVersion)
      .select("id");
    if (error) return { ok: false, error: error.message };
    if (data.length === 1) return { ok: true, data: { id: input.id }, targetId: input.id };

    const { data: row } = await db.from("lesson_plans").select("version").eq("id", input.id).maybeSingle();
    if (row && row.version !== input.expectedVersion) {
      return { ok: false, error: "This plan was changed by someone else since it was read. Please review it again." };
    }
    return { ok: false, denied: true, error: "Permission denied: the database only lets the owner edit this plan." };
  },
});
