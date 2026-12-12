export async function inject(tabId: number) {
  await chrome.scripting.executeScript({
    target: { tabId, frameIds: [0] },
    files: ["content.js"],
  });
}
export async function migrateSiteScripts() {
  const previous = await chrome.scripting.getRegisteredContentScripts();
  const ids = previous
    .filter((script) => script.id.startsWith("margin-site-"))
    .map((script) => script.id);
  if (ids.length) await chrome.scripting.unregisterContentScripts({ ids });
}
export async function injectOpenPages() {
  const tabs = await chrome.tabs.query({ url: ["http://*/*", "https://*/*"] });
  await Promise.allSettled(
    tabs.filter((tab) => tab.id !== undefined).map((tab) => inject(tab.id!)),
  );
}
