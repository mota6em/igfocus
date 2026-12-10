import { defineConfig } from 'wxt';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  manifest: ({ browser }) => ({
    default_locale: 'en',
    name: '__MSG_extName__',
    short_name: '__MSG_extShortName__',
    description: '__MSG_extDescription__',
    permissions: ['storage', 'declarativeNetRequestWithHostAccess'],
    host_permissions: ['*://*.instagram.com/*'],
    action: { default_title: '__MSG_extShortName__' },
    commands: {
      'toggle-pause': {
        suggested_key: { default: 'Alt+Shift+Q' },
        description: 'Pause IGFocus for 15 minutes, or resume it',
      },
    },
    web_accessible_resources: [
      { resources: ['mp3-encoder.js'], matches: ['*://*.instagram.com/*'] },
    ],
    /*
     * Saving files is asked for when a save switch is thrown, never at
     * install, so the install prompt names Instagram and nothing else.
     *
     * The MP3 extractor's read access to the media host is asked for when its
     * switch is thrown, never at install. Chrome spells that
     * `optional_host_permissions`; Firefox ships as MV2, where a host is an
     * ordinary optional permission and the MV3 key is silently dropped.
     *
     * Firefox also wants an id it can sign against and a floor it can promise
     * the APIs on: content scripts in the page's own world (`world: "MAIN"`)
     * need 128.
     */
    ...(browser === 'firefox'
      ? {
          optional_permissions: ['downloads', '*://*.cdninstagram.com/*', '*://*.fbcdn.net/*'],
          browser_specific_settings: {
            gecko: { id: 'igfocus@motasem.dev', strict_min_version: '128.0' },
          },
        }
      : {
          optional_permissions: ['downloads'],
          optional_host_permissions: ['*://*.cdninstagram.com/*', '*://*.fbcdn.net/*'],
        }),
  }),
});
