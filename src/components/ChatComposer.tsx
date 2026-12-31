import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type KeyboardEvent,
  type RefObject,
} from "react";
import {
  AlertCircle,
  Film,
  Globe,
  Mic,
  MicOff,
  Paperclip,
  Send,
  Square,
  X,
} from "lucide-react";
import type { Attachment, VoiceLang } from "../types/chat";
import { formatFileSize } from "../utils/language";

interface ChatComposerProps {
  value: string;
  onChange: (value: string) => void;
  attachments: Attachment[];
  onAddFiles: (files: FileList | File[]) => void;
  onRemoveAttachment: (id: string) => void;
  onSend: () => void;
  onStop: () => void;
  isStreaming: boolean;
  enableSearch: boolean;
  onToggleSearch: () => void;
  voiceLang: VoiceLang;
  onChangeVoiceLang: (lang: VoiceLang) => void;
  fileInputRef: RefObject<HTMLInputElement | null>;
  uploadError: string | null;
  onClearUploadError: () => void;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function getSpeechRecognition(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const VOICE_LANG_OPTIONS: Array<{ code: VoiceLang; label: string }> = [
  { code: "en-PK", label: "EN" },
  { code: "ur-PK", label: "اردو" },
  { code: "hi-IN", label: "Roman" },
];

export function ChatComposer({
  value,
  onChange,
  attachments,
  onAddFiles,
  onRemoveAttachment,
  onSend,
  onStop,
  isStreaming,
  enableSearch,
  onToggleSearch,
  voiceLang,
  onChangeVoiceLang,
  fileInputRef,
  uploadError,
  onClearUploadError,
}: ChatComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const baseTextRef = useRef<string>("");

  const [isListening, setIsListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [showVoiceLangMenu, setShowVoiceLangMenu] = useState(false);

  const canSend = (value.trim().length > 0 || attachments.length > 0) && !isStreaming;

  // Auto-expand textarea height up to 180px
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [value]);

  // Clean up speech recognition on unmount
  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

  const stopListening = () => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    setIsListening(false);
  };

  const toggleListening = () => {
    setVoiceError(null);

    if (isListening) {
      stopListening();
      return;
    }

    const SpeechRec = getSpeechRecognition();
    if (!SpeechRec) {
      setVoiceError("Voice input is not supported in this browser. Try Chrome or Edge.");
      return;
    }

    try {
      const recognition = new SpeechRec();
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.lang = voiceLang;

      baseTextRef.current = value.trim() ? `${value.trim()} ` : "";

      recognition.onresult = (event) => {
        let transcript = "";
        for (let i = 0; i < event.results.length; i++) {
          transcript += event.results[i][0]?.transcript ?? "";
        }
        onChange(`${baseTextRef.current}${transcript}`);
      };

      recognition.onerror = (event) => {
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          setVoiceError("Microphone permission was denied. Please allow mic access.");
        } else if (event.error !== "aborted" && event.error !== "no-speech") {
          setVoiceError("Could not capture voice. Please try speaking again.");
        }
        setIsListening(false);
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
      setIsListening(true);
      recognition.start();
    } catch {
      setIsListening(false);
      setVoiceError("Unable to start microphone right now.");
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (canSend) {
        if (isListening) stopListening();
        onSend();
      }
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onAddFiles(e.target.files);
    }
    e.target.value = "";
  };

  const handlePaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const files: File[] = [];
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.kind === "file" && (item.type.startsWith("image/") || item.type.startsWith("video/"))) {
        const f = item.getAsFile();
        if (f) files.push(f);
      }
    }
    if (files.length > 0) {
      onAddFiles(files);
    }
  };

  const handleSendClick = () => {
    if (isListening) stopListening();
    onSend();
  };

  const activeError = uploadError || voiceError;
  const hasSensitiveData =
    /\b\d{5}-\d{7}-\d\b/.test(value) ||
    /\b(?:\d[ -]*?){16}\b/.test(value);

  return (
    <div className="border-t border-slate-200/80 bg-white/95 px-3 pb-3 pt-2.5 backdrop-blur-sm dark:border-white/10 dark:bg-[#0B120E]/95 sm:px-5 sm:pb-4 sm:pt-3">
      <div className="mx-auto w-full max-w-3xl">
        {/* Privacy Warning Banner for CNIC / Card numbers */}
        {hasSensitiveData && (
          <div
            role="status"
            className="mb-2 flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-200"
          >
            <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>
              Privacy warning: Please do not share CNIC numbers, passwords, PINs, OTPs, or card details in chat.
            </span>
          </div>
        )}

        {/* Validation / Voice Error Banner */}
        {activeError && (
          <div
            role="alert"
            className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
          >
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{activeError}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setVoiceError(null);
                onClearUploadError();
              }}
              aria-label="Dismiss error"
              className="shrink-0 rounded p-0.5 hover:bg-red-100 dark:hover:bg-red-900/50"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Composer Container */}
        <div className="rounded-2xl border border-slate-200 bg-white shadow-[0_2px_10px_rgba(15,23,42,0.05)] transition-colors focus-within:border-[#01411C]/60 focus-within:ring-2 focus-within:ring-[#01411C]/12 dark:border-white/15 dark:bg-[#111C16] dark:focus-within:border-emerald-500/60 dark:focus-within:ring-emerald-500/15">
          {/* Attachment Previews */}
          {attachments.length > 0 && (
            <div className="flex flex-wrap gap-2.5 border-b border-slate-100 px-3.5 pb-2.5 pt-3 dark:border-white/10">
              {attachments.map((att) => (
                <div
                  key={att.id}
                  className="group relative overflow-hidden rounded-xl border border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-white/5"
                >
                  {att.kind === "image" ? (
                    <img
                      src={att.dataUrl}
                      alt={att.name}
                      className="h-16 w-16 object-cover sm:h-[72px] sm:w-[72px]"
                    />
                  ) : (
                    <div className="flex h-16 max-w-[190px] items-center gap-2 px-3 sm:h-[72px]">
                      <Film className="h-5 w-5 shrink-0 text-[#01411C] dark:text-emerald-400" />
                      <div className="min-w-0">
                        <div className="truncate text-xs font-medium text-slate-800 dark:text-slate-100">
                          {att.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {formatFileSize(att.size)}
                        </div>
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => onRemoveAttachment(att.id)}
                    aria-label={`Remove ${att.name}`}
                    className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-slate-900/75 text-white transition-colors hover:bg-red-600"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Listening Indicator */}
          {isListening && (
            <div className="flex items-center justify-between border-b border-emerald-100 bg-emerald-50/70 px-3.5 py-1.5 text-xs text-[#01411C] dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300">
              <span className="font-medium">
                Listening ({VOICE_LANG_OPTIONS.find((o) => o.code === voiceLang)?.label}) — speak now...
              </span>
              <button
                type="button"
                onClick={stopListening}
                className="font-semibold underline underline-offset-2"
              >
                Done
              </button>
            </div>
          )}

          {/* Textarea */}
          <div className="px-3.5 pb-1.5 pt-3">
            <textarea
              ref={textareaRef}
              value={value}
              onChange={(e) => onChange(e.target.value)}
              onKeyDown={handleKeyDown}
              onPaste={handlePaste}
              dir="auto"
              rows={1}
              placeholder="Ask in English, اردو, or Roman Urdu... paste a link or drop an image/video"
              className="max-h-[180px] min-h-[28px] w-full resize-none bg-transparent text-[15px] leading-relaxed text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>

          {/* Action Toolbar */}
          <div className="flex items-center justify-between gap-2 px-2.5 pb-2.5 pt-1">
            <div className="flex items-center gap-1">
              {/* Hidden file input */}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
                multiple
                onChange={handleFileChange}
                className="hidden"
              />

              {/* File upload button */}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title="Attach image or video"
                aria-label="Attach image or video"
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 hover:text-[#01411C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#01411C] dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-emerald-300"
              >
                <Paperclip className="h-[18px] w-[18px]" />
              </button>

              {/* Web Search grounding toggle */}
              <button
                type="button"
                onClick={onToggleSearch}
                title={
                  enableSearch
                    ? "Web Search & Link grounding is ON"
                    : "Web Search grounding is OFF"
                }
                aria-pressed={enableSearch}
                className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#01411C] ${
                  enableSearch
                    ? "bg-[#01411C]/10 text-[#01411C] hover:bg-[#01411C]/15 dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:bg-emerald-500/25"
                    : "text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
                }`}
              >
                <Globe className="h-4 w-4 shrink-0" />
                <span className="hidden whitespace-nowrap sm:inline">Search</span>
              </button>

              {/* Voice Input Language selector */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowVoiceLangMenu((s) => !s)}
                  title="Select voice recognition language"
                  aria-label="Select voice recognition language"
                  className="inline-flex h-9 items-center rounded-xl px-2 text-[11px] font-semibold text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
                >
                  <span className="whitespace-nowrap">
                    {VOICE_LANG_OPTIONS.find((o) => o.code === voiceLang)?.label}
                  </span>
                </button>
                {showVoiceLangMenu && (
                  <>
                    <div
                      className="fixed inset-0 z-10"
                      onClick={() => setShowVoiceLangMenu(false)}
                    />
                    <div className="absolute bottom-11 left-0 z-20 flex flex-col gap-0.5 rounded-xl border border-slate-200 bg-white p-1 shadow-lg dark:border-white/15 dark:bg-[#132019]">
                      {VOICE_LANG_OPTIONS.map((opt) => (
                        <button
                          key={opt.code}
                          type="button"
                          onClick={() => {
                            onChangeVoiceLang(opt.code);
                            setShowVoiceLangMenu(false);
                          }}
                          className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-left text-xs font-medium transition-colors ${
                            voiceLang === opt.code
                              ? "bg-[#01411C] text-white dark:bg-emerald-700"
                              : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/10"
                          }`}
                        >
                          {opt.label === "EN"
                            ? "English (PK)"
                            : opt.label === "اردو"
                              ? "اردو (Urdu)"
                              : "Roman / Hindi"}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>

              {/* Microphone button */}
              <button
                type="button"
                onClick={toggleListening}
                title={isListening ? "Stop voice input" : "Speak your question"}
                aria-label={isListening ? "Stop voice input" : "Start voice input"}
                aria-pressed={isListening}
                className={`inline-flex h-9 w-9 items-center justify-center rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#01411C] ${
                  isListening
                    ? "bg-red-600 text-white hover:bg-red-700"
                    : "text-slate-600 hover:bg-slate-100 hover:text-[#01411C] dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-emerald-300"
                }`}
              >
                {isListening ? (
                  <MicOff className="h-[18px] w-[18px]" />
                ) : (
                  <Mic className="h-[18px] w-[18px]" />
                )}
              </button>
            </div>

            {/* Send / Stop Button */}
            {isStreaming ? (
              <button
                type="button"
                onClick={onStop}
                title="Stop generating"
                aria-label="Stop generating"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-slate-700 dark:bg-slate-200 dark:text-slate-900 dark:hover:bg-white"
              >
                <Square className="h-3 w-3 fill-current" />
                <span className="whitespace-nowrap">Stop</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSendClick}
                disabled={!canSend}
                title="Send message"
                aria-label="Send message"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#01411C] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#015424] disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#01411C] focus-visible:ring-offset-2 dark:bg-emerald-700 dark:hover:bg-emerald-600 dark:focus-visible:ring-offset-[#111C16]"
              >
                <Send className="h-3.5 w-3.5" />
                <span className="whitespace-nowrap">Send</span>
              </button>
            )}
          </div>
        </div>

        <p className="mt-2 text-center text-[11px] text-slate-400 dark:text-slate-500">
          Enter to send · Shift + Enter for new line · Images &amp; short videos up to 18 MB
        </p>
      </div>
    </div>
  );
}
