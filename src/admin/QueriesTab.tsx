import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Search, Download, X, Phone, Mail, ArrowRightCircle, MessageCircle, Sparkles, RefreshCw, Loader2, FileDown } from 'lucide-react';
import { supabase, StudentQuery, StaffUser, QUERY_STATUS, fmtDate, downloadCSV, adminApi } from '../lib/supabase';
import { ReportView } from '../components/assessment/ReportView';
import { Badge, Th, Td, TableWrap, ErrorNote, input, btnGhost, btnPrimary } from './ui';

interface Props {
  rows: StudentQuery[] | null;
  error: string;
  reload: () => void;
  staff: StaffUser[];
  staffName: (id: string | null) => string;
  isSuper: boolean;
  onConverted: () => void;
}

const COUNTRY_MAP: Record<string, string> = { 'Not sure': 'Other', Ireland: 'Other' };

export function QueriesTab({ rows, error, reload, staff, staffName, isSuper, onConverted }: Props) {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [open, setOpen] = useState<StudentQuery | null>(null);

  const list = useMemo(() => {
    const t = q.toLowerCase();
    return (rows ?? []).filter(
      (r) =>
        (!status || r.status === status) &&
        (!t || [r.full_name, r.phone, r.email, r.city, r.target_country].some((x) => (x ?? '').toLowerCase().includes(t))),
    );
  }, [rows, q, status]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-500" />
          <input className={`${input} pl-9`} placeholder="Search name, phone, city, country…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className={`${input} w-auto`} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          {QUERY_STATUS.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
        <button
          className={btnGhost}
          onClick={() =>
            downloadCSV(
              'student-queries.csv',
              list.map((r) => ({ date: r.created_at.slice(0, 10), name: r.full_name, phone: r.phone, email: r.email, city: r.city, country: r.target_country, level: r.degree_level, status: r.status, assigned: staffName(r.assigned_to), notes: r.notes })),
            )
          }
        >
          <Download className="w-4 h-4" /> CSV
        </button>
      </div>
      <ErrorNote error={error} />
      <TableWrap>
        <thead className="border-b border-slate-800">
          <tr>
            <Th>Date</Th>
            <Th>Student</Th>
            <Th>Contact</Th>
            <Th>Wants</Th>
            <Th>Profile</Th>
            <Th>Status</Th>
            <Th>Assigned</Th>
          </tr>
        </thead>
        <tbody>
          {rows === null && (
            <tr>
              <Td>Loading…</Td>
            </tr>
          )}
          {list.map((r) => {
            const st = QUERY_STATUS.find((s) => s.value === r.status)!;
            return (
              <tr key={r.id} onClick={() => setOpen(r)} className="border-b border-slate-800/60 hover:bg-slate-800/40 cursor-pointer">
                <Td className="whitespace-nowrap text-xs">{fmtDate(r.created_at)}</Td>
                <Td>
                  <div className="text-white font-semibold">{r.full_name}</div>
                  <div className="text-xs text-slate-500">{r.city ?? ''}</div>
                </Td>
                <Td className="text-xs">
                  <div>{r.phone}</div>
                  <div className="text-slate-500">{r.email}</div>
                </Td>
                <Td className="text-xs">
                  <div>{r.target_country}</div>
                  <div className="text-slate-500">{r.degree_level}</div>
                </Td>
                <Td className="text-xs">
                  <div>{r.form?.highest_qualification}</div>
                  <div className="text-slate-500">
                    {r.form?.budget} {r.report?.eligibility ? `· ${r.report.eligibility}` : ''}
                  </div>
                </Td>
                <Td>
                  <Badge cls={st.color}>{st.label}</Badge>
                </Td>
                <Td className="text-xs">{staffName(r.assigned_to)}</Td>
              </tr>
            );
          })}
          {rows && list.length === 0 && (
            <tr>
              <Td className="text-slate-500">No queries match.</Td>
            </tr>
          )}
        </tbody>
      </TableWrap>
      {open && (
        <QueryDetail
          row={open}
          staff={staff}
          isSuper={isSuper}
          onClose={() => setOpen(null)}
          onSaved={() => {
            reload();
            setOpen(null);
          }}
          onConverted={onConverted}
        />
      )}
    </div>
  );
}

function QueryDetail({ row, staff, isSuper, onClose, onSaved, onConverted }: { row: StudentQuery; staff: StaffUser[]; isSuper: boolean; onClose: () => void; onSaved: () => void; onConverted: () => void }) {
  const [status, setStatus] = useState(row.status);
  const [assigned, setAssigned] = useState(row.assigned_to ?? '');
  const [notes, setNotes] = useState(row.notes ?? '');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<any>(row.report);
  const [generating, setGenerating] = useState(false);
  const wa = (row.phone ?? '').replace(/[^\d]/g, '').replace(/^0/, '92');

  async function save() {
    setBusy(true);
    const { error } = await supabase.from('student_queries').update({ status, assigned_to: assigned || null, notes: notes || null }).eq('id', row.id);
    setBusy(false);
    if (error) setMsg(error.message);
    else onSaved();
  }

  async function convert() {
    setBusy(true);
    const country = row.target_country ? COUNTRY_MAP[row.target_country] ?? row.target_country : 'Other';
    const { error } = await supabase.from('applications').insert({
      query_id: row.id,
      student_name: row.full_name,
      phone: row.phone,
      email: row.email,
      country,
      program: row.form?.desired_program || row.degree_level,
      intake: row.form?.intake ?? null,
      assigned_to: assigned || null,
    });
    if (!error) await supabase.from('student_queries').update({ status: 'converted' }).eq('id', row.id);
    setBusy(false);
    if (error) return setMsg(error.message);
    onConverted();
    onSaved();
  }

  async function generate() {
    if (report && !window.confirm('Write a fresh report with Claude? This replaces the current one and uses AI credit.')) return;
    setGenerating(true);
    setMsg('');
    try {
      const r = await adminApi<{ report: any }>(`/api/admin/report/${row.id}`, 'POST');
      setReport(r.report);
    } catch (e: any) {
      setMsg(e.message);
    } finally {
      setGenerating(false);
    }
  }

  function downloadPdf() {
    const prevTitle = document.title;
    document.title = `GoFlyVisa report - ${row.full_name}`;
    document.body.classList.add('print-report');
    const done = () => {
      document.body.classList.remove('print-report');
      document.title = prevTitle;
      window.removeEventListener('afterprint', done);
    };
    window.addEventListener('afterprint', done);
    window.print();
  }

  async function remove() {
    if (!window.confirm('Delete this query permanently?')) return;
    const { error } = await supabase.from('student_queries').delete().eq('id', row.id);
    if (error) setMsg(error.message);
    else onSaved();
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-5xl h-full overflow-y-auto bg-[#0A0F1F] border-l border-slate-700 p-5 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-white">{row.full_name}</h2>
            <div className="text-xs text-slate-400">Submitted {new Date(row.created_at).toLocaleString('en-GB')}</div>
            <div className="mt-2 flex flex-wrap gap-2">
              {row.phone && (
                <a href={`tel:${row.phone}`} className={btnGhost}>
                  <Phone className="w-4 h-4" /> {row.phone}
                </a>
              )}
              {wa && (
                <a href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer" className={btnGhost}>
                  <MessageCircle className="w-4 h-4" /> WhatsApp
                </a>
              )}
              {row.email && (
                <a href={`mailto:${row.email}`} className={btnGhost}>
                  <Mail className="w-4 h-4" /> {row.email}
                </a>
              )}
            </div>
          </div>
          <button onClick={onClose} className="p-1 text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <section className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-2xl bg-slate-900 border border-slate-800">
          <label className="block">
            <span className="block text-xs text-slate-400 mb-1">Status</span>
            <select className={input} value={status} onChange={(e) => setStatus(e.target.value as StudentQuery['status'])}>
              {QUERY_STATUS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="block text-xs text-slate-400 mb-1">Assigned counsellor</span>
            <select className={input} value={assigned} onChange={(e) => setAssigned(e.target.value)}>
              <option value="">— unassigned —</option>
              {staff.filter((s) => s.active).map((s) => (
                <option key={s.user_id} value={s.user_id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <div className="flex items-end gap-2">
            <button disabled={busy} onClick={save} className={`${btnPrimary} flex-1 justify-center disabled:opacity-50`}>
              Save
            </button>
            <button disabled={busy} onClick={convert} title="Open an application case for this student" className={`${btnGhost} disabled:opacity-50`}>
              <ArrowRightCircle className="w-4 h-4" /> Start application
            </button>
          </div>
          <label className="block sm:col-span-3">
            <span className="block text-xs text-slate-400 mb-1">Counsellor notes (call log, what was discussed)</span>
            <textarea className={input} rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </label>
          {msg && <div className="sm:col-span-3 text-sm text-red-400">{msg}</div>}
        </section>

        <section className="p-4 rounded-2xl bg-slate-900 border border-slate-800">
          <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-400 mb-3">Form answers</h3>
          <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-2 text-sm">
            {Object.entries(row.form ?? {})
              .filter(([, v]) => v)
              .map(([k, v]) => (
                <div key={k}>
                  <dt className="text-[11px] uppercase tracking-wider text-slate-500">{k.replace(/_/g, ' ')}</dt>
                  <dd className="text-slate-200">{v}</dd>
                </div>
              ))}
          </dl>
        </section>

        <section className="p-4 rounded-2xl bg-slate-900 border border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-bold text-white">Student report</div>
            <div className="text-xs text-slate-400">
              {report ? 'Review it, then download the PDF and send it to the student on WhatsApp or email.' : 'Not written yet. Claude writes it from the form answers in about 30 seconds.'}
            </div>
          </div>
          <div className="flex gap-2">
            <button disabled={generating} onClick={generate} className={`${report ? btnGhost : btnPrimary} disabled:opacity-50`}>
              {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : report ? <RefreshCw className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />}
              {generating ? 'Writing report…' : report ? 'Regenerate' : 'Generate report with Claude'}
            </button>
            {report && (
              <button onClick={downloadPdf} className={btnPrimary}>
                <FileDown className="w-4 h-4" /> Download PDF
              </button>
            )}
          </div>
        </section>

        {report && <ReportView report={report} name={row.full_name} country={row.target_country ?? undefined} />}
        {report &&
          createPortal(
            <div id="report-print" className="hidden">
              <div className="flex items-center justify-between border-b-2 border-emerald-600 pb-3 mb-4">
                <div>
                  <div className="text-2xl font-extrabold text-slate-900">
                    GoFly<span className="text-emerald-600">Visa</span>
                  </div>
                  <div className="text-xs text-slate-600">Study abroad &amp; student visa counselling · Islamabad</div>
                </div>
                <div className="text-right text-xs text-slate-600">
                  <div>www.goflyvisa.com</div>
                  <div>Prepared for: {row.full_name}</div>
                </div>
              </div>
              <ReportView report={report} name={row.full_name} country={row.target_country ?? undefined} />
            </div>,
            document.body,
          )}

        {isSuper && (
          <button onClick={remove} className="text-sm text-red-400 hover:text-red-300">
            Delete query
          </button>
        )}
      </div>
    </div>
  );
}
