function cleanBaseUrl(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  return trimmed.replace(/\/+$/, "");
}

function cleanBasePath(value: string | undefined): string {
  const trimmed = value?.trim();
  if (!trimmed || trimmed === "/") return "/";
  return "/" + trimmed.replace(/^\/+|\/+$/g, "");
}

export const config = {
  port: Number(process.env.PORT ?? 8787),
  model: process.env.ANTHROPIC_MODEL?.trim() || "rits/deepseek-ai/DeepSeek-V4.1-Flash-1017",
  apiKey: process.env.ANTHROPIC_API_KEY?.trim() || undefined,
  authToken: process.env.ANTHROPIC_AUTH_TOKEN?.trim() || undefined,
  baseUrl: cleanBaseUrl(process.env.ANTHROPIC_BASE_URL),
  basePath: cleanBasePath(process.env.APP_BASE_PATH)
};

export function hasCredentials(): boolean {
  return Boolean(config.apiKey || config.authToken);
}

export function baseUrlHost(): string | null {
  if (!config.baseUrl) return null;
  try {
    return new URL(config.baseUrl).host;
  } catch {
    return config.baseUrl;
  }
}

export function authMode(): "api-key" | "auth-token" | "none" {
  if (config.apiKey) return "api-key";
  if (config.authToken) return "auth-token";
  return "none";
}

export function clientBasePath(): string {
  return config.basePath === "/" ? "/" : config.basePath + "/";
}
