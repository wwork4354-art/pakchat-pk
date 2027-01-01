import { memo, useMemo, useState } from "react";
import {
  LogOut,
  MessageSquare,
  PanelLeftClose,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type { Conversation } from "../types/chat";
import type { AuthUser } from "../utils/auth";
import { formatRelativeTime, isPredominantlyUrdu } from "../utils/language";
import { BrandMark } from "./BrandMark";

interface SidebarProps {
  conversations: Conversation[];
  activeId: string | null;
  isOpen: boolean;
  user?: AuthUser | null;
  onLogout?: () => void;
  onCloseMobile: () => void;
  onToggleCollapse: () => void;
  onSelect: (id: string) => void;
  onNewChat: () => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
}

export const Sidebar = memo(function Sidebar({
  conversations,
  activeId,
  isOpen,
  user,
  onLogout,
  onCloseMobile,
  onToggleCollapse,
  onSelect,
  onNewChat,
  onDelete,
  onClearAll,
}: SidebarProps) {
  const [query, setQuery] = useState("");
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.messages.some((m) => m.text.toLowerCase().includes(q))
    );
  }, [conversations, query]);

  const handleSelect = (id: string) => {
    onSelect(id);
    onCloseMobile();
  };

  const handleNew = () => {
    onNewChat();
    onCloseMobile();
  };

  const handleClearConfirm = () => {
    if (!confirmClearAll) {
      setConfirmClearAll(true);
      setTimeout(() => setConfirmClearAll(false), 3500);
      return;
    }
    onClearAll();
    setConfirmClearAll(false);
  };

  return (
    <>
      {/* Mobile backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/40 backdrop-blur-[1px] lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[272px] shrink-0 flex-col border-r border-slate-200 bg-slate-50 transition-transform duration-200 ease-out dark:border-emerald-950/70 dark:bg-[#0D1712] lg:static lg:z-auto ${
          isOpen
            ? "translate-x-0 lg:flex"
            : "-translate-x-full lg:hidden"
        }`}
        aria-label="Chat history sidebar"
      >
        {/* Sidebar Header */}
        <div className="flex h-14 items-center justify-between gap-2 border-b border-slate-200/80 px-3.5 dark:border-emerald-950/60">
          <div className="flex min-w-0 items-center gap-2.5">
            <BrandMark size="sm" />
            <span className="truncate text-[15px] font-semibold tracking-tight text-[#01411C] dark:text-emerald-300">
              PakChat_PK
            </span>
          </div>

          <button
            type="button"
            onClick={onToggleCollapse}
            className="hidden h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#01411C] dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white lg:inline-flex"
            title="Collapse sidebar"
            aria-label="Collapse sidebar"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onCloseMobile}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white lg:hidden"
            title="Close sidebar"
            aria-label="Close sidebar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Primary New Chat Action */}
        <div className="space-y-2.5 p-3">
          <button
            type="button"
            onClick={handleNew}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#01411C] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#015424] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#01411C] focus-visible:ring-offset-2 dark:bg-emerald-700 dark:hover:bg-emerald-600 dark:focus-visible:ring-offset-[#0D1712]"
          >
            <Plus className="h-4 w-4 shrink-0" />
            <span className="whitespace-nowrap">New Chat</span>
          </button>

          {conversations.length > 0 && (
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search chats..."
                aria-label="Search recent conversations"
                className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#01411C] focus:outline-none focus:ring-2 focus:ring-[#01411C]/15 dark:border-white/10 dark:bg-white/5 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500"
              />
            </div>
          )}
        </div>

        {/* Recent Chats List */}
        <div className="flex-1 overflow-y-auto px-2.5 pb-3">
          <div className="px-2 pb-1.5 pt-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Recent Chats
          </div>

          {filtered.length === 0 ? (
            <div className="px-2 py-8 text-center text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              {conversations.length === 0
                ? "Your saved conversations will appear here."
                : "No chats match your search."}
            </div>
          ) : (
            <ul className="space-y-0.5">
              {filtered.map((conv) => {
                const isActive = conv.id === activeId;
                const isUrdu = isPredominantlyUrdu(conv.title);
                return (
                  <li key={conv.id} className="group relative">
                    <button
                      type="button"
                      onClick={() => handleSelect(conv.id)}
                      className={`flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2.5 pr-9 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#01411C] ${
                        isActive
                          ? "bg-[#01411C]/10 text-[#01411C] dark:bg-emerald-500/15 dark:text-emerald-200"
                          : "text-slate-700 hover:bg-slate-200/60 dark:text-slate-300 dark:hover:bg-white/5"
                      }`}
                    >
                      <MessageSquare
                        className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                          isActive
                            ? "text-[#01411C] dark:text-emerald-400"
                            : "text-slate-400 dark:text-slate-500"
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <div
                          dir="auto"
                          className={`truncate text-[13px] font-medium ${
                            isUrdu ? "font-[var(--font-urdu)] leading-7" : "leading-snug"
                          }`}
                        >
                          {conv.title}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {formatRelativeTime(conv.updatedAt)}
                          <span aria-hidden="true"> · </span>
                          {conv.messages.length} msg{conv.messages.length === 1 ? "" : "s"}
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDelete(conv.id);
                      }}
                      title="Delete chat"
                      aria-label={`Delete conversation ${conv.title}`}
                      className="absolute right-1.5 top-2 flex h-7 w-7 items-center justify-center rounded-md text-slate-400 opacity-0 transition-opacity hover:bg-red-50 hover:text-red-600 focus-visible:opacity-100 group-hover:opacity-100 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Footer Actions */}
        <div className="space-y-2 border-t border-slate-200/80 px-3 py-2.5 dark:border-emerald-950/60">
          {user && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-2.5 py-2 dark:border-white/10 dark:bg-white/[0.04]">
              <div className="flex min-w-0 items-center gap-2">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#01411C] text-xs font-bold text-white dark:bg-emerald-600">
                  {user.name.trim().charAt(0).toUpperCase() || "U"}
                </div>
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                    {user.name}
                  </div>
                  <div className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                    {user.email}
                  </div>
                </div>
              </div>
              {onLogout && (
                <button
                  type="button"
                  onClick={onLogout}
                  title="Logout"
                  aria-label="Logout"
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-red-50 hover:text-red-600 dark:text-slate-400 dark:hover:bg-red-500/15 dark:hover:text-red-300"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}

          {conversations.length > 0 ? (
            <button
              type="button"
              onClick={handleClearConfirm}
              className={`flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                confirmClearAll
                  ? "bg-red-600 text-white hover:bg-red-700"
                  : "text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
              }`}
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span className="whitespace-nowrap">
                {confirmClearAll ? "Click again to clear all" : "Clear History"}
              </span>
            </button>
          ) : (
            <p className="text-center text-[11px] text-slate-500 dark:text-slate-400">
              Saved locally on your device
            </p>
          )}
        </div>
      </aside>
    </>
  );
});
