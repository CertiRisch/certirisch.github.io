// UW-preview: the page (ADR 0070 §28). It renders the core's own layouts (`text`, `details`) of the tool's
// structured result and composes no mathematical wording (§27). Its own words are only about running: loading,
// running, stopped, the time limit.
const LIMIT_MS = 60_000;
// Versions (the lead's design v0, 2026-12-20): web/finish_site.py fills in this release's build and its worker's
// content-hashed name, so this page loads only its own release's worker. The handshake is the backstop: a worker
// whose messages do not carry this build (an older release's), or one that cannot load, ends in the reload line.
const BUILD = '46883c30c95b';
const WORKER = 'worker.5fcb1db68a1e.js';
const RELOAD = 'CertiRisch has been updated. Please reload the page.';
const CHECK_BUILD = true;   // false only in web/parity/pairing.mjs's negative control
// the 60 s stop while C7a's class runs work (the worker's stage note; the lead's wording, 2026-12-20): C7a's own
// budget (3/4 of the command line's --time-limit) needs processes, which a Web Worker has not
const C7A_STOP = `Stopped after ${LIMIT_MS / 1000} s while CertiRisch's algebraic-curve runs were working on this ` +
  'integral; some take longer. The command-line tool allows a longer time limit.';
const EXAMPLES = ['x*exp(x)', '1/(x^2 - 1)', 'x/(x^2+2*x+5)', '1/(x^4+1)', '1/(2+cos(x))', 'tan(x)',
  'exp(x^2)', 't^2 dt', 'sqrt(1 - x^2)'];
// named examples: the button shows the name and runs the input (Chebyshev's and the lemniscate's stories are in the
// tutorial; Abelian shows the typed-curve syntax `… where F(x, y) = 0` on a curve no single radical gives, the
// holomorphic differential dx/F_y of a smooth cubic; the lead, 2026-12-20; Bring radical: the real root y of the
// Bring–Jerrard quintic y⁵ + y = x, which no radicals express, integrated along each real branch; the lead, 2026-12-22;
// exp(x)*sqrt(x^3+1): exp with a square root, not elementary (ADR 0079, the route mix1; the lead, 2026-12-26);
// new in Preview.6, each proved as printed: a root with a letter, a root written out (2^(1/4)), a sum over roots (the lead, 2026-12-30)
const NAMED = [['Chebyshev', 'x/sqrt(x^4 + 10*x^2 - 96*x - 71)'], ['Lemniscate', '1/sqrt(1 - x^4)'],
  ['Abelian', '1/(3*y^2 + 1) where y^3 + y = x^3 + 1'], ['Bring radical', 'y where y^5 + y = x'],
  ['exp(x)*sqrt(x^3+1)', 'exp(x)*sqrt(x^3+1)'],
  ['x/sqrt(x^2 + a)', 'x/sqrt(x^2 + a)'], ['1/(x^4 - 2)', '1/(x^4 - 2)'], ['1/(x^3 + x + 1)', '1/(x^3 + x + 1)']];

const $ = id => document.getElementById(id);
const form = $('form'), input = $('input'), go = $('go'), stop = $('stop');
const status = $('status'), out = $('out'), details = $('details'), toggle = $('detailsToggle');

let worker = null, ready = false, running = null, nextId = 1, pending = null, timer = null, ticker = null;
let keepStatus = false;   // a time-limit stop's message stays until the next run (a fresh worker's 'Ready.' must not hide it)
let stale = false;        // another release's worker answered, or this release's files are gone: only the reload line

/** The reload line, once: the page stops, and shows nothing else (never a run's answer or a browser error). */
function showReload() {
  if (stale) return;
  stale = true;
  clearTimeout(timer); clearInterval(ticker);
  running = null; pending = null; ready = false;
  worker?.terminate();
  out.textContent = RELOAD;
  details.textContent = ''; details.hidden = true; toggle.hidden = true;
  setStatus('');
  for (const el of [input, go, stop, ...document.querySelectorAll('#examples button')]) el.disabled = true;
}

function startWorker() {
  if (stale) return;
  ready = false;
  worker = new Worker(WORKER, { type: 'module' });
  worker.onmessage = ({ data }) => {
    if (data?.loadFailed || (CHECK_BUILD && data?.build !== BUILD)) { showReload(); return; }
    if (data.ready) {
      ready = true;
      if (pending !== null) { const s = pending; pending = null; run(s); } else if (!running && !keepStatus) setStatus('Ready.');
      return;
    }
    if (!running || data.id !== running.id) return;
    if (data.stage) { running.stage = data.stage; return; }
    if (data.early) { running.early = data.early; running.earlyMs = data.ms; return; }
    const done = running;
    finish();
    if (!data.ok) { setStatus(`The run failed in the browser: ${data.error}`); return; }
    let msg;
    try { msg = JSON.parse(data.line); } catch { setStatus('The run gave no readable answer.'); return; }
    // the answer is kept for Back and Forward (this visit only), by input and layout width
    cache.set(key(done.s, done.w), { text: msg.text, details: msg.details, ms: data.ms });
    show(cache.get(key(done.s, done.w)));
  };
  // before `ready`, an error is the worker or its app failing to load (another release's files): the reload line
  worker.onerror = e => {
    if (!ready) { showReload(); return; }
    if (running) { finish(); setStatus(`The run failed in the browser: ${e.message}`); }
  };
}

function setStatus(s) { status.textContent = s; }

// History (the lead, 2026-12-21): one entry per submitted integral (Integrate or an example button), never per
// keystroke, none for a resubmission of the integral already shown; Back and Forward restore the input and show the
// answer kept from this visit, running it again only when there is none (a different width, a stopped run).
const cache = new Map();
const key = (s, w) => `${w}\u0000${s}`;
const urlFor = s => `${location.pathname}?q=${encodeURIComponent(s)}`;

function show(a) {
  out.textContent = a.text;
  details.textContent = a.details; details.hidden = true;
  toggle.hidden = !a.details; toggle.textContent = 'Show details';
  lastMs = a.ms;
  setStatus(`Done in ${(a.ms / 1000).toFixed(2)} s.`);
}

function finish() {
  clearTimeout(timer); clearInterval(ticker);
  running = null; go.disabled = false; stop.disabled = true;
}

function restart(reason, keep = false) {
  if (stale) return;
  worker.terminate();
  finish();
  setStatus(reason);
  keepStatus = keep;
  startWorker();
}


/** The output box's text width in characters: the page's column minus the box's own padding and border. */
function width() {
  const cs = getComputedStyle(out);
  const chrome = ['paddingLeft', 'paddingRight', 'borderLeftWidth', 'borderRightWidth']
    .reduce((n, k) => n + (parseFloat(cs[k]) || 0), 0);
  const box = out.parentElement, bs = getComputedStyle(box);
  const probe = document.createElement('pre');
  probe.textContent = 'M'.repeat(100);
  probe.style.cssText = 'position:absolute;visibility:hidden;left:-9999px;width:auto;padding:0;border:0;margin:0';
  box.append(probe);
  const cw = probe.getBoundingClientRect().width / 100;
  probe.remove();
  const inner = box.clientWidth - parseFloat(bs.paddingLeft) - parseFloat(bs.paddingRight) - chrome;
  return cw > 0 ? Math.max(20, Math.min(100, Math.floor(inner / cw))) : 100;
}

let lastInput = null, lastMs = Infinity, lastWidth = null;

// On a resize or rotation the text is laid out again at the new width (re-run, if the last run was quick; a slow
// one's lines scroll instead, `overflow-x: auto`).
let resizeTimer = null;
new ResizeObserver(() => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (!running && lastInput !== null && lastMs < 2000 && width() !== lastWidth) run(lastInput);
  }, 250);
}).observe(document.querySelector('main'));

/** Run `s`. `push`: a submitted integral (a new history entry unless it is the one already shown). */
function run(s, push = false) {
  s = s.trim();
  if (!s || stale) return;
  if (push) {
    // %20 for spaces (encodeURIComponent), not form encoding's '+', so a link copied through a tool that reads '+'
    // literally still works; reading accepts both (URLSearchParams turns '+' into a space)
    if (history.state?.q === s) history.replaceState({ q: s }, '', urlFor(s));
    else history.pushState({ q: s }, '', urlFor(s));
  }
  if (running) restart('Stopped.');
  if (!ready) { pending = s; setStatus('Loading…'); return; }
  out.textContent = ''; details.textContent = ''; details.hidden = true; toggle.hidden = true;
  toggle.textContent = 'Show details';
  const id = nextId++;
  const t0 = performance.now();
  lastInput = s; lastWidth = width();
  running = { id, s, w: lastWidth }; keepStatus = false;
  go.disabled = true; stop.disabled = false;
  setStatus('Running…');
  ticker = setInterval(() => setStatus(`Running… ${((performance.now() - t0) / 1000).toFixed(0)} s`), 1000);
  timer = setTimeout(() => {
    // the overrun guard (the lead, 2026-12-23): the answer was finished before the stopgap pass, which the limit cut
    // off: it is shown, in its plain wording
    const r = running;
    if (r?.early) {
      let msg = null;
      try { msg = JSON.parse(r.early); } catch { msg = null; }
      if (msg) {
        restart('', true);   // keep the status: the fresh worker's 'Ready.' must not replace 'Done in …'
        cache.set(key(r.s, r.w), { text: msg.text, details: msg.details, ms: r.earlyMs });
        show(cache.get(key(r.s, r.w)));
        return;
      }
    }
    restart(r?.stage === 'c7a' ? C7A_STOP : `Stopped after ${LIMIT_MS / 1000} s (the page's time limit).`, true);
  }, LIMIT_MS);
  worker.postMessage({ id, input: JSON.stringify({ input: s, width: lastWidth }), wantStage: true, wantEarly: true });
}

/** Back or Forward: the entry's integral in the input, and its kept answer (else a run, without a new entry). */
window.addEventListener('popstate', e => {
  if (stale) return;
  const s = e.state?.q ?? new URL(location).searchParams.get('q') ?? '';
  input.value = s;
  if (running) restart('Stopped.');
  if (!s) {
    out.textContent = ''; details.textContent = ''; details.hidden = true; toggle.hidden = true;
    lastInput = null; setStatus(ready ? 'Ready.' : 'Loading…');
    return;
  }
  const w = width();
  const a = cache.get(key(s, w));
  if (a) { lastInput = s; lastWidth = w; show(a); } else run(s);
});

form.addEventListener('submit', e => { e.preventDefault(); run(input.value, true); });
stop.addEventListener('click', () => { if (running) restart('Stopped.'); });
toggle.addEventListener('click', () => {
  details.hidden = !details.hidden;
  toggle.textContent = details.hidden ? 'Show details' : 'Hide details';
});

for (const [label, ex] of [...EXAMPLES.map(e => [e, e]), ...NAMED]) {
  const b = document.createElement('button');
  b.type = 'button'; b.textContent = label;
  if (label !== ex) b.title = ex;
  b.addEventListener('click', () => { input.value = ex; run(ex, true); });
  $('examples').append(b);
}

fetch('build.json').then(r => r.ok ? r.json() : null).then(b => {
  if (b) $('build').textContent = `CertiRisch ${b.version ?? b.commit.slice(0, 12)}, built ${b.date}.`;
}).catch(() => {});

startWorker();
const q = new URL(location).searchParams.get('q');
// a shared link: the page's own entry (no new one), so Back leaves to where the link was followed from
if (q) { history.replaceState({ q: q.trim() }, '', urlFor(q.trim())); input.value = q; run(q); }
