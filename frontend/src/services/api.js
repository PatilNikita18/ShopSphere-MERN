const BASE = (import.meta.env.VITE_API_URL || '/api/v1').replace(/\/$/, '');
export class ApiError extends Error { constructor(status, message, code, details) { super(message); this.status = status; this.code = code; this.details = details; } }
async function raw(method, path, body) {
  let res; try { res = await fetch(BASE + path, { method, credentials: 'include', headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined }); }
  catch { throw new ApiError(0, 'Cannot reach the server. Is the backend running on port 5000?', 'NETWORK'); }
  let json = null; try { json = await res.json(); } catch { /* empty body */ }
  return { res, json };
}
let refreshing = null; // one refresh at a time – refresh tokens rotate, parallel refreshes would look like token theft
const refresh = () => (refreshing ||= raw('POST', '/auth/refresh').then(({ res }) => { if (!res.ok) throw new Error('refresh failed'); }).finally(() => { refreshing = null; }));
async function request(method, path, body) {
  let { res, json } = await raw(method, path, body);
  if (res.status === 401 && ['TOKEN_EXPIRED', 'NO_TOKEN'].includes(json?.code) && !path.startsWith('/auth/')) {
    try { await refresh(); ({ res, json } = await raw(method, path, body)); } catch { /* fall through to the error below */ }
  }
  if (!res.ok || json?.success === false) throw new ApiError(res.status, json?.message || 'Something went wrong', json?.code, json?.details);
  return json?.data;
}
export const api = { get: p => request('GET', p), post: (p, b) => request('POST', p, b ?? {}), patch: (p, b) => request('PATCH', p, b ?? {}), del: p => request('DELETE', p) };
export const qs = o => { const p = new URLSearchParams(); Object.entries(o).forEach(([k, v]) => { if (v !== '' && v != null && v !== false) p.set(k, v); }); const s = p.toString(); return s ? '?' + s : ''; };
