import test from "node:test";
import assert from "node:assert/strict";
import { getSkill, loadSkills, searchSkills } from "../server/catalog";

test("catalog loads and is internally consistent", () => {
  const skills = loadSkills();
  assert.ok(skills.length >= 40, `expected at least 40 skills, got ${skills.length}`);
  const ids = new Set(skills.map((s) => s.id));
  assert.equal(ids.size, skills.length, "skill ids must be unique");
  for (const skill of skills) {
    assert.ok(skill.when.length > 0, `${skill.id} needs a routing rule`);
    for (const related of skill.related ?? []) {
      assert.ok(ids.has(related), `${skill.id} relates to unknown ${related}`);
    }
  }
  for (const owner of ["redhat", "proposed", "nvidia"] as const) {
    assert.ok(skills.some((s) => s.owner === owner), `catalog is missing ${owner} skills`);
  }
});

test("search finds the DROID path", () => {
  const skills = loadSkills();
  const results = searchSkills(skills, { query: "droid le robot conversion", limit: 10 });
  const ids = results.map((r) => r.id);
  assert.ok(
    ids.includes("proposed-droid-converter") || ids.includes("redhat-datasets"),
    `expected a DROID or dataset skill, got ${ids.join(", ")}`
  );
});

test("search respects the owner filter", () => {
  const skills = loadSkills();
  const results = searchSkills(skills, { query: "fine-tune policy", owner: "nvidia", limit: 10 });
  assert.ok(results.length > 0);
  assert.ok(results.every((r) => r.owner === "nvidia"));
});

test("get_skill returns related skills and rejects unknown ids", () => {
  const skills = loadSkills();
  const skill = getSkill(skills, "redhat-fine-tuning");
  assert.ok(skill);
  assert.ok(Array.isArray(skill.relatedSkills));
  assert.equal(getSkill(skills, "does-not-exist"), null);
});
