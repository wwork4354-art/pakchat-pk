import type { SourceCitation } from "../types/chat";
import type { ProviderId } from "../types/providers";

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
}

export interface StreamCallbacks {
  onDelta: (chunk: string) => void;
  onSources: (sources: SourceCitation[]) => void;
  onError: (message: string, options?: { needsSettings?: boolean }) => void;
  onDone: () => void;
}

export const API_ENDPOINT = "/api/chat";
const CLIENT_REQUEST_TIMEOUT_MS = 45_000;

export async function streamChatCompletion(
  payload: {
    messages: OutgoingMessage[];
    enableSearch: boolean;
    enableUrlContext?: boolean;
    providerConfig?: ProviderRequestOptions;
  },
  callbacks: StreamCallbacks,
  externalSignal?: AbortSignal
): Promise<void> {
  const internalController = new AbortController();
  let timedOut = false;

  const timer = window.setTimeout(() => {
    timedOut = true;
    internalController.abort();
  }, CLIENT_REQUEST_TIMEOUT_MS);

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
    const response = await fetch(API_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: internalController.signal,
    });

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

    const contentType = response.headers.get("content-type") || "";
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

      // Flush decoder and any trailing SSE block without final blank line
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
        "The request timed out before receiving a response. Please check your provider settings or try again.",
        { needsSettings: true }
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
    callbacks.onError(msg);
    finishOnce();
  } finally {
    window.clearTimeout(timer);
    externalSignal?.removeEventListener("abort", forwardAbort);
  }
}
