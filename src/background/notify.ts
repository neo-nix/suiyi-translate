// Tab URLs become unavailable after optional host permissions are revoked.
// Send a small marker to our own scripts and let each script check its origin.
export async function notifyPages(message: Record<string, unknown>) {
  const tabs = await chrome.tabs.query({});
  await Promise.allSettled(
    tabs
      .filter((tab) => tab.id !== undefined)
      .map((tab) => chrome.tabs.sendMessage(tab.id!, message, { frameId: 0 })),
  );
}
