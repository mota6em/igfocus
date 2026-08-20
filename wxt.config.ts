import { defineConfig } from 'wxt';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  manifest: {
    name: 'IGFocus',
    description: 'Instagram, on your terms.',
    permissions: ['storage'],
    host_permissions: ['*://*.instagram.com/*'],
    action: { default_title: 'IGFocus' },
  },
});
