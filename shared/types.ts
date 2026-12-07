export type Owner = "redhat" | "proposed" | "nvidia";
export type Layer = "Data" | "Model" | "Serving" | "Operations";

export interface Skill {
  id: string;
  name: string;
  owner: Owner;
  layer: Layer;
  stage: string;
  when: string;
  summary: string;
  inputs?: string[];
  outputs?: string[];
  tags?: string[];
  related?: string[];
  source?: string;
  count?: number;
}

export interface QuestionOption {
  label: string;
  value: string;
}

export interface Question {
  id: string;
  question: string;
  why?: string;
  options?: QuestionOption[];
}

export interface SubStep {
  title: string;
  detail: string;
  skillId: string | null;
}

export interface Alternative {
  name: string;
  note: string;
  tradeoff: string;
}

export interface ProposedSkill {
  id: string;
  name: string;
  when: string;
  summary: string;
  steps: string[];
}

export interface PlanStep {
  id: string;
  title: string;
  detail: string;
  agentId: string;
  skillId: string | null;
  skillName: string | null;
  owner: Owner | null;
  missing: boolean;
  proposed: ProposedSkill | null;
  substeps: SubStep[];
  alternatives: Alternative[];
  layer?: Layer | null;
  stage?: string | null;
}

export interface Agent {
  id: string;
  name: string;
  role: string;
  why: string;
}

export interface Plan {
  title: string;
  summary: string;
  assumptions: string[];
  agents: Agent[];
  steps: PlanStep[];
  missingSkills: ProposedSkill[];
  risks: string[];
  nextQuestions: string[];
}

export interface TraceEntry {
  tool: string;
  input: string;
  result: string;
}

export interface Session {
  messages: unknown[];
  pendingToolUseId?: string;
}

export interface SkillLink {
  from: string;
  to: string;
  kind: "reference";
}

export interface PlanEnvelope {
  status: "plan";
  plan: Plan;
  links: SkillLink[];
  trace: TraceEntry[];
  usage: { input: number; output: number };
  model: string;
  catalogCount: number;
}

export interface NeedsInputEnvelope {
  status: "needs_input";
  questions: Question[];
  session: Session;
  trace: TraceEntry[];
}

export type PlanResponse = PlanEnvelope | NeedsInputEnvelope;

export interface SearchMatch {
  id: string;
  name: string;
  owner: Owner;
}

export type PlanEvent =
  | { type: "status"; message: string }
  | { type: "thinking"; text: string }
  | { type: "note"; text: string }
  | { type: "tool"; name: string }
  | { type: "search"; query: string; matches: SearchMatch[] }
  | { type: "skill"; id: string; name: string; owner: Owner }
  | { type: "step"; title: string }
  | { type: "plan"; envelope: PlanEnvelope }
  | { type: "needs_input"; questions: Question[]; session: Session; trace: TraceEntry[] }
  | { type: "error"; message: string };
