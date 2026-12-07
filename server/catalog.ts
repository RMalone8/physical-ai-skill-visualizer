import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Owner, Skill } from "../shared/types";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA = path.join(ROOT, "data");
const BASE_FILE = path.join(DATA, "skills.json");
const CUSTOM_FILE = path.join(DATA, "custom-skills.json");

function readJson<T>(file: string, fallback: T): T {
  if (!fs.existsSync(file)) return fallback;
  return JSON.parse(fs.readFileSync(file, "utf8")) as T;
}

function validate(skills: Skill[]): Skill[] {
  const ids = new Set<string>();
  for (const s of skills) {
    if (!s.id || !s.name || !s.when || !s.summary) {
      throw new Error(`Skill ${s.id ?? "(missing id)"} is missing required fields`);
    }
    if (ids.has(s.id)) throw new Error(`Duplicate skill id: ${s.id}`);
    ids.add(s.id);
  }
  for (const s of skills) {
    for (const r of s.related ?? []) {
      if (!ids.has(r)) throw new Error(`Skill ${s.id} relates to unknown id ${r}`);
    }
  }
  return skills;
}

export function loadSkills(): Skill[] {
  const base = readJson<Skill[]>(BASE_FILE, []);
  const custom = readJson<Skill[]>(CUSTOM_FILE, []);
  return validate([...base, ...custom]);
}

export function catalogIndex(skills: Skill[]): string {
  return skills
    .map((s) => {
      const tags = (s.tags ?? []).join(", ");
      return `- ${s.id} | ${s.name} | ${s.owner} | ${s.layer}/${s.stage} | when: ${s.when}${tags ? ` | tags: ${tags}` : ""}`;
    })
    .join("\n");
}

export interface SearchInput {
  query: string;
  owner?: Owner;
  limit?: number;
}

export function searchSkills(skills: Skill[], input: SearchInput) {
  const q = input.query.toLowerCase();
  const tokens = q.split(/[^a-z0-9.+#]+/i).filter((t) => t.length > 2);
  const scored = skills
    .filter((s) => !input.owner || s.owner === input.owner)
    .map((s) => {
      const name = s.name.toLowerCase();
      const tags = (s.tags ?? []).join(" ").toLowerCase();
      const when = s.when.toLowerCase();
      const summary = s.summary.toLowerCase();
      let score = 0;
      if (name.includes(q)) score += 8;
      for (const t of tokens) {
        if (name.includes(t)) score += 4;
        if (tags.includes(t)) score += 3;
        if (when.includes(t)) score += 2;
        if (summary.includes(t)) score += 1;
        if (s.stage.toLowerCase().includes(t) || s.layer.toLowerCase().includes(t)) score += 1;
      }
      return { s, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.s.name.localeCompare(b.s.name))
    .slice(0, Math.min(input.limit ?? 8, 20));

  return scored.map(({ s, score }) => ({
    id: s.id,
    name: s.name,
    owner: s.owner,
    layer: s.layer,
    stage: s.stage,
    when: s.when,
    summary: s.summary,
    tags: s.tags ?? [],
    score
  }));
}

export function getSkill(skills: Skill[], id: string) {
  const skill = skills.find((s) => s.id === id);
  if (!skill) return null;
  const related = (skill.related ?? [])
    .map((r) => skills.find((s) => s.id === r))
    .filter((s): s is Skill => Boolean(s))
    .map((s) => ({ id: s.id, name: s.name, owner: s.owner, when: s.when }));
  return { ...skill, relatedSkills: related };
}

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export interface NewSkillInput {
  name: string;
  when: string;
  summary: string;
  steps?: string[];
  owner?: Owner;
  tags?: string[];
  layer?: Skill["layer"];
  stage?: string;
  id?: string;
}

export function addCustomSkill(input: NewSkillInput): Skill {
  const base = loadSkills();
  const owner: Owner = input.owner ?? "proposed";
  const id = slugify(input.id || input.name);
  if (!id) throw new Error("Skill name must contain letters or digits");
  if (base.some((s) => s.id === id)) throw new Error(`Skill id already exists: ${id}`);
  if (!input.when.trim() || !input.summary.trim()) throw new Error("when and summary are required");

  const skill: Skill = {
    id,
    name: input.name.trim(),
    owner,
    layer: input.layer ?? "Model",
    stage: input.stage ?? "Fine-Tune",
    when: input.when.trim(),
    summary: input.summary.trim() + (input.steps?.length ? ` Steps: ${input.steps.join("; ")}` : ""),
    tags: input.tags ?? ["custom"],
    related: [],
    source: "created in Skill Web"
  };

  const custom = readJson<Skill[]>(CUSTOM_FILE, []);
  custom.push(skill);
  fs.mkdirSync(DATA, { recursive: true });
  fs.writeFileSync(CUSTOM_FILE, JSON.stringify(custom, null, 2) + "\n");
  return skill;
}

export function enrichPlanSkills<
  T extends { skillId: string | null; skillName: string | null; owner: Owner | null }
>(skills: Skill[], steps: T[]): T[] {
  return steps.map((step) => {
    if (!step.skillId) return step;
    const skill = skills.find((s) => s.id === step.skillId);
    if (!skill) return step;
    return {
      ...step,
      skillName: skill.name,
      owner: skill.owner,
      layer: skill.layer,
      stage: skill.stage
    } as T;
  });
}

export function skillIds(skills: Skill[]): Set<string> {
  return new Set(skills.map((s) => s.id));
}

const LAYER_RANK: Record<Skill["layer"], number> = {
  Data: 0,
  Model: 1,
  Serving: 2,
  Operations: 3
};

const STAGE_RANK: Record<string, number> = {
  Ingest: 0,
  Curate: 1,
  Augment: 2,
  Label: 3,
  Select: 0,
  "Fine-Tune": 1,
  Optimize: 2,
  Evaluate: 3,
  Deploy: 0,
  Infer: 1,
  "Post-Process": 2,
  Deliver: 3,
  Orchestrate: 0,
  Monitor: 1,
  "Detect Drift": 2,
  "Trigger Improvement": 3
};

function orderKey(skill: Skill): [number, number, string] {
  return [LAYER_RANK[skill.layer], STAGE_RANK[skill.stage] ?? 9, skill.id];
}

function comesBefore(a: Skill, b: Skill): boolean {
  const [al, as, ai] = orderKey(a);
  const [bl, bs, bi] = orderKey(b);
  if (al !== bl) return al < bl;
  if (as !== bs) return as < bs;
  return ai < bi;
}

/**
 * The skill web is a DAG: every edge points forward through the pipeline
 * (Data -> Model -> Serving -> Operations, stage order within a layer).
 * Reference relations that would point backwards or sideways are dropped,
 * which keeps the graph acyclic and the direction meaningful.
 */
export function buildSkillLinks(
  skills: Skill[],
  steps: { skillId: string | null }[]
): { from: string; to: string; kind: "reference" }[] {
  const used = new Map<string, Skill>();
  for (const step of steps) {
    if (!step.skillId || used.has(step.skillId)) continue;
    const skill = skills.find((s) => s.id === step.skillId);
    if (skill) used.set(skill.id, skill);
  }

  const links: { from: string; to: string; kind: "reference" }[] = [];
  const seen = new Set<string>();

  for (const skill of used.values()) {
    for (const relatedId of skill.related ?? []) {
      const other = used.get(relatedId);
      if (!other) continue;
      const [from, to] = comesBefore(skill, other) ? [skill, other] : [other, skill];
      const key = `${from.id}->${to.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      links.push({ from: from.id, to: to.id, kind: "reference" });
    }
  }
  return links;
}
