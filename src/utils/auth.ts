export interface AuthUser {
  id: string;
  name: string;
  email: string;
  provider: "email" | "google";
  createdAt: number;
}

interface StoredUserRecord extends AuthUser {
  salt: string;
  passwordHash: string;
}

const USERS_KEY = "pakchat_pk_users_v1";
const SESSION_KEY = "pakchat_pk_session_v1";

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

function generateId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `u-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function generateSalt(): string {
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 14)}`;
}

async function hashPassword(password: string, salt: string): Promise<string> {
  const input = `${salt}:${password}`;
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const data = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
  }
  // Fallback deterministic mixing when SubtleCrypto is unavailable on non-HTTPS origins
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16).padStart(8, "0")}${(h1 >>> 0).toString(16).padStart(8, "0")}`;
}

function loadUsers(): StoredUserRecord[] {
  try {
    const raw = window.localStorage.getItem(USERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoredUserRecord[]) : [];
  } catch {
    return [];
  }
}

function saveUsers(users: StoredUserRecord[]): void {
  try {
    window.localStorage.setItem(USERS_KEY, JSON.stringify(users));
  } catch {
    // ignore storage errors
  }
}

function toPublicUser(record: StoredUserRecord): AuthUser {
  return {
    id: record.id,
    name: record.name,
    email: record.email,
    provider: record.provider,
    createdAt: record.createdAt,
  };
}

export function loadActiveSession(): AuthUser | null {
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthUser>;
    if (
      typeof parsed.id === "string" &&
      typeof parsed.email === "string" &&
      typeof parsed.name === "string"
    ) {
      return {
        id: parsed.id,
        name: parsed.name,
        email: parsed.email,
        provider: parsed.provider === "google" ? "google" : "email",
        createdAt: typeof parsed.createdAt === "number" ? parsed.createdAt : Date.now(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

function saveActiveSession(user: AuthUser): void {
  try {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(user));
  } catch {
    // ignore storage errors
  }
}

export function logoutUser(): void {
  try {
    window.localStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore storage errors
  }
}

export async function registerWithEmail(params: {
  name: string;
  email: string;
  password: string;
}): Promise<{ user?: AuthUser; error?: string }> {
  const cleanName = params.name.trim();
  const cleanEmail = normalizeEmail(params.email);

  if (cleanName.length < 2) {
    return { error: "Please enter your full name (at least 2 characters)." };
  }
  if (!isValidEmail(cleanEmail)) {
    return { error: "Please enter a valid Email or Gmail address." };
  }
  if (params.password.length < 6) {
    return { error: "Password must be at least 6 characters long." };
  }

  const users = loadUsers();
  if (users.some((u) => normalizeEmail(u.email) === cleanEmail)) {
    return { error: "This email is already registered. Please switch to Sign In." };
  }

  const salt = generateSalt();
  const passwordHash = await hashPassword(params.password, salt);

  const newRecord: StoredUserRecord = {
    id: generateId(),
    name: cleanName,
    email: cleanEmail,
    provider: "email",
    createdAt: Date.now(),
    salt,
    passwordHash,
  };

  saveUsers([...users, newRecord]);
  const publicUser = toPublicUser(newRecord);
  saveActiveSession(publicUser);
  return { user: publicUser };
}

export async function signInWithEmail(params: {
  email: string;
  password: string;
}): Promise<{ user?: AuthUser; error?: string }> {
  const cleanEmail = normalizeEmail(params.email);
  if (!isValidEmail(cleanEmail)) {
    return { error: "Please enter a valid Email or Gmail address." };
  }
  if (!params.password) {
    return { error: "Please enter your password." };
  }

  const users = loadUsers();
  const existing = users.find((u) => normalizeEmail(u.email) === cleanEmail);
  if (!existing) {
    return { error: "No account found with this email. Please Sign Up first." };
  }
  if (existing.provider === "google" && !existing.passwordHash) {
    return {
      error: "This Gmail account uses Google sign-in. Click Continue with Google (Gmail).",
    };
  }

  const candidateHash = await hashPassword(params.password, existing.salt);
  if (candidateHash !== existing.passwordHash) {
    return { error: "Incorrect password. Please try again." };
  }

  const publicUser = toPublicUser(existing);
  saveActiveSession(publicUser);
  return { user: publicUser };
}

export function signInWithGoogleProfile(params: {
  name: string;
  email: string;
}): { user?: AuthUser; error?: string } {
  const cleanEmail = normalizeEmail(params.email);
  const derivedName =
    params.name.trim() ||
    cleanEmail
      .split("@")[0]
      .replace(/[._-]+/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());

  if (!isValidEmail(cleanEmail)) {
    return { error: "Please enter a valid Gmail or Google email address." };
  }
  if (derivedName.length < 2) {
    return { error: "Please enter your name." };
  }

  const users = loadUsers();
  const existingIndex = users.findIndex((u) => normalizeEmail(u.email) === cleanEmail);
  let record: StoredUserRecord;

  if (existingIndex !== -1) {
    record = {
      ...users[existingIndex],
      name: params.name.trim() ? derivedName : users[existingIndex].name,
    };
    const next = [...users];
    next[existingIndex] = record;
    saveUsers(next);
  } else {
    record = {
      id: generateId(),
      name: derivedName,
      email: cleanEmail,
      provider: "google",
      createdAt: Date.now(),
      salt: "",
      passwordHash: "",
    };
    saveUsers([...users, record]);
  }

  const publicUser = toPublicUser(record);
  saveActiveSession(publicUser);
  return { user: publicUser };
}

export function isFirebaseGoogleAuthConfigured(): boolean {
  const env = (import.meta as { env?: Record<string, string | undefined> }).env;
  return Boolean(env?.VITE_FIREBASE_API_KEY?.trim() && env?.VITE_FIREBASE_AUTH_DOMAIN?.trim());
}
