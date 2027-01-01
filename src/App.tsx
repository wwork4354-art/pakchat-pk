import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
} from "react";
import {
  Moon,
  PanelLeft,
  Settings,
  SquarePen,
  Sun,
  UploadCloud,
} from "lucide-react";
import { BrandMark } from "./components/BrandMark";
import { ChatComposer } from "./components/ChatComposer";
import { EmergencyHelplinesModal } from "./components/EmergencyHelplinesModal";
import { MessageBubble } from "./components/MessageBubble";
import { ProviderSwitcher } from "./components/ProviderSwitcher";
import { PWAInstallButton } from "./components/PWAInstallButton";
import { ScamCheckerModal } from "./components/ScamCheckerModal";
import { SettingsModal } from "./components/SettingsModal";
import { Sidebar } from "./components/Sidebar";
import { WelcomeScreen } from "./components/WelcomeScreen";
import { streamChatCompletion, type OutgoingMessage } from "./services/chatApi";
import {
  isProviderReady,
  loadProviderSettings,
  PROVIDER_DEFINITIONS,
  saveProviderSettings,
  type ProviderId,
  type ProviderSettingsState,
} from "./types/providers";
import type {
  Attachment,
  ChatMessage,
  Conversation,
  SourceCitation,
  StoredAttachmentMeta,
  VoiceLang,
} from "./types/chat";
import {
  containsUrduScript,
  createChatTitle,
  stripMarkdownForSpeech,
} from "./utils/language";
import {
  loadConversations,
  loadSearchEnabled,
  loadTheme,
  loadVoiceLang,
  saveConversations,
  saveSearchEnabled,
  saveTheme,
  saveVoiceLang,
} from "./utils/storage";

const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
]);
const ALLOWED_VIDEO_TYPES = new Set([
  "video/mp4",
  "video/webm",
  "video/quicktime",
]);
const MAX_FILE_BYTES = 18 * 1024 * 1024;
const MAX_ATTACHMENTS_PER_MSG = 4;

function makeId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Could not read file."));
    reader.readAsDataURL(file);
  });
}

function extractRawBase64(dataUrl: string): string {
  const idx = dataUrl.indexOf(",");
  return idx === -1 ? dataUrl : dataUrl.slice(idx + 1);
}

/**
 * Generates a small JPEG preview data URL for localStorage history without
 * altering the full-resolution image sent to the Gemini API.
 */
function createCompactImagePreview(dataUrl: string, mimeType: string): Promise<string | undefined> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const maxSide = 480;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(dataUrl.length <= 140_000 ? dataUrl : undefined);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const compressed = canvas.toDataURL(
          mimeType === "image/png" ? "image/jpeg" : "image/jpeg",
          0.72
        );
        resolve(compressed.length <= 140_000 ? compressed : undefined);
      } catch {
        resolve(undefined);
      }
    };
    img.onerror = () => resolve(undefined);
    img.src = dataUrl;
  });
}

export default function App() {
  const [theme, setTheme] = useState<"light" | "dark">(() => loadTheme());
  const [conversations, setConversations] = useState<Conversation[]>(() => loadConversations());
  const [activeId, setActiveId] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1024 : true
  );
  const [enableSearch, setEnableSearch] = useState<boolean>(() => loadSearchEnabled());
  const [voiceLang, setVoiceLang] = useState<VoiceLang>(() => loadVoiceLang());
  const [providerSettings, setProviderSettings] = useState<ProviderSettingsState>(() =>
    loadProviderSettings()
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [scamCheckerOpen, setScamCheckerOpen] = useState(false);
  const [helplinesOpen, setHelplinesOpen] = useState(false);
  const [settingsInitialProvider, setSettingsInitialProvider] = useState<ProviderId | undefined>(
    undefined
  );

  const [input, setInput] = useState("");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const dragDepthRef = useRef(0);
  const activeIdRef = useRef<string | null>(null);
  const conversationsRef = useRef<Conversation[]>(conversations);
  const providerSettingsRef = useRef<ProviderSettingsState>(providerSettings);

  useEffect(() => {
    activeIdRef.current = activeId;
  }, [activeId]);

  useEffect(() => {
    conversationsRef.current = conversations;
  }, [conversations]);

  useEffect(() => {
    providerSettingsRef.current = providerSettings;
  }, [providerSettings]);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    saveTheme(theme);
  }, [theme]);

  // Persist conversations to localStorage
  useEffect(() => {
    saveConversations(conversations);
  }, [conversations]);

  useEffect(() => {
    saveSearchEnabled(enableSearch);
  }, [enableSearch]);

  useEffect(() => {
    saveVoiceLang(voiceLang);
  }, [voiceLang]);

  useEffect(() => {
    saveProviderSettings(providerSettings);
  }, [providerSettings]);

  const openSettings = useCallback((focusProvider?: ProviderId) => {
    setSettingsInitialProvider(focusProvider ?? providerSettingsRef.current.activeProvider);
    setSettingsOpen(true);
  }, []);

  const handleOpenSettingsForActive = useCallback(() => {
    setSettingsInitialProvider(providerSettingsRef.current.activeProvider);
    setSettingsOpen(true);
  }, []);

  const handleSelectProvider = useCallback((id: ProviderId) => {
    setProviderSettings((prev) => ({
      ...prev,
      activeProvider: id,
    }));
  }, []);

  const handleCloseMobileSidebar = useCallback(() => {
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setSidebarOpen(false);
    }
  }, []);

  const handleToggleSidebar = useCallback(() => {
    setSidebarOpen((o) => !o);
  }, []);

  const handleTriggerUpload = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleOpenScamChecker = useCallback(() => {
    setScamCheckerOpen(true);
  }, []);

  // Stop speech synthesis on unmount
  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      abortRef.current?.abort();
    };
  }, []);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeId) ?? null,
    [conversations, activeId]
  );

  const messages = activeConversation?.messages ?? [];

  // Smooth auto-scroll on new messages / streaming chunks
  const scrollToBottom = useCallback((instant = false) => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTo({
      top: el.scrollHeight,
      behavior: instant ? "auto" : "smooth",
    });
  }, []);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (isStreaming || distanceFromBottom < 220) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, isStreaming]);

  const stopSpeaking = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingMessageId(null);
  }, []);

  const handleToggleSpeak = useCallback(
    (msg: ChatMessage) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        return;
      }

      if (speakingMessageId === msg.id) {
        stopSpeaking();
        return;
      }

      window.speechSynthesis.cancel();

      const spokenText = stripMarkdownForSpeech(msg.text);
      if (!spokenText) return;

      const utterance = new SpeechSynthesisUtterance(spokenText);
      const isUrdu = containsUrduScript(spokenText);
      const voices = window.speechSynthesis.getVoices();

      if (isUrdu) {
        const urduVoice =
          voices.find((v) => v.lang.toLowerCase().startsWith("ur")) ??
          voices.find((v) => v.lang.toLowerCase().startsWith("hi")) ??
          voices.find((v) => v.lang.toLowerCase().startsWith("ar"));
        if (urduVoice) utterance.voice = urduVoice;
        utterance.lang = urduVoice?.lang || "ur-PK";
      } else {
        const englishVoice =
          voices.find((v) => v.lang.toLowerCase() === "en-pk") ??
          voices.find((v) => v.lang.toLowerCase() === "en-gb") ??
          voices.find((v) => v.lang.toLowerCase() === "en-us") ??
          voices.find((v) => v.lang.toLowerCase().startsWith("en"));
        if (englishVoice) utterance.voice = englishVoice;
        utterance.lang = englishVoice?.lang || "en-PK";
      }

      utterance.rate = isUrdu ? 0.94 : 1.0;
      utterance.onend = () => setSpeakingMessageId(null);
      utterance.onerror = () => setSpeakingMessageId(null);

      setSpeakingMessageId(msg.id);
      window.speechSynthesis.speak(utterance);
    },
    [speakingMessageId, stopSpeaking]
  );

  const handleCopyText = useCallback(async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Fallback for restricted clipboard contexts
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy");
      } finally {
        document.body.removeChild(ta);
      }
    }
  }, []);

  const handleAddFiles = useCallback(
    async (fileList: FileList | File[]) => {
      setUploadError(null);
      const files = Array.from(fileList);
      if (files.length === 0) return;

      const remainingSlots = MAX_ATTACHMENTS_PER_MSG - attachments.length;
      if (remainingSlots <= 0) {
        setUploadError(`You can attach up to ${MAX_ATTACHMENTS_PER_MSG} files per message.`);
        return;
      }

      const toProcess = files.slice(0, remainingSlots);
      const newAttachments: Attachment[] = [];

      for (const file of toProcess) {
        const mime = file.type.toLowerCase();
        const isImage = ALLOWED_IMAGE_TYPES.has(mime);
        const isVideo = ALLOWED_VIDEO_TYPES.has(mime);

        if (!isImage && !isVideo) {
          setUploadError(
            `"${file.name}" is not supported. Please attach JPG, PNG, WebP, GIF, MP4, or WebM.`
          );
          continue;
        }

        if (file.size > MAX_FILE_BYTES) {
          setUploadError(`"${file.name}" exceeds the 18 MB limit. Please upload a shorter clip or smaller image.`);
          continue;
        }

        try {
          const dataUrl = await fileToDataUrl(file);
          newAttachments.push({
            id: makeId(),
            kind: isVideo ? "video" : "image",
            name: file.name,
            mimeType: mime === "image/jpg" ? "image/jpeg" : mime,
            size: file.size,
            dataUrl,
            base64: extractRawBase64(dataUrl),
          });
        } catch {
          setUploadError(`Could not read "${file.name}". Please try another file.`);
        }
      }

      if (newAttachments.length > 0) {
        setAttachments((prev) => [...prev, ...newAttachments]);
      }
    },
    [attachments.length]
  );

  const handleRemoveAttachment = useCallback((id: string) => {
    setAttachments((prev) => prev.filter((a) => a.id !== id));
    setUploadError(null);
  }, []);

  const handleNewChat = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    stopSpeaking();
    setIsStreaming(false);
    setActiveId(null);
    setInput("");
    setAttachments([]);
    setUploadError(null);
  }, [stopSpeaking]);

  const handleSelectChat = useCallback(
    (id: string) => {
      abortRef.current?.abort();
      abortRef.current = null;
      stopSpeaking();
      setIsStreaming(false);
      setActiveId(id);
      setUploadError(null);
      setTimeout(() => scrollToBottom(true), 20);
    },
    [stopSpeaking, scrollToBottom]
  );

  const handleDeleteChat = useCallback(
    (id: string) => {
      if (id === activeIdRef.current) {
        abortRef.current?.abort();
        abortRef.current = null;
        stopSpeaking();
        setIsStreaming(false);
        setActiveId(null);
      }
      setConversations((prev) => prev.filter((c) => c.id !== id));
    },
    [stopSpeaking]
  );

  const handleClearAllChats = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    stopSpeaking();
    setIsStreaming(false);
    setActiveId(null);
    setConversations([]);
  }, [stopSpeaking]);

  const handleStopStreaming = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
  }, []);

  const dispatchTurn = useCallback(
    async (
      convId: string,
      outgoingMessages: OutgoingMessage[],
      assistantMsgId: string,
      mode: "chat" | "scam_check" = "chat"
    ) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setIsStreaming(true);

      let accumulated = "";
      let errored = false;

      const updateAssistant = (updater: (msg: ChatMessage) => ChatMessage) => {
        setConversations((prev) =>
          prev.map((c) =>
            c.id === convId
              ? {
                  ...c,
                  updatedAt: Date.now(),
                  messages: c.messages.map((m) => (m.id === assistantMsgId ? updater(m) : m)),
                }
              : c
          )
        );
      };

      const activeProviderId = providerSettings.activeProvider;
      const activeCred = providerSettings.providers[activeProviderId];
      const activeDef = PROVIDER_DEFINITIONS[activeProviderId];

      // Immediately surface missing-key/config alert without hanging on thinking
      if (!isProviderReady(activeProviderId, activeCred)) {
        const missingMsg =
          activeProviderId === "anges"
            ? `${activeDef.name} requires an API Key, Base URL, and Model Name. Click Open Settings to finish configuring it.`
            : activeProviderId === "surface"
              ? `${activeDef.name} requires a Hugging Face API token (hf_...). Click Open Settings to add your token, or switch to Google Gemini.`
              : `${activeDef.name} API key is not set yet. Click Open Settings to add your key, or switch to Google Gemini.`;
        updateAssistant((m) => ({
          ...m,
          text: missingMsg,
          error: true,
          needsSettings: true,
          providerLabel: activeDef.shortLabel,
        }));
        setIsStreaming(false);
        abortRef.current = null;
        return;
      }

      try {
        await streamChatCompletion(
          {
            messages: outgoingMessages,
            enableSearch,
            enableUrlContext: true,
            mode,
            providerConfig: {
              provider: activeProviderId,
              apiKey: activeCred.apiKey,
              baseUrl: activeCred.baseUrl,
              model: activeCred.model,
            },
          },
          {
            onDelta: (chunk) => {
              accumulated += chunk;
              updateAssistant((m) => ({
                ...m,
                text: accumulated,
                error: false,
                needsSettings: false,
                providerLabel: activeDef.shortLabel,
              }));
            },
            onSources: (sources: SourceCitation[]) => {
              updateAssistant((m) => ({ ...m, sources }));
            },
            onError: (message, opts) => {
              errored = true;
              updateAssistant((m) => ({
                ...m,
                text: accumulated ? `${accumulated}\n\n*Error: ${message}*` : message,
                error: !accumulated,
                needsSettings: Boolean(opts?.needsSettings),
                providerLabel: activeDef.shortLabel,
              }));
            },
            onDone: () => {
              if (!accumulated && !errored) {
                updateAssistant((m) => ({
                  ...m,
                  text: `No response received from ${activeDef.name}. Please click Retry or check your Settings.`,
                  error: true,
                  needsSettings: true,
                  providerLabel: activeDef.shortLabel,
                }));
              }
              setIsStreaming(false);
              abortRef.current = null;
            },
          },
          controller.signal
        );
      } catch (err: unknown) {
        if ((err as { name?: string })?.name === "AbortError") {
          setIsStreaming(false);
          return;
        }
        errored = true;
        const msg =
          err instanceof Error && err.message
            ? err.message
            : "Connection interrupted. Please try again.";
        updateAssistant((m) => ({
          ...m,
          text: accumulated ? `${accumulated}\n\n*${msg}*` : msg,
          error: !accumulated,
          providerLabel: activeDef.shortLabel,
        }));
      } finally {
        setIsStreaming(false);
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
      }
    },
    [enableSearch, providerSettings]
  );

  const sendMessage = useCallback(
    async (overridePrompt?: string, mode: "chat" | "scam_check" = "chat") => {
      if (isStreaming) return;
      const textToSend = (overridePrompt ?? input).trim();
      const currentAttachments = overridePrompt !== undefined ? [] : attachments;

      if (!textToSend && currentAttachments.length === 0) return;

      stopSpeaking();
      setUploadError(null);

      // Prepare display metadata (preserve lightweight preview for images and live dataUrl for current session videos)
      const storedMeta: StoredAttachmentMeta[] = await Promise.all(
        currentAttachments.map(async (att) => ({
          id: att.id,
          kind: att.kind,
          name: att.name,
          mimeType: att.mimeType,
          size: att.size,
          previewUrl:
            att.kind === "image"
              ? (await createCompactImagePreview(att.dataUrl, att.mimeType)) ?? att.dataUrl
              : att.dataUrl,
        }))
      );

      const userMsg: ChatMessage = {
        id: makeId(),
        role: "user",
        text: textToSend,
        createdAt: Date.now(),
        attachments: storedMeta.length > 0 ? storedMeta : undefined,
      };

      const assistantMsg: ChatMessage = {
        id: makeId(),
        role: "assistant",
        text: "",
        createdAt: Date.now(),
        providerLabel: PROVIDER_DEFINITIONS[providerSettings.activeProvider].shortLabel,
      };

      let targetConvId = activeIdRef.current;
      let priorMessages: ChatMessage[] = [];

      if (targetConvId) {
        const existing = conversationsRef.current.find((c) => c.id === targetConvId);
        if (existing) {
          priorMessages = existing.messages;
          setConversations((prev) =>
            prev.map((c) =>
              c.id === targetConvId
                ? {
                    ...c,
                    updatedAt: Date.now(),
                    messages: [...c.messages, userMsg, assistantMsg],
                  }
                : c
            )
          );
        } else {
          targetConvId = null;
        }
      }

      if (!targetConvId) {
        targetConvId = makeId();
        const newConv: Conversation = {
          id: targetConvId,
          title: createChatTitle(
            textToSend,
            currentAttachments.some((a) => a.kind === "image"),
            currentAttachments.some((a) => a.kind === "video")
          ),
          createdAt: Date.now(),
          updatedAt: Date.now(),
          messages: [userMsg, assistantMsg],
        };
        setConversations((prev) => [newConv, ...prev]);
        setActiveId(targetConvId);
      }

      if (overridePrompt === undefined) {
        setInput("");
        setAttachments([]);
      }

      const outgoingHistory: OutgoingMessage[] = [
        ...priorMessages
          .filter((m) => !m.error && (m.text.trim() || (m.attachments?.length ?? 0) > 0))
          .map((m) => ({
            role: m.role,
            text: m.text,
            attachments: m.attachments?.map((a) => ({
              kind: a.kind,
              mimeType: a.mimeType,
              data: "",
              name: a.name,
            })),
          })),
        {
          role: "user",
          text: textToSend,
          attachments: currentAttachments.map((a) => ({
            kind: a.kind,
            mimeType: a.mimeType,
            data: a.base64,
            name: a.name,
          })),
        },
      ];

      setTimeout(() => scrollToBottom(false), 30);
      await dispatchTurn(targetConvId, outgoingHistory, assistantMsg.id, mode);
    },
    [input, attachments, isStreaming, stopSpeaking, dispatchTurn, scrollToBottom, providerSettings.activeProvider]
  );

  const handleSelectPrompt = useCallback(
    (prompt: string) => {
      void sendMessage(prompt);
    },
    [sendMessage]
  );

  const handleRegenerate = useCallback(async () => {
    const convId = activeIdRef.current;
    const conv = conversationsRef.current.find((c) => c.id === convId);
    if (isStreaming || !conv) return;
    const msgs = conv.messages;
    if (msgs.length < 2) return;
    const last = msgs[msgs.length - 1];
    if (last.role !== "assistant") return;

    const historyUpToLastUser = msgs.slice(0, -1);
    const lastUser = historyUpToLastUser[historyUpToLastUser.length - 1];
    if (!lastUser || lastUser.role !== "user") return;

    // Reset the last assistant message and re-stream
    const newAssistantId = makeId();

    setConversations((prev) =>
      prev.map((c) =>
        c.id === conv.id
          ? {
              ...c,
              updatedAt: Date.now(),
              messages: [
                ...historyUpToLastUser,
                { id: newAssistantId, role: "assistant", text: "", createdAt: Date.now() },
              ],
            }
          : c
      )
    );

    const outgoing: OutgoingMessage[] = historyUpToLastUser.map((m, idx) => {
      const isLastUser = idx === historyUpToLastUser.length - 1;
      return {
        role: m.role,
        text: m.text,
        attachments: m.attachments?.map((a) => ({
          kind: a.kind,
          mimeType: a.mimeType,
          data: isLastUser && a.previewUrl ? extractRawBase64(a.previewUrl) : "",
          name: a.name,
        })),
      };
    });

    const retryMode: "chat" | "scam_check" = lastUser.text.startsWith("🛡️ **Scam / Fake SMS Check:**")
      ? "scam_check"
      : "chat";
    await dispatchTurn(conv.id, outgoing, newAssistantId, retryMode);
  }, [isStreaming, dispatchTurn]);

  // Global drag-and-drop handlers
  const handleDragEnter = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!e.dataTransfer?.types?.includes("Files")) return;
    dragDepthRef.current += 1;
    setIsDragging(true);
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDragging(false);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    dragDepthRef.current = 0;
    setIsDragging(false);
    if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
      void handleAddFiles(e.dataTransfer.files);
    }
  };

  return (
    <div
      className="relative flex h-dvh w-full overflow-hidden bg-slate-50/50 text-slate-900 dark:bg-[#0B120E] dark:text-slate-100"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Drag & drop overlay */}
      {isDragging && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-[#01411C]/15 backdrop-blur-[2px] dark:bg-emerald-950/50">
          <div className="flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-[#01411C] bg-white px-8 py-7 text-center shadow-xl dark:border-emerald-400 dark:bg-[#111C16]">
            <UploadCloud className="h-9 w-9 text-[#01411C] dark:text-emerald-400" />
            <div className="text-base font-semibold text-slate-900 dark:text-white">
              Drop image or video to attach
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              JPG, PNG, WebP, GIF, MP4, or WebM up to 18 MB
            </div>
          </div>
        </div>
      )}

      {/* Collapsible Sidebar */}
      <Sidebar
        conversations={conversations}
        activeId={activeId}
        isOpen={sidebarOpen}
        onCloseMobile={handleCloseMobileSidebar}
        onToggleCollapse={handleToggleSidebar}
        onSelect={handleSelectChat}
        onNewChat={handleNewChat}
        onDelete={handleDeleteChat}
        onClearAll={handleClearAllChats}
      />

      {/* Main Chat Viewport */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Header Bar */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-slate-200 bg-white px-3.5 dark:border-white/10 dark:bg-[#0D1712] sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setSidebarOpen((o) => !o)}
              title={sidebarOpen ? "Toggle sidebar" : "Open chat history"}
              aria-label={sidebarOpen ? "Toggle sidebar" : "Open chat history"}
              className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#01411C] dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white ${
                sidebarOpen ? "lg:hidden" : "inline-flex"
              }`}
            >
              <PanelLeft className="h-[19px] w-[19px]" />
            </button>

            <div className={`flex min-w-0 items-center gap-2.5 ${sidebarOpen ? "lg:hidden" : "flex"}`}>
              <BrandMark size="sm" />
            </div>

            <div className="flex min-w-0 items-center gap-2.5">
              <span className="whitespace-nowrap text-[16px] font-bold tracking-tight text-[#01411C] dark:text-emerald-300">
                PakChat_PK
              </span>
              <ProviderSwitcher
                settings={providerSettings}
                onSelectProvider={handleSelectProvider}
                onOpenSettings={openSettings}
              />
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setHelplinesOpen(true)}
              title="Pakistan Emergency & Cyber Crime Helplines"
              aria-label="Open Emergency Helplines"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-red-200 bg-red-50/70 px-2.5 text-xs font-semibold text-red-700 transition-colors hover:border-red-300 hover:bg-red-100/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300 dark:hover:border-red-400/50 dark:hover:bg-red-500/20 sm:px-3"
            >
              <span aria-hidden="true" className="text-sm leading-none">🆘</span>
              <span className="hidden whitespace-nowrap xl:inline">Emergency Helplines</span>
              <span className="hidden whitespace-nowrap md:inline xl:hidden">Helplines</span>
            </button>

            <button
              type="button"
              onClick={handleNewChat}
              title="Start a new chat"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:border-[#01411C]/40 hover:bg-emerald-50/50 hover:text-[#01411C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#01411C] dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:border-emerald-500/40 dark:hover:bg-emerald-500/10 dark:hover:text-emerald-300 sm:px-3"
            >
              <SquarePen className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden whitespace-nowrap sm:inline">New Chat</span>
            </button>

            <PWAInstallButton />

            <button
              type="button"
              onClick={() => openSettings(providerSettings.activeProvider)}
              title="Provider API Keys & Settings"
              aria-label="Open Settings"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:border-[#01411C]/40 hover:bg-emerald-50/50 hover:text-[#01411C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#01411C] dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:border-emerald-500/40 dark:hover:bg-emerald-500/10 dark:hover:text-emerald-300 sm:px-3"
            >
              <Settings className="h-4 w-4 shrink-0" />
              <span className="hidden whitespace-nowrap md:inline">Settings</span>
            </button>

            <button
              type="button"
              onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
              title={theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
              aria-label={theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition-colors hover:border-[#01411C]/40 hover:bg-slate-50 hover:text-[#01411C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#01411C] dark:border-white/10 dark:bg-white/5 dark:text-amber-300 dark:hover:border-emerald-500/40 dark:hover:bg-white/10"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
          </div>
        </header>

        {/* Scrollable Chat Thread or Welcome Screen */}
        <main
          ref={scrollContainerRef}
          className="flex flex-1 flex-col overflow-y-auto scroll-smooth"
        >
          {messages.length === 0 ? (
            <WelcomeScreen
              onSelectPrompt={handleSelectPrompt}
              onTriggerUpload={handleTriggerUpload}
              onOpenScamChecker={handleOpenScamChecker}
            />
          ) : (
            <div
              key={activeId ?? "active-thread"}
              className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-5 px-3.5 py-6 sm:px-6 sm:py-8"
            >
              {messages.map((msg, idx) => {
                const isLast = idx === messages.length - 1;
                return (
                  <MessageBubble
                    key={msg.id}
                    message={msg}
                    isDark={theme === "dark"}
                    isStreaming={isStreaming && isLast && msg.role === "assistant"}
                    isSpeaking={speakingMessageId === msg.id}
                    canRegenerate={isLast && msg.role === "assistant" && !isStreaming}
                    onCopy={handleCopyText}
                    onToggleSpeak={handleToggleSpeak}
                    onRegenerate={handleRegenerate}
                    onOpenSettings={handleOpenSettingsForActive}
                  />
                );
              })}
            </div>
          )}
        </main>

        {/* Multimodal Composer Bar */}
        <ChatComposer
          value={input}
          onChange={setInput}
          attachments={attachments}
          onAddFiles={(files) => void handleAddFiles(files)}
          onRemoveAttachment={handleRemoveAttachment}
          onSend={() => void sendMessage()}
          onStop={handleStopStreaming}
          isStreaming={isStreaming}
          enableSearch={enableSearch}
          onToggleSearch={() => setEnableSearch((s) => !s)}
          voiceLang={voiceLang}
          onChangeVoiceLang={setVoiceLang}
          fileInputRef={fileInputRef}
          uploadError={uploadError}
          onClearUploadError={() => setUploadError(null)}
        />
      </div>

      {/* 9-Provider API Key & Model Settings Modal */}
      <SettingsModal
        isOpen={settingsOpen}
        initialProvider={settingsInitialProvider}
        settings={providerSettings}
        onClose={() => setSettingsOpen(false)}
        onSave={(next) => setProviderSettings(next)}
      />

      {/* Anti-Scam & Phishing SMS/Link Checker Modal */}
      <ScamCheckerModal
        isOpen={scamCheckerOpen}
        onClose={() => setScamCheckerOpen(false)}
        onAnalyze={(pastedText) => {
          const prompt = `🛡️ **Scam / Fake SMS Check:**\n\n"${pastedText}"\n\nBarah-e-karam is message, sender ID/number ya link ko Pakistani scam patterns ke mutabiq check karein aur Roman Urdu mein Result, Red Flags aur Safety Action batayein.`;
          void sendMessage(prompt, "scam_check");
        }}
      />

      {/* Pakistan Emergency & Cyber Crime Helplines Modal */}
      <EmergencyHelplinesModal
        isOpen={helplinesOpen}
        onClose={() => setHelplinesOpen(false)}
      />
    </div>
  );
}
