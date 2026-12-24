import { useEffect, useState, useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, qs } from '../../services/api.js';
import { useApp } from '../../context/AppContext.jsx';
import { StatusBadge, StatCard, Loader } from './ui.jsx';
import { money, dt, pretty } from '../../utils/format.js';

const get = (o, p) => typeof p === 'function' ? p(o) : String(p).split('.').reduce((a, k) => a?.[k], o);
const fill = (s, params) => String(s).replace(/:(\w+)/g, (_, k) => params[k] ?? '');
const fmt = (v, t) => {
  if (v === undefined || v === null || v === '') return '—';
  if (t === 'money') return isNaN(Number(v)) ? v : money(v); if (t === 'date') return dt(v); if (t === 'datetime') return new Date(v).toLocaleString('en-IN'); if (t === 'pct') return v + '%'; if (t === 'num') return Number(v).toLocaleString('en-IN');
  if (t === 'badge') return <StatusBadge status={pretty(v)} />; if (typeof v === 'boolean') return v ? 'Yes' : 'No'; return String(v);
};
const Chart = ({ title, data }) => { const m = Math.max(1, ...data.map(d => d[1])); return <div className="card" style={{ marginBottom: 22, paddingBottom: 34 }}><h3>{title}</h3>{data.length ? <div className="bars">{data.map(([l, v]) => <div key={l} style={{ height: `${Math.max(4, (v / m) * 100)}%` }} title={`₹${v.toLocaleString('en-IN')}`}><small>{l}</small></div>)}</div> : <p className="muted mt">No data yet.</p>}</div>; };

/* ---------- generic form (create / edit / settings) ---------- */
function ResourceForm({ spec, params, onDone }) {
  const { toast, fail } = useApp(); const [v, setV] = useState({}); const [opts, setOpts] = useState({}); const [busy, setBusy] = useState(false);
  useEffect(() => {
    spec.fields.forEach(([k, , t, extra]) => { if (t === 'select' && typeof extra === 'object' && !Array.isArray(extra)) api.get(fill(extra.url, params)).then(d => setOpts(o => ({ ...o, [k]: (d.items || d).map(x => [get(x, extra.value), get(x, extra.label)]) }))).catch(() => {}); });
    if (spec.prefill) api.get(fill(spec.prefill, params)).then(d => {
      const src = spec.pick ? get(d, spec.pick) : d; const next = {};
      spec.fields.forEach(([k, , t]) => { let x = src?.[k]; if (x == null) return; if (t === 'money') x = x / 100; else if (t === 'list') x = x.join(', '); else if (t === 'urls') x = x.map(i => i.url).join('\n'); else if (t === 'date') x = String(x).slice(0, 10); else if (typeof x === 'object' && x._id) x = x._id; next[k] = x; }); setV(next);
    }).catch(fail);
  }, []); // eslint-disable-line
  const submit = async e => {
    e.preventDefault(); const body = {};
    for (const [k, , t] of spec.fields) {
      let x = v[k]; if (t === 'checkbox') { body[k] = !!x; continue; } if (x === undefined || x === '') continue;
      if (t === 'money') x = Math.round(+x * 100); else if (t === 'number') x = +x; else if (t === 'list') x = String(x).split(',').map(s => s.trim()).filter(Boolean); else if (t === 'urls') x = String(x).split('\n').map(s => s.trim()).filter(Boolean).map(url => ({ url })); body[k] = x;
    }
    setBusy(true);
    try { await api[(spec.method || 'POST').toLowerCase() === 'patch' ? 'patch' : 'post'](fill(spec.url, params), spec.toBody ? spec.toBody(body) : body); toast(spec.success || 'Saved'); if (spec.reset) setV({}); onDone?.(); } catch (err) { fail(err); } finally { setBusy(false); }
  };
  return <form className="card" style={{ maxWidth: 720, marginBottom: 22 }} onSubmit={submit}>{spec.title && <h3 style={{ marginBottom: 14 }}>{spec.title}</h3>}
    <div className="grid2">{spec.fields.map(([k, label, t = 'text', extra]) => {
      const set = val => setV(s => ({ ...s, [k]: val })); const common = { value: v[k] ?? '', onChange: e => set(e.target.value) };
      if (t === 'checkbox') return <label key={k} className="row" style={{ marginBottom: 14 }}><input type="checkbox" checked={!!v[k]} onChange={e => set(e.target.checked)} />{label}</label>;
      return <div className="field" key={k} style={['textarea', 'urls'].includes(t) ? { gridColumn: '1/-1' } : undefined}><label>{label}</label>
        {t === 'select' ? <select className="input" {...common} required={spec.required?.includes(k)}><option value="">Select…</option>{(Array.isArray(extra) ? extra : opts[k] || []).map(([val, l]) => <option key={val} value={val}>{l}</option>)}</select>
          : t === 'textarea' || t === 'urls' ? <textarea className="input" rows={3} {...common} placeholder={t === 'urls' ? 'One https:// image URL per line' : ''} />
            : <input className="input" type={t === 'money' || t === 'number' ? 'number' : t === 'list' ? 'text' : t} step={t === 'money' ? '0.01' : undefined} min={t === 'money' || t === 'number' ? 0 : undefined} {...common} required={spec.required?.includes(k)} placeholder={t === 'list' ? 'Comma separated' : t === 'money' ? 'In ₹' : ''} />}</div>;
    })}</div><button className="btn" disabled={busy}>{busy ? 'Saving…' : spec.submit || 'Save changes'}</button></form>;
}

export default function ResourcePage({ title, desc, dash, statDefs, chartTitle, rowsKey, load, cols = [], actions = [], filters, search, form, cta, pageSize = 10 }) {
  const params = useParams(); const { toast, fail } = useApp();
  const [dd, setDd] = useState(null); const [rows, setRows] = useState(null); const [pg, setPg] = useState(null);
  const [page, setPage] = useState(1); const [q, setQ] = useState(''); const [flt, setFlt] = useState(filters?.options?.[0]?.[0] ?? ''); const [tick, setTick] = useState(0); const [err, setErr] = useState(null);
  const reload = useCallback(() => setTick(t => t + 1), []);

  useEffect(() => { if (dash) api.get(fill(dash, params)).then(setDd).catch(setErr); }, [dash, tick]); // eslint-disable-line
  useEffect(() => {
    if (!load) return; const sep = load.includes('?') ? '&' : '?';
    api.get(fill(load, params) + sep.replace('?', '?').replace('&', '&') + qs({ page, limit: pageSize, search: q, [filters?.param]: flt }).slice(1)).then(d => { setRows(Array.isArray(d) ? d : d.items); setPg(Array.isArray(d) ? null : d.pagination); setErr(null); }).catch(e => { setErr(e); setRows([]); });
  }, [load, page, q, flt, tick]); // eslint-disable-line
  const tableRows = rowsKey ? dd?.[rowsKey] : rows;

  const run = async (a, row) => {
    let val; if (a.prompt) { val = window.prompt(a.prompt); if (val === null || val === '') return; } else if (a.confirm && !window.confirm(a.confirm)) return;
    try { const m = (a.method || 'POST').toLowerCase(); await api[m === 'delete' ? 'del' : m](a.url(row), a.body?.(row, val)); toast(a.success || 'Done'); reload(); } catch (e) { fail(e); }
  };
  const forms = form ? (Array.isArray(form) ? form : [form]) : [];
  const src = dd?.stats || dd;
  return (<div>
    <div className="row between wrap" style={{ marginBottom: 20 }}><div><h1>{title}</h1>{desc && <p className="muted">{desc}</p>}</div>{cta && <Link to={cta[1]} className="btn">{cta[0]}</Link>}</div>
    {err && <div className="pill red" style={{ display: 'block', padding: 12, marginBottom: 16 }}>{err.message}</div>}
    {dash && !dd && !err && <Loader />}
    {statDefs && src && <div className="stats">{statDefs.map(([icon, label, key, t]) => <StatCard key={key} icon={icon} label={label} value={fmt(get(src, key) ?? 0, t)} />)}</div>}
    {dd?.chart && <Chart title={chartTitle || 'Revenue (₹)'} data={dd.chart} />}
    {forms.map((f, i) => <ResourceForm key={i} spec={f} params={params} onDone={reload} />)}
    {(load || rowsKey) && <div className="card">
      {(search || filters) && <div className="row wrap" style={{ marginBottom: 14 }}>
        {search && <input className="input" style={{ maxWidth: 280 }} placeholder="Search…" value={q} onChange={e => { setQ(e.target.value); setPage(1); }} />}
        {filters && <div className="chips" style={{ margin: 0 }}>{filters.options.map(([v, l]) => <button key={v} className="chip" style={{ opacity: flt === v ? 1 : .5 }} onClick={() => { setFlt(v); setPage(1); }}>{l}</button>)}</div>}</div>}
      {!tableRows ? <Loader /> : <div className="tbl-w"><table><thead><tr>{cols.map(c => <th key={c[0]}>{c[0]}</th>)}{actions.length > 0 && <th>Actions</th>}</tr></thead>
        <tbody>{tableRows.length ? tableRows.map((r, i) => <tr key={r._id || r.id || i}>{cols.map(c => <td key={c[0]}>{fmt(get(r, c[1]), c[2])}</td>)}
          {actions.length > 0 && <td><div className="row wrap">{actions.filter(a => !a.when || a.when(r)).map(a => a.to ? <Link key={a.label} to={a.to(r)} className="btn sm soft">{a.label}</Link> : <button key={a.label} className={`btn sm ${a.tone === 'danger' ? 'danger' : 'soft'}`} onClick={() => run(a, r)}>{a.label}</button>)}</div></td>}</tr>)
          : <tr><td colSpan={cols.length + 1} className="muted" style={{ textAlign: 'center', padding: 30 }}>Nothing here yet.</td></tr>}</tbody></table></div>}
      {pg && pg.totalPages > 1 && <div className="pager">{Array.from({ length: pg.totalPages }, (_, i) => <button key={i} className={page === i + 1 ? 'on' : ''} onClick={() => setPage(i + 1)}>{i + 1}</button>).slice(0, 12)}</div>}
    </div>}
  </div>);
}
