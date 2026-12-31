export interface Attachment {
  id: string;
  kind: "image" | "video";
  name: string;
  mimeType: string;
  size: number;
  dataUrl: string; // data:<mime>;base64,... used for preview (persisted only for tiny thumbs or stripped safely)
  base64: string; // raw base64 payload sent to backend
}

export interface StoredAttachmentMeta {
  id: string;
  kind: "image" | "video";
  name: string;
  mimeType: string;
  size: number;
  /** Compact preview data URL kept only when small enough for localStorage */
  previewUrl?: string;
}

export interface SourceCitation {
  url: string;
  title?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  createdAt: number;
  attachments?: StoredAttachmentMeta[];
  sources?: SourceCitation[];
  error?: boolean;
  needsSettings?: boolean;
  providerLabel?: string;
}

export interface Conversation {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: ChatMessage[];
}

export type VoiceLang = "en-PK" | "ur-PK" | "hi-IN";

export const EMOJI_SAFE_BRAND_EMBLEM = "/assets/aistudio/image_54fff36f_f5280b2d.jpg";
