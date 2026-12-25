// The permanent stub at the old fixed name repl/worker.js (the lead, 2026-12-20): an old REPL page (up to Preview.2)
// gets the reload line in its own protocol, as its banner and as the reply to any line, never a run. See
// ../worker-stub.js; web/finish_site.py puts this file at repl/worker.js and fills in the line.
const RELOAD = 'CertiRisch has been updated. Please reload the page.';
self.onmessage = ({ data }) => {
  let req = {};
  try { req = JSON.parse(data?.input ?? '{}'); } catch { /* answer with the line anyway */ }
  const reply = req.mode === 'banner' ? { lines: [RELOAD], prompt: '∫ ' }
    : req.mode === 'line' ? { state: req.state, out: RELOAD }
    : { text: RELOAD };
  self.postMessage({ id: data?.id, ok: true, line: JSON.stringify(reply), stderr: '', ms: 0 });
};
self.postMessage({ ready: true });
