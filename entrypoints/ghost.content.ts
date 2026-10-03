import {
  GHOST_BLOCKED,
  GHOST_CHANNEL,
  GHOST_CONFIG,
  GHOST_READY,
  GHOST_SIGNALS,
  NEVER_BLOCK,
  SERIALIZED_GUARDS,
  SHARED_ENDPOINTS,
  serializeSignals,
  urlFilterToRegExp,
  type GhostSignal,
} from '@/src/config/ghost';
import { SAME_ORIGIN } from '@/src/config/harvest';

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
const OK_BODY = '{"status":"ok"}';
const CONFIG_GRACE_MS = 1500;
const MAX_SCAN = 128 * 1024;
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
      if (active[signals[index].id] && matches(signals[index].urls, url)) return signals[index].id;
    }
    if (!body || !shared.test(url)) return '';
    if (matches(never, url + '\n' + body)) return '';
    for (var scan = 0; scan < signals.length; scan += 1) {
      if (active[signals[scan].id] && matches(signals[scan].bodies, body)) return signals[scan].id;
    }
    return '';
  };

  var readBody = function (value: unknown): string {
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
          return request
            .clone()
            .text()
            .then(
              function (text: string) {
                var late = blocked(url, text.slice(0, config.maxScan));
                if (!late) return nativeFetch(input, init);
                stopped(late);
                return okResponse();
              },
              function () {
                return nativeFetch(input, init);
              },
            );
        }
        var hit = blocked(url, body);
        if (hit) {
          stopped(hit);
          return Promise.resolve(okResponse());
        }
      } catch (error) {
      }
      return nativeFetch(input, init);
    };
  }
  var channel: BroadcastChannel | null = null;
  try {
    channel = new BroadcastChannel(config.channel);
    channel.onmessage = function (event: MessageEvent) {
      var ids = event && event.data && (event.data as { signals?: unknown }).signals;
      if (Array.isArray(ids)) active = toSet(ids.map(String));
    };
  } catch (error) {
  }
  /* A worker has no window to tell; the page's half listens on the channel. */
  function stopped(kind: string) {
    try {
      if (channel) channel.postMessage({ blocked: 1, kind: kind });
    } catch (error) {
    }
  }
}

export default defineContentScript({
  matches: ['*://*.instagram.com/*'],
  runAt: 'document_start',
  world: 'MAIN',
  allFrames: true,
  matchOriginAsFallback: true,

  main() {
    let active = new Set<string>();
    let nonce = '';
    let configured = false;
    let announceConfigured: () => void = () => {};
    const firstConfig = new Promise<void>((resolve) => {
      announceConfigured = resolve;
    });
    function awaitConfig(): Promise<unknown> {
      if (configured) return Promise.resolve();
      return firstConfig;
    }

    setTimeout(() => {
      if (configured) return;
      configured = true;
      announceConfigured();
    }, CONFIG_GRACE_MS);

    function armedFor(test: (matcher: Matcher) => boolean): string {
      if (active.size === 0) return '';
      return MATCHERS.find((matcher) => active.has(matcher.id) && test(matcher))?.id ?? '';
    }

    function blocksUrl(url: string): string {
      return armedFor((matcher) => matcher.urls.some((pattern) => pattern.test(url)));
    }

    function blocksBody(url: string, body: string): string {
      if (!body || !SHARED_ENDPOINTS.test(url)) return '';
      if (NEVER_BLOCK.some((pattern) => pattern.test(`${url}\n${body}`))) return '';
      return armedFor((matcher) => matcher.bodies.some((pattern) => pattern.test(body)));
    }

    function blocksFrame(frame: string): string {
      if (!frame) return '';
      return armedFor((matcher) => matcher.sockets.some((pattern) => pattern.test(frame)));
    }
    /*
     * One message per stopped receipt, to the isolated world, which keeps
     * the count. The number is all that crosses: which endpoint, which
     * thread, which story stays in the page where it was.
     */
    const KINDS = new Set(GHOST_SIGNALS.map((signal) => signal.id));

    function stopped(kind: string, n = 1) {
      try {
        window.postMessage({ source: GHOST_BLOCKED, n, kind: KINDS.has(kind) ? kind : '' }, SAME_ORIGIN);
      } catch {
      }
    }

    function worthWaitingFor(url: string): boolean {
      if (SHARED_ENDPOINTS.test(url)) return true;
      return MATCHERS.some((matcher) => matcher.urls.some((pattern) => pattern.test(url)));
    }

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
      if (ArrayBuffer.isView(body)) return decodeSafely(body as ArrayBufferView);
      if (body instanceof ArrayBuffer) return decodeSafely(new Uint8Array(body));
      return '';
    }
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
        if (!configured && worthWaitingFor(url)) await awaitConfig();

        const byUrl = blocksUrl(url);
        if (byUrl) {
          stopped(byUrl);
          return blockedResponse();
        }

        let body = readSyncBody(init?.body);
        if (!body && input instanceof Request && input.body && SHARED_ENDPOINTS.test(url)) {
          body = await input
            .clone()
            .text()
            .then((text) => text.slice(0, MAX_SCAN))
            .catch(() => '');
        }
        const byBody = blocksBody(url, body);
        if (byBody) {
          stopped(byBody);
          return blockedResponse();
        }
      } catch {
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
      const hit = blocksUrl(url) || blocksBody(url, readSyncBody(body));
      if (hit) {
        stopped(hit);
        resolveAsSuccess(this);
        return;
      }
      return nativeSend.call(this, body);
    };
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
        }
      }

      setTimeout(() => {
        xhr.dispatchEvent(new Event('readystatechange'));
        xhr.dispatchEvent(new ProgressEvent('load'));
        xhr.dispatchEvent(new ProgressEvent('loadend'));
      }, 0);
    }

    const nativeSendBeacon = navigator.sendBeacon?.bind(navigator);

    if (nativeSendBeacon) {
      navigator.sendBeacon = function patchedSendBeacon(url: string | URL, data?: BodyInit | null) {
        const href = typeof url === 'string' ? url : url.href;
        const hit = blocksUrl(href) || blocksBody(href, readSyncBody(data));
        if (hit) {
          stopped(hit);
          return true;
        }
        return nativeSendBeacon(url, data);
      };
    }

    const nativeSocketSend = WebSocket.prototype.send;

    WebSocket.prototype.send = function patchedSocketSend(
      this: WebSocket,
      data: string | ArrayBufferLike | Blob | ArrayBufferView,
    ) {
      try {
        const hit = active.size > 0 ? blocksFrame(frameText(data)) : '';
        if (hit) {
          stopped(hit);
          return;
        }
      } catch {
      }
      return nativeSocketSend.call(this, data as never);
    };
    function frameText(data: unknown): string {
      if (typeof data === 'string') return data;
      if (ArrayBuffer.isView(data)) return decodeSafely(data as ArrayBufferView);
      if (data instanceof ArrayBuffer) return decodeSafely(new Uint8Array(data));
      return '';
    }

    const WORKER_CONFIG = {
      signals: serializeSignals(),
      shared: SERIALIZED_GUARDS.shared,
      never: SERIALIZED_GUARDS.never,
      channel: GHOST_CHANNEL,
      okBody: OK_BODY,
      maxScan: MAX_SCAN,
    };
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
            } finally {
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
    let channel: BroadcastChannel | null = null;
    try {
      channel = new BroadcastChannel(GHOST_CHANNEL);
      // The workers' receipts, forwarded so they are counted with the page's.
      channel.onmessage = (event: MessageEvent) => {
        const data = event.data as { blocked?: unknown; kind?: unknown } | null;
        const blocked = data?.blocked;
        if (typeof blocked === 'number' && blocked > 0) stopped(String(data?.kind ?? ''), blocked);
      };
    } catch {
      channel = null;
    }

    window.addEventListener('message', (event) => {
      if (event.source !== window) return;
      const data = event.data as { source?: string; nonce?: unknown; signals?: unknown } | null;
      if (data?.source !== GHOST_CONFIG) return;
      /*
       * Only the isolated world knows this frame's nonce. The first config to
       * carry one keeps the seat: a page script that wants Ghost Mode switched
       * back off has to beat the extension to a message it cannot see coming,
       * rather than post one of its own at any time.
       */
      const sent = typeof data.nonce === 'string' ? data.nonce : '';
      if (!sent || (nonce !== '' && sent !== nonce)) return;
      nonce = sent;
      active = new Set(Array.isArray(data.signals) ? data.signals.map(String) : []);
      configured = true;
      announceConfigured();
      try {
        channel?.postMessage({ signals: [...active] });
      } catch {
      }
    });
    window.postMessage({ source: GHOST_READY }, SAME_ORIGIN);
  },
});
