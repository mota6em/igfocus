import { MAX_PAYLOAD, MEDIA_CHANNEL, MEDIA_READY, harvest, type MediaAsset } from '@/src/config/media';
import { CHAT_CHANNEL, CHAT_READY, harvestThreads, mergeThreads, type ChatThread } from '@/src/config/chat';
export default defineContentScript({
  matches: ['*://*.instagram.com/*'],
  runAt: 'document_start',
  world: 'MAIN',
  allFrames: true,
  matchOriginAsFallback: true,

  main() {
    const catalog: MediaAsset[] = [];
    const threads = new Map<string, ChatThread>();

    function publish(payload: unknown) {
      const assets = harvest(payload);
      if (assets.length > 0) {
        catalog.push(...assets);
        if (catalog.length > 2000) catalog.splice(0, catalog.length - 2000);
        window.postMessage({ source: MEDIA_CHANNEL, assets }, '*');
      }

      const chats = harvestThreads(payload);
      if (chats.length > 0) {
        mergeThreads(threads, chats);
        window.postMessage({ source: CHAT_CHANNEL, threads: chats }, '*');
      }
    }

    function inspect(body: string) {
      try {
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
        void response
          .then((result) => {
            try {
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
      const asked = (event.data as { source?: string } | null)?.source;
      if (asked === MEDIA_READY && catalog.length > 0) {
        window.postMessage({ source: MEDIA_CHANNEL, assets: catalog }, '*');
      }
      if (asked === CHAT_READY && threads.size > 0) {
        window.postMessage({ source: CHAT_CHANNEL, threads: [...threads.values()] }, '*');
      }
    });

    window.postMessage({ source: MEDIA_CHANNEL, assets: [] }, '*');
  },
});
