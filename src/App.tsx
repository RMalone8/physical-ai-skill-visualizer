import { useEffect, useRef, useState } from "react";
import type { Plan, PlanEnvelope, PlanEvent, Question, Session, Skill } from "../shared/types";
import { getHealth, streamPlanner, type Health } from "./api";
import Composer from "./components/Composer";
import Questions from "./components/Questions";
import PlanView from "./components/PlanView";
import MockWeb, { type WebState } from "./components/MockWeb";
import {
  PRESET_QUESTION,
  MOCK_EDGE_BY_ID,
  MOCK_NODE_BY_ID,
  buildMockPlan,
  nextQuestion,
  outgoingEdges,
  type MockOption,
  type MockQuestion
} from "./mock/scenario";

type Phase = "idle" | "planning" | "questions" | "plan" | "error";
type MockPhase = "idle" | "running" | "question" | "done";

interface PreviewEnvelope extends Omit<PlanEnvelope, "status"> {}

const INITIAL_WEB: WebState = { loaded: ["platform"], current: "platform", traversed: [], considering: [] };
const sleep = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

export default function App() {
  const [phase, setPhase] = useState<Phase>("idle");
  const [question, setQuestion] = useState("");
  const [session, setSession] = useState<Session | undefined>();
  const [questions, setQuestions] = useState<Question[]>([]);
  const [envelope, setEnvelope] = useState<PreviewEnvelope | null>(null);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [health, setHealth] = useState<Health | null>(null);
  const [preview, setPreview] = useState(false);
  const [events, setEvents] = useState<PlanEvent[]>([]);
  const [liveSteps, setLiveSteps] = useState<string[]>([]);

  const [mock, setMock] = useState(false);
  const [mockPhase, setMockPhase] = useState<MockPhase>("idle");
  const [mockQuestion, setMockQuestion] = useState<MockQuestion | null>(null);
  const [mockAnswers, setMockAnswers] = useState<Record<string, string>>({});
  const [web, setWeb] = useState<WebState>(INITIAL_WEB);
  const runId = useRef(0);

  useEffect(() => {
    getHealth()
      .then(setHealth)
      .catch(() => setHealth(null));

    const params = new URLSearchParams(window.location.search);
    if (params.get("preview") === "1") {
      fetch(`${import.meta.env.BASE_URL}preview-plan.json`)
        .then((r) => r.json())
        .then((data: PreviewEnvelope) => {
          setPreview(true);
          setQuestion(data.plan.summary);
          setEnvelope(data);
          setPhase("plan");
        })
        .catch(() => undefined);
    }
    if (params.get("mock") === "1") {
      setMock(true);
    }
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(""), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  function pushEvent(event: PlanEvent) {
    if (event.type === "step") {
      setLiveSteps((prev) => (prev.includes(event.title) ? prev : [...prev, event.title]));
    }
    if (event.type === "tool" && event.name === "submit_plan") {
      setLiveSteps([]);
    }
    if (event.type === "thinking" || event.type === "note") {
      setEvents((prev) => {
        const last = prev[prev.length - 1];
        if (last && (last.type === "thinking" || last.type === "note") && last.type === event.type) {
          return [...prev.slice(0, -1), { ...last, text: (last.text + event.text).slice(-4000) }];
        }
        return [...prev.slice(-100), event];
      });
      return;
    }
    setEvents((prev) => [...prev.slice(-100), event]);
  }

  async function runStream(input: { question: string; session?: Session; answers?: Record<string, string> }) {
    setEvents([]);
    setLiveSteps([]);
    try {
      await streamPlanner(input, (event) => {
        if (event.type === "plan") {
          setEnvelope(event.envelope);
          setPhase("plan");
          return;
        }
        if (event.type === "needs_input") {
          setQuestions(event.questions);
          setSession(event.session);
          setPhase("questions");
          return;
        }
        if (event.type === "error") {
          setError(event.message);
          setPhase("error");
          return;
        }
        pushEvent(event);
      });
    } catch (err) {
      setError((err as Error).message);
      setPhase("error");
    }
  }

  async function submit(text: string) {
    if (!text.trim() || mock) return;
    setQuestion(text.trim());
    setError("");
    setEnvelope(null);
    setSession(undefined);
    setPhase("planning");
    await runStream({ question: text.trim() });
  }

  async function answer(answers: Record<string, string>) {
    setPhase("planning");
    setError("");
    await runStream({ question, session, answers });
  }

  function reset() {
    runId.current++;
    setPhase("idle");
    setEnvelope(null);
    setQuestions([]);
    setSession(undefined);
    setError("");
    setQuestion("");
    setEvents([]);
    setLiveSteps([]);
    setMockPhase("idle");
    setMockQuestion(null);
    setMockAnswers({});
    setWeb(INITIAL_WEB);
  }

  function toggleMock() {
    if (!mock) {
      reset();
      setMock(true);
    } else {
      reset();
      setMock(false);
    }
  }

  function onSkillCreated(skill: Skill, stepId: string) {
    setEnvelope((current) => {
      if (!current) return current;
      const plan: Plan = {
        ...current.plan,
        steps: current.plan.steps.map((step) =>
          step.id === stepId
            ? {
                ...step,
                skillId: skill.id,
                skillName: skill.name,
                owner: skill.owner,
                layer: skill.layer,
                stage: skill.stage,
                missing: false,
                proposed: null
              }
            : step
        ),
        missingSkills: current.plan.missingSkills.filter((m) => m.id !== skill.id)
      };
      return { ...current, plan };
    });
    setToast(`Skill “${skill.name}” added to the catalog`);
  }

  async function walkEdge(edgeId: string, local: WebState, run: number): Promise<boolean> {
    const alive = () => run === runId.current;
    local.considering = [edgeId];
    setWeb({ ...local, loaded: [...local.loaded], traversed: [...local.traversed] });
    await sleep(520);
    if (!alive()) return false;

    const edge = MOCK_EDGE_BY_ID.get(edgeId);
    if (!edge) return false;
    if (!local.traversed.includes(edgeId)) local.traversed = [...local.traversed, edgeId];
    if (!local.loaded.includes(edge.to)) local.loaded = [...local.loaded, edge.to];
    local.current = edge.to;
    local.considering = [];
    setWeb({ ...local, loaded: [...local.loaded], traversed: [...local.traversed] });

    const node = MOCK_NODE_BY_ID.get(edge.to);
    if (node) {
      pushEvent({
        type: "search",
        query: node.title,
        matches: [{ id: node.id, name: node.label, owner: node.owner }]
      });
      pushEvent({ type: "skill", id: node.id, name: node.label, owner: node.owner });
      pushEvent({ type: "step", title: node.title });
    }
    await sleep(620);
    return alive();
  }

  function ask(next: MockQuestion | null, local: WebState) {
    setMockQuestion(next);
    setMockPhase(next ? "question" : "running");
    if (next) {
      local.considering = outgoingEdges(local.current ?? "redhat-datasets").map((e) => e.id);
      setWeb({ ...local, loaded: [...local.loaded], traversed: [...local.traversed] });
    }
  }

  async function startMock() {
    const run = ++runId.current;
    setPhase("planning");
    setMockPhase("running");
    setQuestion(PRESET_QUESTION);
    setEvents([]);
    setLiveSteps([]);
    setEnvelope(null);
    setMockAnswers({});
    setMockQuestion(null);
    const local: WebState = { loaded: ["platform"], current: "platform", traversed: [], considering: [] };
    setWeb({ ...local });

    pushEvent({ type: "status", message: "Reading the request" });
    pushEvent({
      type: "note",
      text: "The request is a LeRobot policy fine-tune with a simulation check. I need the dataset contract, a training recipe and an evaluation path."
    });
    pushEvent({
      type: "thinking",
      text: "The platform ships one pi0.5 fine-tune recipe. The dataset has to satisfy the model contract before anything runs, so I will load the model and data skills first."
    });
    await sleep(850);
    if (run !== runId.current) return;

    pushEvent({
      type: "search",
      query: "LeRobot dataset validation and model contract",
      matches: [
        { id: "redhat-datasets", name: "datasets", owner: "redhat" },
        { id: "redhat-model-specs", name: "model-specs", owner: "redhat" }
      ]
    });
    pushEvent({ type: "skill", id: "platform", name: "platform", owner: "redhat" });
    pushEvent({ type: "step", title: "Route and scope the request" });
    await sleep(650);
    if (run !== runId.current) return;

    if (!(await walkEdge("e1", local, run))) return;
    if (!(await walkEdge("e2", local, run))) return;
    await sleep(350);
    if (run !== runId.current) return;
    ask(nextQuestion({}), local);
  }

  async function answerMock(option: MockOption) {
    if (!mockQuestion) return;
    const answers = { ...mockAnswers, [mockQuestion.id]: option.value };
    setMockAnswers(answers);
    setMockQuestion(null);
    setMockPhase("running");

    const run = ++runId.current;
    const local: WebState = { ...web, considering: [] };
    pushEvent({ type: "note", text: `Chose “${option.label}”.` });
    pushEvent({ type: "thinking", text: option.detail });
    await sleep(450);
    if (run !== runId.current) return;

    for (const edgeId of option.edges) {
      if (!(await walkEdge(edgeId, local, run))) return;
    }
    await sleep(350);
    if (run !== runId.current) return;

    const next = nextQuestion(answers);
    if (next) {
      ask(next, local);
      return;
    }

    const { plan, links, trace } = buildMockPlan(local.loaded, answers, local.traversed);
    setEnvelope({
      plan,
      links,
      trace,
      usage: { input: 0, output: 0 },
      model: "mock · no model calls",
      catalogCount: 51
    });
    setPhase("plan");
    setMockPhase("done");
  }

  const showMockBadge = mock;

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <div>
            <div className="brand-name">Skill Web</div>
            <div className="brand-sub">physical AI skill visualizer</div>
          </div>
        </div>
        <div className="topbar-right">
          {!mock && health?.apiBaseHost && health.apiBaseHost !== "api.anthropic.com" && (
            <span className="pill" title={`Model endpoint: ${health.apiBaseHost}`}>
              gateway · {health.apiBaseHost}
            </span>
          )}
          {!mock && (
            <span
              className={"pill pill-model" + (health && !health.hasCredentials ? " pill-warn" : "")}
              title={health?.model}
            >
              {health && !health.hasCredentials ? "no credentials" : health?.model ?? "model"}
            </span>
          )}
          {showMockBadge && <span className="pill pill-mock">mock · no model calls</span>}
          <button className={"mock-btn" + (mock ? " active" : "")} type="button" onClick={toggleMock}>
            {mock ? "Exit mock" : "Mock Mode"}
          </button>
          {phase !== "idle" && (
            <button className="ghost-btn" type="button" onClick={reset}>
              New question
            </button>
          )}
        </div>
      </header>

      {!mock && health && !health.hasCredentials && (
        <div className="banner">
          The server has no model credentials. Set <code>ANTHROPIC_API_KEY</code> or{" "}
          <code>ANTHROPIC_AUTH_TOKEN</code> and restart the server to plan.
        </div>
      )}

      {phase === "idle" && (
        <main className="hero">
          <p className="eyebrow">ask · search · plan · drill down</p>
          <h1>
            Ask for a physical AI job.
            <br />
            Watch the agent work the skill web.
          </h1>
          <p className="lede">
            Give it a goal. It searches the skill web, asks what it needs, and returns a checklist where every
            step is bound to a skill — or marked as a skill that should exist. The web is a directed acyclic
            graph: each skill holds domain knowledge for one thing and points to related skills and entry
            points into adjacent pathways.
          </p>
          {mock ? <MockStart onStart={startMock} /> : <Composer onSubmit={submit} busy={false} />}
        </main>
      )}

      {phase !== "idle" && (
        <main className="workspace">
          <div className="question-bar">
            <span className="question-label">Request</span>
            <p>{question}</p>
            {preview && <span className="pill pill-preview">preview fixture</span>}
            {mock && <span className="pill pill-mock">mock walkthrough</span>}
          </div>

          {mock && phase !== "plan" ? (
            <MockLive
              web={web}
              events={events}
              steps={liveSteps}
              question={mockQuestion}
              onAnswer={answerMock}
            />
          ) : phase === "planning" ? (
            <LiveBuild events={events} steps={liveSteps} />
          ) : phase === "questions" ? (
            <Questions
              questions={questions}
              onSubmit={answer}
              onCancel={() => setPhase("idle")}
              busy={false}
            />
          ) : phase === "error" ? (
            <div className="error-card">
              <h2>That plan did not come back.</h2>
              <p>{error}</p>
              <div className="row">
                <button className="primary-btn" type="button" onClick={() => submit(question)}>
                  Try again
                </button>
                <button className="ghost-btn" type="button" onClick={reset}>
                  Start over
                </button>
              </div>
            </div>
          ) : null}

          {phase === "plan" && envelope && (
            <PlanView
              plan={envelope.plan}
              links={envelope.links ?? []}
              trace={envelope.trace}
              usage={envelope.usage}
              model={envelope.model}
              catalogCount={envelope.catalogCount}
              onSkillCreated={onSkillCreated}
            />
          )}
        </main>
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

function MockStart({ onStart }: { onStart: () => void }) {
  return (
    <section className="mock-start">
      <div className="mock-start-head">
        <span className="eyebrow">mock mode</span>
        <span className="pill pill-mock">no model calls</span>
      </div>
      <h2>One fixed demo question</h2>
      <blockquote>{PRESET_QUESTION}</blockquote>
      <p className="mock-hint">
        You will answer two or three questions. Each answer highlights an edge in the skill web; the agent loads
        the skill at the far end and shows the plan it builds from that path.
      </p>
      <button className="primary-btn" type="button" onClick={onStart}>
        Run the walkthrough
      </button>
    </section>
  );
}

function MockLive({
  web,
  events,
  steps,
  question,
  onAnswer
}: {
  web: WebState;
  events: PlanEvent[];
  steps: string[];
  question: MockQuestion | null;
  onAnswer: (option: MockOption) => void;
}) {
  const feed = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = feed.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [events.length]);

  return (
    <div className="mock-layout">
      <section className="live-card mock-graph" aria-live="polite">
        <div className="live-head">
          <span className="eyebrow">skill web · live traversal</span>
          <span className="live-pulse" aria-hidden="true" />
        </div>
        <MockWeb state={web} />
      </section>

      <div className="mock-side">
        <section className="live-card mock-feed">
          <div className="live-head">
            <span className="eyebrow">the agent's walk</span>
          </div>
          <div className="feed" ref={feed}>
            {events.length === 0 && <p className="feed-empty">Starting the walk…</p>}
            <ol>
              {events.map((event, i) => (
                <FeedItem event={event} key={i} />
              ))}
            </ol>
          </div>
        </section>

        <section className="live-card mock-steps">
          <div className="live-head">
            <span className="eyebrow">decided so far</span>
            <span className="build-count">{steps.length} skills</span>
          </div>
          {steps.length === 0 ? (
            <p className="feed-empty">No skill loaded yet.</p>
          ) : (
            <ol className="ghost-steps">
              {steps.map((title, i) => (
                <li key={title}>
                  <span className="gs-num">{i + 1}</span>
                  <span>{title}</span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      {question && (
        <section className="mock-question live-card">
          <p className="eyebrow">the agent asks · pick the edge</p>
          <h3>{question.prompt}</h3>
          <p className="question-why">{question.why}</p>
          <div className="mock-options">
            {question.options.map((option) => (
              <button className="mock-option" type="button" key={option.value} onClick={() => onAnswer(option)}>
                <strong>{option.label}</strong>
                <span>{option.detail}</span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function LiveBuild({ events, steps }: { events: PlanEvent[]; steps: string[] }) {
  const feed = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = feed.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [events.length]);

  return (
    <div className="live-grid">
      <section className="live-card" aria-live="polite">
        <div className="live-head">
          <span className="eyebrow">the agent's walk</span>
          <span className="live-pulse" aria-hidden="true" />
        </div>
        <div className="feed" ref={feed}>
          {events.length === 0 && <p className="feed-empty">Connecting to the model…</p>}
          <ol>
            {events.map((event, i) => (
              <FeedItem event={event} key={i} />
            ))}
          </ol>
        </div>
      </section>

      <section className="live-card build-card">
        <div className="live-head">
          <span className="eyebrow">plan forming</span>
          <span className="build-count">{steps.length} steps</span>
        </div>
        {steps.length === 0 ? (
          <p className="feed-empty">Waiting for the first step…</p>
        ) : (
          <ol className="ghost-steps">
            {steps.map((title, i) => (
              <li key={title}>
                <span className="gs-num">{i + 1}</span>
                <span>{title}</span>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

function FeedItem({ event }: { event: PlanEvent }) {
  switch (event.type) {
    case "status":
      return (
        <li className="ev ev-status">
          <span className="ev-dot" aria-hidden="true" />
          {event.message}
        </li>
      );
    case "tool":
      return (
        <li className="ev ev-tool">
          <code>{event.name}</code>
        </li>
      );
    case "search":
      return (
        <li className="ev ev-search">
          <code>search_skills</code>
          <span className="ev-query">“{event.query}”</span>
          <span className="ev-count">{event.matches.length}</span>
          {event.matches.length > 0 && (
            <div className="ev-matches">
              {event.matches.slice(0, 5).map((m) => (
                <span className={"mini-chip " + m.owner} key={m.id}>
                  {m.name}
                </span>
              ))}
            </div>
          )}
        </li>
      );
    case "skill":
      return (
        <li className="ev ev-skill">
          <code>get_skill</code>
          <span className={"mini-chip " + event.owner}>{event.name}</span>
        </li>
      );
    case "thinking": {
      const text = event.text.trim();
      if (!text) return null;
      return <li className="ev ev-thinking">{text.length > 240 ? text.slice(0, 238) + "…" : text}</li>;
    }
    case "note": {
      const text = event.text.trim();
      if (!text) return null;
      return <li className="ev ev-note">{text.length > 240 ? text.slice(0, 238) + "…" : text}</li>;
    }
    case "step":
      return (
        <li className="ev ev-step">
          <span aria-hidden="true">+</span> {event.title}
        </li>
      );
    default:
      return null;
  }
}
