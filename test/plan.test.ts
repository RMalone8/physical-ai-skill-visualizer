import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PlanSchema, normalizePlan } from "../shared/plan";

const here = path.dirname(fileURLToPath(import.meta.url));
const fixture = JSON.parse(fs.readFileSync(path.join(here, "..", "public", "preview-plan.json"), "utf8"));

test("the preview plan satisfies the plan schema", () => {
  const parsed = PlanSchema.safeParse(fixture.plan);
  assert.ok(parsed.success, parsed.success ? "" : JSON.stringify(parsed.error.issues, null, 2));
});

test("missing steps carry a proposed skill and are merged into missingSkills", () => {
  const plan = normalizePlan(PlanSchema.parse(fixture.plan));
  const missingSteps = plan.steps.filter((s) => s.missing);
  assert.ok(missingSteps.length > 0);
  for (const step of missingSteps) {
    assert.ok(step.proposed, `${step.id} is missing but has no proposed skill`);
  }
  for (const step of missingSteps) {
    assert.ok(
      plan.missingSkills.some((m) => m.id === step.proposed!.id),
      `${step.proposed!.id} was not merged into missingSkills`
    );
  }
});

test("unknown agent ids fall back to the first agent", () => {
  const raw = structuredClone(fixture.plan);
  raw.steps[0].agentId = "ghost";
  const plan = normalizePlan(PlanSchema.parse(raw));
  assert.equal(plan.steps[0].agentId, plan.agents[0].id);
});

test("a step with neither a skill nor a missing flag is detectable", () => {
  const raw = structuredClone(fixture.plan);
  raw.steps[0].skillId = null;
  raw.steps[0].missing = false;
  const plan = PlanSchema.parse(raw);
  const unbound = plan.steps.filter((s) => !s.skillId && !s.missing);
  assert.equal(unbound.length, 1);
});
