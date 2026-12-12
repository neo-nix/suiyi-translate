import { route, settings } from "./router";
import { inject, injectOpenPages, migrateSiteScripts } from "./inject";
import { notifyPages } from "./notify";
import { relaySpeechStatus } from "./speech";
const MENU = "margin-translate-selection";
async function initialize() {
  await chrome.storage.local.setAccessLevel({
    accessLevel: "TRUSTED_CONTEXTS",
  });
  await migrateSiteScripts();
}
const ready = initialize().catch(() => console.warn("随译：初始化未能完成"));
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() =>
    chrome.contextMenus.create({
      id: MENU,
      title: "用随译翻译选中文字",
      contexts: ["selection"],
      documentUrlPatterns: ["http://*/*", "https://*/*"],
    }),
  );
  void ready
    .then(async () => {
      await settings.patch({});
      await injectOpenPages();
    })
    .catch(() => {});
});
chrome.runtime.onStartup.addListener(() => {
  void ready.then(injectOpenPages).catch(() => {});
});
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (
    message?.target === "margin-audio" ||
    message?.target === "margin-speech-event"
  )
    return;
  if (message?.target === "margin-speech-status") {
    relaySpeechStatus(message, sender);
    return;
  }
  void route(message, sender).then(respond);
  return true;
});
chrome.action.onClicked.addListener(() => {
  void chrome.runtime.openOptionsPage();
});
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== MENU || !tab?.id || !info.selectionText) return;
  const tabId = tab.id;
  void inject(tabId)
    .then(() =>
      chrome.tabs.sendMessage(
        tabId,
        { type: "SHOW_TRANSLATION", text: info.selectionText },
        { frameId: 0 },
      ),
    )
    .catch(() => {});
});
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.settings)
    void notifyPages({ type: "MARGIN_SETTINGS_CHANGED" }).catch(() => {});
});
