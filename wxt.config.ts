import { defineConfig } from 'wxt';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  manifest: {
    default_locale: 'en',
    name: '__MSG_extName__',
    short_name: '__MSG_extShortName__',
    description: '__MSG_extDescription__',
    permissions: ['storage', 'declarativeNetRequestWithHostAccess', 'downloads'],
    host_permissions: ['*://*.instagram.com/*'],
    optional_host_permissions: ['*://*.cdninstagram.com/*', '*://*.fbcdn.net/*'],
    action: { default_title: '__MSG_extShortName__' },
  },
});
