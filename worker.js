// The permanent stub at the old fixed name worker.js (the lead, 2026-12-20). Pages up to Preview.2 load their worker
// as worker.js; since the worker got a content-hashed name, this file answers such a page (an old tab, or a cached
// page) in its own protocol with the reload line, never a run. The publish that replaces Preview.2 keeps Preview.2's
// own worker.js here for one release instead (web/publish_web.sh's carry-over), so its pages still get answers.
// web/finish_site.py puts this file at worker.js and fills in the line.
const RELOAD = 'CertiRisch has been updated. Please reload the page.';
self.onmessage = ({ data }) => {
  self.postMessage({ id: data?.id, ok: true, line: JSON.stringify({ text: RELOAD, details: '' }), stderr: '', ms: 0 });
};
self.postMessage({ ready: true });
