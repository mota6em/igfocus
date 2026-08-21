import {
  GHOST_CHANNEL,
  GHOST_SIGNALS,
  NEVER_BLOCK,
  SERIALIZED_GUARDS,
  SHARED_ENDPOINTS,
  serializeSignals,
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
 * Four transports carry a receipt, and all four are covered here:
 *
 *   `fetch` / `XMLHttpRequest`  the ordinary API calls
 *   `navigator.sendBeacon`      the ones sent as the tab closes
 *   `WebSocket.send`            typing and presence, over MQTT — binary, so
 *                               the frame is scanned as bytes, not as text
 *   worker `fetch`              Instagram confirms a read receipt a second
 *                               time from inside a SharedWorker, which has its
 *                               own global scope and never saw the patch above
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
  urls: [...signal.urlFilters.map(urlFilterToRegExp), ...(signal.urlPatterns ?? [])],
  bodies: signal.bodyPatterns,
  sockets: signal.socketPatterns,
}));

/** What Instagram gets back in place of a blocked receipt. */
const OK_BODY = '{"status":"ok"}';

/** How long a request will wait for the settings, on the off chance it beat them. */
const CONFIG_GRACE_MS = 1500;

/**
 * How much of a payload is ever looked at.
 *
 * Every marker worth finding sits in the first few hundred bytes — a form
 * body's field names, a GraphQL request's friendly name, an MQTT packet's
 * topic. Without a cap this code would decode and scan whole media uploads, on
 * the one code path that sits in front of every request Instagram makes.
 */
const MAX_SCAN = 128 * 1024;

/**
 * The interceptor Instagram's own workers run.
 *
 * Stringified and loaded from a blob, so it must not reference a single thing
 * outside its own argument — no imports, no closure, and no syntax a bundler
 * might rewrite into a shared helper, which is why it is written in plain
 * `var`/`function` ES5. Everything it needs arrives as JSON and is rebuilt into
 * regular expressions on the inside.
 */
function workerInterceptor(config: {
  active: string[];
  signals: { id: string; urls: string[]; bodies: string[] }[];
  shared: string;
  never: string[];
  channel: string;
  okBody: string;
  maxScan: number;
}) {
  var scope = self as unknown as Record<string, unknown>;
  if (scope.__igfGhost) return;
  scope.__igfGhost = true;

  var toSet = function (ids: string[]) {
    var map: Record<string, boolean> = {};
    for (var index = 0; index < ids.length; index += 1) map[String(ids[index])] = true;
    return map;
  };

  var compile = function (sources: string[]) {
    return sources.map(function (source) {
      return new RegExp(source, 'i');
    });
  };

  var active = toSet(config.active);
  var shared = new RegExp(config.shared, 'i');
  var never = compile(config.never);
  var signals = config.signals.map(function (signal) {
    return { id: signal.id, urls: compile(signal.urls), bodies: compile(signal.bodies) };
  });

  var matches = function (list: RegExp[], value: string) {
    for (var index = 0; index < list.length; index += 1) {
      if (list[index].test(value)) return true;
    }
    return false;
  };

  var blocked = function (url: string, body: string) {
    for (var index = 0; index < signals.length; index += 1) {
      if (active[signals[index].id] && matches(signals[index].urls, url)) return true;
    }
    if (!body || !shared.test(url)) return false;
    if (matches(never, url + '\n' + body)) return false;
    for (var scan = 0; scan < signals.length; scan += 1) {
      if (active[signals[scan].id] && matches(signals[scan].bodies, body)) return true;
    }
    return false;
  };

  var readBody = function (value: unknown): string {
    // Same cap as the page's copy: never decode a whole upload to find a field
    // name that lives in the first few hundred bytes.
    var limit = config.maxScan;
    if (typeof value === 'string') return value.slice(0, limit);
    try {
      if (typeof URLSearchParams !== 'undefined' && value instanceof URLSearchParams) {
        return value.toString().slice(0, limit);
      }
      var bytes = null;
      if (typeof ArrayBuffer !== 'undefined' && ArrayBuffer.isView(value)) {
        var view = value as ArrayBufferView;
        bytes = new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
      } else if (typeof ArrayBuffer !== 'undefined' && value instanceof ArrayBuffer) {
        bytes = new Uint8Array(value);
      }
      if (bytes) {
        return new TextDecoder('utf-8', { fatal: false }).decode(
          bytes.byteLength > limit ? bytes.subarray(0, limit) : bytes,
        );
      }
    } catch (error) {
      return '';
    }
    return '';
  };

  var okResponse = function () {
    return new Response(config.okBody, {
      status: 200,
      statusText: 'OK',
      headers: { 'content-type': 'application/json; charset=utf-8' },
    });
  };

  var hasFetch = typeof scope.fetch === 'function';
  var nativeFetch = (hasFetch ? (scope.fetch as typeof fetch).bind(scope) : null) as typeof fetch;
  if (hasFetch) {
    scope.fetch = function (input: RequestInfo | URL, init?: RequestInit) {
      try {
        var request = input as Request;
        var url =
          typeof input === 'string' ? input : request && request.url ? request.url : String(input);
        var body = readBody(init && init.body);
        if (!body && request && typeof request.clone === 'function' && request.body && shared.test(url)) {
          // A Request carries its body out of reach of `init`; reading a clone
          // is the only way to look without spending it.
          return request
            .clone()
            .text()
            .then(
              function (text: string) {
                return blocked(url, text.slice(0, config.maxScan)) ? okResponse() : nativeFetch(input, init);
              },
              function () {
                return nativeFetch(input, init);
              },
            );
        }
        if (blocked(url, body)) return Promise.resolve(okResponse());
      } catch (error) {
        // Anything unexpected means falling through to the real request.
      }
      return nativeFetch(input, init);
    };
  }

  // Settings can change while the page is open, and a worker has no storage
  // and no `window` to be posted to. BroadcastChannel reaches both.
  try {
    var channel = new BroadcastChannel(config.channel);
    channel.onmessage = function (event: MessageEvent) {
      var ids = event && event.data && (event.data as { signals?: unknown }).signals;
      if (Array.isArray(ids)) active = toSet(ids.map(String));
    };
  } catch (error) {
    // No channel: the worker keeps the settings it was built with.
  }
}

export default defineContentScript({
  matches: ['*://*.instagram.com/*'],
  runAt: 'document_start',
  world: 'MAIN',
  // Instagram can reach a pristine `fetch` through a same-origin frame, so the
  // patches have to exist in every frame rather than only the top one.
  allFrames: true,
  matchOriginAsFallback: true,

  main() {
    /**
     * Which signals are armed. Empty until the isolated-world script reports
     * the settings — which is a storage read away, so anything that manages to
     * fire first waits for it rather than sailing past a disarmed patch.
     */
    let active = new Set<string>();
    let configured = false;
    let announceConfigured: () => void = () => {};
    const firstConfig = new Promise<void>((resolve) => {
      announceConfigured = resolve;
    });

    /**
     * Resolves as soon as the settings land, or gives up and fails open.
     *
     * The grace period is armed once, not per request: if the isolated world
     * never answers — an extension reload leaves this script running with
     * nothing on the other end — the first timeout settles it for good rather
     * than putting a second and a half in front of every call Instagram makes
     * for the rest of the page's life.
     */
    function awaitConfig(): Promise<unknown> {
      if (configured) return Promise.resolve();
      return firstConfig;
    }

    setTimeout(() => {
      if (configured) return;
      // Nothing arrived. Nothing is armed, and nothing waits again.
      configured = true;
      announceConfigured();
    }, CONFIG_GRACE_MS);

    function armedFor(test: (matcher: Matcher) => boolean): boolean {
      if (active.size === 0) return false;
      return MATCHERS.some((matcher) => active.has(matcher.id) && test(matcher));
    }

    function blocksUrl(url: string): boolean {
      return armedFor((matcher) => matcher.urls.some((pattern) => pattern.test(url)));
    }

    function blocksBody(url: string, body: string): boolean {
      if (!body || !SHARED_ENDPOINTS.test(url)) return false;
      // The guard runs first and wins: a payload that is also sending
      // something is never dropped, whatever receipt is riding along with it.
      if (NEVER_BLOCK.some((pattern) => pattern.test(`${url}\n${body}`))) return false;
      return armedFor((matcher) => matcher.bodies.some((pattern) => pattern.test(body)));
    }

    function blocksFrame(frame: string): boolean {
      if (!frame) return false;
      return armedFor((matcher) => matcher.sockets.some((pattern) => pattern.test(frame)));
    }

    /** Cheap pre-filter: is this request the sort the settings could apply to? */
    function worthWaitingFor(url: string): boolean {
      if (SHARED_ENDPOINTS.test(url)) return true;
      return MATCHERS.some((matcher) => matcher.urls.some((pattern) => pattern.test(url)));
    }

    /* ── Reading request bodies ──────────────────────────────────────────
       Only the shapes that can be read without consuming the body the page
       is about to send. A Blob or a stream is passed through untouched
       rather than buffered — this sits in front of every upload on the
       site, including the ones that matter.                               */

    const decoder = new TextDecoder('utf-8', { fatal: false });

    function decodeSafely(view: ArrayBufferView): string {
      try {
        const bytes = new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
        return decoder.decode(bytes.byteLength > MAX_SCAN ? bytes.subarray(0, MAX_SCAN) : bytes);
      } catch {
        return '';
      }
    }

    function readSyncBody(body: unknown): string {
      if (typeof body === 'string') return body.length > MAX_SCAN ? body.slice(0, MAX_SCAN) : body;
      if (body instanceof URLSearchParams) return body.toString().slice(0, MAX_SCAN);
      if (body instanceof FormData) {
        const parts: string[] = [];
        body.forEach((value, key) => {
          parts.push(`${key}=${typeof value === 'string' ? value : '[file]'}`);
        });
        return parts.join('&');
      }
      // Binary payloads are readable without being consumed, unlike a stream.
      if (ArrayBuffer.isView(body)) return decodeSafely(body as ArrayBufferView);
      if (body instanceof ArrayBuffer) return decodeSafely(new Uint8Array(body));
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

        // Instagram's bundle boots long after storage resolves, so this
        // practically never waits — but a receipt is not worth losing to a
        // millisecond, and only API calls are ever held up.
        if (!configured && worthWaitingFor(url)) await awaitConfig();

        if (blocksUrl(url)) return blockedResponse();

        let body = readSyncBody(init?.body);
        // A Request carries its body out of reach of `init`; a clone is the
        // only way to look without spending it.
        if (!body && input instanceof Request && input.body && SHARED_ENDPOINTS.test(url)) {
          body = await input
            .clone()
            .text()
            .then((text) => text.slice(0, MAX_SCAN))
            .catch(() => '');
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
       Typing indicators and presence ride Instagram's MQTT-over-WebSocket
       connection rather than HTTP, and that connection also carries the
       messages themselves — so the socket stays open and single frames are
       dropped.

       Those frames are binary. Testing only `typeof data === 'string'` meant
       this patch had never once fired on a real Instagram connection; the
       bytes are scanned instead. An MQTT packet keeps its topic as plain
       UTF-8 ahead of the payload, so the marker stays legible even when what
       follows it is compressed. A Blob can't be read without going async and
       is passed through: a dropped message is worse than a missed beacon. */

    const nativeSocketSend = WebSocket.prototype.send;

    WebSocket.prototype.send = function patchedSocketSend(
      this: WebSocket,
      data: string | ArrayBufferLike | Blob | ArrayBufferView,
    ) {
      try {
        if (active.size > 0 && blocksFrame(frameText(data))) return;
      } catch {
        // Unreadable frame: send it.
      }
      return nativeSocketSend.call(this, data as never);
    };

    /** As much of a frame as can be read synchronously. Blobs cannot be. */
    function frameText(data: unknown): string {
      if (typeof data === 'string') return data;
      if (ArrayBuffer.isView(data)) return decodeSafely(data as ArrayBufferView);
      if (data instanceof ArrayBuffer) return decodeSafely(new Uint8Array(data));
      return '';
    }

    /* ── Instagram's own workers ─────────────────────────────────────────
       The DM read receipt is sent twice: once from the page, and once more as
       a confirmation from the SharedWorker that backs the inbox. That second
       one never touched any of the patches above — a worker has its own
       global scope and its own `fetch` — which is why blocking the first one
       still left "Seen" showing.

       So the worker is booted through a shim: a blob that installs the same
       interceptor and then pulls in the real bundle. A blob URL keeps the
       page's origin, so the worker's own `location.origin`, its cookies and
       its network access are all unchanged; only its `fetch` is no longer
       pristine.

       The cost is that a shimmed SharedWorker is keyed to a blob URL, so two
       tabs no longer share one instance. That is why it only happens while a
       signal that needs it is armed — with Ghost Mode off, Instagram gets its
       untouched constructor and nothing about the page changes.            */

    const WORKER_CONFIG = {
      signals: serializeSignals(),
      shared: SERIALIZED_GUARDS.shared,
      never: SERIALIZED_GUARDS.never,
      channel: GHOST_CHANNEL,
      okBody: OK_BODY,
      maxScan: MAX_SCAN,
    };

    /** Also true before the settings arrive: the shim is inert until armed. */
    function needsWorkerShim(): boolean {
      return !configured || active.has('blockDmSeen') || active.has('blockStorySeen');
    }

    function isModuleWorker(options: unknown): boolean {
      return (
        typeof options === 'object' &&
        options !== null &&
        (options as { type?: string }).type === 'module'
      );
    }

    function shimUrl(script: string | URL, module: boolean): string | null {
      try {
        const absolute = new URL(String(script), location.href).href;
        const config = { ...WORKER_CONFIG, active: [...active] };
        // The shim is whichever kind of worker Instagram asked for, so the
        // bundle behind it loads exactly as it would have: `import` for a
        // module worker, `importScripts` for a classic one.
        const loader = module
          ? `import(${JSON.stringify(absolute)});`
          : `importScripts(${JSON.stringify(absolute)});`;
        const source = `(${workerInterceptor.toString()})(${JSON.stringify(config)});\n${loader}`;
        return URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
      } catch {
        return null;
      }
    }

    type AnyWorkerCtor = {
      new (script: string | URL, options?: unknown): object;
      prototype: object;
    };

    function wrapWorkerConstructor(Native: AnyWorkerCtor): AnyWorkerCtor {
      const patched = function (this: unknown, script: string | URL, options?: unknown) {
        if (needsWorkerShim()) {
          const module = isModuleWorker(options);
          const url = shimUrl(script, module);
          if (url) {
            try {
              return new Native(url, options);
            } catch {
              // A CSP that refuses blob workers, or a bundle that will not
              // load this way: fall back rather than break the inbox.
            } finally {
              // The script has already been fetched by the time the
              // constructor returns; the handle is only leaked otherwise.
              setTimeout(() => URL.revokeObjectURL(url), 60_000);
            }
          }
        }
        return new Native(script, options);
      } as unknown as AnyWorkerCtor;

      patched.prototype = Native.prototype;
      return patched;
    }

    if (typeof Worker === 'function') {
      window.Worker = wrapWorkerConstructor(
        Worker as unknown as AnyWorkerCtor,
      ) as unknown as typeof Worker;
    }
    if (typeof SharedWorker === 'function') {
      window.SharedWorker = wrapWorkerConstructor(
        SharedWorker as unknown as AnyWorkerCtor,
      ) as unknown as typeof SharedWorker;
    }

    /** Workers already running are re-armed over the channel instead. */
    let channel: BroadcastChannel | null = null;
    try {
      channel = new BroadcastChannel(GHOST_CHANNEL);
    } catch {
      channel = null;
    }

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
      configured = true;
      announceConfigured();
      try {
        channel?.postMessage({ signals: [...active] });
      } catch {
        // A closed channel is not worth failing over.
      }
    });

    // The two worlds start together with no guaranteed order, so this side
    // announces itself instead of assuming the first broadcast was heard.
    window.postMessage({ source: 'igfocus:ghost:ready' }, '*');
  },
});
