import { defineConfig } from 'wxt';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  manifest: {
    // Store-facing, so it carries the search terms people actually type;
    // `short_name` is what the browser shows once it's installed.
    name: 'IGFocus — Distraction-Free Instagram & Ghost Mode',
    short_name: 'IGFocus',
    description:
      'Hide the feed, Reels, Stories and like counts. Read DMs without "Seen" and watch stories unseen. No ads, no tracking.',
    // `declarativeNetRequestWithHostAccess` rather than the plain
    // `declarativeNetRequest`: the rules only ever fire on instagram.com,
    // which the host permission below already covers, and this way the
    // install prompt gains nothing about "blocking content on any site".
    permissions: ['storage', 'declarativeNetRequestWithHostAccess'],
    host_permissions: ['*://*.instagram.com/*'],
    action: { default_title: 'IGFocus' },
  },
});
