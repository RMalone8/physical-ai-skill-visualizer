import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { addCustomSkill, loadSkills } from "./catalog";
import { runPlanner } from "./planner";
import { authMode, baseUrlHost, clientBasePath, config, hasCredentials } from "./config";
import type { Session } from "../shared/types";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const app = express();
const router = express.Router();

app.use(express.json({ limit: "1mb" }));

router.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    model: config.model,
    hasCredentials: hasCredentials(),
    authMode: authMode(),
    apiBaseHost: baseUrlHost(),
    basePath: clientBasePath()
  });
});

router.get("/api/catalog", (_req, res) => {
  try {
    const skills = loadSkills();
    res.json({ count: skills.length, skills });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

router.post("/api/skills", (req, res) => {
  try {
    const { name, when, summary, steps, owner, tags, layer, stage, id } = req.body ?? {};
    if (typeof name !== "string" || !name.trim()) throw new Error("name is required");
    if (typeof when !== "string" || !when.trim()) throw new Error("when is required");
    if (typeof summary !== "string" || !summary.trim()) throw new Error("summary is required");
    const skill = addCustomSkill({
      name,
      when,
      summary,
      steps: Array.isArray(steps) ? steps.filter((s: unknown): s is string => typeof s === "string") : [],
      owner: owner === "redhat" || owner === "proposed" || owner === "nvidia" ? owner : undefined,
      tags: Array.isArray(tags) ? tags.filter((t: unknown): t is string => typeof t === "string") : undefined,
      layer: layer === "Data" || layer === "Model" || layer === "Serving" || layer === "Operations" ? layer : undefined,
      stage: typeof stage === "string" ? stage : undefined,
      id: typeof id === "string" ? id : undefined
    });
    res.status(201).json({ skill });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

router.post("/api/plan", async (req, res) => {
  try {
    const { question, session, answers } = req.body ?? {};
    if (typeof question !== "string" || !question.trim()) throw new Error("question is required");
    if (question.length > 2000) throw new Error("question is too long (2000 character max)");
    if (session && typeof session !== "object") throw new Error("invalid session");
    if (answers && typeof answers !== "object") throw new Error("invalid answers");
    const result = await runPlanner({
      question: question.trim(),
      session: session as Session | undefined,
      answers: answers as Record<string, string> | undefined
    });
    res.json(result);
  } catch (err) {
    const message = (err as Error).message || "Planning failed";
    const status = /credential|API_KEY|AUTH_TOKEN/i.test(message) ? 503 : 500;
    res.status(status).json({ error: message });
  }
});

router.post("/api/plan/stream", async (req, res) => {
  res.status(200);
  res.setHeader("content-type", "application/x-ndjson; charset=utf-8");
  res.setHeader("cache-control", "no-cache, no-transform");
  res.setHeader("x-accel-buffering", "no");
  const send = (event: unknown) => {
    res.write(JSON.stringify(event) + "\n");
  };
  try {
    const { question, session, answers } = req.body ?? {};
    if (typeof question !== "string" || !question.trim()) throw new Error("question is required");
    if (question.length > 2000) throw new Error("question is too long (2000 character max)");
    if (session && typeof session !== "object") throw new Error("invalid session");
    if (answers && typeof answers !== "object") throw new Error("invalid answers");
    await runPlanner(
      {
        question: question.trim(),
        session: session as Session | undefined,
        answers: answers as Record<string, string> | undefined
      },
      send
    );
  } catch (err) {
    send({ type: "error", message: (err as Error).message || "Planning failed" });
  } finally {
    res.end();
  }
});

app.use(config.basePath, router);

if (process.env.NODE_ENV === "production") {
  app.use(config.basePath, express.static(path.join(ROOT, "dist")));
  app.use(config.basePath, (req, res, next) => {
    if (req.method === "GET" && !req.path.startsWith("/api")) {
      res.sendFile(path.join(ROOT, "dist", "index.html"));
      return;
    }
    next();
  });
}

if (config.basePath !== "/") {
  app.get("/", (_req, res) => res.redirect(clientBasePath()));
}

app.listen(config.port, () => {
  const creds = hasCredentials() ? `credentials: ${authMode()}` : "NO CREDENTIALS";
  const endpoint = baseUrlHost() ?? "api.anthropic.com";
  console.log(
    `Skill Web on http://localhost:${config.port}${clientBasePath()} · model ${config.model} · ${endpoint} · ${creds}`
  );
});
