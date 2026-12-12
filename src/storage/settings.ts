import {
  DEFAULT_SETTINGS,
  RATES,
  isRecord,
  type Settings,
  type SpeechRate,
} from "../shared/types";
export interface Store {
  get(key: string): Promise<Record<string, unknown>>;
  set(value: Record<string, unknown>): Promise<void>;
}
export function normalizeSettings(raw: unknown): Settings {
  const data = isRecord(raw) ? raw : {};
  return {
    schemaVersion: 1,
    speechSource: data.speechSource === "local" ? "local" : "google",
    speechRate: RATES.includes(data.speechRate as SpeechRate)
      ? (data.speechRate as SpeechRate)
      : DEFAULT_SETTINGS.speechRate,
    theme:
      data.theme === "light" || data.theme === "dark" ? data.theme : "system",
  };
}
export class SettingsStore {
  private queue: Promise<unknown> = Promise.resolve();
  constructor(private storage: Store) {}
  async get(): Promise<Settings> {
    await this.queue.catch(() => {});
    return normalizeSettings((await this.storage.get("settings")).settings);
  }
  patch(patch: Partial<Settings>): Promise<Settings> {
    const task = this.queue
      .catch(() => {})
      .then(async () => {
        const previous = normalizeSettings(
          (await this.storage.get("settings")).settings,
        );
        const next = normalizeSettings({ ...previous, ...patch });
        await this.storage.set({ settings: next });
        return next;
      });
    this.queue = task;
    return task;
  }
}
