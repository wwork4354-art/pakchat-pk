import { SCAM_CHECKER_INSTRUCTION, SYSTEM_INSTRUCTION } from "../config/systemPrompt";
import type { SourceCitation } from "../types/chat";
import {
  getProxyProviderId,
  PROVIDER_DEFINITIONS,
  PROXY_URL,
  type ProviderId,
} from "../types/providers";
import {
  buildProxyEndpoint,
  normalizeOpenAiEndpoint,
  normalizeReplicateBaseUrl,
} from "../utils/providerEndpoints";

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
const CLIENT_REQUEST_TIMEOUT_MS = 12_000;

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
      error?: { message?: string } | string;
    };
    if (data.error) {
      const msg = typeof data.error === "string" ? data.error : data.error.message;
      callbacks.onError(`${providerName}: ${msg || "Request failed."}`, { needsSettings: true });
      return;
    }
    const text = data.choices?.[0]?.message?.content ?? "";
    if (!text) {
      callbacks.onError(
        `${providerName} returned an empty response for model "${model}".`,
        { needsSettings: true }
      );
      return;
    }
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
        const msg = typeof parsed.error === "string" ? parsed.error : parsed.error.message;
        callbacks.onError(`${providerName}: ${msg || "Upstream error."}`, { needsSettings: true });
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
      `${providerName} returned no text for model "${model}". Check your model name in Settings.`,
      { needsSettings: true }
    );
  }
}

/**
 * Direct browser fallback used automatically when PakChat_PK is exported and
 * deployed as a static site (e.g. Cloudflare Pages without an Express /api/chat backend).
 */
async function callProviderDirectFromBrowser(
  payload: {
    messages: OutgoingMessage[];
    providerConfig?: ProviderRequestOptions;
    mode?: "chat" | "scam_check";
  },
  callbacks: StreamCallbacks,
  signal: AbortSignal,
  onActivity?: () => void
): Promise<void> {
  const cfg = payload.providerConfig ?? { provider: "gemini" };
  const providerId: ProviderId = cfg.provider || "gemini";
  const def = PROVIDER_DEFINITIONS[providerId];
  const apiKey = cfg.apiKey?.trim() || "";
  const model = cfg.model?.trim() || def.defaultModel;
  const rawBaseUrl = cfg.baseUrl?.trim() || def.defaultBaseUrl;
  const activeInstruction =
    payload.mode === "scam_check" ? SCAM_CHECKER_INSTRUCTION : SYSTEM_INSTRUCTION;

  if (providerId === "gemini") {
    if (!apiKey) {
      callbacks.onError(
        "Gemini is temporarily busy. Please try again or switch to another AI mode.",
        { needsSettings: true }
      );
      return;
    }

    const cleanBase = (
      rawBaseUrl || "https://generativelanguage.googleapis.com"
    ).replace(/\/+$/, "");
    const url = `${cleanBase}/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`;

    const contents = payload.messages.map((m, idx, arr) => {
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

    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: activeInstruction }] },
        contents,
      }),
      signal,
    });

    if (!res.ok) {
      let msg = `Google Gemini request failed (${res.status}).`;
      try {
        const j = (await res.json()) as { error?: { message?: string } };
        if (j.error?.message) msg = `Google Gemini: ${j.error.message}`;
      } catch {
        // keep fallback
      }
      callbacks.onError(msg, { needsSettings: true });
      return;
    }

    if (!res.body) {
      callbacks.onError("Google Gemini returned an empty stream.", { needsSettings: true });
      return;
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let emitted = false;

    const handleChunkLine = (line: string) => {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) return;
      const dataStr = trimmed.slice(5).trim();
      if (!dataStr) return;
      try {
        const json = JSON.parse(dataStr) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
        if (text) {
          emitted = true;
          onActivity?.();
          callbacks.onDelta(text);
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
        for (const l of lines) handleChunkLine(l);
      }
      buffer += decoder.decode();
      if (buffer.trim()) handleChunkLine(buffer);
    } finally {
      try {
        reader.releaseLock();
      } catch {
        // ignore
      }
    }

    if (!emitted) {
      callbacks.onError(
        "Gemini did not return a response. Please try again or switch to another AI mode.",
        { needsSettings: true }
      );
    }
    return;
  }

  if (providerId === "replicate") {
    if (!apiKey) {
      callbacks.onError("Replicate is temporarily unavailable. Please switch to another AI mode.", {
        needsSettings: true,
      });
      return;
    }
    const baseV1 = normalizeReplicateBaseUrl(rawBaseUrl);
    const parts = model.replace(/^\/+|\/+$/g, "").split("/").filter(Boolean);
    if (parts.length !== 2) {
      callbacks.onError(
        `Invalid Replicate model "${model}". Use owner/model format (e.g. meta/meta-llama-3-70b-instruct).`,
        { needsSettings: true }
      );
      return;
    }
    const url = `${baseV1}/models/${encodeURIComponent(parts[0])}/${encodeURIComponent(parts[1])}/predictions`;
    const prompt = payload.messages
      .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.text.trim()}`)
      .join("\n\n");

    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
          Prefer: "wait=30",
        },
        body: JSON.stringify({
          input: {
            prompt: `${prompt}\n\nAssistant:`,
            system_prompt: activeInstruction,
            max_tokens: 1024,
          },
        }),
        signal,
      });
      if (!res.ok) {
        const text = await res.text();
        callbacks.onError(`Replicate error (${res.status}): ${text.slice(0, 220)}`, {
          needsSettings: true,
        });
        return;
      }
      const pred = (await res.json()) as { output?: unknown; error?: string; status?: string };
      if (pred.status === "failed") {
        callbacks.onError(`Replicate failed: ${pred.error || "Check model name and token."}`, {
          needsSettings: true,
        });
        return;
      }
      const out = Array.isArray(pred.output)
        ? pred.output.join("")
        : typeof pred.output === "string"
          ? pred.output
          : "";
      if (!out.trim()) {
        callbacks.onError("Replicate returned an empty response.", { needsSettings: true });
        return;
      }
      callbacks.onDelta(out);
    } catch {
      callbacks.onError(
        "Replicate blocked by browser CORS on static hosting. Use a Cloudflare Worker proxy or switch to Pollinations, Groq, OpenRouter, or Gemini.",
        { needsSettings: true }
      );
    }
    return;
  }

  // OpenAI-compatible providers (Groq, OpenRouter, SiliconFlow, Pollinations, Anges AI, Surface AI)
  if (providerId !== "pollinations" && !apiKey) {
    callbacks.onError(`${def.name} is temporarily unavailable. Please try again or switch to another AI mode.`, {
      needsSettings: true,
    });
    return;
  }

  let endpoint: string;
  try {
    endpoint = normalizeOpenAiEndpoint(providerId, rawBaseUrl);
  } catch (err) {
    callbacks.onError(err instanceof Error ? err.message : `Invalid Base URL for ${def.name}.`, {
      needsSettings: true,
    });
    return;
  }

  const formattedMessages: Array<Record<string, unknown>> = [
    { role: "system", content: activeInstruction },
  ];

  payload.messages.forEach((m, i) => {
    const isLast = i === payload.messages.length - 1;
    const imgs = isLast ? (m.attachments ?? []).filter((a) => a.kind === "image" && a.data) : [];
    if (m.role === "user" && imgs.length > 0) {
      const content: Array<Record<string, unknown>> = [
        { type: "text", text: m.text.trim() || "Analyze the attached image." },
        ...imgs.map((img) => ({
          type: "image_url",
          image_url: { url: `data:${img.mimeType};base64,${img.data}` },
        })),
      ];
      formattedMessages.push({ role: "user", content });
    } else if (m.text.trim()) {
      formattedMessages.push({ role: m.role, content: m.text.trim() });
    }
  });

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  // Skip Authorization header for Pollinations when API key is blank
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }
  if (providerId === "openrouter") {
    headers["HTTP-Referer"] = window.location.origin;
    headers["X-Title"] = "PakChat_PK";
  }

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model,
        messages: formattedMessages,
        stream: true,
      }),
      signal,
    });

    if (!res.ok) {
      let msg = `${def.name} error (${res.status}).`;
      try {
        const text = await res.text();
        try {
          const parsed = JSON.parse(text) as { error?: { message?: string } | string };
          msg =
            typeof parsed.error === "string"
              ? `${def.name}: ${parsed.error}`
              : parsed.error?.message
                ? `${def.name}: ${parsed.error.message}`
                : `${def.name}: ${text.slice(0, 220)}`;
        } catch {
          msg = `${def.name}: ${text.slice(0, 220)}`;
        }
      } catch {
        // keep default
      }
      callbacks.onError(msg, { needsSettings: true });
      return;
    }

    await readOpenAiSseStream(res, def.name, model, callbacks, onActivity);
  } catch (err) {
    if ((err as { name?: string })?.name === "AbortError") throw err;
    callbacks.onError(
      `Could not reach ${def.name} right now. Please try again or switch to another AI mode.`,
      { needsSettings: true }
    );
  }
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
 * Calls the configured Cloudflare Backend Proxy (<proxyUrl>/<provider_id>)
 * without sending any Authorization header or exposing owner API keys.
 * Returns { handled: false } when the default placeholder workers.dev URL
 * fails so the caller can gracefully fall back to the local AI Studio /api/chat route.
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
): Promise<{ handled: boolean }> {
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
  } catch (err) {
    callbacks.onError(err instanceof Error ? err.message : "Invalid server proxy.", {
      needsSettings: true,
    });
    return { handled: true };
  }

  const bodyPayload =
    providerId === "gemini"
      ? {
          provider: "gemini",
          model,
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
    res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(bodyPayload),
      signal,
    });
  } catch (err) {
    if ((err as { name?: string })?.name === "AbortError") throw err;
    if (providerId === "gemini") return { handled: false };
    callbacks.onError(
      `${def.name} is temporarily busy. Please try again or switch to another AI mode.`
    );
    return { handled: true };
  }

  if (!res.ok) {
    if (providerId === "gemini") return { handled: false };
    callbacks.onError(
      `${def.name} could not respond right now. Please try again or switch to another AI mode.`
    );
    return { handled: true };
  }

  const contentType = res.headers.get("content-type") || "";
  if (contentType.includes("text/html")) {
    if (providerId === "gemini") return { handled: false };
    callbacks.onError(
      `${def.name} is temporarily unavailable. Please try again or switch to another AI mode.`
    );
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
        callbacks.onError("Gemini proxy returned no text. Check your Worker configuration.", {
          needsSettings: true,
        });
      }
      return { handled: true };
    }

    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      text?: string;
      error?: { message?: string } | string;
    };
    if (data.error) {
      const msg = typeof data.error === "string" ? data.error : data.error.message;
      callbacks.onError(`Gemini proxy: ${msg || "Request failed."}`, { needsSettings: true });
      return { handled: true };
    }
    const text =
      data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ??
      data.text ??
      "";
    if (!text) {
      callbacks.onError("Gemini proxy returned an empty response.", { needsSettings: true });
      return { handled: true };
    }
    onActivity?.();
    callbacks.onDelta(text);
    return { handled: true };
  }

  // OpenAI-compatible SSE stream or JSON reply for all other providers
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

  // Re-arm the 12s AbortController stall watchdog whenever a new token arrives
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
    const userApiKey = payload.providerConfig?.apiKey?.trim() ?? "";

    // If user has NOT entered their own API key, always route automatically
    // through the hidden PakChat_PK Backend Proxy (no owner API keys exposed).
    if (!userApiKey) {
      const proxyResult = await callBackendProxy(
        payload,
        callbacks,
        internalController.signal,
        resetWatchdog
      );
      if (proxyResult.handled) {
        finishOnce();
        return;
      }
      resetWatchdog();
    }

    let response: Response | null = null;
    try {
      response = await fetch(API_ENDPOINT, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
        signal: internalController.signal,
      });
    } catch (fetchErr) {
      if ((fetchErr as { name?: string })?.name === "AbortError") {
        throw fetchErr;
      }
      // Backend unreachable (e.g. static Cloudflare deployment) -> fall back to direct fetch
      response = null;
    }

    const contentType = response?.headers.get("content-type") || "";
    if (
      !response ||
      response.status === 404 ||
      response.status === 405 ||
      contentType.includes("text/html")
    ) {
      await callProviderDirectFromBrowser(
        payload,
        callbacks,
        internalController.signal,
        resetWatchdog
      );
      finishOnce();
      return;
    }

    if (!response.ok) {
      let errorMsg = `Request failed (${response.status}). Please try again.`;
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
