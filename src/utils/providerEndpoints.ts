export function isPrivateHostname(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (
    h === "localhost" ||
    h === "0.0.0.0" ||
    h === "::1" ||
    h.endsWith(".local") ||
    h.endsWith(".internal")
  ) {
    return true;
  }
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
  }
  return false;
}

/**
 * Normalizes OpenAI-compatible Base URLs (including short domains like
 * https://groq.com, https://openrouter.ai, https://siliconflow.com, or
 * https://pollinations.ai) into their live /chat/completions endpoints.
 */
export function normalizeOpenAiEndpoint(
  provider: string,
  rawBaseUrl: string,
  options?: { blockPrivateHosts?: boolean }
): string {
  const trimmed = rawBaseUrl.trim().replace(/\/+$/, "");
  if (!trimmed) {
    throw new Error("Base URL is required for this provider. Please set it in Settings.");
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`);
  } catch {
    throw new Error("Invalid Base URL. Please enter a valid https:// URL in Settings.");
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("Base URL must start with https:// or http://.");
  }

  if (options?.blockPrivateHosts && isPrivateHostname(parsed.hostname)) {
    throw new Error("Local or private network Base URLs are not allowed.");
  }

  const host = parsed.hostname.toLowerCase();
  const cleanPath = parsed.pathname.replace(/\/+$/, "");

  // Smart mapping for well-known short marketing domains
  if (provider === "groq" && (host === "groq.com" || host === "www.groq.com")) {
    return "https://api.groq.com/openai/v1/chat/completions";
  }
  if (provider === "groq" && host === "api.groq.com" && !cleanPath.includes("/chat/completions")) {
    return "https://api.groq.com/openai/v1/chat/completions";
  }

  if (provider === "openrouter" && (host === "openrouter.ai" || host === "www.openrouter.ai")) {
    if (!cleanPath || cleanPath === "/api") {
      return "https://openrouter.ai/api/v1/chat/completions";
    }
  }

  if (
    provider === "siliconflow" &&
    (host === "siliconflow.com" || host === "www.siliconflow.com")
  ) {
    return "https://api.siliconflow.com/v1/chat/completions";
  }

  if (
    provider === "pollinations" &&
    (host === "pollinations.ai" || host === "www.pollinations.ai")
  ) {
    return "https://gen.pollinations.ai/v1/chat/completions";
  }
  if (
    provider === "pollinations" &&
    host === "gen.pollinations.ai" &&
    !cleanPath.includes("/chat/completions")
  ) {
    return "https://gen.pollinations.ai/v1/chat/completions";
  }
  if (
    provider === "pollinations" &&
    host === "text.pollinations.ai" &&
    !cleanPath.includes("/chat/completions")
  ) {
    return `${parsed.origin}${cleanPath || "/openai"}/chat/completions`;
  }

  if (
    provider === "mistral" &&
    (host === "mistral.ai" || host === "www.mistral.ai")
  ) {
    return "https://api.mistral.ai/v1/chat/completions";
  }
  if (
    provider === "mistral" &&
    host === "api.mistral.ai" &&
    !cleanPath.includes("/chat/completions")
  ) {
    return "https://api.mistral.ai/v1/chat/completions";
  }

  if (
    (host === "huggingface.co" || host === "www.huggingface.co") &&
    !cleanPath.includes("/chat/completions")
  ) {
    return "https://router.huggingface.co/v1/chat/completions";
  }
  if (
    host === "router.huggingface.co" &&
    !cleanPath.includes("/chat/completions")
  ) {
    return `${parsed.origin}${cleanPath || "/v1"}/chat/completions`;
  }

  if (cleanPath.endsWith("/chat/completions")) {
    return `${parsed.origin}${cleanPath}`;
  }
  if (
    cleanPath.endsWith("/v1") ||
    cleanPath.endsWith("/openai/v1") ||
    cleanPath.endsWith("/api/v1") ||
    cleanPath.endsWith("/openai")
  ) {
    return `${parsed.origin}${cleanPath}/chat/completions`;
  }
  if (!cleanPath || cleanPath === "/") {
    return `${parsed.origin}/v1/chat/completions`;
  }
  return `${parsed.origin}${cleanPath}/chat/completions`;
}

/**
 * Normalizes a Replicate Base URL (such as https://replicate.com or
 * https://api.replicate.com/v1) into its API v1 root URL.
 */
export function normalizeReplicateBaseUrl(
  rawBaseUrl: string,
  options?: { blockPrivateHosts?: boolean }
): string {
  const trimmed = (rawBaseUrl.trim() || "https://api.replicate.com/v1").replace(/\/+$/, "");

  let parsed: URL;
  try {
    parsed = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`);
  } catch {
    throw new Error("Invalid Replicate Base URL. Please enter a valid https:// URL in Settings.");
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("Base URL must start with https:// or http://.");
  }

  if (options?.blockPrivateHosts && isPrivateHostname(parsed.hostname)) {
    throw new Error("Local or private network Base URLs are not allowed.");
  }

  const host = parsed.hostname.toLowerCase();
  const cleanPath = parsed.pathname.replace(/\/+$/, "");

  if (host === "replicate.com" || host === "www.replicate.com") {
    return "https://api.replicate.com/v1";
  }

  if (cleanPath.endsWith("/v1")) {
    return `${parsed.origin}${cleanPath}`;
  }
  if (!cleanPath || cleanPath === "/") {
    return `${parsed.origin}/v1`;
  }
  return `${parsed.origin}${cleanPath}`;
}

/**
 * Builds a validated Backend Proxy POST URL for the given provider id,
 * e.g. https://pakchat-proxy.wwork4354.workers.dev?provider=gemini.
 */
export function buildProxyEndpoint(
  rawProxyBaseUrl: string,
  proxyProviderId: string,
  options?: { blockPrivateHosts?: boolean }
): string {
  const trimmed = rawProxyBaseUrl.trim().replace(/\/+$/, "");
  if (!trimmed) {
    throw new Error("Backend Proxy URL is empty.");
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`);
  } catch {
    throw new Error("Invalid Backend Proxy URL.");
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("Backend Proxy URL must start with https:// or http://.");
  }

  if (options?.blockPrivateHosts && isPrivateHostname(parsed.hostname)) {
    throw new Error("Local or private network proxy URLs are not allowed.");
  }

  const cleanProvider = proxyProviderId.trim().replace(/^\/+|\/+$/g, "");
  parsed.searchParams.set("provider", cleanProvider);
  return parsed.toString();
}
