import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { AskUserInputSchema, PlanSchema, normalizePlan } from "../shared/plan";
import type { PlanEvent, PlanResponse, Session, TraceEntry } from "../shared/types";
import {
  buildSkillLinks,
  catalogIndex,
  enrichPlanSkills,
  getSkill,
  loadSkills,
  searchSkills,
  skillIds
} from "./catalog";
import { config, hasCredentials } from "./config";

const MAX_TOKENS = 16000;
const MAX_ITERATIONS = 10;
const MAX_TOOL_INPUT_RETRIES = 2;

const ProposedJson = {
  type: "object",
  properties: {
    id: { type: "string" },
    name: { type: "string" },
    when: { type: "string" },
    summary: { type: "string" },
    steps: { type: "array", items: { type: "string" } }
  },
  required: ["id", "name"]
} as const;

const StepJson = {
  type: "object",
  properties: {
    id: { type: "string" },
    title: { type: "string" },
    detail: { type: "string" },
    agentId: { type: "string" },
    skillId: { type: ["string", "null"] },
    skillName: { type: ["string", "null"] },
    owner: { type: ["string", "null"], enum: ["redhat", "proposed", "nvidia", null] },
    missing: { type: "boolean" },
    proposed: { ...ProposedJson, type: ["object", "null"] },
    substeps: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          detail: { type: "string" },
          skillId: { type: ["string", "null"] }
        },
        required: ["title"]
      }
    },
    alternatives: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          note: { type: "string" },
          tradeoff: { type: "string" }
        },
        required: ["name"]
      }
    }
  },
  required: ["id", "title", "agentId"]
} as const;

const tools: Anthropic.Tool[] = [
  {
    name: "search_skills",
    description:
      "Search the local physical AI skill catalog by intent, model, dataset, layer or vendor. Returns the best matching skills with their ids. Use several queries before planning.",
    input_schema: {
      type: "object",
      properties: {
        query: { type: "string", description: "What the step needs to do, e.g. 'fine-tune pi0.5 on DROID'" },
        owner: { type: "string", enum: ["redhat", "proposed", "nvidia"] },
        limit: { type: "integer", minimum: 1, maximum: 20 }
      },
      required: ["query"],
      additionalProperties: false
    }
  },
  {
    name: "get_skill",
    description: "Read one skill's full record, including its routing rule and related skills.",
    input_schema: {
      type: "object",
      properties: { id: { type: "string" } },
      required: ["id"],
      additionalProperties: false
    }
  },
  {
    name: "ask_user",
    description:
      "Ask up to three clarifying questions when the answer changes which skills or steps you choose. Do not ask about things you can safely assume and state instead.",
    input_schema: {
      type: "object",
      properties: {
        questions: {
          type: "array",
          minItems: 1,
          maxItems: 3,
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              question: { type: "string" },
              why: { type: "string" },
              options: {
                type: "array",
                maxItems: 5,
                items: {
                  type: "object",
                  properties: { label: { type: "string" }, value: { type: "string" } },
                  required: ["label", "value"]
                }
              }
            },
            required: ["id", "question"]
          }
        }
      },
      required: ["questions"],
      additionalProperties: false
    }
  },
  {
    name: "submit_plan",
    description: "Submit the final step-by-step plan with a skill bound to each step, or an explicit missing-skill proposal.",
    input_schema: {
      type: "object",
      properties: {
        title: { type: "string" },
        summary: { type: "string" },
        assumptions: { type: "array", items: { type: "string" } },
        agents: {
          type: "array",
          minItems: 1,
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              name: { type: "string" },
              role: { type: "string" },
              why: { type: "string" }
            },
            required: ["id", "name"]
          }
        },
        steps: { type: "array", minItems: 1, items: StepJson },
        missingSkills: { type: "array", items: ProposedJson },
        risks: { type: "array", items: { type: "string" } },
        nextQuestions: { type: "array", items: { type: "string" } }
      },
      required: ["title", "agents", "steps"],
      additionalProperties: false
    }
  }
];

function systemPrompt(index: string, counts: string): string {
  return `You are the skill router for a Physical AI platform. Turn a request into an executable plan whose steps are each bound to an agent skill.

THE CATALOG
Every skill has an id and an owner:
- redhat: shipped today in redhat-et/physical-ai-skills.
- proposed: designed by Red Hat but NOT shipped. Bind only when nothing shipped fits.
- nvidia: shipped in NVIDIA's catalogs (470 skills plus 44 Isaac Sim 6.3 skills).
Catalog composition: ${counts}.
This index is a summary. Use search_skills and get_skill to inspect before binding.

PROCESS
1. Interpret the request: goal, robot or body, dataset and format, target model, evaluation criterion, deployment target.
2. If an answer would change which skills or steps you choose (embodiment, dataset format, policy vs vision model, simulation vs real robot, production vs experiment), call ask_user with 1-3 questions. Otherwise proceed and state your assumptions.
3. Research: run several search_skills queries (goal, model, dataset, evaluation, serving) and get_skill on the likely candidates. Prefer the narrowest skill per step. A high-level skill can anchor a step while substeps carry detail.
4. Plan 6-12 steps in execution order. For each step:
   - Bind skillId to a catalog id that covers it, OR set missing=true with proposed={id,name,when,summary,steps}. Never invent a skillId. If no catalog skill covers the step, it is missing.
   - detail says what to do and which components or commands are involved.
   - substeps (0-4) drill into implementation details; each may bind a skillId.
   - alternatives (0-3) capture real choices with tradeoffs, such as Isaac Sim vs MuJoCo, pi0.5 vs GR00T, NIM vs vLLM, LIBERO vs LIBERO-Plus.
5. Assign each step to an agent. Split into multiple agents only when the work separates cleanly (data preparation, training, evaluation, serving, operations). Each agent needs a why that cites the skills or the isolation reason.
6. Include evaluation and human-approval gates when the request implies production use.
7. Submit only through submit_plan. Do not answer in prose.

RULES
- Never use a skill id that search_skills or get_skill did not return.
- Prefer shipped skills (redhat/nvidia) over proposed ones; use proposed only where a real gap exists.
- Be concrete about compatibility: dataset formats (LeRobot v3, DROID RLDS, LIBERO suites), camera counts, action dimensions, model families.
- Put licensing, safety and benchmark-validity risks in risks[].
- If the request is outside Physical AI, submit a plan that says so in summary with a single step marked missing and an out-of-scope explanation.

CATALOG INDEX
${index}`;
}

function questionMessage(question: string): string {
  return `Request: ${question}\n\nBuild the plan using the catalog. Ask clarifying questions only if they change the skill choices.`;
}

type ToolInput = Record<string, unknown>;

export async function runPlanner(
  options: {
    question: string;
    session?: Session;
    answers?: Record<string, string>;
  },
  emit?: (event: PlanEvent) => void
): Promise<PlanResponse> {
  if (!hasCredentials()) {
    throw new Error(
      "No Anthropic credentials. Set ANTHROPIC_API_KEY (or ANTHROPIC_AUTH_TOKEN) and restart the server."
    );
  }
  emit?.({
    type: "status",
    message: options.session?.pendingToolUseId ? "Resuming with your answers" : "Reading the request"
  });
  const client = new Anthropic({
    apiKey: config.apiKey,
    authToken: config.authToken,
    baseURL: config.baseUrl
  });
  const skills = loadSkills();
  const ids = skillIds(skills);
  const counts = ["redhat", "proposed", "nvidia"]
    .map((o) => `${o} ${skills.filter((s) => s.owner === o).length}`)
    .join(" · ");
  const index = catalogIndex(skills);
  const trace: TraceEntry[] = [];
  const usage = { input: 0, output: 0 };

  let messages: Anthropic.MessageParam[];
  if (options.session?.messages?.length) {
    messages = [...(options.session.messages as Anthropic.MessageParam[])];
    if (options.session.pendingToolUseId && options.answers) {
      messages.push({
        role: "user",
        content: [
          {
            type: "tool_result",
            tool_use_id: options.session.pendingToolUseId,
            content: JSON.stringify({ answers: options.answers })
          }
        ]
      });
    }
  } else {
    messages = [{ role: "user", content: questionMessage(options.question) }];
  }

  let jsonRetries = 0;
  const seenTitles = new Set<string>();

  for (let iteration = 0; iteration < MAX_ITERATIONS; iteration++) {
    const stream = client.messages.stream({
      model: config.model,
      max_tokens: MAX_TOKENS,
      tools,
      messages,
      system: systemPrompt(index, counts)
    });

    let message: Anthropic.Message;
    let partial = "";
    let currentTool: string | null = null;
    try {
      for await (const event of stream) {
        if (event.type === "content_block_start" && event.content_block.type === "tool_use") {
          currentTool = event.content_block.name;
          partial = "";
          if (currentTool === "submit_plan") seenTitles.clear();
          if (currentTool === "submit_plan" || currentTool === "ask_user") {
            emit?.({ type: "tool", name: currentTool });
          }
        } else if (event.type === "content_block_delta") {
          const delta = event.delta;
          if (delta.type === "thinking_delta") {
            emit?.({ type: "thinking", text: delta.thinking });
          } else if (delta.type === "text_delta") {
            emit?.({ type: "note", text: delta.text });
          } else if (delta.type === "input_json_delta") {
            partial += delta.partial_json;
            if (currentTool === "submit_plan") emitStepTitles(partial, seenTitles, emit);
          }
        }
      }
      message = await stream.finalMessage();
      jsonRetries = 0;
    } catch (err) {
      if (err instanceof Anthropic.APIError || jsonRetries++ >= MAX_TOOL_INPUT_RETRIES) throw err;
      trace.push({ tool: "retry", input: "tool input parse failure", result: "re-issued turn" });
      continue;
    }

    usage.input += message.usage?.input_tokens ?? 0;
    usage.output += message.usage?.output_tokens ?? 0;

    if (message.stop_reason === "refusal") {
      throw new Error("The model declined this request. Try rephrasing it.");
    }
    if (message.stop_reason === "max_tokens") {
      throw new Error("The plan was cut off at the token limit. Try a narrower question.");
    }
    if (message.stop_reason === "pause_turn") {
      messages.push({ role: "assistant", content: message.content });
      continue;
    }

    const toolUses = message.content.filter((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
    if (toolUses.length === 0) {
      throw new Error("The model answered without submitting a plan. Try again.");
    }

    messages.push({ role: "assistant", content: message.content });

    const ask = toolUses.find((t) => t.name === "ask_user");
    if (ask) {
      const parsed = AskUserInputSchema.safeParse(ask.input);
      if (!parsed.success) {
        messages.push({
          role: "user",
          content: [
            {
              type: "tool_result",
              tool_use_id: ask.id,
              is_error: true,
              content: "Invalid ask_user input. Questions need an id and question; options are optional."
            }
          ]
        });
        continue;
      }
      trace.push({ tool: "ask_user", input: `${parsed.data.questions.length} question(s)`, result: "waiting for answers" });
      const session = { messages, pendingToolUseId: ask.id };
      emit?.({ type: "needs_input", questions: parsed.data.questions, session, trace });
      return {
        status: "needs_input",
        questions: parsed.data.questions,
        session,
        trace
      };
    }

    const submit = toolUses.find((t) => t.name === "submit_plan");
    if (submit) {
      const parsed = PlanSchema.safeParse(submit.input);
      if (!parsed.success) {
        const issues = parsed.error.issues
          .slice(0, 6)
          .map((i) => `${i.path.join(".")}: ${i.message}`)
          .join("; ");
        messages.push({
          role: "user",
          content: [
            {
              type: "tool_result",
              tool_use_id: submit.id,
              is_error: true,
              content: `Invalid plan: ${issues}. Fix and call submit_plan again.`
            }
          ]
        });
        continue;
      }

      const plan = parsed.data;
      const unknown = plan.steps
        .map((s) => s.skillId)
        .filter((id): id is string => Boolean(id) && !ids.has(id as string));
      const unbound = plan.steps.filter((s) => !s.skillId && !s.missing);
      if (unknown.length || unbound.length) {
        const reason = [
          unknown.length ? `Unknown skillId(s): ${[...new Set(unknown)].join(", ")}. Use search_skills or get_skill.` : "",
          unbound.length ? `Steps without a skill must set missing=true and include a proposed skill: ${unbound.map((s) => s.id).join(", ")}.` : ""
        ]
          .filter(Boolean)
          .join(" ");
        messages.push({
          role: "user",
          content: [{ type: "tool_result", tool_use_id: submit.id, is_error: true, content: reason }]
        });
        continue;
      }

      const normalized = normalizePlan(plan);
      normalized.steps = enrichPlanSkills(skills, normalized.steps);
      const links = buildSkillLinks(skills, normalized.steps);
      trace.push({ tool: "submit_plan", input: `${normalized.steps.length} steps`, result: "validated" });
      const envelope = {
        status: "plan" as const,
        plan: normalized,
        links,
        trace,
        usage,
        model: config.model,
        catalogCount: skills.length
      };
      emit?.({ type: "plan", envelope });
      return envelope;
    }

    const results: Anthropic.ToolResultBlockParam[] = [];
    for (const tool of toolUses) {
      if (tool.name === "search_skills") {
        const input = tool.input as ToolInput;
        const query = typeof input.query === "string" ? input.query : "";
        const owner = input.owner === "redhat" || input.owner === "proposed" || input.owner === "nvidia" ? input.owner : undefined;
        const limit = typeof input.limit === "number" ? input.limit : 8;
        const matches = searchSkills(skills, { query, owner, limit });
        trace.push({ tool: "search_skills", input: query, result: `${matches.length} match(es)` });
        emit?.({
          type: "search",
          query,
          matches: matches.map((m) => ({ id: m.id, name: m.name, owner: m.owner }))
        });
        results.push({
          type: "tool_result",
          tool_use_id: tool.id,
          content: JSON.stringify({ query, matches })
        });
      } else if (tool.name === "get_skill") {
        const input = tool.input as ToolInput;
        const id = typeof input.id === "string" ? input.id : "";
        const skill = getSkill(skills, id);
        trace.push({ tool: "get_skill", input: id, result: skill ? "found" : "not found" });
        if (skill) emit?.({ type: "skill", id: skill.id, name: skill.name, owner: skill.owner });
        results.push({
          type: "tool_result",
          tool_use_id: tool.id,
          is_error: !skill,
          content: skill ? JSON.stringify(skill) : `No skill with id ${id}`
        });
      } else {
        results.push({
          type: "tool_result",
          tool_use_id: tool.id,
          is_error: true,
          content: `Unknown tool: ${tool.name}`
        });
      }
    }
    messages.push({ role: "user", content: results });
  }

  throw new Error("The planner exceeded its tool-use budget. Try a narrower question.");
}

function emitStepTitles(partial: string, seen: Set<string>, emit?: (event: PlanEvent) => void): void {
  if (!emit) return;
  for (const object of topLevelStepObjects(partial)) {
    const title = objectTitle(object);
    if (title && title.length > 2 && !seen.has(title)) {
      seen.add(title);
      emit({ type: "step", title });
    }
  }
}

function topLevelStepObjects(partial: string): string[] {
  const start = partial.indexOf('"steps"');
  if (start < 0) return [];
  const arr = partial.indexOf("[", start);
  if (arr < 0) return [];
  const objects: string[] = [];
  let depth = 0;
  let inString = false;
  let escaped = false;
  let objectStart = -1;
  for (let i = arr + 1; i < partial.length; i++) {
    const ch = partial[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === "{") {
      if (depth === 0) objectStart = i;
      depth++;
    } else if (ch === "}") {
      depth--;
      if (depth === 0 && objectStart >= 0) {
        objects.push(partial.slice(objectStart, i + 1));
        objectStart = -1;
      }
    } else if (ch === "]" && depth === 0) {
      break;
    }
  }
  return objects;
}

function objectTitle(object: string): string | null {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = 0; i < object.length; i++) {
    const ch = object[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      if (depth === 1 && object.startsWith('"title"', i)) {
        const colon = object.indexOf(":", i + 7);
        if (colon < 0) return null;
        let j = colon + 1;
        while (j < object.length && /\s/.test(object[j])) j++;
        if (object[j] !== '"') return null;
        j++;
        let value = "";
        let esc = false;
        for (; j < object.length; j++) {
          const c = object[j];
          if (esc) {
            value += c;
            esc = false;
          } else if (c === "\\") {
            esc = true;
          } else if (c === '"') {
            return value;
          } else {
            value += c;
          }
        }
        return null;
      }
      inString = true;
    } else if (ch === "{") {
      depth++;
    } else if (ch === "}") {
      depth--;
    }
  }
  return null;
}
