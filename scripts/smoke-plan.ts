import { runPlanner } from "../server/planner";

const args = process.argv.slice(2);
const auto = args.includes("--auto");
const question =
  args.filter((a) => a !== "--auto").join(" ") ||
  "Fine-tune pi0.5 on a DROID dataset, evaluate it, then serve it if it beats the baseline.";

let result = await runPlanner({ question });

if (result.status === "needs_input") {
  console.log("needs input:");
  for (const q of result.questions) {
    console.log(`- ${q.question}`);
    for (const o of q.options ?? []) console.log(`    · ${o.label} (${o.value})`);
  }
  if (!auto) process.exit(0);
  const answers = Object.fromEntries(
    result.questions.map((q) => [q.id, q.options?.[0]?.value ?? "use the default you recommended"])
  );
  console.log("\nanswering:", answers, "\n");
  result = await runPlanner({ question, session: result.session, answers });
}

if (result.status === "needs_input") {
  console.log("still needs input:", result.questions.map((q) => q.question));
  process.exit(1);
}

console.log(`\n${result.plan.title}\n${result.plan.summary}\n`);
for (const step of result.plan.steps) {
  const skill = step.skillId ? `${step.skillId} (${step.owner})` : `MISSING → ${step.proposed?.name}`;
  console.log(`${step.title}  [${skill}]  agent=${step.agentId}`);
}
console.log("\nagents:", result.plan.agents.map((a) => a.name).join(", "));
console.log("missing:", result.plan.missingSkills.map((m) => m.name).join(", ") || "none");
console.log("usage:", result.usage);
console.log("trace:", result.trace.map((t) => t.tool).join(" → "));
