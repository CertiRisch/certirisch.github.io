// The web REPL's Web Worker (the same as the simple page's): one fresh Lean instance per request.
// flags = the request (JSON), collect the one JSON line `main` prints, unmount. The page stops a run (Esc, the
// 60 s limit) by terminating this worker and starting a new one.
//
// Versions (the lead's design v0, 2026-12-20): web/finish_site.py fills in the __CERTIRISCH_…__ names and gives this
// file a content-hashed name, so a page only ever loads the worker of its own release. The handshake is the backstop:
// the first message is {ready, build} (or {loadFailed, build} if the app's wasm cannot be fetched), and every reply
// carries the build; the page shows its reload line on anything else.
import { mount, preload } from './app.2964b5b4d800.js';

const BUILD = '94c316c945ac';
// Lasm's mount checks only nodeType; a worker has no DOM, so a stand-in element is enough.
const standIn = { nodeType: 1, replaceChildren() {} };
const STAGE_C7A = 'certirisch-stage: c7a';
// the plain answer, sent before the stopgap pass (web/Preview.lean, web/ReplPage.lean `earlyPrefix`; the overrun guard)
const EARLY = 'certirisch-early: ';

self.onmessage = async ({ data }) => {
  const out = [], err = [];
  const t0 = performance.now();
  try {
    // the class runs' stage note (web/Preview.lean, web/ReplPage.lean `stageC7a`): told to the page at once, so its
    // 60 s stop can say which stage it stopped (the lead, 2026-12-20)
    // only to a page that asks (wantStage): a previous release's page, still cached, would take it for the answer
    const stderr = l => {
      if (data.wantStage && l.trim() === STAGE_C7A) self.postMessage({ id: data.id, stage: 'c7a', build: BUILD });
      // the overrun guard (the lead, 2026-12-23): the finished answer, kept by a page whose time limit cuts the pass off
      else if (data.wantEarly && l.startsWith(EARLY)) {
        self.postMessage({ id: data.id, early: l.slice(EARLY.length), ms: performance.now() - t0, build: BUILD });
      } else err.push(l);
    };
    const app = await mount(standIn, { flags: data.input, stdout: l => out.push(l), stderr });
    app.unmount({ clear: false });
    self.postMessage({ id: data.id, ok: true, line: out.join('\n'), stderr: err.join('\n'), ms: performance.now() - t0,
      build: BUILD });
  } catch (e) {
    self.postMessage({ id: data.id, ok: false, error: String(e?.message ?? e), stderr: err.join('\n'),
      ms: performance.now() - t0, build: BUILD });
  }
};

// The app's wasm, fetched and compiled as soon as the worker starts (Lasm's `preload`: one streaming compile, cached
// for every `mount` of this worker; the lead, 2026-12-21), so the first query does not pay for the download and the
// compile. `ready` waits for it, in the worker: the page is not blocked (a run asked for meanwhile waits as
// `pending`). A release whose files are gone (a page open across two publishes) ends in the reload line (`loadFailed`),
// not in a failed run.
const wasmOk = await preload().then(() => true, () => false);
self.postMessage(wasmOk ? { ready: true, build: BUILD } : { loadFailed: true, build: BUILD });
