// ==================== ГЛОБАЛЬНЕ ЛОГУВАННЯ КЛІЄНТСЬКИХ ПОМИЛОК ====================
const _reportedClientErrs = new Set();
let _reportedClientErrCount = 0;
function reportClientError(message, stack = '', level = 'error') {
  try {
    if (_reportedClientErrCount >= 5) return;
    const msg = String(message || '').trim().slice(0, 400);
    if (!msg || /^Script error\.?$/i.test(msg) || /ResizeObserver loop/i.test(msg)) return;
    const stRaw = String(stack || '');
    if (/iabjs:\/\//i.test(stRaw) || /Java object is gone/i.test(msg) || /^(chrome|moz|safari)-extension:\/\//i.test(stRaw)) return;
    const route = (window.location.hash || window.location.pathname || '/').slice(0, 180);
    const fp = `${route}:${msg.slice(0, 100)}`;
    if (_reportedClientErrs.has(fp)) return;
    _reportedClientErrs.add(fp);
    _reportedClientErrCount++;
    const payload = JSON.stringify({
      message: msg,
      stack: String(stack || '').slice(0, 2000),
      route,
      level,
      lang: (typeof state !== 'undefined' && state.lang) ? state.lang : 'ua',
    });
    fetch('/api/client-error', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      keepalive: true,
    }).catch(() => {});
  } catch (_) {}
}
window.addEventListener('error', (ev) => {
  if (!ev || !ev.message) return;
  const loc = ev.filename ? `${ev.filename}:${ev.lineno || 0}:${ev.colno || 0}` : '';
  const st = (ev.error && ev.error.stack) ? ev.error.stack : loc;
  reportClientError(ev.message, st, 'error');
});
window.addEventListener('unhandledrejection', (ev) => {
  const r = ev && ev.reason;
  const msg = r ? (r.message || String(r)) : 'Unhandled promise rejection';
  if (/AbortError|Failed to fetch|Load failed/i.test(msg)) return;
  reportClientError(msg, (r && r.stack) ? r.stack : '', 'error');
});
