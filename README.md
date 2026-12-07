# Skill Web — physical AI skills visualizer

Ask a physical AI question; an agent searches a skill catalog, asks what it needs, and returns a checklist where every step is bound to a skill — or marked as a skill that should exist. The plan is rendered as a drill-down checklist and the skill web subgraph it used.

The catalog is modeled as a **directed acyclic graph**. Nodes are skills: each holds domain knowledge for one specific thing and is an entry point into the pathways it references. Edges are references/dependencies and always point forward through the pipeline (Data → Model → Serving → Operations, then stage order within a layer), so the graph stays acyclic. The planner loads only the skills it needs; the UI draws the subgraph it used with solid plan-order edges and dashed reference edges.

## What it does

1. You ask something like "fine-tune pi0.5 on a DROID dataset, evaluate it, then serve it."
2. The planner (a model behind an Anthropic-compatible endpoint) searches the local skill catalog with tools, reading only the skills it needs.
3. If the answer changes the skill choice (embodiment, dataset format, production vs experiment), it asks up to three questions first.
4. It submits a plan: 6–12 ordered steps, each bound to a catalog skill id, grouped under agents that separate cleanly (data, training, evaluation, serving).
5. Steps with no matching skill carry a dashed **missing** chip and a proposed skill definition. Click it to create the skill; it is saved to the catalog and used by later runs.
6. Steps can expand into substeps and implementation alternatives (Isaac Sim vs MuJoCo, LoRA vs full fine-tune, offline eval vs RoboArena).

Plan-only by design: this app never runs cluster workloads.

## Run it

```bash
npm install
export ANTHROPIC_API_KEY=...   # server-side only
npm run dev
```

- UI: http://localhost:5173
- API: http://localhost:8787
- The dev server proxies `/api` to the API.

Production build:

```bash
npm run build
npm start          # serves dist + API on http://localhost:8787
```

### Configuration

All configuration is server-side environment, except `APP_BASE_PATH`, which also affects the client build.

| Variable | Default | What it does |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | — | API key for the endpoint. |
| `ANTHROPIC_AUTH_TOKEN` | — | Bearer token alternative for gateways; used when no API key is set. |
| `ANTHROPIC_BASE_URL` | `https://api.anthropic.com` | Alternate Anthropic-compatible endpoint. Point it at the origin or gateway prefix that sits **in front of** `/v1` — the SDK appends `/v1/messages`. A trailing slash is trimmed. |
| `ANTHROPIC_MODEL` | `rits/deepseek-ai/DeepSeek-V4.1-Flash-1017` | Model id to request; must exist at the configured endpoint. Any provider the gateway serves works. |
| `PORT` | `8787` | API / production server port. |
| `APP_BASE_PATH` | `/` | Serve UI and API under a path prefix, e.g. `/skill-web`. Set it for **both** the build and the runtime so Vite's asset base and Express' mount agree. |

The UI shows the configured model in the top bar, plus a `gateway · host` pill when `ANTHROPIC_BASE_URL` is not the default. `GET /api/health` reports the resolved model, endpoint host, auth mode and base path.

```bash
# behind a path prefix
export APP_BASE_PATH=/skill-web
export ANTHROPIC_BASE_URL=https://llm-gateway.internal.example.com/anthro
export ANTHROPIC_AUTH_TOKEN=...
npm run build && npm start   # http://localhost:8787/skill-web/
```

### Mock Mode (no model calls)

The **Mock Mode** button in the top-right runs a fully scripted walkthrough for demos:

- One fixed question (you cannot edit it), then two or three follow-ups whose options depend on your earlier answers.
- No API calls at all. The top bar hides the model and shows `mock · no model calls`.
- The skill web is drawn in full while the agent walks it: decided skills fill in, the current skill pulses, considered edges animate, and the chosen edge becomes solid before the next skill loads.
- Skills are grouped into clumps — **entry points, data & contract, fine-tuning, evaluation, serving, hardware** — with a title above each clump and a `▸` marking that cluster's entry skill.
- When the path ends, the same checklist view renders, built from the mock traversal and marked as such.

Open `http://localhost:8787/?mock=1` to start with Mock Mode enabled.

### UI preview

Open `http://localhost:5173/?preview=1` (or `${APP_BASE_PATH}?preview=1`) to load `public/preview-plan.json` with a "preview fixture" badge. This is a development affordance, not a planner fallback — the planner is live-model only.

## Architecture

```text
data/skills.json            curated catalog (Red Hat shipped + proposed, NVIDIA + Isaac Sim 6.3)
data/custom-skills.json     skills created in the app (created on first save; commit to share)
server/catalog.ts           loading, validation, search, skill creation
server/planner.ts           model tool loop: search_skills, get_skill, ask_user, submit_plan
server/index.ts             Express API + static production serving
shared/types.ts             shared types
shared/plan.ts              zod plan schema and normalization (used server-side)
src/                       React UI: composer, questions, plan checklist, skill graph, create-skill modal
```

Planner details:

- Default model `rits/deepseek-ai/DeepSeek-V4.1-Flash-1017`; set `ANTHROPIC_MODEL` only to another model the endpoint serves. The planner sends tools, messages and a system prompt, with no provider-specific thinking or caching parameters. Streaming uses `messages.stream()`.
- The system prompt carries the catalog index and is prompt-cached (`cache_control: ephemeral`).
- Tools are client-side; the server executes them against the catalog and returns JSON results. All tool inputs are validated with zod.
- The final plan is a `submit_plan` tool call validated by `PlanSchema`. Unknown skill ids and unbound steps are rejected with a tool error so the model can correct itself.
- Live streaming: `POST /api/plan/stream` returns NDJSON events (`status`, `thinking`, `note`, `search`, `skill`, `step`, `needs_input`, `plan`, `error`). The UI renders the agent's walk and a ghost checklist as the plan forms; step titles are extracted from the streaming `submit_plan` input. `POST /api/plan` remains available for non-streaming clients.
- One request can return `needs_input` with questions plus a session; the client posts the answers back with the session to continue the same conversation.

## Catalog rules

- `redhat`: shipped in `redhat-et/physical-ai-skills` (8 skills).
- `proposed`: designed but not shipped. Used only where a real gap exists.
- `nvidia`: from the NVIDIA skills catalog and the Isaac Sim 6.3 repo (44 simulator skills the mirrored catalog does not include).
- One skill, one stage. Search indexes name, tags, routing rule and summary.
- New skills persist to `data/custom-skills.json`; delete that file to reset.

## Tests

```bash
npm test            # catalog integrity + plan schema
npm run smoke -- "" # optional: one live planning call, prints the plan and usage
```

## Runtime and OpenShift

Today the agent loop runs inside the Express server (`server/planner.ts`), stateless, one request per turn. The session is returned to the browser so follow-up answers resume the same conversation. That is enough to plan; it is not enough to act.

**When the agent should execute on a cluster, move the loop to a runtime:**

- Deploy this app as a Deployment + Route with the API key in a Secret. That works unchanged.
- Put the agent loop in an OpenClaw or NemoClaw harness inside a pod, with OpenShell for policy and sandboxing, and MCP tools for the catalog and later for Kueue, KFTO and KServe actions. OpenClaw is the harness; OpenShift AI still owns scheduling, serving and approvals.
- If vendor-neutral agent lifecycle is the goal, use Kagenti (A2A/MCP, AuthBridge) as the control plane and treat OpenClaw as one supported runtime rather than the architecture.
- Phase 3 turns catalog entries into agentskills.io packages (`SKILL.md` + scripts), so any runtime — OpenClaw, Claude Code, Codex — can load the same skills with `npx skills add`.

A sketch, deliberately not applied here:

```text
Route ──► UI (static)
            │
            ▼
      plan API (this server) ──► model endpoint
            │
            ▼ (later)
      agent runtime pod (OpenClaw + OpenShell, or Kagenti)
            │  MCP tools
            ▼
      OpenShift AI: Kueue · KFTO · KServe · registry · ArgoCD
```

What the runtime does not replace: GPU scheduling, model serving, approvals, fleet control. Those stay with OpenShift AI and the skills. The planner stays useful either way because it only depends on the catalog and the plan schema, not on where the loop runs.

## Limits

- No execution: the app plans, it does not submit training or serving jobs.
- The live planner needs an Anthropic API key on the server; there is no model-free fallback.
- The catalog is a curated snapshot (2026). It is not synced from GitHub at runtime.
- Responses include the model conversation session in the browser so answers can resume the same run; do not share sessions containing sensitive questions.
