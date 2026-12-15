const IG_URL = 'https://www.instagram.com/';
const IG_TAB = /^https?:\/\/([\w-]+\.)*instagram\.com\//;

/*
 * Bring Instagram to the front: an open tab is focused as it is — never
 * reloaded, never navigated — and only when there is none is a new one made.
 */
export async function openInstagram(): Promise<void> {
  try {
    const tabs = await browser.tabs.query({ url: '*://*.instagram.com/*' });
    const tab = tabs.find((candidate) => IG_TAB.test(candidate.url ?? ''));
    if (tab?.id !== undefined) {
      await browser.tabs.update(tab.id, { active: true });
      if (tab.windowId !== undefined) await browser.windows.update(tab.windowId, { focused: true });
      return;
    }
    await browser.tabs.create({ url: IG_URL });
  } catch {
    window.open(IG_URL, '_blank', 'noopener');
  }
}
