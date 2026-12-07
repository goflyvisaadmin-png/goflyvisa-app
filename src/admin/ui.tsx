import React, { useState } from 'react';
import { X } from 'lucide-react';

export const input =
  'w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500';

export const btn = 'flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold';
export const btnPrimary = `${btn} bg-emerald-500 text-slate-950 hover:bg-emerald-400`;
export const btnGhost = `${btn} bg-slate-800 text-slate-200 hover:bg-slate-700`;

export const Badge: React.FC<{ cls: string; children: React.ReactNode }> = ({ cls, children }) => (
  <span className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap ${cls}`}>{children}</span>
);

export const Th: React.FC<{ children?: React.ReactNode; right?: boolean }> = ({ children, right }) => (
  <th className={`px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 ${right ? 'text-right' : 'text-left'}`}>{children}</th>
);
export const Td: React.FC<{ children?: React.ReactNode; right?: boolean; className?: string }> = ({ children, right, className = '' }) => (
  <td className={`px-3 py-2 text-sm text-slate-300 align-top ${right ? 'text-right' : ''} ${className}`}>{children}</td>
);

export const TableWrap: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900/60">
    <table className="w-full">{children}</table>
  </div>
);

export const ErrorNote: React.FC<{ error?: string }> = ({ error }) =>
  error ? <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-sm text-red-300">{error}</div> : null;

export interface Field {
  key: string;
  label: string;
  type?: 'text' | 'number' | 'money' | 'select' | 'date' | 'textarea';
  options?: { value: string; label: string }[] | string[];
  required?: boolean;
  wide?: boolean;
  dynOptions?: (v: Record<string, any>) => Field['options'];
}

const opts = (o: Field['options']) => (o ?? []).map((x) => (typeof x === 'string' ? { value: x, label: x } : x));

export const Drawer: React.FC<{
  title: string;
  fields: Field[];
  value: Record<string, any>;
  onClose: () => void;
  onSave: (v: Record<string, any>) => Promise<string | null>;
  onDelete?: () => Promise<void>;
  children?: React.ReactNode;
}> = ({ title, fields, value, onClose, onSave, onDelete, children }) => {
  const [v, setV] = useState<Record<string, any>>(value);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = (k: string, x: any) => setV((p) => ({ ...p, [k]: x }));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr('');
    const out: Record<string, any> = {};
    for (const f of fields) {
      let x = v[f.key];
      if ((f.type === 'number' || f.type === 'money') && x !== '' && x != null) x = Number(String(x).replace(/,/g, ''));
      if (x === '' || x === undefined) x = null;
      out[f.key] = x;
    }
    const e2 = await onSave(out);
    setBusy(false);
    if (e2) setErr(e2);
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60" onClick={onClose}>
      <form onSubmit={save} onClick={(e) => e.stopPropagation()} className="w-full max-w-2xl h-full overflow-y-auto bg-slate-900 border-l border-slate-700 p-5 space-y-4">
        <div className="flex items-center justify-between sticky top-0 bg-slate-900 pb-2 z-10">
          <h2 className="text-lg font-bold text-white">{title}</h2>
          <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {fields.map((f) => {
            const val = v[f.key] ?? '';
            return (
              <label key={f.key} className={`block ${f.wide || f.type === 'textarea' ? 'sm:col-span-2' : ''}`}>
                <span className="block text-xs text-slate-400 mb-1">
                  {f.label}
                  {f.required && ' *'}
                </span>
                {f.type === 'select' ? (
                  <select className={input} value={val} required={f.required} onChange={(e) => set(f.key, e.target.value)}>
                    {!f.required && <option value="">—</option>}
                    {opts(f.dynOptions ? f.dynOptions(v) : f.options).map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                ) : f.type === 'textarea' ? (
                  <textarea className={input} rows={3} value={val} onChange={(e) => set(f.key, e.target.value)} />
                ) : (
                  <input
                    className={input}
                    type={f.type === 'date' ? 'date' : 'text'}
                    inputMode={f.type === 'number' || f.type === 'money' ? 'numeric' : undefined}
                    required={f.required}
                    value={f.type === 'money' && val !== '' ? Number(String(val).replace(/,/g, '')).toLocaleString('en-PK') : val}
                    onChange={(e) => set(f.key, f.type === 'money' ? e.target.value.replace(/[^\d]/g, '') : e.target.value)}
                  />
                )}
              </label>
            );
          })}
        </div>
        {children}
        {err && <div className="text-sm text-red-400">{err}</div>}
        <div className="flex items-center justify-between pt-2 sticky bottom-0 bg-slate-900 py-3">
          {onDelete ? (
            <button
              type="button"
              onClick={async () => {
                if (window.confirm('Delete this record? This cannot be undone.')) await onDelete();
              }}
              className="text-sm text-red-400 hover:text-red-300"
            >
              Delete
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className={btnGhost}>
              Cancel
            </button>
            <button disabled={busy} className={`${btnPrimary} disabled:opacity-50`}>
              {busy ? 'Saving…' : 'Save'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
