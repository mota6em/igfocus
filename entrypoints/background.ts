/**
 * Exists for one job: the sidebar row injected into Instagram can't open the
 * toolbar popup itself, so it asks the background to do it.
 */
export default defineBackground(() => {
  browser.runtime.onMessage.addListener((message: unknown) => {
    if ((message as { type?: string })?.type !== 'igfocus:open') return;
    void openSettings();
  });
});

async function openSettings() {
  // openPopup() is Chrome 127+ and needs a user gesture it may not have
  // inherited through the message hop, so a real window is the fallback.
  const action = browser.action as typeof browser.action & {
    openPopup?: () => Promise<void>;
  };
  try {
    if (action.openPopup) {
      await action.openPopup();
      return;
    }
  } catch {
    // fall through
  }

  await browser.windows.create({
    url: browser.runtime.getURL('/popup.html'),
    type: 'popup',
    width: 400,
    height: 640,
  });
}
