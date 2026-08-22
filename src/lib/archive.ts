import { dayKey, nameOf, threadStats, titleOf, type ChatThread } from '@/src/config/chat';

export interface ArchiveOptions {
  exportedAt?: number;
  locale?: string;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * JSON that is safe to sit inside a <script> block: `<` and `>` can never
 * close the tag, and the two Unicode line separators are legal in JSON but not
 * in a JavaScript string literal.
 */
export function embedJson(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export interface ArchiveData {
  title: string;
  exportedAt: number;
  viewerId: string;
  users: { id: string; name: string; handle: string }[];
  messages: {
    id: string;
    author: string;
    name: string;
    outgoing: boolean;
    kind: string;
    text: string;
    at: number;
    reactions: string[];
    reply?: { author: string; text: string };
  }[];
}

export function archiveData(thread: ChatThread, options: ArchiveOptions = {}): ArchiveData {
  return {
    title: titleOf(thread),
    exportedAt: options.exportedAt ?? Date.now(),
    viewerId: thread.viewerId,
    users: thread.users.map((user) => ({ id: user.id, name: user.name, handle: user.handle })),
    messages: thread.messages.map((message) => ({
      id: message.id,
      author: message.authorId,
      name: nameOf(thread, message.authorId),
      outgoing: message.authorId !== '' && message.authorId === thread.viewerId,
      kind: message.kind,
      text: message.text,
      at: message.at,
      reactions: message.reactions,
      ...(message.reply ? { reply: { author: nameOf(thread, message.reply.author), text: message.reply.text } } : {}),
    })),
  };
}

export function renderArchive(thread: ChatThread, options: ArchiveOptions = {}): string {
  const data = archiveData(thread, options);
  const stats = threadStats(thread);
  const title = data.title;
  const exported = new Date(data.exportedAt).toISOString().slice(0, 10);

  return `<!doctype html>
<html lang="en" data-theme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta name="generator" content="IGFocus">
<title>${escapeHtml(title)} — chat archive</title>
<style>${STYLE}</style>
</head>
<body>
<header class="top">
  <div class="bar">
    <div class="who">
      <span class="avatar" data-seed="${escapeHtml(title)}">${escapeHtml(initials(title))}</span>
      <span class="names">
        <span class="title">${escapeHtml(title)}</span>
        <span class="sub">${stats.messages} messages · ${stats.days} day${stats.days === 1 ? '' : 's'} · exported ${escapeHtml(exported)}</span>
      </span>
    </div>
    <div class="tools">
      <label class="field">
        <span class="sr">Search</span>
        <input id="q" type="search" placeholder="Search this chat  /" autocomplete="off" spellcheck="false">
      </label>
      <span id="hits" class="hits" hidden></span>
      <button id="prev" class="ghost" type="button" title="Previous match (Shift+Enter)" hidden>↑</button>
      <button id="next" class="ghost" type="button" title="Next match (Enter)" hidden>↓</button>
      <label class="field">
        <span class="sr">Jump to a day</span>
        <select id="days"></select>
      </label>
      <button id="theme" class="ghost" type="button" title="Light or dark (T)">◐</button>
      <button id="json" class="ghost" type="button" title="Download the raw messages as JSON">JSON</button>
    </div>
  </div>
  <div id="people" class="people"></div>
</header>

<main id="log" class="log" tabindex="-1"></main>

<footer class="bottom">
  <span id="count"></span>
  <span class="spacer"></span>
  <span>Archived with IGFocus · this file is self-contained and works offline</span>
</footer>

<noscript>
  <div class="noscript">
    <p>This archive is interactive with JavaScript on. The full transcript is below either way.</p>
    ${data.messages.map(plainRow).join('\n    ')}
  </div>
</noscript>

<script id="igf-data" type="application/json">${embedJson(data)}</script>
<script>${SCRIPT}</script>
</body>
</html>
`;
}

function initials(value: string): string {
  const words = value.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

function plainRow(message: ArchiveData['messages'][number]): string {
  const when = message.at > 0 ? new Date(message.at).toISOString().replace('T', ' ').slice(0, 16) : '';
  const body = message.text || `[${message.kind}]`;
  return `<p><b>${escapeHtml(message.name)}</b> <i>${escapeHtml(when)}</i><br>${escapeHtml(body)}</p>`;
}

const STYLE = `
*,*::before,*::after{box-sizing:border-box}
:root{
  --bg:#0b0d11;--panel:#12151b;--panel2:#171b23;--line:#242a35;
  --in:#1c212b;--out-a:#7c3aed;--out-b:#a855f7;
  --ink:#e9ecf2;--muted:#9aa4b5;--faint:#6d7688;--accent:#a855f7;--mark:#facc15;
  color-scheme:dark;
}
:root[data-theme="light"]{
  --bg:#f6f7fa;--panel:#ffffff;--panel2:#f0f2f6;--line:#e2e5ec;
  --in:#eceef3;--out-a:#7c3aed;--out-b:#9333ea;
  --ink:#14161c;--muted:#5b6472;--faint:#8b93a2;--accent:#7c3aed;--mark:#fde047;
  color-scheme:light;
}
html,body{margin:0;height:100%}
body{
  display:flex;flex-direction:column;background:var(--bg);color:var(--ink);
  font:15px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Inter,"Helvetica Neue",Arial,sans-serif;
  -webkit-font-smoothing:antialiased;
}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.top{position:sticky;top:0;z-index:5;background:color-mix(in srgb,var(--panel) 92%,transparent);backdrop-filter:blur(10px);border-bottom:1px solid var(--line)}
.bar{display:flex;flex-wrap:wrap;gap:12px;align-items:center;padding:12px 18px;max-width:1100px;margin:0 auto;width:100%}
.who{display:flex;align-items:center;gap:12px;min-width:0;flex:1}
.names{display:flex;flex-direction:column;min-width:0}
.title{font-weight:650;font-size:16px;letter-spacing:-.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sub{color:var(--muted);font-size:12px}
.avatar{
  display:grid;place-items:center;flex:0 0 auto;width:38px;height:38px;border-radius:50%;
  background:linear-gradient(135deg,var(--out-a),var(--out-b));color:#fff;font-weight:650;font-size:13px;letter-spacing:.02em;
}
.tools{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.field{display:flex}
input[type="search"],select{
  appearance:none;background:var(--panel2);color:var(--ink);border:1px solid var(--line);
  border-radius:10px;padding:8px 11px;font:inherit;font-size:13px;min-width:0;
}
input[type="search"]{width:230px}
select{max-width:190px}
input[type="search"]:focus-visible,select:focus-visible,button:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.ghost{
  background:var(--panel2);color:var(--ink);border:1px solid var(--line);border-radius:10px;
  padding:8px 11px;font:inherit;font-size:13px;cursor:pointer;line-height:1;
}
.ghost:hover{border-color:var(--accent)}
.hits{color:var(--muted);font-size:12px;white-space:nowrap}
.people{display:flex;gap:6px;flex-wrap:wrap;padding:0 18px 12px;max-width:1100px;margin:0 auto;width:100%}
.chip{
  background:transparent;color:var(--muted);border:1px solid var(--line);border-radius:999px;
  padding:5px 11px;font:inherit;font-size:12px;cursor:pointer;
}
.chip:hover{color:var(--ink);border-color:var(--accent)}
.chip[aria-pressed="true"]{background:var(--accent);border-color:var(--accent);color:#fff}
.log{flex:1;overflow-y:auto;padding:18px 18px 40px;scroll-behavior:smooth}
.inner{max-width:1100px;margin:0 auto;display:flex;flex-direction:column;gap:2px}
.day{align-self:center;margin:18px 0 10px;padding:5px 12px;border-radius:999px;background:var(--panel2);border:1px solid var(--line);color:var(--muted);font-size:11.5px;letter-spacing:.02em;position:sticky;top:6px;z-index:2}
.row{display:flex;gap:10px;align-items:flex-end;margin-top:2px}
.row.start{margin-top:14px}
.row.out{flex-direction:row-reverse}
.row .avatar{width:28px;height:28px;font-size:11px;opacity:.95}
.row .avatar.hidden{visibility:hidden}
.stack{display:flex;flex-direction:column;max-width:min(680px,74%);min-width:0}
.row.out .stack{align-items:flex-end}
.name{color:var(--muted);font-size:12px;margin:0 4px 3px}
.bubble{
  position:relative;padding:9px 13px;border-radius:18px;background:var(--in);
  word-wrap:break-word;overflow-wrap:anywhere;white-space:pre-wrap;
}
.row.start .bubble{border-top-left-radius:6px}
.row.out.start .bubble{border-top-left-radius:18px;border-top-right-radius:6px}
.row.out .bubble{background:linear-gradient(135deg,var(--out-a),var(--out-b));color:#fff}
.bubble.attachment{display:flex;align-items:center;gap:8px;color:var(--muted);font-style:italic}
.row.out .bubble.attachment{color:rgba(255,255,255,.85)}
.reply{display:block;margin:-2px 0 6px;padding:6px 9px;border-inline-start:3px solid var(--accent);border-radius:8px;background:rgba(127,127,127,.14);font-size:13px;color:var(--muted)}
.row.out .reply{color:rgba(255,255,255,.9)}
.reply b{display:block;font-weight:600;font-size:11.5px;opacity:.85}
.time{color:var(--faint);font-size:11px;margin:3px 4px 0;opacity:0;transition:opacity .12s}
.row:hover .time,.row.pinned .time{opacity:1}
.reactions{display:flex;gap:4px;margin:3px 4px 0}
.reaction{background:var(--panel2);border:1px solid var(--line);border-radius:999px;padding:1px 7px;font-size:12px}
.event{align-self:center;margin:10px 0;color:var(--muted);font-size:12.5px;text-align:center;max-width:70%}
mark{background:var(--mark);color:#111;border-radius:3px;padding:0 1px}
.row.hit .bubble{box-shadow:0 0 0 2px var(--accent)}
.empty{margin:60px auto;text-align:center;color:var(--muted);max-width:420px}
.bottom{display:flex;gap:12px;align-items:center;padding:10px 18px;border-top:1px solid var(--line);background:var(--panel);color:var(--faint);font-size:12px}
.spacer{flex:1}
.noscript{max-width:800px;margin:0 auto;padding:20px}
@media (max-width:640px){
  .stack{max-width:84%}
  input[type="search"]{width:150px}
}
@media (prefers-reduced-motion:reduce){.log{scroll-behavior:auto}}
`;

/**
 * The archive's own script. Written to build every node with the DOM API and
 * never with innerHTML: the text in here came out of someone's messages, and
 * the one promise this file makes is that opening it can only ever show you
 * the conversation.
 */
const SCRIPT = `
(function () {
  var data = JSON.parse(document.getElementById('igf-data').textContent);
  var log = document.getElementById('log');
  var input = document.getElementById('q');
  var hits = document.getElementById('hits');
  var prev = document.getElementById('prev');
  var next = document.getElementById('next');
  var days = document.getElementById('days');
  var people = document.getElementById('people');
  var count = document.getElementById('count');
  var state = { query: '', author: '', matches: [], at: -1 };

  var KIND_LABEL = {
    photo: 'Photo', video: 'Video', audio: 'Voice message', gif: 'GIF',
    share: 'Shared post', link: 'Link', like: 'Like', unsupported: 'Unsupported message'
  };

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function initials(value) {
    var words = String(value || '?').trim().split(/\\s+/).filter(Boolean);
    if (!words.length) return '?';
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return (words[0][0] + words[words.length - 1][0]).toUpperCase();
  }

  function hue(value) {
    var total = 0;
    var text = String(value || '');
    for (var i = 0; i < text.length; i += 1) total = (total * 31 + text.charCodeAt(i)) % 360;
    return total;
  }

  function avatarFor(message) {
    var node = el('span', 'avatar', initials(message.name));
    if (!message.outgoing) {
      var h = hue(message.author || message.name);
      node.style.background = 'linear-gradient(135deg,hsl(' + h + ' 62% 46%),hsl(' + ((h + 40) % 360) + ' 62% 38%))';
    }
    return node;
  }

  function dayKey(at) {
    if (!at) return 'unknown';
    var d = new Date(at);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function dayLabel(at) {
    if (!at) return 'Date unknown';
    try {
      return new Date(at).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    } catch (error) { return dayKey(at); }
  }

  function timeLabel(at) {
    if (!at) return '';
    try {
      return new Date(at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
    } catch (error) { return ''; }
  }

  function bodyOf(message) {
    if (message.text) return message.text;
    return KIND_LABEL[message.kind] || 'Message';
  }

  function matches(message) {
    if (state.author && message.author !== state.author) return false;
    if (!state.query) return true;
    var haystack = (bodyOf(message) + ' ' + message.name).toLowerCase();
    return haystack.indexOf(state.query) !== -1;
  }

  function withHighlight(parent, text) {
    if (!state.query) { parent.appendChild(document.createTextNode(text)); return; }
    var lower = text.toLowerCase();
    var from = 0;
    var found = lower.indexOf(state.query, from);
    if (found === -1) { parent.appendChild(document.createTextNode(text)); return; }
    while (found !== -1) {
      if (found > from) parent.appendChild(document.createTextNode(text.slice(from, found)));
      parent.appendChild(el('mark', '', text.slice(found, found + state.query.length)));
      from = found + state.query.length;
      found = lower.indexOf(state.query, from);
    }
    if (from < text.length) parent.appendChild(document.createTextNode(text.slice(from)));
  }

  function messageNode(message, startsRun, group) {
    if (message.kind === 'event') {
      var event = el('div', 'event');
      withHighlight(event, bodyOf(message));
      return event;
    }

    var row = el('div', 'row' + (message.outgoing ? ' out' : '') + (startsRun ? ' start' : ''));
    row.setAttribute('data-id', message.id);
    row.setAttribute('data-at', String(message.at));

    var avatar = avatarFor(message);
    if (!startsRun) avatar.className += ' hidden';
    row.appendChild(avatar);

    var stack = el('div', 'stack');
    if (startsRun && group && !message.outgoing) stack.appendChild(el('div', 'name', message.name));

    var bubble = el('div', 'bubble' + (message.text ? '' : ' attachment'));
    if (message.reply) {
      var quote = el('span', 'reply');
      quote.appendChild(el('b', '', message.reply.author));
      quote.appendChild(document.createTextNode(message.reply.text || 'Attachment'));
      bubble.appendChild(quote);
    }
    withHighlight(bubble, bodyOf(message));
    stack.appendChild(bubble);

    if (message.reactions && message.reactions.length) {
      var reactions = el('div', 'reactions');
      message.reactions.forEach(function (glyph) { reactions.appendChild(el('span', 'reaction', glyph)); });
      stack.appendChild(reactions);
    }

    var time = el('div', 'time', timeLabel(message.at));
    if (time.textContent) stack.appendChild(time);

    row.appendChild(stack);
    return row;
  }

  function render() {
    var visible = data.messages.filter(matches);
    var group = data.users.length > 2;
    var inner = el('div', 'inner');
    var lastDay = '';
    var lastAuthor = '';
    var lastAt = 0;
    var seenDays = [];

    visible.forEach(function (message) {
      var key = dayKey(message.at);
      if (key !== lastDay) {
        var divider = el('div', 'day', dayLabel(message.at));
        divider.setAttribute('data-day', key);
        inner.appendChild(divider);
        seenDays.push({ key: key, label: dayLabel(message.at) });
        lastDay = key;
        lastAuthor = '';
        lastAt = 0;
      }
      var startsRun = message.author !== lastAuthor || (message.at && lastAt && message.at - lastAt > 300000);
      inner.appendChild(messageNode(message, startsRun, group));
      lastAuthor = message.author;
      lastAt = message.at;
    });

    log.textContent = '';
    if (!visible.length) {
      var empty = el('div', 'empty');
      empty.appendChild(el('p', '', data.messages.length ? 'Nothing matches that.' : 'This archive has no messages in it.'));
      log.appendChild(empty);
    } else {
      log.appendChild(inner);
    }

    days.textContent = '';
    days.appendChild(new Option('Jump to a day…', ''));
    seenDays.forEach(function (day) { days.appendChild(new Option(day.label, day.key)); });

    state.matches = state.query ? Array.prototype.slice.call(log.querySelectorAll('.row, .event')) : [];
    state.at = -1;
    var many = visible.length === 1 ? '1 message' : visible.length + ' messages';
    count.textContent = state.query || state.author
      ? many + ' shown of ' + data.messages.length
      : many;
    hits.hidden = !state.query;
    prev.hidden = !state.query;
    next.hidden = !state.query;
    hits.textContent = visible.length + (visible.length === 1 ? ' result' : ' results');
  }

  function step(direction) {
    if (!state.matches.length) return;
    state.at = (state.at + direction + state.matches.length) % state.matches.length;
    state.matches.forEach(function (node) { node.classList.remove('hit'); });
    var target = state.matches[state.at];
    target.classList.add('hit');
    if (target.scrollIntoView) target.scrollIntoView({ block: 'center' });
    hits.textContent = (state.at + 1) + ' of ' + state.matches.length;
  }

  function buildPeople() {
    var all = el('button', 'chip', 'Everyone');
    all.type = 'button';
    all.setAttribute('data-author', '');
    people.appendChild(all);
    var counts = {};
    data.messages.forEach(function (message) {
      counts[message.author] = (counts[message.author] || 0) + 1;
    });
    var seen = {};
    data.messages.forEach(function (message) {
      if (!message.author || seen[message.author]) return;
      seen[message.author] = true;
      var chip = el('button', 'chip', message.name + ' · ' + counts[message.author]);
      chip.type = 'button';
      chip.setAttribute('data-author', message.author);
      people.appendChild(chip);
    });
    syncChips();
  }

  function syncChips() {
    Array.prototype.forEach.call(people.querySelectorAll('.chip'), function (chip) {
      chip.setAttribute('aria-pressed', String(chip.getAttribute('data-author') === state.author));
    });
  }

  function setTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    try { localStorage.setItem('igfocus-archive-theme', theme); } catch (error) {}
  }

  input.addEventListener('input', function () {
    state.query = input.value.trim().toLowerCase();
    render();
  });

  input.addEventListener('keydown', function (event) {
    if (event.key === 'Enter') { event.preventDefault(); step(event.shiftKey ? -1 : 1); }
    if (event.key === 'Escape') { input.value = ''; state.query = ''; render(); }
  });

  next.addEventListener('click', function () { step(1); });
  prev.addEventListener('click', function () { step(-1); });

  people.addEventListener('click', function (event) {
    var chip = event.target.closest ? event.target.closest('.chip') : null;
    if (!chip) return;
    var author = chip.getAttribute('data-author');
    state.author = state.author === author ? '' : author;
    syncChips();
    render();
  });

  days.addEventListener('change', function () {
    var key = days.value;
    if (!key) return;
    var target = log.querySelector('[data-day="' + key + '"]');
    if (target && target.scrollIntoView) target.scrollIntoView({ block: 'start' });
  });

  document.getElementById('theme').addEventListener('click', function () {
    setTheme(document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light');
  });

  document.getElementById('json').addEventListener('click', function () {
    var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = (data.title || 'chat').replace(/[^\\w.-]+/g, '_') + '.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
  });

  document.addEventListener('keydown', function (event) {
    if (event.target === input) return;
    if (event.key === '/') { event.preventDefault(); input.focus(); }
    if (event.key === 't' || event.key === 'T') {
      setTheme(document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light');
    }
  });

  try {
    var saved = localStorage.getItem('igfocus-archive-theme');
    if (saved) document.documentElement.setAttribute('data-theme', saved);
  } catch (error) {}

  buildPeople();
  render();
  log.scrollTop = log.scrollHeight;
  window.IGFocusArchive = { data: data, render: render, state: state };
})();
`;
