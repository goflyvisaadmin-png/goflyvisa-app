import React, { useState } from 'react';
import { ClipboardCheck, ArrowLeft, ArrowRight, Loader2, Printer, Phone, RotateCcw } from 'lucide-react';
import { ReportView, Report } from './ReportView';

type Opt = string[];
interface Q {
  key: string;
  label: string;
  type?: 'text' | 'tel' | 'email' | 'select' | 'textarea' | 'number';
  options?: Opt;
  required?: boolean;
  placeholder?: string;
  wide?: boolean;
}

const STEPS: { title: string; hint: string; fields: Q[] }[] = [
  {
    title: 'About you',
    hint: 'So we can address your report and reach you.',
    fields: [
      { key: 'full_name', label: 'Full name', required: true },
      { key: 'phone', label: 'WhatsApp / phone', type: 'tel', required: true, placeholder: '03xx xxxxxxx' },
      { key: 'email', label: 'Email', type: 'email' },
      { key: 'city', label: 'City', placeholder: 'Islamabad, Rawalpindi, Lahore…' },
      { key: 'age', label: 'Age', type: 'number' },
      { key: 'marital_status', label: 'Marital status', type: 'select', options: ['Single', 'Married', 'Married with children'] },
    ],
  },
  {
    title: 'Your education',
    hint: 'Your last completed qualification matters most.',
    fields: [
      { key: 'highest_qualification', label: 'Highest qualification', type: 'select', required: true, options: ['Matric / O-Levels', 'FSc / ICS / FA / A-Levels', 'Bachelor (2-year)', 'Bachelor (4-year / 16 years)', 'Master (MS / MPhil / MBA)', 'PhD', 'Diploma / DAE'] },
      { key: 'field_of_study', label: 'Field / major', placeholder: 'e.g. BS Computer Science' },
      { key: 'grades', label: 'Marks / CGPA', placeholder: 'e.g. 3.2/4 or 72%' },
      { key: 'passing_year', label: 'Year of passing', type: 'number' },
      { key: 'gap_years', label: 'Gap since last study (years) & what you did', placeholder: 'e.g. 2 years, working at a bank', wide: true },
      { key: 'work_experience', label: 'Work experience', placeholder: 'e.g. 3 years software engineer', wide: true },
    ],
  },
  {
    title: 'Where you want to go',
    hint: 'Not sure? Choose "Not sure" — the report will suggest options.',
    fields: [
      { key: 'target_country', label: 'Preferred country', type: 'select', required: true, options: ['Germany', 'UK', 'Canada', 'USA', 'Australia', 'Italy', 'France', 'China', 'Malaysia', 'Ireland', 'Not sure'] },
      { key: 'degree_level', label: 'Level you want to study', type: 'select', required: true, options: ['Foundation / Diploma', "Bachelor's", "Master's", 'MBA', 'PhD', 'Language course'] },
      { key: 'desired_program', label: 'Program / subject you want', placeholder: 'e.g. MS Data Science' },
      { key: 'intake', label: 'Preferred intake', type: 'select', options: ['As soon as possible', 'Next spring / winter', 'Next fall / September', 'In 12+ months'] },
    ],
  },
  {
    title: 'English, money and history',
    hint: 'Honest answers give you an accurate report. Nothing is shared.',
    fields: [
      { key: 'english_test', label: 'English test', type: 'select', options: ['Not taken yet', 'IELTS Academic', 'PTE Academic', 'TOEFL iBT', 'Duolingo', 'MOI (medium of instruction) letter only'] },
      { key: 'english_score', label: 'Score (if taken)', placeholder: 'e.g. IELTS 6.5 (no band below 6)' },
      { key: 'budget', label: 'Total budget for first year', type: 'select', required: true, options: ['Under PKR 2 million', 'PKR 2–4 million', 'PKR 4–7 million', 'PKR 7–12 million', 'Above PKR 12 million', 'Need full scholarship'] },
      { key: 'sponsor', label: 'Who will pay?', type: 'select', options: ['Myself', 'Parents', 'Relative', 'Scholarship', 'Bank loan', 'Mixed'] },
      { key: 'previous_refusal', label: 'Any previous visa refusal?', type: 'select', options: ['No', 'Yes — one', 'Yes — more than one'] },
      { key: 'travel_history', label: 'Countries visited before', placeholder: 'e.g. UAE, Saudi Arabia (Umrah)' },
      { key: 'notes', label: 'Anything else we should know?', type: 'textarea', wide: true },
    ],
  },
];

const inputCls =
  'w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500';

export function AssessmentForm() {
  const [step, setStep] = useState(0);
  const [v, setV] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [report, setReport] = useState<Report | null>(null);
  const [savedOnly, setSavedOnly] = useState(false);

  const cur = STEPS[step];
  const set = (k: string, x: string) => setV((p) => ({ ...p, [k]: x }));
  const missing = cur.fields.filter((f) => f.required && !String(v[f.key] ?? '').trim());

  async function submit() {
    setBusy(true);
    setErr('');
    try {
      const res = await fetch('/api/assessment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ form: v }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (json.id) setSavedOnly(true);
        throw new Error(json.error || 'Something went wrong. Please try again.');
      }
      setReport(json.report);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  function next(e: React.FormEvent) {
    e.preventDefault();
    if (missing.length) return setErr(`Please fill: ${missing.map((m) => m.label).join(', ')}`);
    setErr('');
    if (step < STEPS.length - 1) setStep(step + 1);
    else submit();
  }

  if (report)
    return (
      <div className="max-w-5xl mx-auto px-4 py-10">
        <div className="flex flex-wrap items-center justify-end gap-2 mb-4 print:hidden">
          <button onClick={() => window.print()} className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 text-sm text-white hover:bg-slate-700">
            <Printer className="w-4 h-4" /> Print / save PDF
          </button>
          <button
            onClick={() => {
              setReport(null);
              setStep(0);
              setV({});
            }}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 text-sm text-white hover:bg-slate-700"
          >
            <RotateCcw className="w-4 h-4" /> New assessment
          </button>
        </div>
        <ReportView report={report} name={v.full_name} country={v.target_country !== 'Not sure' ? v.target_country : undefined} />
        <div className="mt-6 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-5 flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div>
            <div className="font-bold text-white">Want a counsellor to walk you through this?</div>
            <div className="text-sm text-slate-300">Your details are with our Islamabad office. We'll call you on {v.phone} within one working day.</div>
          </div>
          <Phone className="w-8 h-8 text-emerald-400" />
        </div>
      </div>
    );

  return (
    <div className="max-w-3xl mx-auto px-4 py-10">
      <div className="text-center mb-8">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-semibold">
          <ClipboardCheck className="w-3.5 h-3.5" /> Free study-abroad assessment
        </div>
        <h1 className="mt-3 text-3xl sm:text-4xl font-extrabold text-white">What will it take for you to study abroad?</h1>
        <p className="mt-2 text-slate-400 text-sm">Answer 4 short steps. Get a personal report: requirements, documents, timeline and the money you'll need.</p>
      </div>

      <div className="flex gap-2 mb-6">
        {STEPS.map((s, i) => (
          <div key={s.title} className="flex-1">
            <div className={`h-1.5 rounded-full ${i <= step ? 'bg-emerald-500' : 'bg-slate-800'}`} />
            <div className={`mt-1.5 text-[11px] hidden sm:block ${i === step ? 'text-emerald-300 font-semibold' : 'text-slate-500'}`}>{s.title}</div>
          </div>
        ))}
      </div>

      <form onSubmit={next} className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 space-y-5">
        <div>
          <h2 className="text-xl font-bold text-white">
            Step {step + 1} of {STEPS.length}: {cur.title}
          </h2>
          <p className="text-xs text-slate-400 mt-1">{cur.hint}</p>
        </div>
        {/* honeypot */}
        <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" value={v.website ?? ''} onChange={(e) => set('website', e.target.value)} />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {cur.fields.map((f) => (
            <label key={f.key} className={`block ${f.wide || f.type === 'textarea' ? 'sm:col-span-2' : ''}`}>
              <span className="block text-xs text-slate-400 mb-1">
                {f.label}
                {f.required && <span className="text-emerald-400"> *</span>}
              </span>
              {f.type === 'select' ? (
                <select className={inputCls} value={v[f.key] ?? ''} onChange={(e) => set(f.key, e.target.value)}>
                  <option value="">Select…</option>
                  {f.options!.map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </select>
              ) : f.type === 'textarea' ? (
                <textarea className={inputCls} rows={3} value={v[f.key] ?? ''} onChange={(e) => set(f.key, e.target.value)} />
              ) : (
                <input className={inputCls} type={f.type ?? 'text'} placeholder={f.placeholder} value={v[f.key] ?? ''} onChange={(e) => set(f.key, e.target.value)} />
              )}
            </label>
          ))}
        </div>

        {err && <div className="text-sm text-amber-300">{err}{savedOnly && ' ✓ Your details were saved.'}</div>}

        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            disabled={step === 0 || busy}
            onClick={() => setStep(step - 1)}
            className="flex items-center gap-1 px-4 py-2 rounded-lg text-sm text-slate-300 hover:text-white disabled:opacity-30"
          >
            <ArrowLeft className="w-4 h-4" /> Back
          </button>
          <button disabled={busy} className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-500 text-slate-950 font-bold text-sm hover:bg-emerald-400 disabled:opacity-60">
            {busy ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Preparing your report (≈30s)…
              </>
            ) : step < STEPS.length - 1 ? (
              <>
                Next <ArrowRight className="w-4 h-4" />
              </>
            ) : (
              <>
                Generate my report <ClipboardCheck className="w-4 h-4" />
              </>
            )}
          </button>
        </div>
      </form>
      <p className="mt-4 text-center text-[11px] text-slate-500">Your answers are private and only used by GoFlyVisa counsellors to help you.</p>
    </div>
  );
}
