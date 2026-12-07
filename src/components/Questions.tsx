import { useMemo, useState } from "react";
import type { Question } from "../../shared/types";

export default function Questions({
  questions,
  onSubmit,
  onCancel,
  busy
}: {
  questions: Question[];
  onSubmit: (answers: Record<string, string>) => void;
  onCancel: () => void;
  busy: boolean;
}) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [free, setFree] = useState<Record<string, string>>({});

  const complete = useMemo(
    () =>
      questions.every((q) => {
        const value = answers[q.id] ?? free[q.id] ?? "";
        return value.trim().length > 0;
      }),
    [questions, answers, free]
  );

  function setAnswer(id: string, value: string) {
    setAnswers((prev) => ({ ...prev, [id]: value }));
    setFree((prev) => ({ ...prev, [id]: value }));
  }

  function submit() {
    if (!complete) return;
    const result: Record<string, string> = {};
    for (const q of questions) {
      result[q.id] = (answers[q.id] ?? free[q.id] ?? "").trim();
    }
    onSubmit(result);
  }

  return (
    <section className="questions-card" aria-live="polite">
      <p className="eyebrow">the agent needs a little more</p>
      <h2>Two paths depend on these answers.</h2>
      <div className="questions">
        {questions.map((q) => (
          <div className="question" key={q.id}>
            <h3>{q.question}</h3>
            {q.why && <p className="question-why">{q.why}</p>}
            {q.options && q.options.length > 0 && (
              <div className="options" role="group" aria-label={q.question}>
                {q.options.map((opt) => {
                  const active = (answers[q.id] ?? "") === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      className={"option" + (active ? " active" : "")}
                      aria-pressed={active}
                      onClick={() => setAnswer(q.id, opt.value)}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            )}
            <input
              className="free-answer"
              value={free[q.id] ?? ""}
              placeholder={q.options?.length ? "Or type your own answer" : "Your answer"}
              onChange={(e) => {
                setFree((prev) => ({ ...prev, [q.id]: e.target.value }));
                if (!q.options?.length) setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }));
              }}
            />
          </div>
        ))}
      </div>
      <div className="row">
        <button className="primary-btn" type="button" disabled={!complete || busy} onClick={submit}>
          {busy ? "Planning…" : "Answer and continue"}
        </button>
        <button className="ghost-btn" type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </section>
  );
}
