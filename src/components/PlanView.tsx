import { useMemo, useState } from "react";
import type { Plan, PlanStep, Skill, SkillLink, TraceEntry } from "../../shared/types";
import CreateSkillModal from "./CreateSkillModal";
import SkillGraph from "./SkillGraph";

const AGENT_COLORS = ["#ee0000", "#0066cc", "#76b900", "#f0ab00", "#6a4ce2"];

const OWNER_LABEL: Record<string, string> = {
  redhat: "Red Hat",
  proposed: "Proposed",
  nvidia: "NVIDIA"
};

function RichText({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return (
    <>
      {parts.map((part, i) => {
        if (part.startsWith("**") && part.endsWith("**")) {
          return <strong key={i}>{part.slice(2, -2)}</strong>;
        }
        if (part.startsWith("`") && part.endsWith("`")) {
          return <code key={i}>{part.slice(1, -1)}</code>;
        }
        return <span key={i}>{part}</span>;
      })}
    </>
  );
}

export default function PlanView({
  plan,
  links,
  trace,
  usage,
  model,
  catalogCount,
  onSkillCreated
}: {
  plan: Plan;
  links: SkillLink[];
  trace: TraceEntry[];
  usage: { input: number; output: number };
  model: string;
  catalogCount: number;
  onSkillCreated: (skill: Skill, stepId: string) => void;
}) {
  const [selected, setSelected] = useState<string | null>(plan.steps[0]?.id ?? null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set(plan.steps[0]?.id ? [plan.steps[0].id] : []));
  const [modalStep, setModalStep] = useState<PlanStep | null>(null);

  const agentColor = useMemo(() => {
    const map = new Map<string, string>();
    plan.agents.forEach((agent, i) => map.set(agent.id, AGENT_COLORS[i % AGENT_COLORS.length]));
    return map;
  }, [plan.agents]);

  const usedOwners = useMemo(() => {
    const owners = new Set<string>();
    plan.steps.forEach((step) => owners.add(step.missing ? "missing" : step.owner ?? "redhat"));
    return owners;
  }, [plan.steps]);

  function toggle(stepId: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(stepId)) next.delete(stepId);
      else next.add(stepId);
      return next;
    });
  }

  return (
    <section className="plan">
      <header className="plan-head">
        <div className="plan-eyebrow">
          <span className="eyebrow">plan</span>
          <span className="pill pill-soft">{model}</span>
          <span className="pill pill-soft">{catalogCount} skills in web</span>
        </div>
        <h2>{plan.title}</h2>
        <p className="plan-summary">
          <RichText text={plan.summary} />
        </p>
        {plan.assumptions.length > 0 && (
          <div className="assumptions">
            <span className="assumptions-label">Assumed</span>
            {plan.assumptions.map((a) => (
              <span className="assumption" key={a}>
                {a}
              </span>
            ))}
          </div>
        )}
      </header>

      <div className="plan-grid">
        <div className="checklist">
          {plan.agents.map((agent) => {
            const steps = plan.steps.filter((s) => s.agentId === agent.id);
            if (steps.length === 0) return null;
            const color = agentColor.get(agent.id) ?? "#0e9f8a";
            return (
              <div className="agent-group" key={agent.id} style={{ ["--agent" as string]: color }}>
                <div className="agent-head">
                  <span className="agent-dot" aria-hidden="true" />
                  <div>
                    <h3>{agent.name}</h3>
                    <p>{agent.role}</p>
                  </div>
                  <span className="agent-count">{steps.length} step{steps.length === 1 ? "" : "s"}</span>
                </div>
                {agent.why && <p className="agent-why">{agent.why}</p>}

                <ol className="steps">
                  {steps.map((step) => {
                    const index = plan.steps.findIndex((s) => s.id === step.id) + 1;
                    const isOpen = expanded.has(step.id);
                    const hasDetail = step.substeps.length > 0 || step.alternatives.length > 0;
                    return (
                      <li
                        className={
                          "step" +
                          (selected === step.id ? " is-selected" : "") +
                          (step.missing ? " is-missing" : "")
                        }
                        key={step.id}
                        onClick={() => setSelected(step.id)}
                      >
                        <span className="step-num">{index}</span>
                        <div className="step-main">
                          <div className="step-title-row">
                            <h4>{step.title}</h4>
                            {step.skillId ? (
                              <span className={"skill-chip " + (step.owner ?? "redhat")}>
                                <span className="skill-dot" aria-hidden="true" />
                                {step.skillName ?? step.skillId}
                              </span>
                            ) : (
                              <button
                                type="button"
                                className="missing-chip"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setModalStep(step);
                                }}
                              >
                                <span aria-hidden="true">+</span>
                                {step.proposed?.name ?? "Missing skill"}
                              </button>
                            )}
                          </div>
                          {step.detail && (
                            <p className="step-detail">
                              <RichText text={step.detail} />
                            </p>
                          )}

                          {hasDetail && (
                            <button
                              type="button"
                              className="detail-toggle"
                              aria-expanded={isOpen}
                              onClick={(e) => {
                                e.stopPropagation();
                                toggle(step.id);
                              }}
                            >
                              {isOpen ? "Hide detail" : `Detail${step.substeps.length + step.alternatives.length ? ` (${step.substeps.length + step.alternatives.length})` : ""}`}
                            </button>
                          )}

                          {isOpen && hasDetail && (
                            <div className="step-detail-panel">
                              {step.substeps.length > 0 && (
                                <ul className="substeps">
                                  {step.substeps.map((sub) => (
                                    <li key={sub.title}>
                                      <span className="sub-title">{sub.title}</span>
                                      {sub.detail && <span className="sub-detail">{sub.detail}</span>}
                                      {sub.skillId && <code className="sub-skill">{sub.skillId}</code>}
                                    </li>
                                  ))}
                                </ul>
                              )}
                              {step.alternatives.length > 0 && (
                                <div className="alternatives">
                                  <span className="alt-label">Choices</span>
                                  {step.alternatives.map((alt) => (
                                    <div className="alt" key={alt.name}>
                                      <strong>{alt.name}</strong>
                                      {alt.note && <span>{alt.note}</span>}
                                      {alt.tradeoff && <em>{alt.tradeoff}</em>}
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </div>
            );
          })}
        </div>

        <aside className="graph-column">
          <div className="graph-card">
            <div className="graph-head">
              <h3>Skill web</h3>
              <span className="graph-sub">clustered by references · solid = plan order · dashed = reference</span>
            </div>
            <SkillGraph steps={plan.steps} links={links} selected={selected} onSelect={setSelected} />
            <div className="graph-legend">
              {usedOwners.has("nvidia") && <span><i className="lg nvidia" />NVIDIA</span>}
              {usedOwners.has("redhat") && <span><i className="lg redhat" />Red Hat</span>}
              {usedOwners.has("proposed") && <span><i className="lg proposed" />Proposed</span>}
              {usedOwners.has("missing") && <span><i className="lg missing" />Missing</span>}
              <span><i className="lg ref" />Reference</span>
              <span>▸ entry point</span>
            </div>
          </div>

          <div className="side-card">
            <h3>How the agent looked</h3>
            <ul className="trace">
              {trace.slice(-8).map((t, i) => (
                <li key={i}>
                  <code>{t.tool}</code>
                  <span>{t.input.length > 46 ? t.input.slice(0, 44) + "…" : t.input}</span>
                  <em>{t.result}</em>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>

      {(plan.risks.length > 0 || plan.nextQuestions.length > 0 || plan.missingSkills.length > 0) && (
        <footer className="plan-notes">
          {plan.missingSkills.length > 0 && (
            <div className="note-block">
              <h3>Skills that should exist</h3>
              <ul>
                {plan.missingSkills.map((m) => (
                  <li key={m.id}>
                    <strong>{m.name}</strong>
                    <span>{m.when}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {plan.risks.length > 0 && (
            <div className="note-block">
              <h3>Watch out</h3>
              <ul>
                {plan.risks.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </div>
          )}
          {plan.nextQuestions.length > 0 && (
            <div className="note-block">
              <h3>Worth asking next</h3>
              <ul>
                {plan.nextQuestions.map((q) => (
                  <li key={q}>{q}</li>
                ))}
              </ul>
            </div>
          )}
        </footer>
      )}

      <div className="usage-line">
        {model.startsWith("mock")
          ? "Mock traversal · no model calls"
          : `${OWNER_LABEL.redhat} + ${OWNER_LABEL.nvidia} skills, proposals where the catalog stops · ${usage.input.toLocaleString()} in / ${usage.output.toLocaleString()} out tokens`}
      </div>

      {modalStep && (
        <CreateSkillModal
          step={modalStep}
          onClose={() => setModalStep(null)}
          onCreated={(skill) => {
            onSkillCreated(skill, modalStep.id);
            setModalStep(null);
          }}
        />
      )}
    </section>
  );
}
