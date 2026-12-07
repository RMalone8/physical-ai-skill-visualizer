import type { Agent, Layer, Owner, Plan, PlanStep, SkillLink, TraceEntry } from "../../shared/types";

export interface MockNode {
  id: string;
  label: string;
  owner: Owner;
  layer: Layer;
  stage: string;
  title: string;
  note: string;
  entry?: boolean;
}

export interface MockEdge {
  id: string;
  from: string;
  to: string;
}

export interface MockOption {
  value: string;
  label: string;
  detail: string;
  edges: string[];
}

export interface MockQuestion {
  id: string;
  prompt: string;
  why: string;
  options: MockOption[];
}

export const PRESET_QUESTION =
  "Fine-tune a block-picking policy from our LeRobot dataset, then test it in simulation before we decide whether it can go on a robot.";

export const MOCK_NODES: MockNode[] = [
  { id: "platform", label: "platform", owner: "redhat", layer: "Operations", stage: "Orchestrate", title: "Route and scope the request", note: "The router picks the narrowest skills and names the order; it executes nothing itself.", entry: true },
  { id: "redhat-model-specs", label: "model-specs", owner: "redhat", layer: "Model", stage: "Select", title: "Read the model contract", note: "Camera count, state and action dimensions, FPS — the checklist the dataset must satisfy." },
  { id: "redhat-datasets", label: "datasets", owner: "redhat", layer: "Data", stage: "Curate", title: "Validate and stage the LeRobot dataset", note: "Format and action-motion validation, then stage on a PVC and convert to v3.0 if needed.", entry: true },
  { id: "redhat-fine-tuning", label: "fine-tuning", owner: "redhat", layer: "Model", stage: "Fine-Tune", title: "Fine-tune pi0.5 with LoRA", note: "KFP run against the staged dataset; checkpoint and eval numbers recorded as one run.", entry: true },
  { id: "proposed-vla-finetuning", label: "vla-finetuning", owner: "proposed", layer: "Model", stage: "Fine-Tune", title: "Apply a VLA recipe beyond pi0.5", note: "Embodiment and action-space matching for GR00T or SmolVLA; proposed, not shipped." },
  { id: "nvidia-isaac-policy-training", label: "Isaac Lab RL", owner: "nvidia", layer: "Model", stage: "Fine-Tune", title: "Train an Isaac Lab RL policy", note: "Reference RL task in Isaac Lab on Isaac Sim; no VLA and no LeRobot fine-tune." },
  { id: "proposed-evaluation", label: "evaluation", owner: "proposed", layer: "Model", stage: "Evaluate", title: "Evaluate on LIBERO suites", note: "Spatial, Object, Goal and Long, with trials, seeds and a written protocol.", entry: true },
  { id: "proposed-droid-eval", label: "droid-eval", owner: "proposed", layer: "Model", stage: "Evaluate", title: "Evaluate DROID offline", note: "Held-out action error, then RoboArena or a real-robot A/B; no standard sim suite." },
  { id: "proposed-sim-jobs", label: "sim-jobs", owner: "proposed", layer: "Operations", stage: "Orchestrate", title: "Queue the simulation batch", note: "GPU machinepool with Kueue; MuJoCo or Isaac Sim episodes, results into evaluation." },
  { id: "nvidia-isaac-ros-deploy", label: "Isaac ROS Deploy", owner: "nvidia", layer: "Serving", stage: "Deploy", title: "Deploy the policy to the robot", note: "LEAPP export, Triton inference on Jetson, ros2_control mapping." },
  { id: "redhat-deploy-checkpoint", label: "deploy-checkpoint", owner: "redhat", layer: "Serving", stage: "Deploy", title: "Stand up an ephemeral endpoint", note: "openpi-runtime, live and not GitOps; good for a quick check.", entry: true },
  { id: "proposed-policy-serving", label: "policy-serving", owner: "proposed", layer: "Serving", stage: "Infer", title: "Serve the policy in production", note: "OpenPI WebSocket with pinned versions, canary and latency monitoring." },
  { id: "proposed-fleet-rollout", label: "fleet-rollout", owner: "proposed", layer: "Serving", stage: "Deploy", title: "Roll out across the fleet", note: "FlightCtl canary, health checks, rollback and a per-device version ledger." },
  { id: "redhat-deploy-model", label: "gpu-sizing", owner: "redhat", layer: "Serving", stage: "Deploy", title: "Size the GPU and hardware", note: "Estimate the model footprint, list cluster GPUs, then pick tensor parallel and a machinepool.", entry: true },
  { id: "nvidia-tensorrt", label: "TensorRT", owner: "nvidia", layer: "Model", stage: "Optimize", title: "Optimize with TensorRT", note: "Build an engine for the target GPU; no documented VLA path." },
  { id: "nvidia-jetson-device", label: "Jetson ops", owner: "nvidia", layer: "Operations", stage: "Monitor", title: "Tune the edge device", note: "Diagnostics, memory audit and inference tuning on Jetson." }
];

export const MOCK_EDGES: MockEdge[] = [
  { id: "e1", from: "platform", to: "redhat-model-specs" },
  { id: "e2", from: "redhat-model-specs", to: "redhat-datasets" },
  { id: "e4", from: "redhat-datasets", to: "redhat-fine-tuning" },
  { id: "e5", from: "redhat-datasets", to: "proposed-vla-finetuning" },
  { id: "e6", from: "redhat-datasets", to: "nvidia-isaac-policy-training" },
  { id: "e7", from: "redhat-fine-tuning", to: "proposed-evaluation" },
  { id: "e8", from: "redhat-fine-tuning", to: "proposed-droid-eval" },
  { id: "e9", from: "proposed-vla-finetuning", to: "proposed-evaluation" },
  { id: "e10", from: "proposed-vla-finetuning", to: "proposed-droid-eval" },
  { id: "e11", from: "nvidia-isaac-policy-training", to: "proposed-sim-jobs" },
  { id: "e12", from: "proposed-evaluation", to: "redhat-deploy-checkpoint" },
  { id: "e13", from: "proposed-evaluation", to: "proposed-policy-serving" },
  { id: "e14", from: "proposed-droid-eval", to: "redhat-deploy-checkpoint" },
  { id: "e15", from: "proposed-droid-eval", to: "proposed-policy-serving" },
  { id: "e16", from: "proposed-policy-serving", to: "proposed-fleet-rollout" },
  { id: "e17", from: "proposed-sim-jobs", to: "nvidia-isaac-ros-deploy" },
  { id: "e18", from: "redhat-fine-tuning", to: "redhat-deploy-checkpoint" },
  { id: "e19", from: "redhat-fine-tuning", to: "proposed-policy-serving" },
  { id: "e20", from: "nvidia-isaac-policy-training", to: "nvidia-isaac-ros-deploy" },
  { id: "e21", from: "nvidia-isaac-ros-deploy", to: "proposed-fleet-rollout" },
  { id: "e22", from: "redhat-fine-tuning", to: "redhat-deploy-model" },
  { id: "e23", from: "nvidia-tensorrt", to: "redhat-deploy-model" },
  { id: "e24", from: "redhat-deploy-model", to: "nvidia-jetson-device" },
  { id: "e25", from: "redhat-datasets", to: "redhat-deploy-model" }
];

export const MOCK_EDGE_BY_ID = new Map(MOCK_EDGES.map((e) => [e.id, e]));
export const MOCK_NODE_BY_ID = new Map(MOCK_NODES.map((n) => [n.id, n]));

import type { ClusterKey } from "../lib/clusters";

export const MOCK_CLUSTER_OF: Record<string, ClusterKey> = {
  platform: "entry",
  "redhat-model-specs": "data",
  "redhat-datasets": "data",
  "redhat-fine-tuning": "training",
  "proposed-vla-finetuning": "training",
  "nvidia-isaac-policy-training": "training",
  "proposed-evaluation": "eval",
  "proposed-droid-eval": "eval",
  "proposed-sim-jobs": "eval",
  "nvidia-isaac-ros-deploy": "serving",
  "redhat-deploy-checkpoint": "serving",
  "proposed-policy-serving": "serving",
  "proposed-fleet-rollout": "serving",
  "redhat-deploy-model": "hardware",
  "nvidia-tensorrt": "hardware",
  "nvidia-jetson-device": "hardware"
};

export function outgoingEdges(nodeId: string): MockEdge[] {
  return MOCK_EDGES.filter((e) => e.from === nodeId);
}

export function nextQuestion(answers: Record<string, string>): MockQuestion | null {
  const policy = answers.policy;
  const evalChoice = answers.eval;
  const serving = answers.serving;

  if (!policy) {
    return {
      id: "policy",
      prompt: "Which policy family should the block-picking policy be fine-tuned as?",
      why: "The shipped platform recipe is pi0.5 only. A different VLA or an RL policy takes a different edge out of the data node.",
      options: [
        { value: "pi05", label: "pi0.5 (shipped LoRA recipe)", detail: "Fastest path: KFP fine-tune on the staged dataset.", edges: ["e4"] },
        { value: "other_vla", label: "GR00T or SmolVLA", detail: "Needs the proposed VLA recipes; action-space matching first.", edges: ["e5"] },
        { value: "isaac_rl", label: "Isaac Lab RL from scratch", detail: "NVIDIA reference task, no VLA and no LeRobot fine-tune.", edges: ["e6"] }
      ]
    };
  }

  if (!evalChoice) {
    if (policy === "isaac_rl") {
      return {
        id: "eval",
        prompt: "Where should the Isaac Lab policy be tested?",
        why: "The evaluation branch decides whether the next skill is a simulation batch or a robot deployment.",
        options: [
          { value: "isaac_sim", label: "Isaac Sim rollout", detail: "Batch episodes on a GPU pool.", edges: ["e11"] },
          { value: "mujoco", label: "MuJoCo / MJX replay", detail: "Portable physics, same batch skill.", edges: ["e11"] },
          { value: "real_robot", label: "Straight to the robot", detail: "Skips simulation; LEAPP deploy next.", edges: ["e20"] }
        ]
      };
    }
    const base = policy === "pi05" ? "e7" : "e9";
    const droid = policy === "pi05" ? "e8" : "e10";
    return {
      id: "eval",
      prompt: "How should the fine-tune be evaluated?",
      why: "LIBERO and DROID take different evaluation skills. Skipping the gate changes the serving edge.",
      options: [
        { value: "libero", label: "LIBERO / LIBERO-Plus", detail: "Standardized success-rate suites.", edges: [base] },
        { value: "droid", label: "DROID offline + RoboArena", detail: "Held-out action error, then pairwise or real A/B.", edges: [droid] },
        { value: "skip", label: "Skip the gate for now", detail: "Go straight to a serving decision.", edges: [] }
      ]
    };
  }

  if (!serving) {
    if (policy === "isaac_rl" && evalChoice === "real_robot") return null;
    if (policy === "isaac_rl") {
      return {
        id: "serving",
        prompt: "How far should the Isaac Lab policy go?",
        why: "The serving edge is different for a quick robot check and a fleet rollout.",
        options: [
          { value: "experiment", label: "Deploy to one robot", detail: "Isaac ROS Deploy, no fleet control.", edges: ["e17"] },
          { value: "production", label: "Deploy and roll out", detail: "Robot deploy plus FlightCtl fleet rollout.", edges: ["e17", "e21"] }
        ]
      };
    }
    if (evalChoice === "skip") {
      return {
        id: "serving",
        prompt: "You skipped evaluation. What serving path do you want?",
        why: "Without an eval node the serving edge comes straight from the training skill.",
        options: [
          { value: "experiment", label: "Ephemeral endpoint", detail: "deploy-checkpoint, live and temporary.", edges: ["e18"] },
          { value: "production", label: "Production serving", detail: "Policy endpoint, then a fleet rollout.", edges: ["e19", "e16"] }
        ]
      };
    }
    const experiment = evalChoice === "droid" ? "e14" : "e12";
    const production = evalChoice === "droid" ? "e15" : "e13";
    return {
      id: "serving",
      prompt: "What kind of serving should follow if it passes?",
      why: "An ephemeral endpoint and a production policy service are different skills with different gates.",
      options: [
        { value: "experiment", label: "Ephemeral endpoint", detail: "deploy-checkpoint; not GitOps, not production.", edges: [experiment] },
        { value: "production", label: "Production serving + fleet", detail: "Policy serving, then FlightCtl rollout.", edges: [production, "e16"] }
      ]
    };
  }

  return null;
}

const AGENT_FOR_STAGE: Record<string, { id: string; name: string; role: string; why: string }> = {
  Orchestrate: { id: "lead", name: "Lead agent", role: "Routes and scopes the work", why: "The router owns sequencing; specialists own the steps." },
  Curate: { id: "data", name: "Data agent", role: "Dataset validation and staging", why: "Dataset work fails on schema, not GPU capacity." },
  Select: { id: "data", name: "Data agent", role: "Dataset validation and staging", why: "The model contract drives what the dataset must look like." },
  "Fine-Tune": { id: "train", name: "Training agent", role: "Training runs and checkpoints", why: "GPU-hours and checkpoints need their own permission boundary." },
  Evaluate: { id: "eval", name: "Evaluation agent", role: "Scoring and the gate", why: "Evaluation must not grade its own training run." },
  Deploy: { id: "serve", name: "Serving agent", role: "Endpoints and rollouts", why: "Serving changes are live; they need a separate boundary." },
  Infer: { id: "serve", name: "Serving agent", role: "Endpoints and rollouts", why: "Serving changes are live; they need a separate boundary." }
};

export function buildMockPlan(
  loaded: string[],
  answers: Record<string, string>,
  traversed: string[]
): { plan: Plan; links: SkillLink[]; trace: TraceEntry[] } {
  const agents = new Map<string, Agent>();
  const steps: PlanStep[] = [];

  const ordered = ["platform", ...loaded.filter((id) => id !== "platform")];
  ordered.forEach((id, index) => {
    const node = MOCK_NODE_BY_ID.get(id);
    if (!node) return;
    const agent = AGENT_FOR_STAGE[node.stage] ?? AGENT_FOR_STAGE.Orchestrate;
    if (!agents.has(agent.id)) agents.set(agent.id, { ...agent });
    steps.push({
      id: `m${index + 1}`,
      title: node.title,
      detail: node.note,
      agentId: agent.id,
      skillId: node.id,
      skillName: node.label,
      owner: node.owner,
      layer: node.layer,
      stage: node.stage,
      missing: false,
      proposed: null,
      substeps: [],
      alternatives: node.id === "redhat-fine-tuning" ? [
        { name: "LoRA", note: "Single GPU, fastest first result", tradeoff: "May underfit a new embodiment" },
        { name: "Full fine-tune", note: "More capacity", tradeoff: "Multi-GPU and longer" }
      ] : []
    });
  });

  const links: SkillLink[] = traversed
    .map((edgeId) => MOCK_EDGE_BY_ID.get(edgeId))
    .filter((edge): edge is MockEdge => Boolean(edge))
    .map((edge) => ({ from: edge.from, to: edge.to, kind: "reference" as const }));

  const policyLabel =
    answers.policy === "pi05" ? "pi0.5" : answers.policy === "other_vla" ? "a non-pi0.5 VLA" : "Isaac Lab RL";
  const evalLabel =
    answers.eval === "libero" ? "LIBERO" : answers.eval === "droid" ? "DROID offline" : answers.eval === "skip" ? "no gate" : "simulation";
  const servingLabel = answers.serving === "production" ? "production serving" : "an ephemeral check";

  const trace: TraceEntry[] = [
    { tool: "search_skills", input: "LeRobot dataset validation", result: "2 match(es)" },
    { tool: "get_skill", input: "redhat-datasets", result: "found" },
    { tool: "search_skills", input: `fine-tune ${policyLabel}`, result: "3 match(es)" },
    { tool: "submit_plan", input: `${steps.length} steps`, result: "validated (mock)" }
  ];

  return {
    plan: {
      title: `Block-picking policy: ${policyLabel}, ${evalLabel}, ${servingLabel}`,
      summary: `The walkthrough answered three questions and followed the matching edges: ${policyLabel} for training, ${evalLabel} for evaluation, ${servingLabel} at the end. Every step is bound to a skill in the web; this plan came from a mock traversal, not a model call.`,
      assumptions: [
        "The dataset is already in LeRobot format",
        "The robot is a single arm with one or more cameras",
        "No fleet exists until the serving step"
      ],
      agents: [...agents.values()],
      steps,
      missingSkills: [],
      risks: [
        "pi0.5 weights are under the Gemma Terms of Use; serving inherits the pass-through.",
        "LIBERO is near-saturated; a single-benchmark gate gives false confidence."
      ],
      nextQuestions: ["What success rate would clear the gate?", "Is a real robot available for the A/B?"]
    },
    links,
    trace
  };
}
