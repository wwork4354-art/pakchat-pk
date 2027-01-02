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
const RACE_CONNECT_TIMEOUT_MS = 10_000;
const AUTO_FALLBACK_TIMEOUT_MS = 8_000;

/**
 * Top 3 ultra-fast providers raced in parallel via Promise.any() in Smart Auto mode.
 * First valid responder wins immediately and aborts the other two via AbortController.
 */
const FAST_RACE_PROVIDERS: ReadonlyArray<{ id: ProviderId; model: string }> = [
  { id: "groq", model: "llama-3.1-8b-instant" },
  { id: "gemini", model: "gemini-2.5-flash" },
  { id: "mistral", model: "mistral-small-latest" },
];

const FAST_RACE_IDS = new Set<ProviderId>(FAST_RACE_PROVIDERS.map((p) => p.id));

const FALLBACK_PROVIDER_IDS: ProviderId[] = AUTO_ROUTE_ORDER.filter(
  (id) => !FAST_RACE_IDS.has(id)
);

// In-memory smart health tracker so subsequent messages immediately skip
// recently failed/unconfigured/rate-limited providers for instant replies.
const providerCooldownUntil = new Map<ProviderId, number>();

function markProviderHealthy(providerId: ProviderId) {
  providerCooldownUntil.delete(providerId);
}

function markProviderCooldown(providerId: ProviderId, status?: number) {
  const now = Date.now();
  const durationMs =
    status === 400 || status === 401 || status === 403
      ? 600_000
      : status === 402 || status === 429
        ? 120_000
        : 45_000;
  providerCooldownUntil.set(providerId, now + durationMs);
}

function isCoolingDown(providerId: ProviderId): boolean {
  return (providerCooldownUntil.get(providerId) ?? 0) > Date.now();
}

function hasMediaAttachments(messages: OutgoingMessage[]): boolean {
  const last = messages[messages.length - 1];
  return Boolean(last?.role === "user" && last.attachments && last.attachments.length > 0);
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

function buildProxyRequestBody(
  providerId: ProviderId,
  model: string,
  payload: { messages: OutgoingMessage[]; mode?: "chat" | "scam_check" }
) {
  const proxyProviderId = getProxyProviderId(providerId);
  const activeInstruction =
    payload.mode === "scam_check" ? SCAM_CHECKER_INSTRUCTION : SYSTEM_INSTRUCTION;

  if (providerId === "gemini") {
    return {
      provider: "gemini",
      model,
      system_instruction: { parts: [{ text: activeInstruction }] },
      contents: buildGeminiContentsPayload(payload.messages),
      stream: true,
    };
  }

  return {
    provider: proxyProviderId,
    model,
    messages: buildOpenAiMessagesPayload(payload.messages, activeInstruction),
    stream: true,
  };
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

interface ProxyAttemptResult {
  ok: boolean;
  emitted: boolean;
  status?: number;
  errorMessage?: string;
}

/**
 * Starts a fetch against one Cloudflare Worker provider with its own AbortController.
 * Resolves with `{ providerId, response, controller, cleanup }` as soon as valid HTTP
 * response headers arrive so Promise.any() can pick the fastest winner and immediately
 * abort the slower competitors.
 */
async function openCloudflareStream(
  providerId: ProviderId,
  model: string,
  payload: { messages: OutgoingMessage[]; mode?: "chat" | "scam_check" },
  proxyBase: string,
  parentSignal: AbortSignal,
  connectTimeoutMs: number
): Promise<{
  providerId: ProviderId;
  response: Response;
  controller: AbortController;
  clearConnectTimer: () => void;
  detachParentAbort: () => void;
}> {
  const def = PROVIDER_DEFINITIONS[providerId];
  const endpoint = buildProxyEndpoint(proxyBase, getProxyProviderId(providerId));
  const bodyPayload = buildProxyRequestBody(providerId, model, payload);

  const controller = new AbortController();
  const connectTimer = window.setTimeout(() => controller.abort(), connectTimeoutMs);

  const onParentAbort = () => controller.abort();
  if (parentSignal.aborted) {
    window.clearTimeout(connectTimer);
    throw new DOMException("Aborted", "AbortError");
  }
  parentSignal.addEventListener("abort", onParentAbort);

  const cleanup = () => {
    window.clearTimeout(connectTimer);
    parentSignal.removeEventListener("abort", onParentAbort);
  };

  try {
    const response = await fetch(
      endpoint,
      buildMobileSafeFetchInit(bodyPayload, controller.signal)
    );

    if (!response.ok) {
      cleanup();
      markProviderCooldown(providerId, response.status);
      try {
        await response.body?.cancel();
      } catch {
        // ignore
      }
      throw new Error(formatFriendlyBusyMessage(def.name, response.status));
    }

    const contentType = response.headers.get("content-type") || "";
    if (contentType.includes("text/html")) {
      cleanup();
      markProviderCooldown(providerId);
      try {
        await response.body?.cancel();
      } catch {
        // ignore
      }
      throw new Error(formatFriendlyBusyMessage(def.name));
    }

    // Headers arrived cleanly — clear short connect timer and let streaming use the 45s watchdog
    window.clearTimeout(connectTimer);
    return {
      providerId,
      response,
      controller,
      clearConnectTimer: () => window.clearTimeout(connectTimer),
      detachParentAbort: () => parentSignal.removeEventListener("abort", onParentAbort),
    };
  } catch (err) {
    cleanup();
    if (!parentSignal.aborted) {
      markProviderCooldown(providerId);
    }
    throw err;
  }
}

/**
 * Streams tokens from a winning Cloudflare Worker response straight into the UI
 * for near-instant typewriter output.
 */
async function consumeCloudflareWinner(
  winner: {
    providerId: ProviderId;
    response: Response;
    controller: AbortController;
    detachParentAbort: () => void;
  },
  onFirstDelta: (providerId: ProviderId) => void,
  onDelta: (chunk: string) => void,
  onActivity: () => void
): Promise<ProxyAttemptResult> {
  const def = PROVIDER_DEFINITIONS[winner.providerId];
  let emittedAny = false;

  const handleEmit = (chunk: string) => {
    if (!emittedAny) {
      emittedAny = true;
      markProviderHealthy(winner.providerId);
      onFirstDelta(winner.providerId);
    }
    onDelta(chunk);
  };

  try {
    const parsed =
      winner.providerId === "gemini"
        ? await readGeminiProxyResponse(winner.response, handleEmit, onActivity)
        : await readOpenAiResponse(winner.response, handleEmit, onActivity);

    if (parsed.emitted) {
      markProviderHealthy(winner.providerId);
      return { ok: true, emitted: true };
    }

    markProviderCooldown(winner.providerId);
    return {
      ok: false,
      emitted: false,
      errorMessage: formatFriendlyBusyMessage(def.name),
    };
  } catch {
    if (!emittedAny) {
      markProviderCooldown(winner.providerId);
    }
    return {
      ok: false,
      emitted: emittedAny,
      errorMessage: formatFriendlyBusyMessage(def.name),
    };
  } finally {
    winner.detachParentAbort();
  }
}

/**
 * Races the top 3 fastest providers simultaneously via Promise.any()
 * (Groq llama-3.1-8b-instant, Gemini gemini-2.5-flash, Mistral mistral-small-latest).
 * Immediately aborts the losing requests via AbortController as soon as the fastest wins.
 */
async function raceTopThreeProviders(
  payload: { messages: OutgoingMessage[]; mode?: "chat" | "scam_check" },
  proxyBase: string,
  parentSignal: AbortSignal,
  onFirstDelta: (providerId: ProviderId) => void,
  onDelta: (chunk: string) => void,
  onActivity: () => void
): Promise<ProxyAttemptResult> {
  // Media attachments require Gemini's multimodal support
  const racePool = hasMediaAttachments(payload.messages)
    ? [{ id: "gemini" as ProviderId, model: "gemini-2.5-flash" }]
    : FAST_RACE_PROVIDERS.filter((entry) => !isCoolingDown(entry.id));

  if (racePool.length === 0) {
    return { ok: false, emitted: false };
  }

  const controllers = new Map<ProviderId, AbortController>();

  const attempts = racePool.map(async (entry) => {
    const opened = await openCloudflareStream(
      entry.id,
      entry.model,
      payload,
      proxyBase,
      parentSignal,
      RACE_CONNECT_TIMEOUT_MS
    );
    controllers.set(entry.id, opened.controller);
    return opened;
  });

  // Immediately abort all losing controllers when Promise.any() resolves with the fastest winner
  const abortOthers = (winnerId: ProviderId) => {
    for (const [id, ctrl] of controllers.entries()) {
      if (id !== winnerId) {
        try {
          ctrl.abort();
        } catch {
          // ignore
        }
      }
    }
  };

  let winner: Awaited<ReturnType<typeof openCloudflareStream>>;
  try {
    winner = await Promise.any(attempts);
  } catch {
    return { ok: false, emitted: false };
  }

  // Cancel slower sibling requests right away (also catches late-resolving promises below)
  abortOthers(winner.providerId);
  for (const p of attempts) {
    p.then((late) => {
      if (late.providerId !== winner.providerId) {
        late.detachParentAbort();
        try {
          late.controller.abort();
          void late.response.body?.cancel();
        } catch {
          // ignore
        }
      }
    }).catch(() => {
      // already handled
    });
  }

  onActivity();
  return consumeCloudflareWinner(winner, onFirstDelta, onDelta, onActivity);
}

/**
 * Attempts a single Cloudflare Worker provider sequentially (used for the 6 fallback
 * providers after the top-3 race fails, or when a user manually selects one mode).
 */
async function attemptSingleCloudflareProvider(
  providerId: ProviderId,
  model: string,
  payload: { messages: OutgoingMessage[]; mode?: "chat" | "scam_check" },
  proxyBase: string,
  parentSignal: AbortSignal,
  timeoutMs: number,
  onFirstDelta: (providerId: ProviderId) => void,
  onDelta: (chunk: string) => void,
  onActivity: () => void
): Promise<ProxyAttemptResult> {
  const def = PROVIDER_DEFINITIONS[providerId];
  try {
    const opened = await openCloudflareStream(
      providerId,
      model,
      payload,
      proxyBase,
      parentSignal,
      timeoutMs
    );
    onActivity();
    return consumeCloudflareWinner(opened, onFirstDelta, onDelta, onActivity);
  } catch (err) {
    if (parentSignal.aborted) throw err;
    return {
      ok: false,
      emitted: false,
      errorMessage:
        err instanceof Error && err.message
          ? err.message
          : formatFriendlyBusyMessage(def.name),
    };
  }
}

/**
 * Optional server-side /api/chat fallback (active in AI Studio / full-stack preview).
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
        } else if (parsed.type === "error" || parsed.type === "done") {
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

    const onFirstDelta = (usedId: ProviderId) => callbacks.onProviderUsed?.(usedId);
    const onDelta = (chunk: string) => callbacks.onDelta(chunk);

    if (routingMode === "auto") {
      // Step 1: Parallel-race the top 3 ultra-fast providers via Promise.any()
      const raceResult = await raceTopThreeProviders(
        { messages: payload.messages, mode: payload.mode },
        proxyBase,
        internalController.signal,
        onFirstDelta,
        onDelta,
        resetWatchdog
      );
      if (raceResult.ok || raceResult.emitted) {
        finishOnce();
        return;
      }

      // Step 2: Only if all top 3 failed, fall back silently across the remaining 6 providers
      const remainingHealthy = FALLBACK_PROVIDER_IDS.filter((id) => !isCoolingDown(id));
      for (const fallbackId of remainingHealthy) {
        if (internalController.signal.aborted) break;
        const fbResult = await attemptSingleCloudflareProvider(
          fallbackId,
          getModelFor(fallbackId),
          { messages: payload.messages, mode: payload.mode },
          proxyBase,
          internalController.signal,
          AUTO_FALLBACK_TIMEOUT_MS,
          onFirstDelta,
          onDelta,
          resetWatchdog
        );
        if (fbResult.ok || fbResult.emitted) {
          finishOnce();
          return;
        }
      }
    } else {
      // Manual single-provider mode with full 45s timeout
      const manualResult = await attemptSingleCloudflareProvider(
        selectedProvider,
        getModelFor(selectedProvider),
        { messages: payload.messages, mode: payload.mode },
        proxyBase,
        internalController.signal,
        CLIENT_REQUEST_TIMEOUT_MS,
        onFirstDelta,
        onDelta,
        resetWatchdog
      );
      if (manualResult.ok || manualResult.emitted) {
        finishOnce();
        return;
      }
      if (selectedProvider !== "gemini") {
        callbacks.onError(
          manualResult.errorMessage ||
            "This AI mode is temporarily unavailable. Please try PakChat Smart Auto."
        );
        finishOnce();
        return;
      }
    }

    // Step 3: If Cloudflare Worker returned no usable reply (e.g. in AI Studio preview),
    // seamlessly try the server-side /api/chat Gemini route with a fresh 45s watchdog.
    if (!internalController.signal.aborted) {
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
      "All AI servers are temporarily busy right now. Please tap Retry in a moment."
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
