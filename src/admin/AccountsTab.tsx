import React, { useMemo, useState } from 'react';
import { Plus, Download, CheckCircle2, Circle } from 'lucide-react';
import { supabase, FinEntry, StaffUser, EXPENSE_CATEGORIES, INCOME_CATEGORIES, formatPKR, fmtDate, downloadCSV } from '../lib/supabase';
import { Badge, Th, Td, TableWrap, ErrorNote, input, btnGhost, btnPrimary, Drawer, Field } from './ui';

const KINDS = [
  { value: 'expense', label: 'Expense', color: 'bg-red-500/15 text-red-300' },
  { value: 'income', label: 'Income', color: 'bg-emerald-500/15 text-emerald-300' },
  { value: 'capital_in', label: 'Capital in (owner)', color: 'bg-sky-500/15 text-sky-300' },
  { value: 'capital_out', label: 'Capital out (owner)', color: 'bg-violet-500/15 text-violet-300' },
];

interface Props {
  rows: FinEntry[] | null;
  error: string;
  reload: () => void;
  me: StaffUser;
}

export function AccountsTab({ rows, error, reload, me }: Props) {
  const isSuper = me.role === 'super_admin';
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [kind, setKind] = useState('');
  const [edit, setEdit] = useState<Partial<FinEntry> | null>(null);

  const list = useMemo(() => (rows ?? []).filter((r) => (!month || r.entry_date.startsWith(month)) && (!kind || r.kind === kind)), [rows, month, kind]);

  const sum = (k: string, src = list) => src.filter((r) => r.kind === k).reduce((s, r) => s + r.amount_pkr, 0);
  const all = rows ?? [];
  const cashInHand = sum('income', all) + sum('capital_in', all) - sum('expense', all) - sum('capital_out', all);

  const byCategory = useMemo(() => {
    const m = new Map<string, number>();
    list.filter((r) => r.kind === 'expense').forEach((r) => m.set(r.category, (m.get(r.category) ?? 0) + r.amount_pkr));
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [list]);
  const maxCat = byCategory[0]?.[1] ?? 1;

  const fields: Field[] = [
    { key: 'entry_date', label: 'Date', type: 'date', required: true },
    { key: 'kind', label: 'Type', type: 'select', required: true, options: (isSuper ? KINDS : KINDS.slice(0, 2)).map((k) => ({ value: k.value, label: k.label })) },
    { key: 'category', label: 'Category', type: 'select', required: true, dynOptions: (x) => (x.kind === 'income' ? INCOME_CATEGORIES : x.kind === 'expense' || !x.kind ? EXPENSE_CATEGORIES : ['Owner investment', 'Owner withdrawal', 'Other']) },
    { key: 'amount_pkr', label: 'Amount (PKR)', type: 'money', required: true },
    { key: 'details', label: 'Details (what / paid to / received from)', required: true, wide: true },
    { key: 'method', label: 'Paid by', type: 'select', required: true, options: [{ value: 'cash', label: 'Cash' }, { value: 'bank', label: 'Bank transfer' }, { value: 'online', label: 'JazzCash / Easypaisa / card' }] },
    { key: 'remarks', label: 'Remarks', type: 'textarea' },
  ];

  async function toggleChecked(r: FinEntry) {
    await supabase.from('fin_entries').update({ checked: !r.checked }).eq('id', r.id);
    reload();
  }

  return (
    <div className="space-y-4">
      {isSuper && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Kpi label={`Income (${month || 'all'})`} value={formatPKR(sum('income'))} cls="text-emerald-300" />
          <Kpi label={`Expenses (${month || 'all'})`} value={formatPKR(sum('expense'))} cls="text-red-300" />
          <Kpi label="Net profit / loss" value={formatPKR(sum('income') - sum('expense'))} cls={sum('income') - sum('expense') >= 0 ? 'text-emerald-300' : 'text-red-300'} />
          <Kpi label="Cash in hand (all time)" value={formatPKR(cashInHand)} cls="text-white" />
        </div>
      )}
      {!isSuper && <div className="text-sm text-slate-400">Add office expenses and money received. You see only your own entries. Once the owner marks an entry as checked it can no longer be changed.</div>}

      <div className="flex flex-wrap items-center gap-2">
        <input type="month" className={`${input} w-auto`} value={month} onChange={(e) => setMonth(e.target.value)} />
        <button className={btnGhost} onClick={() => setMonth('')}>
          All months
        </button>
        <select className={`${input} w-auto`} value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="">All types</option>
          {KINDS.map((k) => (
            <option key={k.value} value={k.value}>
              {k.label}
            </option>
          ))}
        </select>
        <div className="flex-1" />
        <button
          className={btnGhost}
          onClick={() => downloadCSV(`accounts-${month || 'all'}.csv`, list.map((r) => ({ date: r.entry_date, type: r.kind, category: r.category, details: r.details, amount_pkr: r.amount_pkr, method: r.method, entered_by: r.created_by_name, checked: r.checked, remarks: r.remarks })))}
        >
          <Download className="w-4 h-4" /> CSV
        </button>
        <button className={btnPrimary} onClick={() => setEdit({ entry_date: new Date().toISOString().slice(0, 10), kind: 'expense', method: 'cash' })}>
          <Plus className="w-4 h-4" /> Add entry
        </button>
      </div>
      <ErrorNote error={error} />

      <div className="grid grid-cols-1 xl:grid-cols-[1fr_320px] gap-4">
        <TableWrap>
          <thead className="border-b border-slate-800">
            <tr>
              <Th>Date</Th>
              <Th>Type</Th>
              <Th>Category / details</Th>
              <Th right>Amount</Th>
              <Th>Method</Th>
              <Th>By</Th>
              <Th>Checked</Th>
            </tr>
          </thead>
          <tbody>
            {rows === null && (
              <tr>
                <Td>Loading…</Td>
              </tr>
            )}
            {list.map((r) => {
              const k = KINDS.find((x) => x.value === r.kind)!;
              const canEdit = isSuper || (!r.checked && r.created_by === me.user_id);
              return (
                <tr key={r.id} onClick={() => canEdit && setEdit(r)} className={`border-b border-slate-800/60 ${canEdit ? 'hover:bg-slate-800/40 cursor-pointer' : ''}`}>
                  <Td className="text-xs whitespace-nowrap">{fmtDate(r.entry_date)}</Td>
                  <Td>
                    <Badge cls={k.color}>{k.label}</Badge>
                  </Td>
                  <Td>
                    <div className="text-white text-sm">{r.category}</div>
                    <div className="text-xs text-slate-500">{r.details}</div>
                  </Td>
                  <Td right className={`font-mono whitespace-nowrap ${r.kind === 'expense' || r.kind === 'capital_out' ? 'text-red-300' : 'text-emerald-300'}`}>
                    {r.kind === 'expense' || r.kind === 'capital_out' ? '−' : '+'}
                    {formatPKR(r.amount_pkr)}
                  </Td>
                  <Td className="text-xs capitalize">{r.method}</Td>
                  <Td className="text-xs">{r.created_by_name ?? '—'}</Td>
                  <Td>
                    {isSuper ? (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleChecked(r);
                        }}
                        title={r.checked ? 'Checked. Click to unlock for staff.' : 'Mark checked (staff can no longer edit)'}
                      >
                        {r.checked ? <CheckCircle2 className="w-5 h-5 text-emerald-400" /> : <Circle className="w-5 h-5 text-slate-600" />}
                      </button>
                    ) : r.checked ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                    ) : null}
                  </Td>
                </tr>
              );
            })}
            {rows && list.length === 0 && (
              <tr>
                <Td className="text-slate-500">No entries for this period.</Td>
              </tr>
            )}
          </tbody>
        </TableWrap>

        <section className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 h-fit">
          <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-400 mb-3">Where the money went</h3>
          {byCategory.length === 0 && <div className="text-sm text-slate-500">No expenses in this period.</div>}
          <div className="space-y-2">
            {byCategory.map(([cat, amt]) => (
              <div key={cat}>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-300">{cat}</span>
                  <span className="font-mono text-slate-400">{formatPKR(amt)}</span>
                </div>
                <div className="h-1.5 mt-1 rounded-full bg-slate-800 overflow-hidden">
                  <div className="h-full bg-red-400/70" style={{ width: `${(amt / maxCat) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {edit && (
        <Drawer
          key={edit.id ?? 'new'}
          title={edit.id ? 'Edit entry' : 'New entry'}
          fields={fields}
          value={edit}
          onClose={() => setEdit(null)}
          onSave={async (v) => {
            const { error } = edit.id ? await supabase.from('fin_entries').update(v).eq('id', edit.id) : await supabase.from('fin_entries').insert(v);
            if (error) return error.message;
            setEdit(null);
            reload();
            return null;
          }}
          onDelete={
            edit.id
              ? async () => {
                  await supabase.from('fin_entries').delete().eq('id', edit.id!);
                  setEdit(null);
                  reload();
                }
              : undefined
          }
        />
      )}
    </div>
  );
}

function Kpi({ label, value, cls }: { label: string; value: string; cls: string }) {
  return (
    <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800">
      <div className="text-[11px] uppercase tracking-wider text-slate-500">{label}</div>
      <div className={`mt-1 text-xl font-extrabold ${cls}`}>{value}</div>
    </div>
  );
}
