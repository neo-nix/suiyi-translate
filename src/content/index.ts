import { ReadingController } from "./controller";
import { SelectionTrigger } from "./selection";
import { selectionAnchor } from "./position";
declare global {
  interface Window {
    __marginTranslate?: { version?: string; dispose: () => void };
  }
}
const VERSION = "0.3.1";
if (window.__marginTranslate?.version !== VERSION) {
  try {
    window.__marginTranslate?.dispose();
  } catch {
    /* Previous extension context may have been invalidated. */
  }
  document.getElementById("margin-translate-root")?.remove();
  document.getElementById("margin-translate-trigger")?.remove();
  let controller: ReadingController | undefined;
  const getController = () => (controller ??= new ReadingController());
  const selection = new SelectionTrigger((text, anchor) => {
    void getController().show(text, anchor);
  });
  const listener = (
    message: { type?: string; text?: unknown },
    sender: chrome.runtime.MessageSender,
  ) => {
    if (sender.id !== chrome.runtime.id) return;
    if (message.type === "SHOW_TRANSLATION" && typeof message.text === "string")
      void getController().show(message.text, selectionAnchor());
    if (message.type === "MARGIN_SETTINGS_CHANGED")
      controller?.refreshSettings();
  };
  const dispose = () => {
    controller?.destroy();
    selection.destroy();
    chrome.runtime?.onMessage?.removeListener(listener);
    window.removeEventListener("pagehide", pagehide);
    delete window.__marginTranslate;
  };
  const pagehide = (event: PageTransitionEvent) => {
    if (event.persisted) controller?.close();
    else dispose();
  };
  window.__marginTranslate = { version: VERSION, dispose };
  chrome.runtime.onMessage.addListener(listener);
  window.addEventListener("pagehide", pagehide);
}
