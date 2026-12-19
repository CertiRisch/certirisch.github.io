// UW-preview: the page (ADR 0070 §28). It renders the core's own layouts (`text`, `details`) of the tool's
// structured result and composes no mathematical wording (§27). Its own words are only about running: loading,
// running, stopped, the time limit.
const LIMIT_MS = 60_000;
const EXAMPLES = ['x*exp(x)', '1/(x^2 - 1)', 'x/(x^2+2*x+5)', '1/(x^4+1)', '1/(2+cos(x))', 'tan(x)',
  'exp(x^2)', 't^2 dt', 'sqrt(1 - x^2)'];

const $ = id => document.getElementById(id);
const form = $('form'), input = $('input'), go = $('go'), stop = $('stop');
const status = $('status'), out = $('out'), details = $('details'), toggle = $('detailsToggle');

let worker = null, ready = false, running = null, nextId = 1, pending = null, timer = null, ticker = null;

function startWorker() {
  ready = false;
  worker = new Worker('worker.js', { type: 'module' });
  worker.onmessage = ({ data }) => {
    if (data.ready) {
      ready = true;
      if (pending !== null) { const s = pending; pending = null; run(s); } else if (!running) setStatus('Ready.');
      return;
    }
    if (!running || data.id !== running.id) return;
    finish();
    if (!data.ok) { setStatus(`The run failed in the browser: ${data.error}`); return; }
    let msg;
    try { msg = JSON.parse(data.line); } catch { setStatus('The run gave no readable answer.'); return; }
    out.textContent = msg.text;
    details.textContent = msg.details;
    toggle.hidden = !msg.details;
    setStatus(`Done in ${(data.ms / 1000).toFixed(2)} s.`);
  };
  worker.onerror = e => { if (running) { finish(); setStatus(`The run failed in the browser: ${e.message}`); } };
}

function setStatus(s) { status.textContent = s; }

function finish() {
  clearTimeout(timer); clearInterval(ticker);
  running = null; go.disabled = false; stop.disabled = true;
}

function restart(reason) {
  worker.terminate();
  finish();
  setStatus(reason);
  startWorker();
}

function run(s) {
  s = s.trim();
  if (!s) return;
  if (running) restart('Stopped.');
  if (!ready) { pending = s; setStatus('Loading…'); return; }
  out.textContent = ''; details.textContent = ''; details.hidden = true; toggle.hidden = true;
  toggle.textContent = 'Show details';
  const id = nextId++;
  const t0 = performance.now();
  running = { id };
  go.disabled = true; stop.disabled = false;
  setStatus('Running…');
  ticker = setInterval(() => setStatus(`Running… ${((performance.now() - t0) / 1000).toFixed(0)} s`), 1000);
  timer = setTimeout(() => restart(`Stopped after ${LIMIT_MS / 1000} s (the page's time limit).`), LIMIT_MS);
  worker.postMessage({ id, input: s });
  const url = new URL(location);
  url.searchParams.set('q', s);
  history.replaceState(null, '', url);
}

form.addEventListener('submit', e => { e.preventDefault(); run(input.value); });
stop.addEventListener('click', () => { if (running) restart('Stopped.'); });
toggle.addEventListener('click', () => {
  details.hidden = !details.hidden;
  toggle.textContent = details.hidden ? 'Show details' : 'Hide details';
});

for (const ex of EXAMPLES) {
  const b = document.createElement('button');
  b.type = 'button'; b.textContent = ex;
  b.addEventListener('click', () => { input.value = ex; run(ex); });
  $('examples').append(b);
}

fetch('build.json').then(r => r.ok ? r.json() : null).then(b => {
  if (b) $('build').textContent = `CertiRisch ${b.version ?? b.commit.slice(0, 12)}, built ${b.date}.`;
}).catch(() => {});

startWorker();
const q = new URL(location).searchParams.get('q');
if (q) { input.value = q; run(q); }
