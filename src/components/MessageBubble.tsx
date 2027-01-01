import { memo, useState, type ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { oneDark, oneLight } from "react-syntax-highlighter/dist/esm/styles/prism";
import {
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  Film,
  Globe,
  Image as ImageIcon,
  RotateCcw,
  Settings,
  Square,
  Volume2,
} from "lucide-react";
import type { ChatMessage } from "../types/chat";
import {
  extractDomainLabel,
  formatFileSize,
  isPredominantlyUrdu,
} from "../utils/language";
import { BrandMark } from "./BrandMark";
import { ShareMenu } from "./ShareMenu";

interface MessageBubbleProps {
  message: ChatMessage;
  isDark: boolean;
  isStreaming?: boolean;
  isSpeaking: boolean;
  canRegenerate?: boolean;
  onCopy: (text: string) => void;
  onToggleSpeak: (message: ChatMessage) => void;
  onRegenerate?: () => void;
  onOpenSettings?: () => void;
}

const CodeBlock = memo(function CodeBlock({
  language,
  code,
  isDark,
}: {
  language: string;
  code: string;
  isDark: boolean;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-slate-200 dark:border-white/10">
      <div className="flex items-center justify-between bg-slate-100 px-3 py-1.5 text-xs dark:bg-[#0A100D]">
        <span className="font-mono text-[11px] font-medium text-slate-600 dark:text-slate-400">
          {language || "code"}
        </span>
        <button
          type="button"
          onClick={handleCopyCode}
          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-slate-600 transition-colors hover:bg-slate-200/80 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-[#01411C] dark:text-emerald-400" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <div className="overflow-x-auto text-[13px]" dir="ltr">
        <SyntaxHighlighter
          language={language || "text"}
          style={isDark ? oneDark : oneLight}
          customStyle={{
            margin: 0,
            padding: "0.85rem 1rem",
            fontSize: "0.8125rem",
            lineHeight: "1.55",
            fontFamily: "var(--font-mono)",
            background: isDark ? "#0D1511" : "#F8FAFC",
          }}
        >
          {code}
        </SyntaxHighlighter>
      </div>
    </div>
  );
});

export const MessageBubble = memo(function MessageBubble({
  message,
  isDark,
  isStreaming = false,
  isSpeaking,
  canRegenerate = false,
  onCopy,
  onToggleSpeak,
  onRegenerate,
  onOpenSettings,
}: MessageBubbleProps) {
  const [copied, setCopied] = useState(false);

  const isUser = message.role === "user";
  const urduDominant = isPredominantlyUrdu(message.text);

  const handleCopy = () => {
    onCopy(message.text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  if (isUser) {
    return (
      <div className="animate-fade-up flex w-full justify-end">
        <div className="flex max-w-[88%] flex-col items-end gap-1.5 sm:max-w-[76%]">
          {/* Attached media thumbnails / video previews */}
          {message.attachments && message.attachments.length > 0 && (
            <div className="flex flex-wrap justify-end gap-2">
              {message.attachments.map((att) => (
                <div
                  key={att.id}
                  className="overflow-hidden rounded-xl border border-[#01411C]/20 bg-slate-100 dark:border-emerald-500/20 dark:bg-[#132019]"
                >
                  {att.kind === "image" && att.previewUrl ? (
                    <img
                      src={att.previewUrl}
                      alt={att.name}
                      className="max-h-56 max-w-[260px] object-cover"
                    />
                  ) : att.kind === "video" && att.previewUrl ? (
                    <video
                      src={att.previewUrl}
                      controls
                      className="max-h-56 max-w-[280px] rounded-xl"
                    />
                  ) : (
                    <div className="flex items-center gap-2 px-3 py-2 text-xs text-slate-700 dark:text-slate-200">
                      {att.kind === "video" ? (
                        <Film className="h-4 w-4 text-[#01411C] dark:text-emerald-400" />
                      ) : (
                        <ImageIcon className="h-4 w-4 text-[#01411C] dark:text-emerald-400" />
                      )}
                      <span className="max-w-[160px] truncate font-medium">{att.name}</span>
                      <span className="text-slate-400 tabular-nums">
                        {formatFileSize(att.size)}
                      </span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {message.text.trim() && (
            <div
              dir={urduDominant ? "rtl" : "auto"}
              className={`rounded-2xl rounded-tr-sm bg-[#01411C] px-4 py-3 text-[15px] text-white shadow-xs dark:bg-[#0B5A2D] ${
                urduDominant ? "urdu-text" : "whitespace-pre-wrap leading-relaxed"
              }`}
            >
              {message.text}
            </div>
          )}

          {message.text.trim() && (
            <div className="flex items-center gap-1 pr-1">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:text-slate-500 dark:hover:bg-white/10 dark:hover:text-slate-200"
                title="Copy message"
                aria-label="Copy message"
              >
                {copied ? <Check className="h-3 w-3 text-[#01411C] dark:text-emerald-400" /> : <Copy className="h-3 w-3" />}
                <span>{copied ? "Copied" : "Copy"}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Assistant Response Card
  const hasContent = message.text.trim().length > 0;

  return (
    <div className="animate-fade-up flex w-full items-start gap-3">
      <BrandMark size="sm" className="mt-0.5 hidden sm:flex" />

      <div className="min-w-0 flex-1 max-w-full sm:max-w-[calc(100%-2.75rem)]">
        <div
          className={`rounded-2xl rounded-tl-sm border px-4 py-3.5 sm:px-5 sm:py-4 ${
            message.error
              ? "border-red-200 bg-red-50/70 text-red-900 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-200"
              : "border-slate-200/90 bg-white text-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-white/10 dark:bg-[#111C16] dark:text-slate-100"
          }`}
        >
          {/* Thinking indicator before first text chunk arrives */}
          {!hasContent && isStreaming ? (
            <div className="flex items-center gap-2.5 text-sm text-slate-500 dark:text-slate-400">
              <span className="font-medium text-[#01411C] dark:text-emerald-400">
                PakChat_PK is thinking
              </span>
              <span className="inline-flex items-center gap-1" aria-hidden="true">
                <span className="typing-dot h-1.5 w-1.5 rounded-full bg-[#01411C] dark:bg-emerald-400" />
                <span className="typing-dot h-1.5 w-1.5 rounded-full bg-[#01411C] dark:bg-emerald-400" />
                <span className="typing-dot h-1.5 w-1.5 rounded-full bg-[#01411C] dark:bg-emerald-400" />
              </span>
            </div>
          ) : message.error ? (
            <div className="space-y-2.5">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
                <div className="min-w-0 flex-1 text-sm leading-relaxed">
                  {message.text}
                </div>
              </div>
              {onOpenSettings && (
                <div className="flex flex-wrap items-center gap-2 pl-6">
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-red-700 dark:bg-red-700 dark:hover:bg-red-600"
                  >
                    <Settings className="h-3.5 w-3.5" />
                    <span>Open Settings</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div
              dir={urduDominant ? "rtl" : "auto"}
              className={`pak-prose ${urduDominant ? "urdu-text" : ""}`}
            >
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                components={{
                  a({ href, children }) {
                    const safeHref =
                      href && /^https?:\/\//i.test(href) ? href : undefined;
                    if (!safeHref) return <span>{children}</span>;
                    return (
                      <a href={safeHref} target="_blank" rel="noopener noreferrer">
                        {children}
                      </a>
                    );
                  },
                  pre({ children }) {
                    return <>{children}</>;
                  },
                  table({ children }) {
                    return (
                      <div className="my-3 w-full overflow-x-auto" dir="auto">
                        <table>{children}</table>
                      </div>
                    );
                  },
                  code(props) {
                    const { className, children, node: _node } = props;
                    const match = /language-(\w+)/.exec(className || "");
                    const content = String(children ?? "").replace(/\n$/, "");
                    const isBlock = Boolean(match) || content.includes("\n");

                    if (isBlock) {
                      return (
                        <CodeBlock
                          language={match?.[1] ?? "text"}
                          code={content}
                          isDark={isDark}
                        />
                      );
                    }

                    return (
                      <code
                        className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[0.85em] text-[#01411C] dark:bg-white/10 dark:text-emerald-300"
                        dir="ltr"
                      >
                        {children as ReactNode}
                      </code>
                    );
                  },
                }}
              >
                {message.text}
              </ReactMarkdown>
            </div>
          )}

          {/* Grounded Web Search / URL Sources */}
          {message.sources && message.sources.length > 0 && !isStreaming && (
            <div className="mt-4 border-t border-slate-100 pt-3 dark:border-white/10">
              <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <Globe className="h-3.5 w-3.5 text-[#01411C] dark:text-emerald-400" />
                <span>Sources</span>
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                {message.sources.map((src, idx) => (
                  <a
                    key={src.url}
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex max-w-full items-center gap-1 text-xs text-[#01411C] hover:underline dark:text-emerald-300"
                  >
                    <span className="tabular-nums text-slate-400 dark:text-slate-500">
                      {idx + 1}.
                    </span>
                    <span className="max-w-[240px] truncate font-medium">
                      {src.title || extractDomainLabel(src.url)}
                    </span>
                    <ExternalLink className="h-3 w-3 shrink-0 opacity-70" />
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Message Actions Row */}
        {hasContent && !isStreaming && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1 px-1">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
              title="Copy response"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#01411C] dark:text-emerald-400" />
                  <span className="text-[#01411C] dark:text-emerald-400">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy</span>
                </>
              )}
            </button>

            {!message.error && (
              <button
                type="button"
                onClick={() => onToggleSpeak(message)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium transition-colors ${
                  isSpeaking
                    ? "bg-[#01411C]/10 text-[#01411C] dark:bg-emerald-500/20 dark:text-emerald-300"
                    : "text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
                }`}
                title={isSpeaking ? "Stop reading" : "Listen aloud"}
              >
                {isSpeaking ? (
                  <>
                    <Square className="h-3 w-3 fill-current" />
                    <span>Stop</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="h-3.5 w-3.5" />
                    <span>Listen</span>
                  </>
                )}
              </button>
            )}

            {!message.error && (
              <ShareMenu text={message.text} onCopy={onCopy} />
            )}

            {canRegenerate && onRegenerate && (
              <button
                type="button"
                onClick={onRegenerate}
                className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
                title="Regenerate response"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Retry</span>
              </button>
            )}

            {message.providerLabel && (
              <span className="ml-auto px-1 text-[11px] text-slate-400 dark:text-slate-500">
                {message.providerLabel}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}, (prev, next) => (
  prev.message === next.message &&
  prev.isDark === next.isDark &&
  prev.isStreaming === next.isStreaming &&
  prev.isSpeaking === next.isSpeaking &&
  prev.canRegenerate === next.canRegenerate &&
  prev.onCopy === next.onCopy &&
  prev.onToggleSpeak === next.onToggleSpeak &&
  prev.onRegenerate === next.onRegenerate &&
  prev.onOpenSettings === next.onOpenSettings
));
