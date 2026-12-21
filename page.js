// UW-preview: the page (ADR 0070 §28). It renders the core's own layouts (`text`, `details`) of the tool's
// structured result and composes no mathematical wording (§27). Its own words are only about running: loading,
// running, stopped, the time limit.
const LIMIT_MS = 60_000;
// the 60 s stop while C7a's class runs work (the worker's stage note; the lead's wording, 2026-12-20): C7a's own
// budget (3/4 of the command line's --time-limit) needs processes, which a Web Worker has not
const C7A_STOP = `Stopped after ${LIMIT_MS / 1000} s while CertiRisch's algebraic-curve runs were working on this ` +
  'integral; some take longer. The command-line tool allows a longer time limit.';
const EXAMPLES = ['x*exp(x)', '1/(x^2 - 1)', 'x/(x^2+2*x+5)', '1/(x^4+1)', '1/(2+cos(x))', 'tan(x)',
  'exp(x^2)', 't^2 dt', 'sqrt(1 - x^2)'];
// named examples: the button shows the name and runs the input (Chebyshev's and the lemniscate's stories are in the
// tutorial; Abelian shows the typed-curve syntax `… where F(x, y) = 0` on a curve no single radical gives, the
// holomorphic differential dx/F_y of a smooth cubic; the lead, 2026-12-20)
const NAMED = [['Chebyshev', 'x/sqrt(x^4 + 10*x^2 - 96*x - 71)'], ['Lemniscate', '1/sqrt(1 - x^4)'],
  ['Abelian', '1/(3*y^2 + 1) where y^3 + y = x^3 + 1']];

const $ = id => document.getElementById(id);
const form = $('form'), input = $('input'), go = $('go'), stop = $('stop');
const status = $('status'), out = $('out'), details = $('details'), toggle = $('detailsToggle');

let worker = null, ready = false, running = null, nextId = 1, pending = null, timer = null, ticker = null;
let keepStatus = false;   // a time-limit stop's message stays until the next run (a fresh worker's 'Ready.' must not hide it)

function startWorker() {
  ready = false;
  worker = new Worker('worker.js', { type: 'module' });
  worker.onmessage = ({ data }) => {
    if (data.ready) {
      ready = true;
      if (pending !== null) { const s = pending; pending = null; run(s); } else if (!running && !keepStatus) setStatus('Ready.');
      return;
    }
    if (!running || data.id !== running.id) return;
    if (data.stage) { running.stage = data.stage; return; }
    finish();
    if (!data.ok) { setStatus(`The run failed in the browser: ${data.error}`); return; }
    let msg;
    try { msg = JSON.parse(data.line); } catch { setStatus('The run gave no readable answer.'); return; }
    out.textContent = msg.text;
    details.textContent = msg.details;
    toggle.hidden = !msg.details;
    lastMs = data.ms;
    setStatus(`Done in ${(data.ms / 1000).toFixed(2)} s.`);
  };
  worker.onerror = e => { if (running) { finish(); setStatus(`The run failed in the browser: ${e.message}`); } };
}

function setStatus(s) { status.textContent = s; }

function finish() {
  clearTimeout(timer); clearInterval(ticker);
  running = null; go.disabled = false; stop.disabled = true;
}

function restart(reason, keep = false) {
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

function run(s) {
  s = s.trim();
  if (!s) return;
  if (running) restart('Stopped.');
  if (!ready) { pending = s; setStatus('Loading…'); return; }
  out.textContent = ''; details.textContent = ''; details.hidden = true; toggle.hidden = true;
  toggle.textContent = 'Show details';
  const id = nextId++;
  const t0 = performance.now();
  running = { id }; keepStatus = false;
  go.disabled = true; stop.disabled = false;
  setStatus('Running…');
  ticker = setInterval(() => setStatus(`Running… ${((performance.now() - t0) / 1000).toFixed(0)} s`), 1000);
  timer = setTimeout(() => restart(running?.stage === 'c7a' ? C7A_STOP
    : `Stopped after ${LIMIT_MS / 1000} s (the page's time limit).`, true), LIMIT_MS);
  lastInput = s; lastWidth = width();
  worker.postMessage({ id, input: JSON.stringify({ input: s, width: lastWidth }), wantStage: true });
  // the share link: %20 for spaces (encodeURIComponent), not form encoding's '+', so a link copied through a tool
  // that reads '+' literally still works; reading accepts both (URLSearchParams turns '+' into a space)
  history.replaceState(null, '', `${location.pathname}?q=${encodeURIComponent(s)}`);
}

form.addEventListener('submit', e => { e.preventDefault(); run(input.value); });
stop.addEventListener('click', () => { if (running) restart('Stopped.'); });
toggle.addEventListener('click', () => {
  details.hidden = !details.hidden;
  toggle.textContent = details.hidden ? 'Show details' : 'Hide details';
});

for (const [label, ex] of [...EXAMPLES.map(e => [e, e]), ...NAMED]) {
  const b = document.createElement('button');
  b.type = 'button'; b.textContent = label;
  if (label !== ex) b.title = ex;
  b.addEventListener('click', () => { input.value = ex; run(ex); });
  $('examples').append(b);
}

fetch('build.json').then(r => r.ok ? r.json() : null).then(b => {
  if (b) $('build').textContent = `CertiRisch ${b.version ?? b.commit.slice(0, 12)}, built ${b.date}.`;
}).catch(() => {});

startWorker();
const q = new URL(location).searchParams.get('q');
if (q) { input.value = q; run(q); }
