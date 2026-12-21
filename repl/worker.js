// The web REPL's Web Worker (the same as the simple page's): one fresh Lean instance per request.
// flags = the request (JSON), collect the one JSON line `main` prints, unmount. The page stops a run (Esc, the
// 60 s limit) by terminating this worker and starting a new one.
import { mount } from './app.js';

// Lasm's mount checks only nodeType; a worker has no DOM, so a stand-in element is enough.
const standIn = { nodeType: 1, replaceChildren() {} };
const STAGE_C7A = 'certirisch-stage: c7a';

self.onmessage = async ({ data }) => {
  const out = [], err = [];
  const t0 = performance.now();
  try {
    // the class runs' stage note (web/Preview.lean, web/ReplPage.lean `stageC7a`): told to the page at once, so its
    // 60 s stop can say which stage it stopped (the lead, 2026-12-20)
    // only to a page that asks (wantStage): a previous release's page, still cached, would take it for the answer
    const stderr = l => { if (data.wantStage && l.trim() === STAGE_C7A) self.postMessage({ id: data.id, stage: 'c7a' }); else err.push(l); };
    const app = await mount(standIn, { flags: data.input, stdout: l => out.push(l), stderr });
    app.unmount({ clear: false });
    self.postMessage({ id: data.id, ok: true, line: out.join('\n'), stderr: err.join('\n'), ms: performance.now() - t0 });
  } catch (e) {
    self.postMessage({ id: data.id, ok: false, error: String(e?.message ?? e), stderr: err.join('\n'),
      ms: performance.now() - t0 });
  }
};
self.postMessage({ ready: true });
