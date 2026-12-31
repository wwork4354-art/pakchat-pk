export type ProviderId =
  | "gemini"
  | "groq"
  | "openrouter"
  | "siliconflow"
  | "replicate"
  | "anges"
  | "surface";

export interface ProviderCredential {
  apiKey: string;
  baseUrl: string;
  model: string;
}

export interface ProviderSettingsState {
  activeProvider: ProviderId;
  providers: Record<ProviderId, ProviderCredential>;
}

export interface ProviderDefinition {
  id: ProviderId;
  name: string;
  shortLabel: string;
  kind: "gemini" | "openai" | "replicate";
  defaultBaseUrl: string;
  baseUrlEditable: boolean;
  defaultModel: string;
  suggestedModels: string[];
  keyLabel: string;
  keyPlaceholder: string;
  description: string;
  optionalKey?: boolean;
  docsHint?: string;
}

export const PROVIDER_ORDER: ProviderId[] = [
  "gemini",
  "groq",
  "openrouter",
  "siliconflow",
  "replicate",
  "anges",
  "surface",
];

export const PROVIDER_DEFINITIONS: Record<ProviderId, ProviderDefinition> = {
  gemini: {
    id: "gemini",
    name: "Google Gemini",
    shortLabel: "Gemini",
    kind: "gemini",
    defaultBaseUrl: "",
    baseUrlEditable: false,
    defaultModel: "gemini-3.5-flash-lite",
    suggestedModels: [
      "gemini-3.5-flash-lite",
      "gemini-helium",
      "gemini-4-hydrogen",
    ],
    keyLabel: "API Key (optional override)",
    keyPlaceholder: "Uses built-in server key by default",
    description: "Multimodal chat (images, short videos, Urdu & Roman Urdu, web search).",
    optionalKey: true,
    docsHint: "Leave blank to use the built-in server key automatically.",
  },
  groq: {
    id: "groq",
    name: "Groq AI",
    shortLabel: "Groq",
    kind: "openai",
    defaultBaseUrl: "https://api.groq.com/openai/v1",
    baseUrlEditable: true,
    defaultModel: "llama-3.3-70b-versatile",
    suggestedModels: [
      "llama-3.3-70b-versatile",
      "llama-3.1-8b-instant",
      "mixtral-8x7b-32768",
      "gemma2-9b-it",
    ],
    keyLabel: "Groq API Key",
    keyPlaceholder: "gsk_...",
    description: "Ultra-fast inference via Groq's OpenAI-compatible API.",
    docsHint: "Endpoint: https://api.groq.com/openai/v1/chat/completions",
  },
  openrouter: {
    id: "openrouter",
    name: "OpenRouter",
    shortLabel: "OpenRouter",
    kind: "openai",
    defaultBaseUrl: "https://openrouter.ai/api/v1",
    baseUrlEditable: true,
    defaultModel: "google/gemini-2.0-flash-exp:free",
    suggestedModels: [
      "google/gemini-2.0-flash-exp:free",
      "meta-llama/llama-3.3-70b-instruct:free",
      "deepseek/deepseek-chat",
      "qwen/qwen-2.5-72b-instruct",
    ],
    keyLabel: "OpenRouter API Key",
    keyPlaceholder: "sk-or-v1-...",
    description: "Access hundreds of open and commercial models through one key.",
    docsHint: "Endpoint: https://openrouter.ai/api/v1/chat/completions",
  },
  siliconflow: {
    id: "siliconflow",
    name: "SiliconFlow",
    shortLabel: "SiliconFlow",
    kind: "openai",
    defaultBaseUrl: "https://api.siliconflow.com/v1",
    baseUrlEditable: true,
    defaultModel: "Qwen/Qwen2.5-72B-Instruct",
    suggestedModels: [
      "Qwen/Qwen2.5-72B-Instruct",
      "deepseek-ai/DeepSeek-V3",
      "Qwen/Qwen2.5-7B-Instruct",
      "meta-llama/Llama-3.3-70B-Instruct",
    ],
    keyLabel: "SiliconFlow API Key",
    keyPlaceholder: "sk-...",
    description: "High-speed Qwen, DeepSeek, and Llama models via SiliconFlow.",
    docsHint: "Endpoint: https://api.siliconflow.com/v1/chat/completions",
  },
  replicate: {
    id: "replicate",
    name: "Replicate",
    shortLabel: "Replicate",
    kind: "replicate",
    defaultBaseUrl: "https://api.replicate.com/v1",
    baseUrlEditable: false,
    defaultModel: "meta/meta-llama-3-70b-instruct",
    suggestedModels: [
      "meta/meta-llama-3-70b-instruct",
      "meta/meta-llama-3-8b-instruct",
      "meta/meta-llama-3.1-405b-instruct",
    ],
    keyLabel: "Replicate API Token",
    keyPlaceholder: "r8_...",
    description: "Run open-weights models directly using Replicate Predictions API.",
    docsHint: "Use owner/model-name format (e.g. meta/meta-llama-3-70b-instruct).",
  },
  anges: {
    id: "anges",
    name: "Anges AI",
    shortLabel: "Anges AI",
    kind: "openai",
    defaultBaseUrl: "",
    baseUrlEditable: true,
    defaultModel: "",
    suggestedModels: [],
    keyLabel: "Anges AI API Key",
    keyPlaceholder: "Enter your Anges AI key",
    description: "Connect any OpenAI-compatible Anges AI endpoint and model.",
    docsHint: "Enter your Anges AI base URL (ending in /v1 or full /chat/completions).",
  },
  surface: {
    id: "surface",
    name: "Surface AI",
    shortLabel: "Surface AI",
    kind: "openai",
    defaultBaseUrl: "",
    baseUrlEditable: true,
    defaultModel: "",
    suggestedModels: [],
    keyLabel: "Surface AI API Key",
    keyPlaceholder: "Enter your Surface AI key",
    description: "Connect any OpenAI-compatible Surface AI endpoint and model.",
    docsHint: "Enter your Surface AI base URL (ending in /v1 or full /chat/completions).",
  },
};

const PROVIDERS_STORAGE_KEY = "pakchat_pk_providers_v1";

export function getDefaultProviderSettings(): ProviderSettingsState {
  const providers = {} as Record<ProviderId, ProviderCredential>;
  for (const id of PROVIDER_ORDER) {
    const def = PROVIDER_DEFINITIONS[id];
    providers[id] = {
      apiKey: "",
      baseUrl: def.defaultBaseUrl,
      model: def.defaultModel,
    };
  }
  return {
    activeProvider: "gemini",
    providers,
  };
}

export function loadProviderSettings(): ProviderSettingsState {
  const defaults = getDefaultProviderSettings();
  try {
    const raw = window.localStorage.getItem(PROVIDERS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<ProviderSettingsState>;
    const activeProvider: ProviderId =
      parsed.activeProvider && PROVIDER_ORDER.includes(parsed.activeProvider)
        ? parsed.activeProvider
        : "gemini";

    const merged = { ...defaults.providers };
    if (parsed.providers && typeof parsed.providers === "object") {
      for (const id of PROVIDER_ORDER) {
        const entry = parsed.providers[id];
        if (entry && typeof entry === "object") {
          merged[id] = {
            apiKey: typeof entry.apiKey === "string" ? entry.apiKey : "",
            baseUrl:
              typeof entry.baseUrl === "string" && entry.baseUrl.trim()
                ? entry.baseUrl
                : defaults.providers[id].baseUrl,
            model:
              typeof entry.model === "string" && entry.model.trim()
                ? entry.model
                : defaults.providers[id].model,
          };
        }
      }
    }

    return { activeProvider, providers: merged };
  } catch {
    return defaults;
  }
}

export function saveProviderSettings(state: ProviderSettingsState): void {
  try {
    window.localStorage.setItem(PROVIDERS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota / privacy mode errors
  }
}

export function isProviderReady(id: ProviderId, cred: ProviderCredential): boolean {
  if (id === "gemini") return true; // built-in server key works out of the box
  if (!cred.apiKey.trim()) return false;
  if ((id === "anges" || id === "surface") && (!cred.baseUrl.trim() || !cred.model.trim())) {
    return false;
  }
  if (!cred.model.trim()) return false;
  return true;
}
