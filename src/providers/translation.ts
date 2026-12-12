import { translate as translateGoogle } from "./google-web";
import { translateMemory } from "./mymemory";
import type { TranslationResult } from "../shared/types";

export async function translate(
  text: string,
  signal: AbortSignal,
): Promise<TranslationResult> {
  // Leave time for the independent free service if Google is unreachable.
  const primary = new AbortController();
  const cancel = () => primary.abort(signal.reason);
  signal.addEventListener("abort", cancel, { once: true });
  if (signal.aborted) cancel();
  const timer = setTimeout(() => primary.abort(), 3000);
  try {
    return await translateGoogle(text, primary.signal);
  } catch (error) {
    if (signal.aborted) throw error;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", cancel);
  }
  return translateMemory(text, signal);
}
