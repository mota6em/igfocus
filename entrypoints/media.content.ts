import { MAX_PAYLOAD, MEDIA_CHANNEL, MEDIA_READY, harvest, type MediaAsset } from '@/src/config/media';

/**
 * The media sniffer, running in the page's own world.
 *
 * The download buttons could read what's on screen, and that is exactly the
 * mistake: what's on screen is a 640px re-encode picked for your viewport, and
 * a Reel's `<video>` carries a `blob:` URL that belongs to a MediaSource and
 * dies with it. The full-resolution URL for every one of them arrives in the
 * JSON Instagram fetched to build the page — so this reads the responses as
 * they go past and keeps a catalog of what was in them.
 *
 * It only reads. Nothing is blocked, rewritten, delayed or re-requested; a
 * failure anywhere in here has to leave Instagram working exactly as it was,
 * which is why every path is wrapped and none of them can throw into a caller.
 */
export default defineContentScript({
  matches: ['*://*.instagram.com/*'],
  runAt: 'document_start',
  world: 'MAIN',
  allFrames: true,
  matchOriginAsFallback: true,

  main() {
    // Everything seen so far, so the isolated world can start late — which it
    // routinely does — and still be handed the page it is already looking at.
    const catalog: MediaAsset[] = [];

    function publish(assets: MediaAsset[]) {
      if (assets.length === 0) return;
      catalog.push(...assets);
      if (catalog.length > 2000) catalog.splice(0, catalog.length - 2000);
      window.postMessage({ source: MEDIA_CHANNEL, assets }, '*');
    }

    function inspect(body: string) {
      try {
        if (!body || body.length > MAX_PAYLOAD) return;
        const start = body.slice(0, 64).trimStart();
        // Instagram prefixes some responses with `for (;;);` against JSON
        // hijacking, and streams others as one JSON object per line.
        const cleaned = body.replace(/^\s*for\s*\(;;\);/, '');
        if (!/^[[{]/.test(start) && !/^\s*[[{]/.test(cleaned)) return;

        for (const line of cleaned.split('\n')) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) continue;
          try {
            publish(harvest(JSON.parse(trimmed)));
          } catch {
            // Not JSON, or half a stream: the next line may still be.
          }
        }
      } catch {
        // A sniffer that throws is worse than a sniffer that misses.
      }
    }

    /* ── fetch ─────────────────────────────────────────────────────────── */

    const originalFetch = window.fetch;
    window.fetch = function patchedFetch(this: unknown, ...args: Parameters<typeof fetch>) {
      const response = originalFetch.apply(this as never, args);
      try {
        void response
          .then((result) => {
            try {
              // A clone, so Instagram's own reader still gets an unread body.
              const copy = result.clone();
              const type = copy.headers.get('content-type') ?? '';
              if (/json|javascript|text/i.test(type)) {
                void copy
                  .text()
                  .then(inspect)
                  .catch(() => {});
              }
            } catch {
              // A body that can't be cloned is one this can't read. Fine.
            }
            return result;
          })
          .catch(() => {});
      } catch {
        // fall through to the untouched promise
      }
      return response;
    } as typeof window.fetch;

    /* ── XMLHttpRequest ────────────────────────────────────────────────── */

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
            // responseText throws for some response types. Nothing to read.
          }
        });
      } catch {
        // fall through
      }
      return originalSend.apply(this, args);
    };

    /* ── the isolated world ────────────────────────────────────────────── */

    window.addEventListener('message', (event) => {
      if (event.source !== window) return;
      if ((event.data as { source?: string } | null)?.source !== MEDIA_READY) return;
      if (catalog.length === 0) return;
      window.postMessage({ source: MEDIA_CHANNEL, assets: catalog }, '*');
    });

    window.postMessage({ source: MEDIA_CHANNEL, assets: [] }, '*');
  },
});
