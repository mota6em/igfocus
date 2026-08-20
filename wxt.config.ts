import { defineConfig } from 'wxt';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  manifest: {
    name: 'IGFocus',
    description: 'Instagram, on your terms.',
    // `declarativeNetRequestWithHostAccess` rather than the plain
    // `declarativeNetRequest`: the rules only ever fire on instagram.com,
    // which the host permission below already covers, and this way the
    // install prompt gains nothing about "blocking content on any site".
    permissions: ['storage', 'declarativeNetRequestWithHostAccess'],
    host_permissions: ['*://*.instagram.com/*'],
    action: { default_title: 'IGFocus' },
  },
});
