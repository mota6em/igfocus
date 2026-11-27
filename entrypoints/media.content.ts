import {
  AVATAR_CHANNEL,
  MAX_PAYLOAD,
  MEDIA_CHANNEL,
  MEDIA_READY,
  harvest,
  harvestAvatars,
  type MediaAsset,
  type OwnedAvatar,
} from '@/src/config/media';
import {
  CHAT_CHANNEL,
  CHAT_READY,
  EXPORT_AVAILABLE,
  harvestThreads,
  mergeThreads,
  type ChatThread,
} from '@/src/config/chat';
import {
  HARVEST_CONFIG,
  HARVEST_READY,
  SAME_ORIGIN,
  harvestKinds,
  type HarvestKind,
} from '@/src/config/harvest';
export default defineContentScript({
  matches: ['*://*.instagram.com/*'],
  runAt: 'document_start',
  world: 'MAIN',
  allFrames: true,
  matchOriginAsFallback: true,

  main() {
    const catalog: MediaAsset[] = [];
    // Profile pictures at their real size, as Instagram's own answers carry them.
    const avatars = new Map<string, OwnedAvatar>();
    const threads = new Map<string, ChatThread>();

    /*
     * Nothing is read until the isolated world says which harvesters the user
     * has switched on, and only the first nonce to arrive can ever change that
     * again. Until then `live` is empty, which makes every path below a return.
     */
    let live = new Set<HarvestKind>();
    let nonce = '';

    function armed(kind: HarvestKind): boolean {
      return live.has(kind);
    }

    function reading(): boolean {
      return live.size > 0;
    }

    function configure(kinds: HarvestKind[]) {
      live = new Set(kinds);
      // Switched off means gone, not merely unread.
      if (!armed('media')) {
        catalog.length = 0;
        avatars.clear();
      }
      if (!armed('chat')) threads.clear();
    }

    function publish(payload: unknown) {
      if (armed('media')) {
        const assets = harvest(payload);
        if (assets.length > 0) {
          catalog.push(...assets);
          if (catalog.length > 2000) catalog.splice(0, catalog.length - 2000);
          window.postMessage({ source: MEDIA_CHANNEL, assets }, SAME_ORIGIN);
        }
        const people = harvestAvatars(payload).filter((one) => {
          const had = avatars.get(one.username);
          if (had && had.width >= one.width) return false;
          avatars.set(one.username, one);
          return true;
        });
        if (avatars.size > 500) avatars.delete(avatars.keys().next().value as string);
        if (people.length > 0) window.postMessage({ source: AVATAR_CHANNEL, avatars: people }, SAME_ORIGIN);
      }

      if (EXPORT_AVAILABLE && armed('chat')) {
        const chats = harvestThreads(payload);
        if (chats.length > 0) {
          mergeThreads(threads, chats);
          window.postMessage({ source: CHAT_CHANNEL, threads: chats }, SAME_ORIGIN);
        }
      }
    }

    function inspect(body: string) {
      try {
        if (!reading()) return;
        if (!body || body.length > MAX_PAYLOAD) return;
        const start = body.slice(0, 64).trimStart();
        const cleaned = body.replace(/^\s*for\s*\(;;\);/, '');
        if (!/^[[{]/.test(start) && !/^\s*[[{]/.test(cleaned)) return;

        for (const line of cleaned.split('\n')) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) continue;
          try {
            publish(JSON.parse(trimmed));
          } catch {
          }
        }
      } catch {
      }
    }

    const originalFetch = window.fetch;
    window.fetch = function patchedFetch(this: unknown, ...args: Parameters<typeof fetch>) {
      const response = originalFetch.apply(this as never, args);
      try {
        // Disarmed, the response is never cloned: the page keeps the only copy.
        if (!reading()) return response;
        void response
          .then((result) => {
            try {
              if (!reading()) return result;
              const copy = result.clone();
              const type = copy.headers.get('content-type') ?? '';
              if (/json|javascript|text/i.test(type)) {
                void copy
                  .text()
                  .then(inspect)
                  .catch(() => {});
              }
            } catch {
            }
            return result;
          })
          .catch(() => {});
      } catch {
      }
      return response;
    } as typeof window.fetch;

    const originalSend = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.send = function patchedSend(
      this: XMLHttpRequest,
      ...args: Parameters<XMLHttpRequest['send']>
    ) {
      try {
        this.addEventListener('load', () => {
          try {
            if (!reading()) return;
            if (this.responseType !== '' && this.responseType !== 'text') return;
            inspect(this.responseText);
          } catch {
          }
        });
      } catch {
      }
      return originalSend.apply(this, args);
    };

    window.addEventListener('message', (event) => {
      if (event.source !== window) return;
      const data = event.data as { source?: string; nonce?: unknown; kinds?: unknown } | null;
      const asked = data?.source;

      if (asked === HARVEST_CONFIG) {
        const sent = typeof data?.nonce === 'string' ? data.nonce : '';
        if (!sent || (nonce !== '' && sent !== nonce)) return;
        nonce = sent;
        configure(harvestKinds(data?.kinds));
        return;
      }

      if (asked === MEDIA_READY && armed('media') && catalog.length > 0) {
        window.postMessage({ source: MEDIA_CHANNEL, assets: catalog }, SAME_ORIGIN);
      }
      if (asked === MEDIA_READY && armed('media') && avatars.size > 0) {
        window.postMessage({ source: AVATAR_CHANNEL, avatars: [...avatars.values()] }, SAME_ORIGIN);
      }
      if (asked === CHAT_READY && armed('chat') && threads.size > 0) {
        window.postMessage({ source: CHAT_CHANNEL, threads: [...threads.values()] }, SAME_ORIGIN);
      }
    });

    window.postMessage({ source: HARVEST_READY }, SAME_ORIGIN);
  },
});
