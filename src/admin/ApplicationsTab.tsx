import React, { useMemo, useState } from 'react';
import { Plus, Search, Download } from 'lucide-react';
import { supabase, Application, StaffUser, STAGES, COUNTRIES, formatPKR, fmtDate, downloadCSV } from '../lib/supabase';
import { Badge, Th, Td, TableWrap, ErrorNote, input, btnGhost, btnPrimary, Drawer, Field } from './ui';

interface Props {
  rows: Application[] | null;
  error: string;
  reload: () => void;
  staff: StaffUser[];
  staffName: (id: string | null) => string;
  isSuper: boolean;
}

export function ApplicationsTab({ rows, error, reload, staff, staffName, isSuper }: Props) {
  const [q, setQ] = useState('');
  const [stage, setStage] = useState('');
  const [country, setCountry] = useState('');
  const [edit, setEdit] = useState<Partial<Application> | null>(null);

  const fields: Field[] = [
    { key: 'student_name', label: 'Student name', required: true },
    { key: 'phone', label: 'Phone' },
    { key: 'email', label: 'Email' },
    { key: 'country', label: 'Country', type: 'select', options: COUNTRIES, required: true },
    { key: 'university', label: 'University' },
    { key: 'program', label: 'Program' },
    { key: 'intake', label: 'Intake', },
    { key: 'stage', label: 'Stage', type: 'select', options: STAGES.map((s) => ({ value: s.value, label: s.label })), required: true },
    { key: 'fee_agreed_pkr', label: 'Our fee agreed (PKR)', type: 'money' },
    { key: 'fee_received_pkr', label: 'Fee received so far (PKR)', type: 'money' },
    { key: 'next_action', label: 'Next action', wide: true },
    { key: 'next_action_date', label: 'Next action date', type: 'date' },
    { key: 'assigned_to', label: 'Counsellor', type: 'select', options: staff.filter((s) => s.active).map((s) => ({ value: s.user_id, label: s.name })) },
    { key: 'notes', label: 'Notes', type: 'textarea' },
  ];

  const list = useMemo(() => {
    const t = q.toLowerCase();
    return (rows ?? []).filter(
      (r) =>
        (!stage || r.stage === stage) &&
        (!country || r.country === country) &&
        (!t || [r.student_name, r.phone, r.university, r.program].some((x) => (x ?? '').toLowerCase().includes(t))),
    );
  }, [rows, q, stage, country]);

  const outstanding = list.reduce((s, r) => s + Math.max(0, (r.fee_agreed_pkr ?? 0) - (r.fee_received_pkr ?? 0)), 0);

  return (
    <div className="space-y-4">
      {/* stage pipeline chips */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        <button onClick={() => setStage('')} className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap ${!stage ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'}`}>
          All ({rows?.length ?? 0})
        </button>
        {STAGES.map((s) => {
          const n = (rows ?? []).filter((r) => r.stage === s.value).length;
          return (
            <button key={s.value} onClick={() => setStage(s.value)} className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap ${stage === s.value ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'}`}>
              {s.label} ({n})
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-500" />
          <input className={`${input} pl-9`} placeholder="Search student, university, program…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className={`${input} w-auto`} value={country} onChange={(e) => setCountry(e.target.value)}>
          <option value="">All countries</option>
          {COUNTRIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <span className="text-xs text-slate-400">Fees outstanding: <b className="text-amber-300">{formatPKR(outstanding)}</b></span>
        <div className="flex-1" />
        <button
          className={btnGhost}
          onClick={() =>
            downloadCSV(
              'applications.csv',
              list.map((r) => ({ student: r.student_name, phone: r.phone, country: r.country, university: r.university, program: r.program, intake: r.intake, stage: r.stage, fee_agreed: r.fee_agreed_pkr, fee_received: r.fee_received_pkr, next_action: r.next_action, next_date: r.next_action_date, counsellor: staffName(r.assigned_to) })),
            )
          }
        >
          <Download className="w-4 h-4" /> CSV
        </button>
        <button className={btnPrimary} onClick={() => setEdit({ stage: 'documents', country: 'Germany', fee_received_pkr: 0 })}>
          <Plus className="w-4 h-4" /> New application
        </button>
      </div>
      <ErrorNote error={error} />

      <TableWrap>
        <thead className="border-b border-slate-800">
          <tr>
            <Th>Student</Th>
            <Th>Destination</Th>
            <Th>Stage</Th>
            <Th>Next action</Th>
            <Th right>Fee</Th>
            <Th>Counsellor</Th>
            <Th>Updated</Th>
          </tr>
        </thead>
        <tbody>
          {rows === null && (
            <tr>
              <Td>Loading…</Td>
            </tr>
          )}
          {list.map((r) => {
            const st = STAGES.find((s) => s.value === r.stage) ?? STAGES[0];
            const overdue = r.next_action_date && r.next_action_date < new Date().toISOString().slice(0, 10);
            return (
              <tr key={r.id} onClick={() => setEdit(r)} className="border-b border-slate-800/60 hover:bg-slate-800/40 cursor-pointer">
                <Td>
                  <div className="text-white font-semibold">{r.student_name}</div>
                  <div className="text-xs text-slate-500">{r.phone}</div>
                </Td>
                <Td className="text-xs">
                  <div>{r.country}</div>
                  <div className="text-slate-500">
                    {[r.university, r.program, r.intake].filter(Boolean).join(' · ')}
                  </div>
                </Td>
                <Td>
                  <Badge cls={st.color}>{st.label}</Badge>
                </Td>
                <Td className="text-xs">
                  <div>{r.next_action ?? '—'}</div>
                  <div className={overdue ? 'text-red-400 font-semibold' : 'text-slate-500'}>{r.next_action_date ? fmtDate(r.next_action_date) : ''}</div>
                </Td>
                <Td right className="text-xs whitespace-nowrap">
                  <div>{formatPKR(r.fee_received_pkr)}</div>
                  <div className="text-slate-500">of {formatPKR(r.fee_agreed_pkr)}</div>
                </Td>
                <Td className="text-xs">{staffName(r.assigned_to)}</Td>
                <Td className="text-xs whitespace-nowrap">{fmtDate(r.updated_at)}</Td>
              </tr>
            );
          })}
          {rows && list.length === 0 && (
            <tr>
              <Td className="text-slate-500">No applications.</Td>
            </tr>
          )}
        </tbody>
      </TableWrap>

      {edit && (
        <Drawer
          title={edit.id ? `Application · ${edit.student_name}` : 'New application'}
          fields={fields}
          value={edit}
          onClose={() => setEdit(null)}
          onSave={async (v) => {
            if (v.fee_received_pkr == null) v.fee_received_pkr = 0;
            const { error } = edit.id ? await supabase.from('applications').update(v).eq('id', edit.id) : await supabase.from('applications').insert(v);
            if (error) return error.message;
            setEdit(null);
            reload();
            return null;
          }}
          onDelete={
            edit.id && isSuper
              ? async () => {
                  await supabase.from('applications').delete().eq('id', edit.id!);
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
