export const RATES = [0.5, 0.75, 1, 1.25, 1.5] as const;
export type SpeechRate = (typeof RATES)[number];
export type Theme = "system" | "light" | "dark";
export type SpeechSource = "google" | "local";
export interface Settings {
  schemaVersion: 1;
  speechRate: SpeechRate;
  theme: Theme;
  speechSource: SpeechSource;
}
export const DEFAULT_SETTINGS: Settings = {
  schemaVersion: 1,
  speechRate: 0.75,
  theme: "system",
  speechSource: "google",
};
export type LoadStatus = "idle" | "loading" | "success" | "error";
export interface Definition {
  en: string;
  zh?: string;
  zhStatus: LoadStatus;
  example?: string;
}
export interface DictionaryEntry {
  clickedWord: string;
  headword: string;
  matchedAs: "exact" | "base-form";
  phonetics: Array<{ ipa: string; locale?: string }>;
  meanings: Array<{ partOfSpeech: string; definitions: Definition[] }>;
  provider: "free-dictionary" | "youdao";
  compactSenses?: Array<{ partOfSpeech: string; text: string }>;
  detailsStatus?: LoadStatus;
  detailsError?: string;
  detailsSourceUrl?: string;
  sourceUrls: string[];
  license?: { name: string; url: string };
}
export interface TranslationResult {
  sourceText: string;
  translatedText: string;
  provider: "google-web" | "mymemory";
}
export type ErrorCode =
  | "INVALID_REQUEST"
  | "TOO_LONG"
  | "BUSY"
  | "NETWORK"
  | "TIMEOUT"
  | "RATE_LIMITED"
  | "BAD_RESPONSE"
  | "PROVIDER_UNAVAILABLE"
  | "NOT_FOUND"
  | "CANCELLED";
export interface ApiError {
  code: ErrorCode;
  message: string;
}
export type Result<T> =
  | { requestId: string; ok: true; data: T }
  | { requestId: string; ok: false; error: ApiError };
export interface Message {
  version: 1;
  requestId: string;
  panelSessionId: string;
  type: string;
  payload: Record<string, unknown>;
}
export function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
