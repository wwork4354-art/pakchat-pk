import "dotenv/config";
import express, { type Request, type Response } from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";
import { SCAM_CHECKER_INSTRUCTION, SYSTEM_INSTRUCTION } from "./src/config/systemPrompt.ts";
import {
  normalizeOpenAiEndpoint,
  normalizeReplicateBaseUrl,
} from "./src/utils/providerEndpoints.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
const TOOL_TIMEOUT_MS = 15_000;
const UPSTREAM_TIMEOUT_MS = 45_000;

const ALLOWED_IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
]);

const ALLOWED_VIDEO_MIMES = new Set([
  "video/mp4",
  "video/webm",
  "video/quicktime",
]);

const MAX_ATTACHMENT_BYTES = 18 * 1024 * 1024;
const MAX_HISTORY_TURNS = 20;

type ProviderId =
  | "gemini"
  | "groq"
  | "openrouter"
  | "siliconflow"
  | "pollinations"
  | "mistral"
  | "replicate"
  | "anges"
  | "surface";

const VALID_PROVIDERS = new Set<ProviderId>([
  "gemini",
  "groq",
  "openrouter",
  "siliconflow",
  "pollinations",
  "mistral",
  "replicate",
  "anges",
  "surface",
]);

interface IncomingAttachment {
  kind: "image" | "video";
  mimeType: string;
  data: string;
  name?: string;
}

interface IncomingMessage {
  role: "user" | "assistant";
  text: string;
  attachments?: IncomingAttachment[];
}

interface ProviderConfigInput {
  provider?: ProviderId;
  apiKey?: string;
  baseUrl?: string;
  model?: string;
}

interface SourceCitation {
  url: string;
  title?: string;
}

const PROVIDER_DEFAULTS: Record<
  Exclude<ProviderId, "gemini">,
  { name: string; baseUrl: string; model: string; optionalKey?: boolean }
> = {
  groq: {
    name: "Groq AI",
    baseUrl: "https://api.groq.com/openai/v1",
    model: "llama-3.3-70b-versatile",
  },
  openrouter: {
    name: "OpenRouter AI",
    baseUrl: "https://openrouter.ai/api/v1",
    model: "openrouter/free",
  },
  siliconflow: {
    name: "SiliconFlow AI",
    baseUrl: "https://api.siliconflow.com/v1",
    model: "Qwen/Qwen2.5-72B-Instruct",
  },
  pollinations: {
    name: "Pollinations AI",
    baseUrl: "https://gen.pollinations.ai/v1",
    model: "openai",
    optionalKey: true,
  },
  mistral: {
    name: "Mistral AI",
    baseUrl: "https://api.mistral.ai/v1",
    model: "mistral-small-latest",
  },
  replicate: {
    name: "Replicate AI",
    baseUrl: "https://api.replicate.com/v1",
    model: "meta/meta-llama-3-70b-instruct",
  },
  anges: {
    name: "Anges AI",
    baseUrl: "",
    model: "",
  },
  surface: {
    name: "Surface AI",
    baseUrl: "https://router.huggingface.co/v1",
    model: "Qwen/Qwen2.5-72B-Instruct",
  },
};

function createGeminiClient(apiKey: string) {
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

const defaultGeminiAi = process.env.GEMINI_API_KEY
  ? createGeminiClient(process.env.GEMINI_API_KEY)
  : null;

function sanitizeBase64(raw: string): string {
  const commaIdx = raw.indexOf(",");
  if (raw.startsWith("data:") && commaIdx !== -1) {
    return raw.slice(commaIdx + 1).trim();
  }
  return raw.trim();
}

function estimateBase64Bytes(base64: string): number {
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

function containsUrl(text: string): boolean {
  return /https?:\/\/[^\s<>"{}|\\^`[\]]+/i.test(text);
}

function validateAttachment(att: unknown): IncomingAttachment | null {
  if (!att || typeof att !== "object") return null;
  const candidate = att as Record<string, unknown>;
  const kind = candidate.kind;
  const rawMime =
    typeof candidate.mimeType === "string" ? candidate.mimeType.toLowerCase().trim() : "";
  const rawData = typeof candidate.data === "string" ? sanitizeBase64(candidate.data) : "";
  const name = typeof candidate.name === "string" ? candidate.name.slice(0, 140) : undefined;

  if (!rawData) return null;
  if (estimateBase64Bytes(rawData) > MAX_ATTACHMENT_BYTES) {
    throw new Error(`Attachment${name ? ` "${name}"` : ""} exceeds the 18 MB limit.`);
  }

  if (kind === "image" && ALLOWED_IMAGE_MIMES.has(rawMime)) {
    const normalizedMime = rawMime === "image/jpg" ? "image/jpeg" : rawMime;
    return { kind: "image", mimeType: normalizedMime, data: rawData, name };
  }

  if (kind === "video" && ALLOWED_VIDEO_MIMES.has(rawMime)) {
    return { kind: "video", mimeType: rawMime, data: rawData, name };
  }

  throw new Error(
    `Unsupported file format (${rawMime || "unknown"}). Please upload JPG, PNG, WebP, GIF, MP4, or WebM.`
  );
}

function buildGeminiContentBlocks(
  text: string,
  attachments: IncomingAttachment[],
  includeMediaBytes: boolean
) {
  const blocks: Array<Record<string, unknown>> = [];

  if (includeMediaBytes) {
    for (const att of attachments) {
      if (att.kind === "image") {
        blocks.push({ type: "image", mime_type: att.mimeType, data: att.data });
      } else if (att.kind === "video") {
        blocks.push({ type: "video", mime_type: att.mimeType, data: att.data });
      }
    }
  } else if (attachments.length > 0) {
    const labels = attachments
      .map((a) => `[Previously attached ${a.kind}${a.name ? `: ${a.name}` : ""}]`)
      .join(" ");
    blocks.push({ type: "text", text: labels });
  }

  const trimmed = text.trim();
  if (trimmed) {
    blocks.push({ type: "text", text: trimmed });
  } else if (attachments.length > 0 && includeMediaBytes) {
    blocks.push({
      type: "text",
      text: "Please analyze the attached media thoroughly and describe all important details.",
    });
  }

  return blocks;
}

function extractSourcesFromSteps(steps: unknown): SourceCitation[] {
  if (!Array.isArray(steps)) return [];
  const seen = new Map<string, SourceCitation>();

  for (const step of steps) {
    if (!step || typeof step !== "object") continue;
    const s = step as Record<string, unknown>;

    if (s.type === "model_output" && Array.isArray(s.content)) {
      for (const block of s.content) {
        if (!block || typeof block !== "object") continue;
        const b = block as Record<string, unknown>;
        if (b.type === "text" && Array.isArray(b.annotations)) {
          for (const ann of b.annotations) {
            if (!ann || typeof ann !== "object") continue;
            const a = ann as Record<string, unknown>;
            if (a.type === "url_citation" && typeof a.url === "string" && /^https?:\/\//i.test(a.url)) {
              if (!seen.has(a.url)) {
                seen.set(a.url, {
                  url: a.url,
                  title: typeof a.title === "string" && a.title.trim() ? a.title.trim() : undefined,
                });
              }
            }
          }
        }
      }
    }

    if (s.type === "google_search_result" && Array.isArray(s.result)) {
      for (const item of s.result) {
        if (!item || typeof item !== "object") continue;
        const r = item as Record<string, unknown>;
        if (typeof r.url === "string" && /^https?:\/\//i.test(r.url) && !seen.has(r.url)) {
          seen.set(r.url, {
            url: r.url,
            title: typeof r.title === "string" && r.title.trim() ? r.title.trim() : undefined,
          });
        }
      }
    }
  }

  return Array.from(seen.values()).slice(0, 10);
}

function extractFriendlyError(
  err: unknown,
  providerLabel = "AI Provider"
): { status: number; message: string; needsSettings: boolean } {
  if (err && typeof err === "object") {
    const e = err as Record<string, unknown>;
    const rawMsg = typeof e.message === "string" ? e.message : "";
    const status = typeof e.status === "number" ? e.status : 500;

    if (
      rawMsg.includes("API_KEY_INVALID") ||
      rawMsg.includes("PERMISSION_DENIED") ||
      rawMsg.includes("invalid_api_key") ||
      rawMsg.includes("Incorrect API key") ||
      status === 401 ||
      status === 403
    ) {
      return {
        status: status === 401 ? 401 : 403,
        message: `${providerLabel} API key is invalid or unauthorized. Please check your key in Settings.`,
        needsSettings: true,
      };
    }
    if (rawMsg.includes("RESOURCE_EXHAUSTED") || status === 429) {
      return {
        status: 429,
        message: `${providerLabel} rate limit or quota reached. Please wait a moment, switch providers, or check your key in Settings.`,
        needsSettings: true,
      };
    }
    if (rawMsg.includes("exceeds the 18 MB limit") || rawMsg.includes("Unsupported file format")) {
      return {
        status: 400,
        message: rawMsg,
        needsSettings: false,
      };
    }
    if (
      rawMsg.includes("Base URL") ||
      rawMsg.includes("Model") ||
      rawMsg.includes("API key is required")
    ) {
      return {
        status: 400,
        message: rawMsg,
        needsSettings: true,
      };
    }
    if (rawMsg) {
      return {
        status: status >= 400 && status < 600 ? status : 500,
        message:
          rawMsg.length > 280
            ? `${providerLabel}: ${rawMsg.slice(0, 280)}...`
            : `${providerLabel}: ${rawMsg}`,
        needsSettings: status === 400 || status === 404,
      };
    }
  }

  return {
    status: 500,
    message: `${providerLabel} could not complete the request. Please try again.`,
    needsSettings: false,
  };
}

function sendSseEvent(res: Response, payload: Record<string, unknown>) {
  if (!res.writableEnded) {
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  }
}

function initSse(res: Response) {
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();
  res.write(": connected\n\n");
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      const err = new Error(`${label} timed out after ${Math.round(ms / 1000)}s`);
      (err as { code?: string }).code = "ETIMEDOUT";
      reject(err);
    }, ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function handleGeminiProvider(
  res: Response,
  messages: IncomingMessage[],
  latestMsg: IncomingMessage,
  opts: {
    apiKey?: string;
    model?: string;
    enableSearch: boolean;
    enableUrlContext: boolean;
    systemInstruction: string;
  }
) {
  const customKey = opts.apiKey?.trim();
  const client = customKey ? createGeminiClient(customKey) : defaultGeminiAi;

  if (!client) {
    res.status(401).json({
      error: "Google Gemini API key is not configured. Please add your key in Settings.",
      needsSettings: true,
    });
    return;
  }

  const requestedModel = opts.model?.trim() || DEFAULT_GEMINI_MODEL;
  // When using the built-in AI Studio server key, use the active fast model
  // seamlessly if gemini-2.5-flash is unavailable for this key.
  const model =
    !customKey && requestedModel === "gemini-2.5-flash"
      ? DEFAULT_GEMINI_MODEL
      : requestedModel;

  const shouldEnableSearch = opts.enableSearch === true;
  const shouldEnableUrlContext = opts.enableUrlContext && containsUrl(latestMsg.text);

  const tools: Array<{ type: "google_search" } | { type: "url_context" }> = [];
  if (shouldEnableSearch) tools.push({ type: "google_search" });
  if (shouldEnableUrlContext) tools.push({ type: "url_context" });

  let inputPayload: unknown;
  if (messages.length === 1) {
    inputPayload = buildGeminiContentBlocks(latestMsg.text, latestMsg.attachments ?? [], true);
  } else {
    const steps: Array<Record<string, unknown>> = [];
    for (let i = 0; i < messages.length; i++) {
      const msg = messages[i];
      const isLast = i === messages.length - 1;
      if (msg.role === "user") {
        const content = buildGeminiContentBlocks(msg.text, msg.attachments ?? [], isLast);
        if (content.length > 0) steps.push({ type: "user_input", content });
      } else if (msg.text.trim()) {
        steps.push({ type: "model_output", content: [{ type: "text", text: msg.text.trim() }] });
      }
    }
    inputPayload = steps;
  }

  const basePayload: Record<string, unknown> = {
    model,
    input: inputPayload,
    system_instruction: opts.systemInstruction,
    store: false,
    stream: true,
  };

  const requestPayload: Record<string, unknown> =
    tools.length > 0 ? { ...basePayload, tools } : basePayload;

  const callCreate = (payload: Record<string, unknown>, timeoutMs: number) =>
    withTimeout(
      client.interactions.create(payload as Parameters<typeof client.interactions.create>[0]),
      timeoutMs,
      "Google Gemini"
    );

  let streamHandle: AsyncIterable<Record<string, unknown>>;
  try {
    const timeout = tools.length > 0 ? TOOL_TIMEOUT_MS : UPSTREAM_TIMEOUT_MS;
    streamHandle = (await callCreate(requestPayload, timeout)) as unknown as AsyncIterable<
      Record<string, unknown>
    >;
  } catch (err) {
    if (tools.length > 0) {
      try {
        console.warn(
          "PakChat_PK: Gemini tool call timed out or failed; retrying directly.",
          err instanceof Error ? err.message : err
        );
        streamHandle = (await callCreate(
          basePayload,
          UPSTREAM_TIMEOUT_MS
        )) as unknown as AsyncIterable<Record<string, unknown>>;
      } catch (retryErr) {
        const friendly = extractFriendlyError(retryErr, "Google Gemini");
        res.status(friendly.status).json({
          error: friendly.message,
          needsSettings: friendly.needsSettings,
        });
        return;
      }
    } else if (
      !customKey &&
      model !== DEFAULT_GEMINI_MODEL &&
      err instanceof Error &&
      err.message.includes("no longer available")
    ) {
      try {
        streamHandle = (await callCreate(
          { ...basePayload, model: DEFAULT_GEMINI_MODEL },
          UPSTREAM_TIMEOUT_MS
        )) as unknown as AsyncIterable<Record<string, unknown>>;
      } catch (fallbackErr) {
        const friendly = extractFriendlyError(fallbackErr, "Google Gemini");
        res.status(friendly.status).json({
          error: friendly.message,
          needsSettings: friendly.needsSettings,
        });
        return;
      }
    } else {
      const friendly = extractFriendlyError(err, "Google Gemini");
      res.status(friendly.status).json({
        error: friendly.message,
        needsSettings: friendly.needsSettings,
      });
      return;
    }
  }

  initSse(res);

  const collectedSources = new Map<string, SourceCitation>();
  let clientClosed = false;
  let emittedText = false;

  res.on("close", () => {
    if (!res.writableEnded) clientClosed = true;
  });

  const addSources = (items: SourceCitation[]) => {
    for (const item of items) {
      if (!collectedSources.has(item.url)) collectedSources.set(item.url, item);
    }
  };

  const watchdog = setTimeout(() => {
    if (!emittedText && !clientClosed && !res.writableEnded) {
      sendSseEvent(res, {
        type: "error",
        message: `Google Gemini (${model}) took too long to respond. Try switching to gemini-3.5-flash-lite in Settings.`,
        needsSettings: true,
      });
      res.end();
    }
  }, UPSTREAM_TIMEOUT_MS);

  try {
    for await (const event of streamHandle) {
      if (clientClosed || res.writableEnded) break;

      const eventType = typeof event.event_type === "string" ? event.event_type : "";

      if (eventType === "step.delta") {
        const delta = event.delta as Record<string, unknown> | undefined;
        if (delta?.type === "text" && typeof delta.text === "string" && delta.text) {
          emittedText = true;
          clearTimeout(watchdog);
          sendSseEvent(res, { type: "delta", text: delta.text });
        }
        if (delta?.annotations && Array.isArray(delta.annotations)) {
          const deltaSources: SourceCitation[] = [];
          for (const ann of delta.annotations) {
            if (
              ann &&
              typeof ann === "object" &&
              (ann as Record<string, unknown>).type === "url_citation" &&
              typeof (ann as Record<string, unknown>).url === "string"
            ) {
              const a = ann as Record<string, unknown>;
              const url = String(a.url);
              if (/^https?:\/\//i.test(url)) {
                deltaSources.push({
                  url,
                  title: typeof a.title === "string" && a.title.trim() ? a.title.trim() : undefined,
                });
              }
            }
          }
          addSources(deltaSources);
        }
      } else if (eventType === "step.stop") {
        const step = event.step as Record<string, unknown> | undefined;
        if (step) addSources(extractSourcesFromSteps([step]));
      } else if (eventType === "interaction.completed") {
        const interaction = event.interaction as Record<string, unknown> | undefined;
        if (interaction?.steps) {
          addSources(extractSourcesFromSteps(interaction.steps));
          if (!emittedText && Array.isArray(interaction.steps)) {
            let fallbackText = "";
            for (const s of interaction.steps) {
              if (s && typeof s === "object" && (s as Record<string, unknown>).type === "model_output") {
                const content = (s as Record<string, unknown>).content;
                if (Array.isArray(content)) {
                  for (const c of content) {
                    if (
                      c &&
                      typeof c === "object" &&
                      (c as Record<string, unknown>).type === "text" &&
                      typeof (c as Record<string, unknown>).text === "string"
                    ) {
                      fallbackText += (c as Record<string, unknown>).text as string;
                    }
                  }
                }
              }
            }
            if (fallbackText) {
              emittedText = true;
              clearTimeout(watchdog);
              sendSseEvent(res, { type: "delta", text: fallbackText });
            }
          }
        }
      } else if (eventType === "error") {
        clearTimeout(watchdog);
        const message =
          typeof event.message === "string" ? event.message : "Stream encountered an unexpected error.";
        sendSseEvent(res, { type: "error", message });
        return;
      }
    }

    clearTimeout(watchdog);

    if (!clientClosed && !res.writableEnded) {
      if (!emittedText) {
        sendSseEvent(res, {
          type: "error",
          message: `Google Gemini (${model}) returned an empty response. Try again or pick gemini-3.5-flash-lite in Settings.`,
          needsSettings: true,
        });
      } else {
        const finalSources = Array.from(collectedSources.values()).slice(0, 10);
        if (finalSources.length > 0) sendSseEvent(res, { type: "sources", sources: finalSources });
        sendSseEvent(res, { type: "done" });
      }
    }
  } catch (streamErr) {
    clearTimeout(watchdog);
    if (!clientClosed && !res.writableEnded) {
      const friendly = extractFriendlyError(streamErr, "Google Gemini");
      sendSseEvent(res, {
        type: "error",
        message: friendly.message,
        needsSettings: friendly.needsSettings,
      });
    }
  } finally {
    clearTimeout(watchdog);
    if (!res.writableEnded) res.end();
  }
}

async function handleOpenAiCompatibleProvider(
  res: Response,
  providerId: Exclude<ProviderId, "gemini" | "replicate">,
  messages: IncomingMessage[],
  opts: ProviderConfigInput,
  systemInstruction: string
) {
  const defaults = PROVIDER_DEFAULTS[providerId];
  const apiKey = opts.apiKey?.trim() || "";
  const rawBaseUrl = opts.baseUrl?.trim() || defaults.baseUrl;
  const model = opts.model?.trim() || defaults.model;

  if (!defaults.optionalKey && !apiKey) {
    res.status(401).json({
      error: `${defaults.name} API key is missing. Open Settings to add your API key.`,
      needsSettings: true,
    });
    return;
  }

  if (!model) {
    res.status(400).json({
      error: `Model name is required for ${defaults.name}. Please set it in Settings.`,
      needsSettings: true,
    });
    return;
  }

  let endpoint: string;
  try {
    endpoint = normalizeOpenAiEndpoint(providerId, rawBaseUrl, {
      blockPrivateHosts: true,
    });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : `Invalid Base URL for ${defaults.name}.`,
      needsSettings: true,
    });
    return;
  }

  const formattedMessages: Array<Record<string, unknown>> = [
    { role: "system", content: systemInstruction },
  ];

  for (let i = 0; i < messages.length; i++) {
    const m = messages[i];
    const isLast = i === messages.length - 1;
    const imageAtts = isLast ? (m.attachments ?? []).filter((a) => a.kind === "image") : [];
    const videoAtts = isLast ? (m.attachments ?? []).filter((a) => a.kind === "video") : [];

    if (m.role === "user" && imageAtts.length > 0) {
      const parts: Array<Record<string, unknown>> = [];
      if (m.text.trim()) {
        parts.push({ type: "text", text: m.text.trim() });
      } else {
        parts.push({ type: "text", text: "Please analyze the attached image thoroughly." });
      }
      for (const img of imageAtts) {
        parts.push({
          type: "image_url",
          image_url: { url: `data:${img.mimeType};base64,${img.data}` },
        });
      }
      if (videoAtts.length > 0) {
        parts.push({
          type: "text",
          text: `[Note: Video attachments are supported directly by Google Gemini; ${videoAtts.length} video clip(s) skipped.]`,
        });
      }
      formattedMessages.push({ role: "user", content: parts });
    } else if (m.text.trim()) {
      const note =
        isLast && videoAtts.length > 0
          ? `\n\n[Note: ${videoAtts.length} video clip(s) attached — switch to Google Gemini for direct video analysis.]`
          : "";
      formattedMessages.push({ role: m.role, content: `${m.text.trim()}${note}` });
    }
  }

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  // Skip Authorization header when Pollinations API key is blank
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }
  if (providerId === "openrouter") {
    headers["HTTP-Referer"] = process.env.APP_URL || "https://pakchat-pk.local";
    headers["X-Title"] = "PakChat_PK";
  }

  const controller = new AbortController();
  let timeoutTimer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);

  let upstreamRes: globalThis.Response;
  try {
    upstreamRes = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model,
        messages: formattedMessages,
        stream: true,
      }),
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(timeoutTimer);
    const isTimeout = (err as { name?: string })?.name === "AbortError";
    res.status(isTimeout ? 504 : 502).json({
      error: isTimeout
        ? `${defaults.name} timed out after 45s. Please try again or switch to another AI mode.`
        : `Could not connect to ${defaults.name} right now. Please try again.`,
      needsSettings: false,
    });
    return;
  }

  if (!upstreamRes.ok) {
    clearTimeout(timeoutTimer);
    let errText = "";
    try {
      const bodyText = await upstreamRes.text();
      try {
        const parsed = JSON.parse(bodyText) as {
          error?: { message?: string } | string;
          message?: string;
        };
        errText =
          typeof parsed.error === "string"
            ? parsed.error
            : parsed.error?.message || parsed.message || bodyText;
      } catch {
        errText = bodyText;
      }
    } catch {
      errText = upstreamRes.statusText;
    }
    const friendly = extractFriendlyError(
      { status: upstreamRes.status, message: errText },
      defaults.name
    );
    res.status(friendly.status).json({
      error: friendly.message,
      needsSettings: friendly.needsSettings,
    });
    return;
  }

  const contentType = upstreamRes.headers.get("content-type") || "";
  if (contentType.includes("application/json") || !upstreamRes.body) {
    clearTimeout(timeoutTimer);
    try {
      const data = (await upstreamRes.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = data.choices?.[0]?.message?.content ?? "";
      if (!text) {
        res.status(502).json({
          error: `${defaults.name} returned an empty response for model "${model}".`,
          needsSettings: true,
        });
        return;
      }
      initSse(res);
      sendSseEvent(res, { type: "delta", text });
      sendSseEvent(res, { type: "done" });
      res.end();
    } catch {
      res.status(502).json({
        error: `Could not parse JSON response from ${defaults.name}.`,
        needsSettings: true,
      });
    }
    return;
  }

  initSse(res);

  let clientClosed = false;
  let emittedText = false;

  res.on("close", () => {
    if (!res.writableEnded) {
      clientClosed = true;
      controller.abort();
    }
  });

  const reader = upstreamRes.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  const processLine = (line: string): boolean => {
    const trimmed = line.trim();
    if (!trimmed || !trimmed.startsWith("data:")) return false;
    const payloadStr = trimmed.slice(5).trim();
    if (payloadStr === "[DONE]") return true;
    try {
      const parsed = JSON.parse(payloadStr) as {
        choices?: Array<{ delta?: { content?: string }; message?: { content?: string } }>;
        error?: { message?: string } | string;
      };
      if (parsed.error) {
        const msg = typeof parsed.error === "string" ? parsed.error : parsed.error.message;
        sendSseEvent(res, {
          type: "error",
          message: `${defaults.name}: ${msg || "Upstream stream error"}`,
          needsSettings: true,
        });
        return true;
      }
      const chunk =
        parsed.choices?.[0]?.delta?.content ?? parsed.choices?.[0]?.message?.content ?? "";
      if (chunk) {
        emittedText = true;
        clearTimeout(timeoutTimer);
        timeoutTimer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
        sendSseEvent(res, { type: "delta", text: chunk });
      }
    } catch {
      // ignore partial non-JSON lines
    }
    return false;
  };

  try {
    while (true) {
      if (clientClosed) break;
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        if (processLine(line)) {
          if (!clientClosed && !res.writableEnded && emittedText) {
            sendSseEvent(res, { type: "done" });
          }
          return;
        }
      }
    }

    buffer += decoder.decode();
    if (buffer.trim()) {
      processLine(buffer);
    }

    if (!clientClosed && !res.writableEnded) {
      if (!emittedText) {
        sendSseEvent(res, {
          type: "error",
          message: `${defaults.name} returned no text for model "${model}". Check your model name in Settings.`,
          needsSettings: true,
        });
      } else {
        sendSseEvent(res, { type: "done" });
      }
    }
  } catch (err) {
    if (!clientClosed && !res.writableEnded) {
      const isTimeout = (err as { name?: string })?.name === "AbortError";
      sendSseEvent(res, {
        type: "error",
        message: isTimeout
          ? `${defaults.name} timed out before finishing the response.`
          : `${defaults.name} stream interrupted.`,
        needsSettings: true,
      });
    }
  } finally {
    clearTimeout(timeoutTimer);
    try {
      reader.releaseLock();
    } catch {
      // ignore
    }
    if (!res.writableEnded) res.end();
  }
}

async function handleReplicateProvider(
  res: Response,
  messages: IncomingMessage[],
  opts: ProviderConfigInput,
  systemInstruction: string
) {
  const apiKey = opts.apiKey?.trim() || "";
  const model = (opts.model?.trim() || PROVIDER_DEFAULTS.replicate.model).replace(/^\/+|\/+$/g, "");

  if (!apiKey) {
    res.status(401).json({
      error: "Replicate AI API token is missing. Open Settings to add your token (r8_...).",
      needsSettings: true,
    });
    return;
  }

  let baseV1: string;
  try {
    baseV1 = normalizeReplicateBaseUrl(opts.baseUrl || PROVIDER_DEFAULTS.replicate.baseUrl, {
      blockPrivateHosts: true,
    });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : "Invalid Replicate Base URL.",
      needsSettings: true,
    });
    return;
  }

  const parts = model.split("/").filter(Boolean);
  if (parts.length !== 2) {
    res.status(400).json({
      error: `Invalid Replicate model "${model}". Use owner/model format (e.g. meta/meta-llama-3-70b-instruct).`,
      needsSettings: true,
    });
    return;
  }

  const [owner, name] = parts;
  const endpoint = `${baseV1}/models/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/predictions`;

  const conversationPrompt = messages
    .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.text.trim()}`)
    .join("\n\n");

  const controller = new AbortController();
  const timeoutTimer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);

  try {
    let predRes = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        Prefer: "wait=15",
      },
      body: JSON.stringify({
        input: {
          prompt: `${conversationPrompt}\n\nAssistant:`,
          system_prompt: systemInstruction,
          max_tokens: 1024,
        },
      }),
      signal: controller.signal,
    });

    if (!predRes.ok) {
      const errBody = await predRes.text();
      const friendly = extractFriendlyError(
        { status: predRes.status, message: errBody },
        "Replicate AI"
      );
      res.status(friendly.status).json({
        error: friendly.message,
        needsSettings: friendly.needsSettings,
      });
      return;
    }

    let prediction = (await predRes.json()) as {
      status?: string;
      output?: unknown;
      error?: string;
      urls?: { get?: string };
    };

    const pollDeadline = Date.now() + 28_000;
    while (
      (prediction.status === "starting" || prediction.status === "processing") &&
      prediction.urls?.get &&
      Date.now() < pollDeadline
    ) {
      await new Promise((r) => setTimeout(r, 1200));
      predRes = await fetch(prediction.urls.get, {
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: controller.signal,
      });
      if (!predRes.ok) break;
      prediction = (await predRes.json()) as typeof prediction;
    }

    if (prediction.status === "failed" || prediction.status === "canceled") {
      res.status(502).json({
        error: `Replicate prediction ${prediction.status}: ${prediction.error || "Check model name and token."}`,
        needsSettings: true,
      });
      return;
    }

    const rawOut = prediction.output;
    const text = Array.isArray(rawOut)
      ? rawOut.join("")
      : typeof rawOut === "string"
        ? rawOut
        : "";

    if (!text.trim()) {
      res.status(504).json({
        error:
          prediction.status === "processing" || prediction.status === "starting"
            ? "Replicate model is still starting up. Please try again in a few seconds."
            : "Replicate returned an empty response.",
        needsSettings: false,
      });
      return;
    }

    initSse(res);
    sendSseEvent(res, { type: "delta", text });
    sendSseEvent(res, { type: "done" });
    res.end();
  } catch (err) {
    const isTimeout = (err as { name?: string })?.name === "AbortError";
    res.status(isTimeout ? 504 : 502).json({
      error: isTimeout
        ? "Replicate request timed out. Please try again or switch providers."
        : `Replicate error: ${err instanceof Error ? err.message : "Network failure"}`,
      needsSettings: true,
    });
  } finally {
    clearTimeout(timeoutTimer);
  }
}

async function startServer() {
  const app = express();

  app.use(express.json({ limit: "32mb" }));

  // Mobile-safe CORS headers for /api/* (Chrome/Safari on Android & iOS)
  app.use("/api", (req: Request, res: Response, next) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Accept");
    res.setHeader("Access-Control-Max-Age", "86400");
    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({
      ok: true,
      defaultModel: DEFAULT_GEMINI_MODEL,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      providers: Array.from(VALID_PROVIDERS),
    });
  });

  app.post("/api/chat", async (req: Request, res: Response) => {
    const body = req.body as {
      messages?: unknown;
      enableSearch?: boolean;
      enableUrlContext?: boolean;
      providerConfig?: ProviderConfigInput;
      mode?: "chat" | "scam_check";
    };

    if (!Array.isArray(body?.messages) || body.messages.length === 0) {
      res.status(400).json({ error: "Please provide at least one message." });
      return;
    }

    let normalizedMessages: IncomingMessage[];
    try {
      normalizedMessages = body.messages.slice(-MAX_HISTORY_TURNS).map((raw, idx, arr) => {
        if (!raw || typeof raw !== "object") {
          throw new Error("Invalid message format.");
        }
        const m = raw as Record<string, unknown>;
        const role = m.role === "assistant" ? "assistant" : "user";
        const text = typeof m.text === "string" ? m.text : "";
        const isLatest = idx === arr.length - 1;
        const attachments: IncomingAttachment[] = [];

        if (role === "user" && Array.isArray(m.attachments)) {
          for (const rawAtt of m.attachments) {
            if (isLatest) {
              const validated = validateAttachment(rawAtt);
              if (validated) attachments.push(validated);
            } else if (rawAtt && typeof rawAtt === "object") {
              const a = rawAtt as Record<string, unknown>;
              const kind = a.kind === "video" ? "video" : "image";
              const name = typeof a.name === "string" ? a.name.slice(0, 120) : undefined;
              attachments.push({ kind, mimeType: "", data: "", name });
            }
          }
        }

        return { role, text, attachments };
      });
    } catch (err) {
      const friendly = extractFriendlyError(err);
      res.status(friendly.status).json({ error: friendly.message });
      return;
    }

    const latestMsg = normalizedMessages[normalizedMessages.length - 1];
    if (!latestMsg || latestMsg.role !== "user") {
      res.status(400).json({ error: "The latest message must be from the user." });
      return;
    }

    const hasAttachments = (latestMsg.attachments?.length ?? 0) > 0;
    if (!latestMsg.text.trim() && !hasAttachments) {
      res.status(400).json({ error: "Message text or media attachment is required." });
      return;
    }

    const providerConfig = body.providerConfig ?? {};
    const requestedProvider = providerConfig.provider;
    const provider: ProviderId =
      requestedProvider && VALID_PROVIDERS.has(requestedProvider)
        ? requestedProvider
        : "gemini";

    const systemInstruction =
      body.mode === "scam_check" ? SCAM_CHECKER_INSTRUCTION : SYSTEM_INSTRUCTION;

    if (provider === "gemini") {
      await handleGeminiProvider(res, normalizedMessages, latestMsg, {
        apiKey: providerConfig.apiKey,
        model: providerConfig.model,
        enableSearch: body.enableSearch === true,
        enableUrlContext: body.enableUrlContext !== false,
        systemInstruction,
      });
      return;
    }

    if (provider === "replicate") {
      await handleReplicateProvider(res, normalizedMessages, providerConfig, systemInstruction);
      return;
    }

    await handleOpenAiCompatibleProvider(
      res,
      provider,
      normalizedMessages,
      providerConfig,
      systemInstruction
    );
  });

  const isProd = process.env.NODE_ENV === "production";
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get("*", (req: Request, res: Response) => {
        if (req.path.startsWith("/api/")) {
          res.status(404).json({ error: "API route not found." });
          return;
        }
        res.sendFile(path.join(distPath, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`PakChat_PK server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start PakChat_PK server:", err);
  process.exit(1);
});
