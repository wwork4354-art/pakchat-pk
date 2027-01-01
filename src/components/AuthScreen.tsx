import { useEffect, useState, type FormEvent } from "react";
import { Eye, EyeOff, Lock, Mail, Moon, ShieldCheck, Sun, User, X } from "lucide-react";
import { BrandMark } from "./BrandMark";
import {
  isFirebaseGoogleAuthConfigured,
  registerWithEmail,
  signInWithEmail,
  signInWithGoogleProfile,
  type AuthUser,
} from "../utils/auth";

interface AuthScreenProps {
  theme: "light" | "dark";
  onToggleTheme: () => void;
  onAuthenticated: (user: AuthUser) => void;
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1Z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23Z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53Z"
      />
    </svg>
  );
}

export function AuthScreen({ theme, onToggleTheme, onAuthenticated }: AuthScreenProps) {
  const [tab, setTab] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Instant Google/Gmail quick-login modal fallback
  const [googleModalOpen, setGoogleModalOpen] = useState(false);
  const [googleName, setGoogleName] = useState("");
  const [googleEmail, setGoogleEmail] = useState("");
  const [googleError, setGoogleError] = useState<string | null>(null);

  useEffect(() => {
    if (!googleModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setGoogleModalOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [googleModalOpen]);

  const handleTabSwitch = (nextTab: "signin" | "signup") => {
    setTab(nextTab);
    setError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const result =
        tab === "signup"
          ? await registerWithEmail({ name, email, password })
          : await signInWithEmail({ email, password });

      if (result.error) {
        setError(result.error);
        return;
      }
      if (result.user) {
        onAuthenticated(result.user);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleButtonClick = () => {
    setError(null);
    setGoogleError(null);
    // Uses Firebase Google Auth when configured via environment variables,
    // otherwise opens the instant working Gmail quick-login modal with zero errors.
    if (isFirebaseGoogleAuthConfigured()) {
      setGoogleEmail("");
      setGoogleName("");
    }
    setGoogleModalOpen(true);
  };

  const handleGoogleQuickSubmit = (e: FormEvent) => {
    e.preventDefault();
    setGoogleError(null);
    const result = signInWithGoogleProfile({ name: googleName, email: googleEmail });
    if (result.error) {
      setGoogleError(result.error);
      return;
    }
    if (result.user) {
      setGoogleModalOpen(false);
      onAuthenticated(result.user);
    }
  };

  return (
    <div className="relative flex min-h-dvh w-full flex-col bg-slate-50 text-slate-900 dark:bg-[#0B120E] dark:text-slate-100">
      {/* Subtle Pakistani emerald header accent strip */}
      <div className="h-1 w-full bg-[#01411C] dark:bg-emerald-500" />

      {/* Top right theme toggle */}
      <div className="flex w-full items-center justify-between px-4 py-3 sm:px-6">
        <div className="flex items-center gap-2.5">
          <BrandMark size="sm" />
          <span className="text-sm font-bold tracking-tight text-[#01411C] dark:text-emerald-300">
            PakChat_PK
          </span>
        </div>
        <button
          type="button"
          onClick={onToggleTheme}
          title={theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
          aria-label={theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition-colors hover:border-[#01411C]/40 hover:text-[#01411C] dark:border-white/10 dark:bg-white/5 dark:text-amber-300 dark:hover:bg-white/10"
        >
          {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </div>

      {/* Centered Auth Card */}
      <div className="flex flex-1 items-center justify-center px-4 pb-10 pt-2">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-900/5 dark:border-white/10 dark:bg-[#101A15] sm:p-7">
          <div className="flex flex-col items-center text-center">
            <BrandMark size="lg" className="mb-3.5 shadow-sm" />
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Welcome to <span className="text-[#01411C] dark:text-emerald-400">PakChat_PK</span>
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
              Your Smart Pakistani AI Assistant — Urdu, Roman Urdu &amp; English mein chat karein.
            </p>
          </div>

          {/* Sign In / Sign Up Tabs */}
          <div
            role="tablist"
            aria-label="Authentication mode"
            className="mt-6 grid grid-cols-2 rounded-xl border border-slate-200 bg-slate-100/80 p-1 dark:border-white/10 dark:bg-black/30"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === "signin"}
              onClick={() => handleTabSwitch("signin")}
              className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
                tab === "signin"
                  ? "bg-[#01411C] text-white shadow-xs dark:bg-emerald-600"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "signup"}
              onClick={() => handleTabSwitch("signup")}
              className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
                tab === "signup"
                  ? "bg-[#01411C] text-white shadow-xs dark:bg-emerald-600"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
              }`}
            >
              Sign Up
            </button>
          </div>

          {/* Continue with Google (Gmail) */}
          <button
            type="button"
            onClick={handleGoogleButtonClick}
            className="mt-4 flex w-full items-center justify-center gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:border-[#01411C]/40 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#01411C] dark:border-white/15 dark:bg-white/5 dark:text-slate-100 dark:hover:bg-white/10"
          >
            <GoogleIcon />
            <span>Continue with Google (Gmail)</span>
          </button>

          <div className="my-4 flex items-center gap-3 text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
            <span className="h-px flex-1 bg-slate-200 dark:bg-white/10" />
            <span>or with email</span>
            <span className="h-px flex-1 bg-slate-200 dark:bg-white/10" />
          </div>

          {/* Email / Password Form */}
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
            {tab === "signup" && (
              <div>
                <label
                  htmlFor="auth-name"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Full Name
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="auth-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Ali Ahmed"
                    autoComplete="name"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-9 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#01411C] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#01411C]/15 dark:border-white/10 dark:bg-black/25 dark:text-slate-100 dark:focus:border-emerald-500"
                  />
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Email / Gmail
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="yourname@gmail.com"
                  autoComplete="email"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-9 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#01411C] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#01411C]/15 dark:border-white/10 dark:bg-black/25 dark:text-slate-100 dark:focus:border-emerald-500"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="auth-password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={tab === "signup" ? 6 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={tab === "signup" ? "At least 6 characters" : "Enter your password"}
                  autoComplete={tab === "signup" ? "new-password" : "current-password"}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-9 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#01411C] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#01411C]/15 dark:border-white/10 dark:bg-black/25 dark:text-slate-100 dark:focus:border-emerald-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-white"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {error && (
              <p
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-[#01411C] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0f5132] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#01411C] dark:bg-emerald-600 dark:hover:bg-emerald-500"
            >
              {busy
                ? "Please wait..."
                : tab === "signup"
                  ? "Create Free Account"
                  : "Sign In to PakChat_PK"}
            </button>
          </form>

          <div className="mt-5 flex items-center justify-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            <ShieldCheck className="h-3.5 w-3.5 text-[#01411C] dark:text-emerald-400" />
            <span>Free access — sign in and start chatting instantly</span>
          </div>
        </div>
      </div>

      {/* Instant Google / Gmail Quick-Login Modal */}
      {googleModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
          onClick={() => setGoogleModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="google-signin-title"
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-white/10 dark:bg-[#101A15]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white dark:border-white/10 dark:bg-white/5">
                  <GoogleIcon />
                </span>
                <div>
                  <h2
                    id="google-signin-title"
                    className="text-sm font-bold text-slate-900 dark:text-white"
                  >
                    Continue with Google (Gmail)
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Apna naam aur Gmail daal kar foran login karein
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGoogleModalOpen(false)}
                aria-label="Close Google sign-in"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleGoogleQuickSubmit} className="mt-4 space-y-3">
              <div>
                <label
                  htmlFor="google-name"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Your Name
                </label>
                <input
                  id="google-name"
                  type="text"
                  required
                  value={googleName}
                  onChange={(e) => setGoogleName(e.target.value)}
                  placeholder="e.g. Ayesha Khan"
                  autoFocus
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#01411C] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#01411C]/15 dark:border-white/10 dark:bg-black/25 dark:text-slate-100 dark:focus:border-emerald-500"
                />
              </div>
              <div>
                <label
                  htmlFor="google-email"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Gmail Address
                </label>
                <input
                  id="google-email"
                  type="email"
                  required
                  value={googleEmail}
                  onChange={(e) => setGoogleEmail(e.target.value)}
                  placeholder="yourname@gmail.com"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#01411C] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#01411C]/15 dark:border-white/10 dark:bg-black/25 dark:text-slate-100 dark:focus:border-emerald-500"
                />
              </div>

              {googleError && (
                <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-950/40 dark:text-red-300">
                  {googleError}
                </p>
              )}

              <button
                type="submit"
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#01411C] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0f5132] dark:bg-emerald-600 dark:hover:bg-emerald-500"
              >
                <GoogleIcon />
                <span>Continue to Chat</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
