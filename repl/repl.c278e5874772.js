// The web REPL (draft; ADR 0070 §28). It lays out what the Lean entry (web/ReplPage.lean, the CLI REPL's own
// `Repl.step`) prints and composes no wording (§27). The REPL's state travels with each request as JSON, since every
// query runs in a fresh Lean instance in the Web Worker.
const LIMIT_MS = 60_000;
// Versions (the lead's design v0, 2026-12-20), as the simple page: web/finish_site.py fills in this release's build
// and its worker's content-hashed name; a worker whose messages do not carry this build, or one that cannot load,
// ends in the reload line.
const BUILD = '94c316c945ac';
const WORKER = 'worker.d525fd1c61e0.js';
const RELOAD = 'CertiRisch has been updated. Please reload the page.';
const CHECK_BUILD = true;   // false only in web/parity/pairing.mjs's negative control
// the 60 s stop while C7a's class runs work (the worker's stage note; the lead's wording, 2026-12-20), as the simple page
const C7A_STOP = `Stopped after ${LIMIT_MS / 1000} s while CertiRisch's algebraic-curve runs were working on this ` +
  'integral; some take longer. The command-line tool allows a longer time limit.';
const $ = id => document.getElementById(id);
const transcript = $('transcript'), form = $('form'), line = $('line'), busy = $('busy');

let state = { details: false, json: false, history: [], last: null };
let worker = null, ready = null, running = null, nextId = 1;
let recall = [], recallAt = 0;          // the input lines, for ↑ / ↓
let tourWait = null;                    // resolves on Enter during :tutorial
let stoppedText = '';
let stale = false, isReady = false;

/** The reload line, once, as the transcript's last entry: the page stops (no run's answer, no browser error). */
function showReload() {
  if (stale) return;
  stale = true;
  worker?.terminate();
  running = null; setBusy(false);       // a pending request never resolves: nothing more is printed for it
  const entry = document.createElement('section');
  entry.className = 'entry reload';
  entry.append(block(RELOAD));
  transcript.append(entry);
  line.disabled = true;
}

function startWorker() {
  if (stale) return;
  isReady = false;
  worker = new Worker(WORKER, { type: 'module' });
  ready = new Promise(res => {
    worker.onmessage = ({ data }) => {
      if (data?.loadFailed || (CHECK_BUILD && data?.build !== BUILD)) { showReload(); return; }
      if (data.ready) { isReady = true; res(); return; }
      if (running && data.id === running.id) {
        if (data.stage) { running.stage = data.stage; return; }
        if (data.early) { running.early = data.early; return; }
        running.resolve(data);
      }
    };
  });
  // before `ready`, an error is the worker or its app failing to load (another release's files): the reload line
  worker.onerror = e => {
    if (!isReady) { showReload(); return; }
    if (running) running.resolve({ ok: false, error: e.message });
  };
}

/** One request to the Lean entry: the parsed reply, or null if stopped. */
async function ask(req) {
  await ready;
  const id = nextId++;
  return new Promise(resolve => {
    const timer = setTimeout(() => stop(true), LIMIT_MS);
    running = { id, resolve: data => { clearTimeout(timer); running = null; setBusy(false); resolve(data); } };
    setBusy(true);
    worker.postMessage({ id, input: JSON.stringify(req), wantStage: true, wantEarly: true });
  }).then(data => {
    if (data.stopped) return data.c7a ? { stoppedC7a: true } : null;
    if (!data.ok) throw new Error(data.error);
    return JSON.parse(data.line);
  });
}

/** Stop the run: Esc, or the 60 s limit (`byLimit`), which names C7a's class runs if they were working. */
function stop(byLimit = false) {
  if (!running || stale) return;
  const r = running;
  worker.terminate();
  startWorker();
  // the overrun guard (the lead, 2026-12-23): at the time limit, an answer finished before the stopgap pass is shown
  if (byLimit && r.early) { r.resolve({ ok: true, line: r.early }); return; }
  r.resolve({ stopped: true, c7a: byLimit && r.stage === 'c7a' });
}

function setBusy(b) { busy.hidden = !b; }

function add(el) {
  transcript.append(el);
  requestAnimationFrame(() => window.scrollTo({ top: document.body.scrollHeight }));
  return el;
}
function block(text, cls) {
  const pre = document.createElement('pre');
  if (cls) pre.className = cls;
  pre.textContent = text;
  return pre;
}
function echo(s) {
  const pre = block('', 'echo');
  const sign = document.createElement('span');
  sign.className = 'sign'; sign.textContent = '∫';
  pre.append(sign, s);
  return pre;
}

async function banner() {
  const b = await ask({ mode: 'banner' });
  $('bannerText').textContent = b.lines.join('\n');
  $('promptSign').textContent = b.prompt.trim();
  $('banner').hidden = false;
  const s = await ask({ mode: 'content', key: 'stopped' });
  stoppedText = s?.text ?? '';
}

async function tutorial(entry) {
  for (let i = 1; ; i++) {
    const t = await ask({ mode: 'tour', state, i });
    if (!t) return;
    entry.append(block(t.text));
    if (i >= t.n) { entry.append(block(t.end)); return; }
    const pause = entry.appendChild(block(t.pause, 'note'));
    line.placeholder = 'Enter for the next example, :quit to stop';
    const answer = await new Promise(res => { tourWait = res; });
    tourWait = null; line.placeholder = 'an integrand, or :help';
    pause.remove();
    if (answer.trim() === ':quit' || answer.trim() === ':q') { entry.append(block(t.end)); return; }
  }
}

/** `fromHistory`: a run that Back or Forward asked for (its entry exists: no new one). */
async function submit(s, fromHistory = false) {
  if (tourWait) { tourWait(s); return; }
  if (running || stale) return;
  if (s.trim()) { recall.push(s); }
  recallAt = recall.length;
  const entry = add(document.createElement('section'));
  entry.className = 'entry';
  entry.append(echo(s));
  try {
    const r = await ask({ mode: 'line', state, line: s });
    if (!r) { entry.append(block(stoppedText, 'note')); return; }
    if (r.stoppedC7a) { entry.append(block(C7A_STOP, 'note')); return; }
    // the address bar shows the last integrand (not commands), so the URL shares it. History (the lead,
    // 2026-12-21): one entry per integrand submitted, none for commands or for the integrand already shown
    const grew = r.state.history.length > state.history.length;
    state = r.state;
    if (grew) {
      const q = state.history[state.history.length - 1];
      entry.dataset.q = q;
      // %20 for spaces, not form encoding's '+' (as the simple page); reading accepts both
      const url = `${location.pathname}?q=${encodeURIComponent(q)}`;
      if (fromHistory || history.state?.q === q) history.replaceState({ q }, '', url);
      else history.pushState({ q }, '', url);
    }
    if (r.logo) {
      const img = document.createElement('img');
      img.src = 'logo-480.png'; img.alt = 'CertiRisch logo: Standing on the shoulders of giants'; img.className = 'logo';
      entry.append(img);
    }
    if (r.out) entry.append(block(r.out));
    if (r.tutorial) await tutorial(entry);
    if (r.quit) {   // a page has nothing to quit: start over, as a fresh session
      state = { details: false, json: false, history: [], last: null };
      transcript.querySelectorAll('.entry').forEach(e => e.remove());
      window.scrollTo({ top: 0 });
    }
  } catch (e) {
    entry.append(block(`(the run failed in the browser: ${e.message})`, 'note'));
  }
  window.scrollTo({ top: document.body.scrollHeight });
}

form.addEventListener('submit', e => {
  e.preventDefault();
  const s = line.value;
  line.value = '';
  submit(s);
});
line.addEventListener('keydown', e => {
  if (e.key === 'Escape' || (e.key === 'c' && e.ctrlKey && !line.selectionStart && !line.selectionEnd)) {
    if (running) { e.preventDefault(); stop(); }
  } else if (e.key === 'ArrowUp' && recallAt > 0) {
    e.preventDefault(); line.value = recall[--recallAt];
  } else if (e.key === 'ArrowDown' && recallAt < recall.length) {
    e.preventDefault(); recallAt++; line.value = recall[recallAt] ?? '';
  }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && running) stop(); });
document.addEventListener('click', e => { if (!window.getSelection().toString() && e.target.tagName !== 'A') line.focus(); });

// the transcript's scroll on Back and Forward is the popstate handler's (the browser's restoration would override it)
history.scrollRestoration = 'manual';

/** Back or Forward: the entry's integrand is shown where its answer already is in the transcript (scrolled to and
marked); only an integrand with no answer on the page (a link's, before this visit) runs again. */
window.addEventListener('popstate', e => {
  if (stale) return;
  const q = e.state?.q ?? new URL(location).searchParams.get('q');
  transcript.querySelectorAll('.entry.current').forEach(x => x.classList.remove('current'));
  if (!q) { window.scrollTo({ top: 0 }); return; }
  const hit = [...transcript.querySelectorAll('.entry')].reverse().find(x => x.dataset.q === q);
  if (hit) { hit.classList.add('current'); hit.scrollIntoView({ block: 'center' }); }
  else submit(q, true);
});

startWorker();
banner().then(() => {
  const q = new URL(location).searchParams.get('q');
  if (q) submit(q, true);
});
