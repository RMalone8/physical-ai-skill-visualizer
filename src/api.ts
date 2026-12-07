import type { PlanEvent, PlanResponse, Skill } from "../shared/types";

const BASE = import.meta.env.BASE_URL;
const url = (path: string) => BASE + path.replace(/^\//, "");

async function json<T>(res: Response): Promise<T> {
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((body as { error?: string }).error || `Request failed (${res.status})`);
  }
  return body as T;
}

export async function askPlanner(input: {
  question: string;
  session?: unknown;
  answers?: Record<string, string>;
}): Promise<PlanResponse> {
  const res = await fetch(url("api/plan"), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input)
  });
  return json<PlanResponse>(res);
}

export async function streamPlanner(
  input: { question: string; session?: unknown; answers?: Record<string, string> },
  onEvent: (event: PlanEvent) => void
): Promise<void> {
  const res = await fetch(url("api/plan/stream"), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input)
  });
  if (!res.ok || !res.body) {
    const body = await res.json().catch(() => ({}));
    throw new Error((body as { error?: string }).error || `Request failed (${res.status})`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let index: number;
    while ((index = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, index).trim();
      buffer = buffer.slice(index + 1);
      if (!line) continue;
      try {
        onEvent(JSON.parse(line) as PlanEvent);
      } catch {
        // ignore an incomplete line; the next chunk completes it
      }
    }
  }

  if (buffer.trim()) {
    try {
      onEvent(JSON.parse(buffer) as PlanEvent);
    } catch {
      // ignore trailing partial line
    }
  }
}

export async function createSkill(input: {
  name: string;
  when: string;
  summary: string;
  steps?: string[];
  owner?: string;
  layer?: string;
  stage?: string;
  id?: string;
}): Promise<Skill> {
  const res = await fetch(url("api/skills"), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input)
  });
  const data = await json<{ skill: Skill }>(res);
  return data.skill;
}

export interface Health {
  ok: boolean;
  model: string;
  hasCredentials: boolean;
  authMode: "api-key" | "auth-token" | "none";
  apiBaseHost: string | null;
  basePath: string;
}

export async function getHealth(): Promise<Health> {
  const res = await fetch(url("api/health"));
  return json<Health>(res);
}
