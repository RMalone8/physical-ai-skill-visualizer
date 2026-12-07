import { useEffect, useState } from "react";
import type { PlanStep, Skill } from "../../shared/types";
import { createSkill } from "../api";

const LAYERS = ["Data", "Model", "Serving", "Operations"] as const;

export default function CreateSkillModal({
  step,
  onClose,
  onCreated
}: {
  step: PlanStep;
  onClose: () => void;
  onCreated: (skill: Skill) => void;
}) {
  const proposed = step.proposed;
  const [name, setName] = useState(proposed?.name ?? step.title);
  const [id, setId] = useState(proposed?.id ?? "");
  const [when, setWhen] = useState(proposed?.when ?? step.detail);
  const [summary, setSummary] = useState(proposed?.summary ?? step.detail);
  const [steps, setSteps] = useState((proposed?.steps ?? []).join("\n"));
  const [owner, setOwner] = useState<"redhat" | "proposed" | "nvidia">("proposed");
  const [layer, setLayer] = useState<(typeof LAYERS)[number]>(step.layer ?? "Model");
  const [stage, setStage] = useState(step.stage ?? "Fine-Tune");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function submit() {
    if (!name.trim() || !when.trim() || !summary.trim()) {
      setError("Name, when to use it, and summary are required.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const skill = await createSkill({
        name,
        id: id || undefined,
        when,
        summary,
        steps: steps.split("\n").map((s) => s.trim()).filter(Boolean),
        owner,
        layer,
        stage
      });
      onCreated(skill);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-skill-title"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <div>
            <p className="eyebrow">close a catalog gap</p>
            <h2 id="new-skill-title">Create “{name || "new skill"}”</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        <p className="modal-note">
          This saves a skill definition to <code>data/custom-skills.json</code>. Future plans can search and bind it.
        </p>

        <div className="form-grid">
          <label>
            <span>Name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          </label>
          <label>
            <span>Id (optional)</span>
            <input value={id} placeholder="auto from name" onChange={(e) => setId(e.target.value)} />
          </label>
          <label className="span-2">
            <span>Use when</span>
            <input value={when} onChange={(e) => setWhen(e.target.value)} />
          </label>
          <label className="span-2">
            <span>What it does</span>
            <textarea rows={3} value={summary} onChange={(e) => setSummary(e.target.value)} />
          </label>
          <label className="span-2">
            <span>Steps the skill should run (one per line)</span>
            <textarea rows={4} value={steps} onChange={(e) => setSteps(e.target.value)} />
          </label>
          <label>
            <span>Owner</span>
            <select value={owner} onChange={(e) => setOwner(e.target.value as typeof owner)}>
              <option value="proposed">Proposed</option>
              <option value="redhat">Red Hat</option>
              <option value="nvidia">NVIDIA</option>
            </select>
          </label>
          <label>
            <span>Layer</span>
            <select value={layer} onChange={(e) => setLayer(e.target.value as typeof layer)}>
              {LAYERS.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Stage</span>
            <input value={stage} onChange={(e) => setStage(e.target.value)} />
          </label>
        </div>

        {error && <p className="form-error">{error}</p>}

        <div className="row modal-actions">
          <button className="primary-btn" type="button" onClick={submit} disabled={busy}>
            {busy ? "Saving…" : "Add skill"}
          </button>
          <button className="ghost-btn" type="button" onClick={onClose}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
