import Anthropic from "@anthropic-ai/sdk";

const baseURL = process.env.ANTHROPIC_BASE_URL;
const apiKey = process.env.ANTHROPIC_API_KEY;
const authToken = process.env.ANTHROPIC_AUTH_TOKEN;

const candidates = [
  process.env.ANTHROPIC_MODEL,
  "rits/deepseek-ai/DeepSeek-V4.1-Flash-1017",
  "deepseek-ai/DeepSeek-V4.1-Flash-1017",
  "deepseek-v4.1-flash"
].filter(Boolean) as string[];

for (const model of candidates) {
  const client = new Anthropic({ apiKey, authToken, baseURL });
  try {
    const res = await client.messages.create({
      model,
      max_tokens: 32,
      messages: [{ role: "user", content: "Reply with exactly: ok" }]
    });
    const text = res.content
      .filter((b) => b.type === "text")
      .map((b) => ("text" in b ? b.text : ""))
      .join("");
    console.log("OK", model, "->", res.model, "|", text.trim(), "|", res.usage);
    process.exit(0);
  } catch (err) {
    const e = err as { status?: number; message?: string };
    console.log("FAIL", model, "->", e.status, e.message?.slice(0, 200));
  }
}
process.exit(1);
