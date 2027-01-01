import { SCAM_CHECKER_INSTRUCTION, SYSTEM_INSTRUCTION } from "../config/systemPrompt";
import type { SourceCitation } from "../types/chat";
import {
  getProxyProviderId,
  PROVIDER_DEFINITIONS,
  PROXY_URL,
  type ProviderId,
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
  apiKey?: string;
  baseUrl?: string;
  model?: string;
  backendProxyUrl?: string;
}

export interface StreamCallbacks {
  onDelta: (chunk: string) => void;
  onSources: (sources: SourceCitation[]) => void;
  onError: (message: string, options?: { needsSettings?: boolean }) => void;
  onDone: () => void;
}

export const API_ENDPOINT = "/api/chat";
const CLIENT_REQUEST_TIMEOUT_MS = 45_000;

/**
 * Mobile-safe CORS fetch options compatible with Chrome/Safari on Android & iOS.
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

async function readOpenAiSseStream(
  response: Response,
  providerName: string,
  model: string,
  callbacks: StreamCallbacks,
  onActivity?: () => void
): Promise<void> {
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json") || !response.body) {
    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      output?: unknown;
      text?: string;
      error?: { message?: string } | string;
    };
    if (data.error) {
      const msg = typeof data.error === "string" ? data.error : data.error.message;
      callbacks.onError(
        msg
          ? `${providerName} is temporarily unavailable. Please try again or switch to another AI mode.`
          : `${providerName} could not complete the request. Please try again.`
      );
      return;
    }
    const replicateText = Array.isArray(data.output)
      ? data.output.join("")
      : typeof data.output === "string"
        ? data.output
        : "";
    const text =
      data.choices?.[0]?.message?.content ?? replicateText ?? data.text ?? "";
    if (!text) {
      callbacks.onError(
        `${providerName} returned an empty response. Please try again or switch to another AI mode.`
      );
      return;
    }
    onActivity?.();
    callbacks.onDelta(text);
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let emittedText = false;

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
        callbacks.onError(
          `${providerName} encountered a temporary issue. Please try again or switch to another AI mode.`
        );
        return true;
      }
      const chunk =
        parsed.choices?.[0]?.delta?.content ?? parsed.choices?.[0]?.message?.content ?? "";
      if (chunk) {
        emittedText = true;
        onActivity?.();
        callbacks.onDelta(chunk);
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
        if (processLine(line)) return;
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

  if (!emittedText) {
    callbacks.onError(
      `${providerName} returned no response. Please try again or switch to another AI mode.`
    );
  }
}

function formatProxyFailureMessage(providerName: string, status: number): string {
  if (status === 429 || status === 402) {
    return `${providerName} is temporarily busy due to high demand. Please wait a moment or switch to another AI mode.`;
  }
  return `${providerName} is temporarily unavailable. Please try again or switch to another AI mode.`;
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

/**
 * Calls the Cloudflare Worker Backend Proxy directly (<proxyUrl>?provider=<provider_id>)
 * using mobile-safe CORS options and zero client-side API keys or Authorization headers.
 * Returns { handled: false, fallbackError } for Gemini when the Worker is unavailable so
 * the caller can try the optional server-side /api/chat route (e.g. in AI Studio preview)
 * and otherwise display fallbackError without ever requiring localStorage API keys.
 */
async function callBackendProxy(
  payload: {
    messages: OutgoingMessage[];
    providerConfig?: ProviderRequestOptions;
    mode?: "chat" | "scam_check";
  },
  callbacks: StreamCallbacks,
  signal: AbortSignal,
  onActivity?: () => void
): Promise<{ handled: boolean; fallbackError?: string }> {
  const cfg = payload.providerConfig ?? { provider: "gemini" };
  const providerId: ProviderId = cfg.provider || "gemini";
  const def = PROVIDER_DEFINITIONS[providerId];
  const proxyBase = (cfg.backendProxyUrl ?? PROXY_URL).trim() || PROXY_URL;

  const proxyProviderId = getProxyProviderId(providerId);
  const model = cfg.model?.trim() || def.defaultModel;
  const activeInstruction =
    payload.mode === "scam_check" ? SCAM_CHECKER_INSTRUCTION : SYSTEM_INSTRUCTION;

  let endpoint: string;
  try {
    endpoint = buildProxyEndpoint(proxyBase, proxyProviderId);
  } catch {
    callbacks.onError(
      `${def.name} is temporarily unavailable. Please try again or switch to another AI mode.`
    );
    return { handled: true };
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

  let res: Response;
  try {
    res = await fetch(endpoint, buildMobileSafeFetchInit(bodyPayload, signal));
  } catch (err) {
    if ((err as { name?: string })?.name === "AbortError") throw err;
    const msg = `${def.name} could not be reached. Please check your internet connection and try again.`;
    if (providerId === "gemini") return { handled: false, fallbackError: msg };
    callbacks.onError(msg);
    return { handled: true };
  }

  if (!res.ok) {
    const msg = formatProxyFailureMessage(def.name, res.status);
    if (providerId === "gemini") return { handled: false, fallbackError: msg };
    callbacks.onError(msg);
    return { handled: true };
  }

  const contentType = res.headers.get("content-type") || "";
  if (contentType.includes("text/html")) {
    const msg = `${def.name} is temporarily unavailable. Please try again or switch to another AI mode.`;
    if (providerId === "gemini") return { handled: false, fallbackError: msg };
    callbacks.onError(msg);
    return { handled: true };
  }

  if (providerId === "gemini") {
    if (contentType.includes("text/event-stream") && res.body) {
      const reader = res.body.getReader();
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
            onActivity?.();
            callbacks.onDelta(chunk);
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
      if (!emitted) {
        callbacks.onError(
          "Gemini did not return a response. Please try again or switch to another AI mode."
        );
      }
      return { handled: true };
    }

    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      text?: string;
      error?: { message?: string } | string;
    };
    if (data.error) {
      return {
        handled: false,
        fallbackError: "Gemini is temporarily busy. Please try again or switch to another AI mode.",
      };
    }
    const text =
      data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ??
      data.text ??
      "";
    if (!text) {
      callbacks.onError(
        "Gemini returned an empty response. Please try again or switch to another AI mode."
      );
      return { handled: true };
    }
    onActivity?.();
    callbacks.onDelta(text);
    return { handled: true };
  }

  // OpenAI-compatible SSE stream or JSON reply (including Replicate JSON output) for all other providers
  await readOpenAiSseStream(res, def.name, model, callbacks, onActivity);
  return { handled: true };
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

  // Re-arm the 45s AbortController stall watchdog whenever a new token arrives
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
    // Route ALL 9 AI providers directly through the Cloudflare Worker backend endpoint
    // without requiring or reading API keys from browser localStorage.
    const proxyPayload = {
      ...payload,
      providerConfig: payload.providerConfig
        ? {
            provider: payload.providerConfig.provider,
            model: payload.providerConfig.model,
            backendProxyUrl: payload.providerConfig.backendProxyUrl,
          }
        : undefined,
    };

    const proxyResult = await callBackendProxy(
      proxyPayload,
      callbacks,
      internalController.signal,
      resetWatchdog
    );
    if (proxyResult.handled) {
      finishOnce();
      return;
    }
    resetWatchdog();

    // Optional server-side /api/chat fallback (active in AI Studio / full-stack preview)
    let response: Response | null = null;
    try {
      response = await fetch(
        API_ENDPOINT,
        buildMobileSafeFetchInit(proxyPayload, internalController.signal)
      );
    } catch (fetchErr) {
      if ((fetchErr as { name?: string })?.name === "AbortError") {
        throw fetchErr;
      }
      response = null;
    }

    const contentType = response?.headers.get("content-type") || "";
    if (
      !response ||
      response.status === 404 ||
      response.status === 405 ||
      contentType.includes("text/html")
    ) {
      callbacks.onError(
        proxyResult.fallbackError ||
          "The AI service is temporarily unavailable. Please try again or switch to another AI mode."
      );
      finishOnce();
      return;
    }

    if (!response.ok) {
      let errorMsg =
        proxyResult.fallbackError || `Request failed (${response.status}). Please try again.`;
      let needsSettings = response.status === 401 || response.status === 403;
      try {
        const errJson = (await response.json()) as {
          error?: string;
          needsSettings?: boolean;
        };
        if (errJson?.error) errorMsg = errJson.error;
        if (typeof errJson?.needsSettings === "boolean") {
          needsSettings = errJson.needsSettings;
        }
      } catch {
        // keep fallback message
      }
      callbacks.onError(errorMsg, { needsSettings });
      finishOnce();
      return;
    }

    if (contentType.includes("application/json")) {
      const data = (await response.json()) as {
        text?: string;
        error?: string;
        sources?: SourceCitation[];
        needsSettings?: boolean;
      };
      if (data.error) {
        callbacks.onError(data.error, { needsSettings: data.needsSettings });
      } else {
        if (data.text) callbacks.onDelta(data.text);
        if (Array.isArray(data.sources) && data.sources.length > 0) {
          callbacks.onSources(data.sources);
        }
      }
      finishOnce();
      return;
    }

    if (!response.body) {
      callbacks.onError("Response stream was empty. Please try again.");
      finishOnce();
      return;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    const processEventBlock = (rawEvent: string): boolean => {
      const lines = rawEvent.split(/\r?\n/);
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith(":")) continue;
        if (!trimmed.startsWith("data:")) continue;
        const jsonStr = trimmed.slice(5).trim();
        if (!jsonStr) continue;

        try {
          const parsed = JSON.parse(jsonStr) as {
            type?: string;
            text?: string;
            sources?: SourceCitation[];
            message?: string;
            needsSettings?: boolean;
          };

          if (parsed.type === "delta" && typeof parsed.text === "string") {
            resetWatchdog();
            callbacks.onDelta(parsed.text);
          } else if (parsed.type === "sources" && Array.isArray(parsed.sources)) {
            callbacks.onSources(parsed.sources);
          } else if (parsed.type === "error") {
            callbacks.onError(
              parsed.message || "An error occurred while generating the response.",
              { needsSettings: parsed.needsSettings }
            );
            return true;
          } else if (parsed.type === "done") {
            return true;
          }
        } catch {
          // Skip malformed partial frame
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
          const shouldStop = processEventBlock(rawEvent);
          if (shouldStop) {
            finishOnce();
            return;
          }
        }
      }

      buffer += decoder.decode();
      if (buffer.trim()) {
        processEventBlock(buffer);
      }
    } finally {
      try {
        reader.releaseLock();
      } catch {
        // ignore
      }
    }

    finishOnce();
  } catch (err: unknown) {
    if (timedOut) {
      callbacks.onError(
        "The response took too long. Please click Retry or switch to another AI mode."
      );
      finishOnce();
      return;
    }
    if ((err as { name?: string })?.name === "AbortError") {
      finishOnce();
      return;
    }
    const msg =
      err instanceof Error && err.message
        ? err.message
        : "Network error while contacting the server. Please try again.";
    callbacks.onError(msg, { needsSettings: true });
    finishOnce();
  } finally {
    window.clearTimeout(timer);
    externalSignal?.removeEventListener("abort", forwardAbort);
  }
}
