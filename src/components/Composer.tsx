import { useRef, useState } from "react";

const EXAMPLES = [
  "Fine-tune pi0.5 on a DROID dataset, evaluate it, then serve it if it beats the baseline.",
  "Train a block-picking policy for a Franka arm from our LeRobot dataset, then test it in simulation.",
  "Stand up PPE and forklift-proximity alerts on 40 warehouse cameras.",
  "Fine-tune a defect detector from this CAD and roll it to 200 Jetson devices with rollback."
];

export default function Composer({ onSubmit, busy }: { onSubmit: (text: string) => void; busy: boolean }) {
  const [text, setText] = useState("");
  const area = useRef<HTMLTextAreaElement>(null);

  function send() {
    if (!text.trim() || busy) return;
    onSubmit(text);
  }

  return (
    <div className="composer">
      <label className="sr-only" htmlFor="ask">
        What do you want to do?
      </label>
      <textarea
        id="ask"
        ref={area}
        value={text}
        rows={3}
        placeholder="e.g. Fine-tune pi0.5 on a DROID dataset, evaluate it on LIBERO, and serve it if it clears the gate."
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            send();
          }
        }}
      />
      <div className="composer-row">
        <span className="composer-hint">Enter to plan · Shift+Enter for a new line</span>
        <button className="primary-btn" type="button" onClick={send} disabled={busy || !text.trim()}>
          {busy ? "Planning…" : "Plan it"}
        </button>
      </div>
      <div className="examples">
        <span className="examples-label">Try one</span>
        {EXAMPLES.map((example) => (
          <button
            key={example}
            type="button"
            className="example-chip"
            onClick={() => {
              setText(example);
              area.current?.focus();
            }}
          >
            {example.length > 64 ? example.slice(0, 62).trimEnd() + "…" : example}
          </button>
        ))}
      </div>
    </div>
  );
}
