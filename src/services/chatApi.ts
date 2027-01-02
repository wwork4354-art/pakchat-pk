import { SCAM_CHECKER_INSTRUCTION, SYSTEM_INSTRUCTION } from "../config/systemPrompt";
import type { SourceCitation } from "../types/chat";
import {
  AUTO_ROUTE_ORDER,
  getProxyProviderId,
  PROVIDER_DEFINITIONS,
  PROXY_URL,
  type ProviderId,
  type RoutingMode,
} from "../types/providers";
import { buildProxyEndpoint } from "../utils/providerEndpoints";

export interface OutgoingAttachment {
  kind: "image" | "video";
  mimeType: string;
  data: string;
  name?: string;
}

export interface OutgoingMessage {
  role: "user" | "assistant";
  text: string;
  attachments?: OutgoingAttachment[];
}

export interface ProviderRequestOptions {
  provider: ProviderId;
  routingMode?: RoutingMode;
  apiKey?: string;
  baseUrl?: string;
  model?: string;
  modelsByProvider?: Partial<Record<ProviderId, string>>;
  backendProxyUrl?: string;
}

export interface StreamCallbacks {
  onDelta: (chunk: string) => void;
  onSources: (sources: SourceCitation[]) => void;
  onError: (message: string, options?: { needsSettings?: boolean }) => void;
  onDone: () => void;
  onProviderUsed?: (providerId: ProviderId) => void;
}

export const API_ENDPOINT = "/api/chat";
const CLIENT_REQUEST_TIMEOUT_MS = 45_000;
const AUTO_ATTEMPT_TIMEOUT_MS = 8_000;
const AUTO_WORKER_SCAN_BUDGET_MS = 16_000;

// In-memory smart health tracker so subsequent messages immediately prefer the
// fastest working provider and skip recently failed/rate-limited ones.
let lastHealthyProvider: ProviderId | null = null;
const providerCooldownUntil = new Map<ProviderId, number>();

function markProviderHealthy(providerId: ProviderId) {
  lastHealthyProvider = providerId;
  providerCooldownUntil.delete(providerId);
}

function markProviderCooldown(providerId: ProviderId, status?: number) {
  const now = Date.now();
  // Skip unconfigured/invalid-key/unsupported providers for 10 min so follow-ups stay instant
  const durationMs =
    status === 400 || status === 401 || status === 403
      ? 600_000
      : status === 402 || status === 429
        ? 120_000
        : 45_000;
  providerCooldownUntil.set(providerId, now + durationMs);
  if (lastHealthyProvider === providerId) {
    lastHealthyProvider = null;
  }
}

function hasMediaAttachments(messages: OutgoingMessage[]): boolean {
  const last = messages[messages.length - 1];
  return Boolean(last?.role === "user" && last.attachments && last.attachments.length > 0);
}

function buildAutoCandidateOrder(messages: OutgoingMessage[]): ProviderId[] {
  const baseOrder: ProviderId[] = hasMediaAttachments(messages)
    ? ["gemini", ...AUTO_ROUTE_ORDER.filter((p) => p !== "gemini")]
    : [...AUTO_ROUTE_ORDER];

  const now = Date.now();
  const healthy: ProviderId[] = [];
  const cooling: ProviderId[] = [];

  for (const id of baseOrder) {
    const until = providerCooldownUntil.get(id) ?? 0;
    if (until > now) {
      cooling.push(id);
    } else {
      healthy.push(id);
    }
  }

  // Promote the last working provider to the front for instant replies (unless media requires Gemini first)
  if (lastHealthyProvider && !hasMediaAttachments(messages)) {
    const idx = healthy.indexOf(lastHealthyProvider);
    if (idx > 0) {
      healthy.splice(idx, 1);
      healthy.unshift(lastHealthyProvider);
    }
  }

  // Only return healthy providers first; include cooling providers only when none are healthy
  // so subsequent messages skip dead/unconfigured providers immediately without latency.
  return healthy.length > 0 ? healthy : cooling;
}

/**
 * Mobile-safe CORS fetch options compatible with Chrome/Safari on Android & iOS
 * and Pakistani mobile networks (Jazz, Zong, Telenor, Ufone).
 * Omits credentials (required for Access-Control-Allow-Origin: *) and avoids
 * any desktop-only or unnecessary custom headers that break preflight on mobile.
 */
function buildMobileSafeFetchInit(
  bodyPayload: unknown,
  signal: AbortSignal
): RequestInit {
  return {
    method: "POST",
    mode: "cors",
    credentials: "omit",
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(bodyPayload),
    signal,
  };
}

function buildGeminiContentsPayload(messages: OutgoingMessage[]) {
  return messages.map((m, idx, arr) => {
    const isLast = idx === arr.length - 1;
    const parts: Array<Record<string, unknown>> = [];
    if (isLast && m.role === "user" && m.attachments?.length) {
      for (const att of m.attachments) {
        if (att.data) {
          parts.push({ inline_data: { mime_type: att.mimeType, data: att.data } });
        }
      }
    }
    if (m.text.trim()) parts.push({ text: m.text.trim() });
    return { role: m.role === "assistant" ? "model" : "user", parts };
  });
}

function buildOpenAiMessagesPayload(messages: OutgoingMessage[], systemInstruction: string) {
  const formatted: Array<Record<string, unknown>> = [
    { role: "system", content: systemInstruction },
  ];
  messages.forEach((m, i) => {
    const isLast = i === messages.length - 1;
    const imgs = isLast ? (m.attachments ?? []).filter((a) => a.kind === "image" && a.data) : [];
    if (m.role === "user" && imgs.length > 0) {
      const content: Array<Record<string, unknown>> = [
        { type: "text", text: m.text.trim() || "Analyze the attached image." },
        ...imgs.map((img) => ({
          type: "image_url",
          image_url: { url: `data:${img.mimeType};base64,${img.data}` },
        })),
      ];
      formatted.push({ role: "user", content });
    } else if (m.text.trim()) {
      formatted.push({ role: m.role, content: m.text.trim() });
    }
  });
  return formatted;
}

interface ProxyAttemptResult {
  ok: boolean;
  emitted: boolean;
  status?: number;
  errorMessage?: string;
}

function formatFriendlyBusyMessage(providerName: string, status?: number): string {
  if (status === 429 || status === 402) {
    return `${providerName} is temporarily busy due to high demand. Please wait a moment and try again.`;
  }
  return `${providerName} is temporarily unavailable. Please try again in a moment.`;
}

async function readOpenAiResponse(
  response: Response,
  onEmit: (chunk: string) => void,
  onActivity: () => void
): Promise<{ emitted: boolean; hadError: boolean }> {
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json") || !response.body) {
    try {
      const data = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
        output?: unknown;
        text?: string;
        error?: { message?: string } | string;
      };
      if (data.error) return { emitted: false, hadError: true };
      const replicateText = Array.isArray(data.output)
        ? data.output.join("")
        : typeof data.output === "string"
          ? data.output
          : "";
      const text =
        data.choices?.[0]?.message?.content ?? replicateText ?? data.text ?? "";
      if (!text) return { emitted: false, hadError: true };
      onActivity();
      onEmit(text);
      return { emitted: true, hadError: false };
    } catch {
      return { emitted: false, hadError: true };
    }
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let emitted = false;
  let hadError = false;

  const processLine = (line: string): boolean => {
    const trimmed = line.trim();
    if (!trimmed || !trimmed.startsWith("data:")) return false;
    const jsonStr = trimmed.slice(5).trim();
    if (!jsonStr || jsonStr === "[DONE]") return jsonStr === "[DONE]";
    try {
      const parsed = JSON.parse(jsonStr) as {
        choices?: Array<{ delta?: { content?: string }; message?: { content?: string } }>;
        error?: { message?: string } | string;
      };
      if (parsed.error) {
        hadError = true;
        return true;
      }
      const chunk =
        parsed.choices?.[0]?.delta?.content ?? parsed.choices?.[0]?.message?.content ?? "";
      if (chunk) {
        emitted = true;
        onActivity();
        onEmit(chunk);
      }
    } catch {
      // skip malformed partial frame
    }
    return false;
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (processLine(line)) return { emitted, hadError };
      }
    }
    buffer += decoder.decode();
    if (buffer.trim()) processLine(buffer);
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // ignore
    }
  }

  return { emitted, hadError: hadError && !emitted };
}

async function readGeminiProxyResponse(
  response: Response,
  onEmit: (chunk: string) => void,
  onActivity: () => void
): Promise<{ emitted: boolean; hadError: boolean }> {
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("text/event-stream") && response.body) {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let emitted = false;

    const parseLine = (line: string) => {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) return;
      const dataStr = trimmed.slice(5).trim();
      if (!dataStr || dataStr === "[DONE]") return;
      try {
        const json = JSON.parse(dataStr) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          text?: string;
        };
        const chunk =
          json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ??
          json.text ??
          "";
        if (chunk) {
          emitted = true;
          onActivity();
          onEmit(chunk);
        }
      } catch {
        // ignore partial frame
      }
    };

    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() ?? "";
        for (const l of lines) parseLine(l);
      }
      buffer += decoder.decode();
      if (buffer.trim()) parseLine(buffer);
    } finally {
      try {
        reader.releaseLock();
      } catch {
        // ignore
      }
    }
    return { emitted, hadError: !emitted };
  }

  try {
    const data = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      text?: string;
      error?: { message?: string } | string;
    };
    if (data.error) return { emitted: false, hadError: true };
    const text =
      data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ??
      data.text ??
      "";
    if (!text) return { emitted: false, hadError: true };
    onActivity();
    onEmit(text);
    return { emitted: true, hadError: false };
  } catch {
    return { emitted: false, hadError: true };
  }
}

/**
 * Attempts a single provider directly through the Cloudflare Worker backend endpoint
 * with zero client-side API keys and mobile-safe CORS options.
 */
async function attemptCloudflareProvider(
  providerId: ProviderId,
  payload: {
    messages: OutgoingMessage[];
    mode?: "chat" | "scam_check";
  },
  model: string,
  proxyBase: string,
  parentSignal: AbortSignal,
  timeoutMs: number,
  onFirstDelta: (providerId: ProviderId) => void,
  onDelta: (chunk: string) => void,
  onParentActivity: () => void
): Promise<ProxyAttemptResult> {
  const def = PROVIDER_DEFINITIONS[providerId];
  const proxyProviderId = getProxyProviderId(providerId);
  const activeInstruction =
    payload.mode === "scam_check" ? SCAM_CHECKER_INSTRUCTION : SYSTEM_INSTRUCTION;

  let endpoint: string;
  try {
    endpoint = buildProxyEndpoint(proxyBase, proxyProviderId);
  } catch {
    return {
      ok: false,
      emitted: false,
      errorMessage: formatFriendlyBusyMessage(def.name),
    };
  }

  const bodyPayload =
    providerId === "gemini"
      ? {
          provider: "gemini",
          model,
          system_instruction: { parts: [{ text: activeInstruction }] },
          contents: buildGeminiContentsPayload(payload.messages),
        }
      : {
          provider: proxyProviderId,
          model,
          messages: buildOpenAiMessagesPayload(payload.messages, activeInstruction),
          stream: true,
        };

  const attemptController = new AbortController();
  let attemptTimedOut = false;
  let attemptTimer = window.setTimeout(() => {
    attemptTimedOut = true;
    attemptController.abort();
  }, timeoutMs);

  const forwardParentAbort = () => attemptController.abort();
  if (parentSignal.aborted) {
    window.clearTimeout(attemptTimer);
    return { ok: false, emitted: false };
  }
  parentSignal.addEventListener("abort", forwardParentAbort);

  let emittedAny = false;
  const resetAttemptTimer = () => {
    window.clearTimeout(attemptTimer);
    if (!attemptController.signal.aborted) {
      // Once streaming starts, always allow the full 45s per stall window
      attemptTimer = window.setTimeout(() => {
        attemptTimedOut = true;
        attemptController.abort();
      }, CLIENT_REQUEST_TIMEOUT_MS);
    }
    onParentActivity();
  };

  const handleEmit = (chunk: string) => {
    if (!emittedAny) {
      emittedAny = true;
      onFirstDelta(providerId);
      markProviderHealthy(providerId);
    }
    onDelta(chunk);
  };

  try {
    const res = await fetch(
      endpoint,
      buildMobileSafeFetchInit(bodyPayload, attemptController.signal)
    );

    if (!res.ok) {
      markProviderCooldown(providerId, res.status);
      return {
        ok: false,
        emitted: false,
        status: res.status,
        errorMessage: formatFriendlyBusyMessage(def.name, res.status),
      };
    }

    const contentType = res.headers.get("content-type") || "";
    if (contentType.includes("text/html")) {
      markProviderCooldown(providerId);
      return {
        ok: false,
        emitted: false,
        errorMessage: formatFriendlyBusyMessage(def.name),
      };
    }

    // Response headers arrived cleanly — give streaming reads the full 45s watchdog
    resetAttemptTimer();

    const parsed =
      providerId === "gemini"
        ? await readGeminiProxyResponse(res, handleEmit, resetAttemptTimer)
        : await readOpenAiResponse(res, handleEmit, resetAttemptTimer);

    if (parsed.emitted) {
      markProviderHealthy(providerId);
      return { ok: true, emitted: true };
    }

    markProviderCooldown(providerId);
    return {
      ok: false,
      emitted: false,
      errorMessage: formatFriendlyBusyMessage(def.name),
    };
  } catch (err) {
    if (parentSignal.aborted) {
      throw err;
    }
    markProviderCooldown(providerId, attemptTimedOut ? 504 : undefined);
    return {
      ok: false,
      emitted: emittedAny,
      status: attemptTimedOut ? 504 : undefined,
      errorMessage: formatFriendlyBusyMessage(def.name),
    };
  } finally {
    window.clearTimeout(attemptTimer);
    parentSignal.removeEventListener("abort", forwardParentAbort);
  }
}

/**
 * Optional server-side /api/chat fallback (active in AI Studio / full-stack preview).
 * Returns { handled: true, emitted } if /api/chat responded (not 404/HTML).
 */
async function tryLocalServerFallback(
  payload: {
    messages: OutgoingMessage[];
    enableSearch: boolean;
    enableUrlContext?: boolean;
    mode?: "chat" | "scam_check";
    providerConfig: { provider: ProviderId; model?: string; backendProxyUrl?: string };
  },
  callbacks: StreamCallbacks,
  signal: AbortSignal,
  onActivity: () => void
): Promise<{ handled: boolean; emitted: boolean }> {
  let response: Response | null = null;
  try {
    response = await fetch(
      API_ENDPOINT,
      buildMobileSafeFetchInit(payload, signal)
    );
  } catch (fetchErr) {
    if ((fetchErr as { name?: string })?.name === "AbortError") {
      throw fetchErr;
    }
    return { handled: false, emitted: false };
  }

  const contentType = response.headers.get("content-type") || "";
  if (
    response.status === 404 ||
    response.status === 405 ||
    contentType.includes("text/html") ||
    !response.ok
  ) {
    return { handled: false, emitted: false };
  }

  if (contentType.includes("application/json")) {
    const data = (await response.json()) as {
      text?: string;
      error?: string;
      sources?: SourceCitation[];
    };
    if (data.error || !data.text) return { handled: false, emitted: false };
    onActivity();
    callbacks.onProviderUsed?.(payload.providerConfig.provider);
    callbacks.onDelta(data.text);
    if (Array.isArray(data.sources) && data.sources.length > 0) {
      callbacks.onSources(data.sources);
    }
    return { handled: true, emitted: true };
  }

  if (!response.body) return { handled: false, emitted: false };

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let emitted = false;

  const processEventBlock = (rawEvent: string): boolean => {
    const lines = rawEvent.split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith(":") || !trimmed.startsWith("data:")) continue;
      const jsonStr = trimmed.slice(5).trim();
      if (!jsonStr) continue;
      try {
        const parsed = JSON.parse(jsonStr) as {
          type?: string;
          text?: string;
          sources?: SourceCitation[];
        };
        if (parsed.type === "delta" && typeof parsed.text === "string" && parsed.text) {
          if (!emitted) {
            emitted = true;
            callbacks.onProviderUsed?.(payload.providerConfig.provider);
          }
          onActivity();
          callbacks.onDelta(parsed.text);
        } else if (parsed.type === "sources" && Array.isArray(parsed.sources)) {
          callbacks.onSources(parsed.sources);
        } else if (parsed.type === "error") {
          return true;
        } else if (parsed.type === "done") {
          return true;
        }
      } catch {
        // skip partial frame
      }
    }
    return false;
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const events = buffer.split(/\r?\n\r?\n/);
      buffer = events.pop() ?? "";
      for (const rawEvent of events) {
        if (processEventBlock(rawEvent)) {
          return { handled: emitted, emitted };
        }
      }
    }
    buffer += decoder.decode();
    if (buffer.trim()) processEventBlock(buffer);
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // ignore
    }
  }

  return { handled: emitted, emitted };
}

export async function streamChatCompletion(
  payload: {
    messages: OutgoingMessage[];
    enableSearch: boolean;
    enableUrlContext?: boolean;
    providerConfig?: ProviderRequestOptions;
    mode?: "chat" | "scam_check";
  },
  callbacks: StreamCallbacks,
  externalSignal?: AbortSignal
): Promise<void> {
  const internalController = new AbortController();
  let timedOut = false;
  let timer = window.setTimeout(() => {
    timedOut = true;
    internalController.abort();
  }, CLIENT_REQUEST_TIMEOUT_MS);

  // Re-arm the 45s AbortController watchdog whenever a new token arrives
  const resetWatchdog = () => {
    window.clearTimeout(timer);
    if (!internalController.signal.aborted) {
      timer = window.setTimeout(() => {
        timedOut = true;
        internalController.abort();
      }, CLIENT_REQUEST_TIMEOUT_MS);
    }
  };

  const forwardAbort = () => internalController.abort();
  externalSignal?.addEventListener("abort", forwardAbort);

  let doneCalled = false;
  const finishOnce = () => {
    if (!doneCalled) {
      doneCalled = true;
      callbacks.onDone();
    }
  };

  try {
    const cfg = payload.providerConfig;
    const routingMode: RoutingMode = cfg?.routingMode ?? "auto";
    const proxyBase = (cfg?.backendProxyUrl ?? PROXY_URL).trim() || PROXY_URL;
    const selectedProvider: ProviderId = cfg?.provider ?? "gemini";

    const getModelFor = (id: ProviderId) => {
      if (id === selectedProvider && cfg?.model?.trim()) return cfg.model.trim();
      return cfg?.modelsByProvider?.[id]?.trim() || PROVIDER_DEFINITIONS[id].defaultModel;
    };

    // Build candidate list:
    // - "auto" tries all healthy Cloudflare-configured providers seamlessly in a fast fallback chain.
    // - manual mode tries the chosen provider with a full 45s timeout.
    const candidates: ProviderId[] =
      routingMode === "auto"
        ? buildAutoCandidateOrder(payload.messages)
        : [selectedProvider];

    const startedAt = Date.now();
    let lastErrorMessage = "";

    for (let i = 0; i < candidates.length; i++) {
      if (internalController.signal.aborted) break;

      const candidateId = candidates[i];
      const isLast = i === candidates.length - 1;
      const elapsedMs = Date.now() - startedAt;

      // In Smart Auto, keep total Worker scan responsive on slow mobile networks
      // so the working server fallback always gets a full 45s window.
      if (routingMode === "auto" && i > 0 && elapsedMs >= AUTO_WORKER_SCAN_BUDGET_MS) {
        break;
      }

      const remainingMs = Math.max(4_000, CLIENT_REQUEST_TIMEOUT_MS - elapsedMs);
      const attemptTimeoutMs =
        routingMode === "auto" && !isLast
          ? Math.min(AUTO_ATTEMPT_TIMEOUT_MS, remainingMs)
          : remainingMs;

      const result = await attemptCloudflareProvider(
        candidateId,
        { messages: payload.messages, mode: payload.mode },
        getModelFor(candidateId),
        proxyBase,
        internalController.signal,
        attemptTimeoutMs,
        (usedId) => callbacks.onProviderUsed?.(usedId),
        (chunk) => callbacks.onDelta(chunk),
        resetWatchdog
      );

      // Success OR partial text already streamed — finish cleanly without switching mid-reply
      if (result.ok || result.emitted) {
        finishOnce();
        return;
      }

      if (result.errorMessage) {
        lastErrorMessage = result.errorMessage;
      }
    }

    // If Cloudflare Worker returned no usable reply (e.g. Worker keys not yet active or unreachable),
    // seamlessly try the server-side /api/chat route with a fresh 45s watchdog window.
    if (!internalController.signal.aborted && (routingMode === "auto" || selectedProvider === "gemini")) {
      resetWatchdog();
      const serverFallback = await tryLocalServerFallback(
        {
          messages: payload.messages,
          enableSearch: payload.enableSearch,
          enableUrlContext: payload.enableUrlContext,
          mode: payload.mode,
          providerConfig: {
            provider: "gemini",
            model: getModelFor("gemini"),
            backendProxyUrl: proxyBase,
          },
        },
        callbacks,
        internalController.signal,
        resetWatchdog
      );
      if (serverFallback.handled && serverFallback.emitted) {
        finishOnce();
        return;
      }
    }

    if (timedOut) {
      callbacks.onError(
        "The response took too long on the current connection. Please tap Retry in a moment."
      );
      finishOnce();
      return;
    }

    if (internalController.signal.aborted) {
      finishOnce();
      return;
    }

    callbacks.onError(
      routingMode === "auto"
        ? "All AI servers are temporarily busy right now. Please tap Retry in a moment."
        : lastErrorMessage || "This AI mode is temporarily unavailable. Please try PakChat Smart Auto."
    );
    finishOnce();
  } catch (err: unknown) {
    if (timedOut) {
      callbacks.onError(
        "The response took too long on the current connection. Please tap Retry in a moment."
      );
      finishOnce();
      return;
    }
    if ((err as { name?: string })?.name === "AbortError") {
      finishOnce();
      return;
    }
    callbacks.onError(
      "Could not reach PakChat_PK right now. Please check your internet connection and tap Retry."
    );
    finishOnce();
  } finally {
    window.clearTimeout(timer);
    externalSignal?.removeEventListener("abort", forwardAbort);
  }
}
