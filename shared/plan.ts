import { z } from "zod";
import type { Plan } from "./types";

const OwnerSchema = z.enum(["redhat", "proposed", "nvidia"]);

export const QuestionSchema = z.object({
  id: z.string().min(1),
  question: z.string().min(1),
  why: z.string().optional(),
  options: z
    .array(z.object({ label: z.string().min(1), value: z.string().min(1) }))
    .max(5)
    .optional()
});

export const AskUserInputSchema = z.object({
  questions: z.array(QuestionSchema).min(1).max(3)
});

export const ProposedSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  when: z.string().default(""),
  summary: z.string().default(""),
  steps: z.array(z.string()).default([])
});

export const StepSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  detail: z.string().default(""),
  agentId: z.string().default("lead"),
  skillId: z.string().nullable().default(null),
  skillName: z.string().nullable().default(null),
  owner: OwnerSchema.nullable().default(null),
  missing: z.boolean().default(false),
  proposed: ProposedSchema.nullable().default(null),
  substeps: z
    .array(
      z.object({
        title: z.string().min(1),
        detail: z.string().default(""),
        skillId: z.string().nullable().default(null)
      })
    )
    .default([]),
  alternatives: z
    .array(
      z.object({
        name: z.string().min(1),
        note: z.string().default(""),
        tradeoff: z.string().default("")
      })
    )
    .default([])
});

export const PlanSchema = z.object({
  title: z.string().min(1),
  summary: z.string().default(""),
  assumptions: z.array(z.string()).default([]),
  agents: z
    .array(
      z.object({
        id: z.string().min(1),
        name: z.string().min(1),
        role: z.string().default(""),
        why: z.string().default("")
      })
    )
    .min(1),
  steps: z.array(StepSchema).min(1),
  missingSkills: z.array(ProposedSchema).default([]),
  risks: z.array(z.string()).default([]),
  nextQuestions: z.array(z.string()).default([])
});

export function normalizePlan(plan: z.infer<typeof PlanSchema>): Plan {
  const agents = plan.agents;
  const agentIds = new Set(agents.map((a) => a.id));
  const steps = plan.steps.map((step) => ({
    ...step,
    agentId: agentIds.has(step.agentId) ? step.agentId : agents[0].id
  }));
  const missing = steps
    .filter((s) => s.missing && s.proposed)
    .map((s) => s.proposed!);
  const merged = [...plan.missingSkills];
  for (const m of missing) {
    if (!merged.some((x) => x.id === m.id)) merged.push(m);
  }
  return { ...plan, steps, missingSkills: merged };
}
