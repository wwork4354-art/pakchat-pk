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

export type RoutingMode = "auto" | ProviderId;

export interface ProviderCredential {
  apiKey: string;
  baseUrl: string;
  model: string;
}

export interface ProviderSettingsState {
  activeProvider: ProviderId;
  routingMode: RoutingMode;
  backendProxyUrl: string;
  providers: Record<ProviderId, ProviderCredential>;
}

export const PROXY_URL = "https://" + "pakchat-proxy.wwork4354.workers.dev";
export const DEFAULT_BACKEND_PROXY_URL = PROXY_URL;
const OPTIONAL_KEY_PLACEHOLDER =
  "Optional: Add your own API key (Leave blank to use PakChat_PK Server)";

export function getProxyProviderId(id: ProviderId): string {
  return id === "anges" ? "agnes" : id;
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

/**
 * Default fast fallback chain used by PakChat Smart Auto across all 9
 * Cloudflare-configured providers (fastest/most reliable first).
 */
export const AUTO_ROUTE_ORDER: ProviderId[] = [
  "groq",
  "gemini",
  "openrouter",
  "siliconflow",
  "mistral",
  "pollinations",
  "surface",
  "anges",
  "replicate",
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
    keyLabel: "Personal API Key (Optional)",
    keyPlaceholder: OPTIONAL_KEY_PLACEHOLDER,
    description: "Multimodal chat (images, short videos, Urdu & Roman Urdu, web search).",
    optionalKey: true,
    docsHint: "Leave API key blank to use the Backend Proxy automatically. Add your own key only to override.",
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
    keyLabel: "Personal API Key (Optional)",
    keyPlaceholder: OPTIONAL_KEY_PLACEHOLDER,
    description: "Ultra-fast inference via Groq's OpenAI-compatible API.",
    optionalKey: true,
    docsHint: "Uses Backend Proxy by default. With your own key, auto-routes to api.groq.com/openai/v1/chat/completions.",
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
    keyLabel: "Personal API Key (Optional)",
    keyPlaceholder: OPTIONAL_KEY_PLACEHOLDER,
    description: "Access hundreds of free and commercial models through one key.",
    optionalKey: true,
    docsHint: "Uses Backend Proxy by default. With your own key, auto-routes to openrouter.ai/api/v1/chat/completions.",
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
    keyLabel: "Personal API Key (Optional)",
    keyPlaceholder: OPTIONAL_KEY_PLACEHOLDER,
    description: "High-speed Qwen, DeepSeek, and Llama models via SiliconFlow.",
    optionalKey: true,
    docsHint: "Uses Backend Proxy by default. With your own key, auto-routes to api.siliconflow.com/v1/chat/completions.",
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
    keyLabel: "Personal API Key (Optional)",
    keyPlaceholder: OPTIONAL_KEY_PLACEHOLDER,
    description: "OpenAI-compatible text generation via Backend Proxy or optional direct key.",
    optionalKey: true,
    docsHint: "Uses Backend Proxy by default. With your own key, auto-routes to gen.pollinations.ai/v1/chat/completions.",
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
    keyLabel: "Personal API Key (Optional)",
    keyPlaceholder: OPTIONAL_KEY_PLACEHOLDER,
    description: "Fast multilingual models from Mistral AI with real-time token streaming.",
    optionalKey: true,
    docsHint: "Uses Backend Proxy by default. With your own key, auto-routes to api.mistral.ai/v1/chat/completions.",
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
    keyLabel: "Personal API Token (Optional)",
    keyPlaceholder: OPTIONAL_KEY_PLACEHOLDER,
    description: "Run open-weights models via Backend Proxy or your own Replicate token.",
    optionalKey: true,
    docsHint: "Uses Backend Proxy by default. With your own token, routes to api.replicate.com/v1.",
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
    keyLabel: "Personal API Key (Optional)",
    keyPlaceholder: OPTIONAL_KEY_PLACEHOLDER,
    description: "Connect through Backend Proxy or any OpenAI-compatible Anges AI endpoint.",
    optionalKey: true,
    docsHint: "Uses Backend Proxy (/agnes) when key is blank. Enter Base URL & Model to override.",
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
    keyLabel: "Personal API Key / HF Token (Optional)",
    keyPlaceholder: OPTIONAL_KEY_PLACEHOLDER,
    description: "Uses Backend Proxy by default or your own Hugging Face Router token (hf_...).",
    optionalKey: true,
    docsHint: "Uses Backend Proxy (/surface) when key is blank. Auto-routes huggingface.co to router.huggingface.co/v1/chat/completions.",
  },
};

const PROVIDERS_STORAGE_KEY = "pakchat_pk_providers_v4";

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
    routingMode: "auto",
    backendProxyUrl: DEFAULT_BACKEND_PROXY_URL,
    providers,
  };
}

export function loadProviderSettings(): ProviderSettingsState {
  const defaults = getDefaultProviderSettings();
  try {
    const raw =
      window.localStorage.getItem(PROVIDERS_STORAGE_KEY) ??
      window.localStorage.getItem("pakchat_pk_providers_v3") ??
      window.localStorage.getItem("pakchat_pk_providers_v2") ??
      window.localStorage.getItem("pakchat_pk_providers_v1");
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<ProviderSettingsState>;
    const activeProvider: ProviderId =
      parsed.activeProvider && PROVIDER_ORDER.includes(parsed.activeProvider)
        ? parsed.activeProvider
        : "gemini";

    const hasV4 = Boolean(window.localStorage.getItem(PROVIDERS_STORAGE_KEY));
    const routingMode: RoutingMode =
      hasV4 &&
      (parsed.routingMode === "auto" ||
        (parsed.routingMode && PROVIDER_ORDER.includes(parsed.routingMode)))
        ? parsed.routingMode
        : "auto";

    const backendProxyUrl = PROXY_URL;

    const merged = { ...defaults.providers };
    if (parsed.providers && typeof parsed.providers === "object") {
      for (const id of PROVIDER_ORDER) {
        const entry = parsed.providers[id];
        if (entry && typeof entry === "object") {
          merged[id] = {
            apiKey: "",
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

    return { activeProvider, routingMode, backendProxyUrl, providers: merged };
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

export function hasBackendProxy(backendProxyUrl?: string): boolean {
  return Boolean((backendProxyUrl ?? "").trim());
}

export function isProviderReady(
  _id: ProviderId,
  _cred: ProviderCredential,
  _backendProxyUrl?: string
): boolean {
  // All 9 AI providers route through the Cloudflare Worker backend endpoint
  // with secrets stored server-side — no browser localStorage API keys required.
  return true;
}
