export type ProviderId =
  | "gemini"
  | "groq"
  | "openrouter"
  | "siliconflow"
  | "pollinations"
  | "mistral"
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
  "pollinations",
  "mistral",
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
    baseUrlEditable: true,
    defaultModel: "gemini-2.5-flash",
    suggestedModels: [
      "gemini-2.5-flash",
      "gemini-3.5-flash-lite",
      "gemini-helium",
      "gemini-4-hydrogen",
    ],
    keyLabel: "API Key (optional override)",
    keyPlaceholder: "Uses built-in server key when running here (required on Cloudflare)",
    description: "Multimodal chat (images, short videos, Urdu & Roman Urdu, web search).",
    optionalKey: true,
    docsHint: "On AI Studio, blank key uses the built-in server key. On Cloudflare static hosting, enter your Gemini API key.",
  },
  groq: {
    id: "groq",
    name: "Groq AI",
    shortLabel: "Groq",
    kind: "openai",
    defaultBaseUrl: "https://groq.com",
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
    docsHint: "Auto-routes https://groq.com to https://api.groq.com/openai/v1/chat/completions.",
  },
  openrouter: {
    id: "openrouter",
    name: "OpenRouter AI",
    shortLabel: "OpenRouter",
    kind: "openai",
    defaultBaseUrl: "https://openrouter.ai",
    baseUrlEditable: true,
    defaultModel: "openrouter/free",
    suggestedModels: [
      "openrouter/free",
      "meta-llama/llama-3.3-70b-instruct:free",
      "deepseek/deepseek-chat",
      "qwen/qwen-2.5-72b-instruct",
    ],
    keyLabel: "OpenRouter API Key",
    keyPlaceholder: "sk-or-v1-...",
    description: "Access hundreds of free and commercial models through one key.",
    docsHint: "Auto-routes https://openrouter.ai to https://openrouter.ai/api/v1/chat/completions.",
  },
  siliconflow: {
    id: "siliconflow",
    name: "SiliconFlow AI",
    shortLabel: "SiliconFlow",
    kind: "openai",
    defaultBaseUrl: "https://siliconflow.com",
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
    docsHint: "Auto-routes https://siliconflow.com to https://api.siliconflow.com/v1/chat/completions.",
  },
  pollinations: {
    id: "pollinations",
    name: "Pollinations AI",
    shortLabel: "Pollinations",
    kind: "openai",
    defaultBaseUrl: "https://pollinations.ai",
    baseUrlEditable: true,
    defaultModel: "openai",
    suggestedModels: [
      "openai",
      "mistral",
      "llama",
      "deepseek",
    ],
    keyLabel: "API Key (Optional)",
    keyPlaceholder: "Optional — leave blank for free access",
    description: "Free OpenAI-compatible text generation that works even without an API key.",
    optionalKey: true,
    docsHint: "Works with an empty key (skips Authorization header). Auto-routes https://pollinations.ai to https://gen.pollinations.ai/v1/chat/completions.",
  },
  mistral: {
    id: "mistral",
    name: "Mistral AI",
    shortLabel: "Mistral",
    kind: "openai",
    defaultBaseUrl: "https://mistral.ai",
    baseUrlEditable: true,
    defaultModel: "mistral-small-latest",
    suggestedModels: [
      "mistral-small-latest",
      "mistral-medium-latest",
      "mistral-large-latest",
      "open-mistral-nemo",
    ],
    keyLabel: "Mistral API Key",
    keyPlaceholder: "Enter your Mistral AI key",
    description: "Fast multilingual models from Mistral AI with real-time token streaming.",
    docsHint: "Auto-routes https://mistral.ai to https://api.mistral.ai/v1/chat/completions.",
  },
  replicate: {
    id: "replicate",
    name: "Replicate AI",
    shortLabel: "Replicate",
    kind: "replicate",
    defaultBaseUrl: "https://replicate.com",
    baseUrlEditable: true,
    defaultModel: "meta/meta-llama-3-70b-instruct",
    suggestedModels: [
      "meta/meta-llama-3-70b-instruct",
      "meta/meta-llama-3-8b-instruct",
      "meta/meta-llama-3.1-405b-instruct",
    ],
    keyLabel: "Replicate API Token",
    keyPlaceholder: "r8_...",
    description: "Run open-weights models directly using Replicate Predictions API.",
    docsHint: "Auto-routes https://replicate.com to https://api.replicate.com/v1. Use owner/model format.",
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
    defaultBaseUrl: "https://huggingface.co",
    baseUrlEditable: true,
    defaultModel: "Qwen/Qwen2.5-72B-Instruct",
    suggestedModels: [
      "Qwen/Qwen2.5-72B-Instruct",
      "meta-llama/Llama-3.3-70B-Instruct",
      "deepseek-ai/DeepSeek-V3",
      "mistralai/Mistral-7B-Instruct-v0.3",
    ],
    keyLabel: "Surface AI / Hugging Face Token",
    keyPlaceholder: "hf_...",
    description: "Pre-configured for Hugging Face Router API tokens (hf_...) with streaming.",
    docsHint: "Auto-routes https://huggingface.co to https://router.huggingface.co/v1/chat/completions.",
  },
};

const PROVIDERS_STORAGE_KEY = "pakchat_pk_providers_v2";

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
    // Gracefully migrate from v1 storage if v2 isn't present yet
    const raw =
      window.localStorage.getItem(PROVIDERS_STORAGE_KEY) ??
      window.localStorage.getItem("pakchat_pk_providers_v1");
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
  if (id === "gemini") return true; // built-in server key on AI Studio; prompted clearly if missing on Cloudflare static
  if (id === "pollinations") return Boolean(cred.model.trim() || PROVIDER_DEFINITIONS.pollinations.defaultModel);
  if (!cred.apiKey.trim()) return false;
  if (id === "anges" && (!cred.baseUrl.trim() || !cred.model.trim())) {
    return false;
  }
  if (id === "surface" && (!cred.baseUrl.trim() || !cred.model.trim())) {
    return Boolean(PROVIDER_DEFINITIONS.surface.defaultBaseUrl && PROVIDER_DEFINITIONS.surface.defaultModel);
  }
  if (!cred.model.trim()) return false;
  return true;
}
