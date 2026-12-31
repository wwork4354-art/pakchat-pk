import type { Conversation } from "../types/chat";

const CHATS_STORAGE_KEY = "pakchat_pk_conversations_v1";
const THEME_STORAGE_KEY = "pakchat_pk_theme_v1";
const SEARCH_STORAGE_KEY = "pakchat_pk_search_enabled_v2";
const VOICE_LANG_STORAGE_KEY = "pakchat_pk_voice_lang_v1";

const MAX_STORED_CONVERSATIONS = 40;
const MAX_PREVIEW_URL_CHARS = 140_000; // keep thumbnails lightweight inside localStorage

export function loadConversations(): Conversation[] {
  try {
    const raw = window.localStorage.getItem(CHATS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is Conversation =>
        Boolean(item) &&
        typeof item.id === "string" &&
        typeof item.title === "string" &&
        Array.isArray(item.messages)
    );
  } catch {
    return [];
  }
}

export function saveConversations(conversations: Conversation[]): void {
  const compact = conversations.slice(0, MAX_STORED_CONVERSATIONS).map((conv) => ({
    ...conv,
    messages: conv.messages.map((msg) => ({
      ...msg,
      attachments: msg.attachments?.map((att) => ({
        ...att,
        previewUrl:
          att.kind === "image" && att.previewUrl && att.previewUrl.length <= MAX_PREVIEW_URL_CHARS
            ? att.previewUrl
            : undefined,
      })),
    })),
  }));

  try {
    window.localStorage.setItem(CHATS_STORAGE_KEY, JSON.stringify(compact));
  } catch {
    // Fallback: strip all inline previews if storage quota is tight
    try {
      const textOnly = compact.map((conv) => ({
        ...conv,
        messages: conv.messages.map((msg) => ({
          ...msg,
          attachments: msg.attachments?.map(({ previewUrl: _omit, ...rest }) => rest),
        })),
      }));
      window.localStorage.setItem(CHATS_STORAGE_KEY, JSON.stringify(textOnly));
    } catch {
      // Ignore storage errors gracefully (e.g. private browsing)
    }
  }
}

export function loadTheme(): "light" | "dark" {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === "light" || saved === "dark") return saved;
    if (window.matchMedia?.("(prefers-color-scheme: dark)").matches) {
      return "dark";
    }
  } catch {
    // default light
  }
  return "light";
}

export function saveTheme(theme: "light" | "dark"): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // ignore
  }
}

export function loadSearchEnabled(): boolean {
  try {
    const saved = window.localStorage.getItem(SEARCH_STORAGE_KEY);
    if (saved === "true") return true;
  } catch {
    // ignore
  }
  return false;
}

export function saveSearchEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(SEARCH_STORAGE_KEY, String(enabled));
  } catch {
    // ignore
  }
}

export function loadVoiceLang(): "en-PK" | "ur-PK" | "hi-IN" {
  try {
    const saved = window.localStorage.getItem(VOICE_LANG_STORAGE_KEY);
    if (saved === "en-PK" || saved === "ur-PK" || saved === "hi-IN") return saved;
  } catch {
    // ignore
  }
  return "en-PK";
}

export function saveVoiceLang(lang: "en-PK" | "ur-PK" | "hi-IN"): void {
  try {
    window.localStorage.setItem(VOICE_LANG_STORAGE_KEY, lang);
  } catch {
    // ignore
  }
}
