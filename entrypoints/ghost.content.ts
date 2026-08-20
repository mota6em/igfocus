import {
  GHOST_SIGNALS,
  SHARED_ENDPOINTS,
  urlFilterToRegExp,
  type GhostSignal,
} from '@/src/config/ghost';

/**
 * Ghost Mode's second half, running in the page's own world.
 *
 * declarativeNetRequest can block a request by URL, which is enough for the
 * REST receipts. It can't help with the calls Instagram batches through
 * `/api/graphql`, where a "mark this thread read" mutation travels down the
 * same URL as the query that fetched the messages — blocking that URL would
 * break the inbox. Those have to be told apart by payload, which means being
 * inside the page: a content script in the isolated world gets its own `fetch`,
 * not Instagram's.
 *
 * Everything here is written to fail open. A receipt that slips through is a
 * privacy miss; a message that never sends because a pattern was too greedy is
 * a broken app, and the second is worse.
 */

interface Matcher {
  id: string;
  urls: RegExp[];
  bodies: RegExp[];
  sockets: RegExp[];
}

const MATCHERS: Matcher[] = GHOST_SIGNALS.map((signal: GhostSignal) => ({
  id: signal.id,
  urls: signal.urlFilters.map(urlFilterToRegExp),
  bodies: signal.bodyPatterns,
  sockets: signal.socketPatterns,
}));

/** What Instagram gets back in place of a blocked receipt. */
const OK_BODY = '{"status":"ok"}';

export default defineContentScript({
  matches: ['*://*.instagram.com/*'],
  runAt: 'document_start',
  world: 'MAIN',

  main() {
    /**
     * Which signals are armed. Empty until the isolated-world script reports
     * the settings, so a page that loads before storage is read is left alone
     * — Instagram's bundle hasn't booted by then, let alone sent a receipt.
     */
    let active = new Set<string>();

    function armedFor(test: (matcher: Matcher) => boolean): boolean {
      if (active.size === 0) return false;
      return MATCHERS.some((matcher) => active.has(matcher.id) && test(matcher));
    }

    function blocksUrl(url: string): boolean {
      return armedFor((matcher) => matcher.urls.some((pattern) => pattern.test(url)));
    }

    function blocksBody(url: string, body: string): boolean {
      if (!body || !SHARED_ENDPOINTS.test(url)) return false;
      return armedFor((matcher) => matcher.bodies.some((pattern) => pattern.test(body)));
    }

    function blocksFrame(frame: string): boolean {
      return armedFor((matcher) => matcher.sockets.some((pattern) => pattern.test(frame)));
    }

    /* ── Reading request bodies ──────────────────────────────────────────
       Only the shapes that can be read without consuming the body the page
       is about to send. A Blob or a stream is passed through untouched
       rather than buffered — this sits in front of every upload on the
       site, including the ones that matter.                               */

    function readSyncBody(body: unknown): string {
      if (typeof body === 'string') return body;
      if (body instanceof URLSearchParams) return body.toString();
      if (body instanceof FormData) {
        const parts: string[] = [];
        body.forEach((value, key) => {
          parts.push(`${key}=${typeof value === 'string' ? value : '[file]'}`);
        });
        return parts.join('&');
      }
      return '';
    }

    /* ── fetch ───────────────────────────────────────────────────────── */

    // Bound: a bare `fetch()` call reaches this with no receiver, and an
    // unbound native fetch throws on an undefined `this`.
    const nativeFetch = window.fetch.bind(window);

    window.fetch = async function patchedFetch(
      input: RequestInfo | URL,
      init?: RequestInit,
    ): Promise<Response> {
      try {
        const url =
          typeof input === 'string'
            ? input
            : input instanceof URL
              ? input.href
              : input.url;

        if (blocksUrl(url)) return blockedResponse();

        let body = readSyncBody(init?.body);
        // A Request carries its body out of reach of `init`; a clone is the
        // only way to look without spending it.
        if (!body && input instanceof Request && input.body && SHARED_ENDPOINTS.test(url)) {
          body = await input.clone().text().catch(() => '');
        }
        if (blocksBody(url, body)) return blockedResponse();
      } catch {
        // Anything unexpected here means falling through to the real request.
      }

      return nativeFetch(input as RequestInfo, init);
    };

    function blockedResponse(): Response {
      return new Response(OK_BODY, {
        status: 200,
        statusText: 'OK',
        headers: { 'content-type': 'application/json; charset=utf-8' },
      });
    }

    /* ── XMLHttpRequest ──────────────────────────────────────────────────
       Still how a good deal of Instagram's `/api/v1/` traffic goes out, and
       the only transport where a block has to be *acted*: the page is
       holding a real XHR and will wait for its events forever otherwise. */

    interface TrackedXhr extends XMLHttpRequest {
      _igfUrl?: string;
    }

    const nativeOpen = XMLHttpRequest.prototype.open;
    const nativeSend = XMLHttpRequest.prototype.send;

    XMLHttpRequest.prototype.open = function patchedOpen(
      this: TrackedXhr,
      method: string,
      url: string | URL,
      ...rest: unknown[]
    ) {
      this._igfUrl = typeof url === 'string' ? url : url.href;
      // @ts-expect-error — forwarding the optional async/user/password tail.
      return nativeOpen.call(this, method, url, ...rest);
    };

    XMLHttpRequest.prototype.send = function patchedSend(
      this: TrackedXhr,
      body?: Document | XMLHttpRequestBodyInit | null,
    ) {
      const url = this._igfUrl ?? '';
      if (blocksUrl(url) || blocksBody(url, readSyncBody(body))) {
        resolveAsSuccess(this);
        return;
      }
      return nativeSend.call(this, body);
    };

    /**
     * Hands the page a finished, successful XHR that never left the browser.
     * The instance's own properties shadow the prototype getters, and the
     * events go out on a later task so listeners attached after `send()` —
     * the normal order — still see them.
     */
    function resolveAsSuccess(xhr: TrackedXhr) {
      const responseType = xhr.responseType;
      const payload =
        responseType === 'json' ? JSON.parse(OK_BODY) : responseType === 'blob' ? new Blob([OK_BODY]) : OK_BODY;

      for (const [name, value] of Object.entries({
        readyState: 4,
        status: 200,
        statusText: 'OK',
        responseURL: xhr._igfUrl ?? '',
        response: payload,
        responseText: responseType === '' || responseType === 'text' ? OK_BODY : '',
      })) {
        try {
          Object.defineProperty(xhr, name, { configurable: true, value });
        } catch {
          // A property that won't take is not worth failing the request over.
        }
      }

      setTimeout(() => {
        xhr.dispatchEvent(new Event('readystatechange'));
        xhr.dispatchEvent(new ProgressEvent('load'));
        xhr.dispatchEvent(new ProgressEvent('loadend'));
      }, 0);
    }

    /* ── sendBeacon ──────────────────────────────────────────────────────
       Where a "seen" goes when you close the tab, and the one transport that
       can't be retried — so it's also the one worth catching.             */

    const nativeSendBeacon = navigator.sendBeacon?.bind(navigator);

    if (nativeSendBeacon) {
      navigator.sendBeacon = function patchedSendBeacon(url: string | URL, data?: BodyInit | null) {
        const href = typeof url === 'string' ? url : url.href;
        // `true` means "queued", which is exactly what the page should believe.
        if (blocksUrl(href) || blocksBody(href, readSyncBody(data))) return true;
        return nativeSendBeacon(url, data);
      };
    }

    /* ── Realtime socket ─────────────────────────────────────────────────
       Typing indicators and read state mostly ride Instagram's MQTT-over-
       WebSocket connection rather than HTTP, and that connection also carries
       the messages themselves — so the socket stays open and single frames
       are dropped. Binary frames are passed through: guessing at compressed
       MQTT payloads would risk cutting a real message.                    */

    const nativeSocketSend = WebSocket.prototype.send;

    WebSocket.prototype.send = function patchedSocketSend(
      this: WebSocket,
      data: string | ArrayBufferLike | Blob | ArrayBufferView,
    ) {
      if (typeof data === 'string' && blocksFrame(data)) return;
      return nativeSocketSend.call(this, data);
    };

    /* ── Settings bridge ─────────────────────────────────────────────────
       The isolated world owns storage; this one owns the patches. A page
       could post the same message to disarm Ghost Mode, but a page can
       already do anything it likes in its own world — being here at all is
       the trade, and it's the only place the payloads are visible.        */

    window.addEventListener('message', (event) => {
      if (event.source !== window) return;
      const data = event.data as { source?: string; signals?: unknown } | null;
      if (data?.source !== 'igfocus:ghost:config') return;
      active = new Set(Array.isArray(data.signals) ? data.signals.map(String) : []);
    });

    // The two worlds start together with no guaranteed order, so this side
    // announces itself instead of assuming the first broadcast was heard.
    window.postMessage({ source: 'igfocus:ghost:ready' }, '*');
  },
});
