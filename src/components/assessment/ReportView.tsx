import React from 'react';
import { CalendarClock, Wallet, FileCheck2, AlertTriangle, ArrowRight, Compass, Languages, Landmark } from 'lucide-react';

export interface Report {
  summary: string;
  eligibility: 'strong' | 'moderate' | 'weak';
  eligibility_reason: string;
  recommended_route: string;
  timeline: { step: string; duration: string }[];
  total_time: string;
  costs: { item: string; amount_pkr: string }[];
  total_cost_pkr: string;
  funds_to_show: string;
  documents: string[];
  english_test: string;
  risks: string[];
  next_steps: string[];
  alternatives: string[];
}

const ELIG: Record<string, { label: string; cls: string }> = {
  strong: { label: 'Strong profile', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30 print:text-emerald-700' },
  moderate: { label: 'Moderate profile', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30 print:text-amber-700' },
  weak: { label: 'Needs work', cls: 'bg-red-500/15 text-red-300 border-red-500/30 print:text-red-700' },
};

const Card: React.FC<{ title: string; icon: React.ElementType; children: React.ReactNode; className?: string }> = ({ title, icon: Icon, children, className = '' }) => (
  <section className={`rounded-2xl border border-slate-800 bg-slate-900/60 p-5 break-inside-avoid print:bg-white print:border-slate-300 ${className}`}>
    <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-emerald-400 mb-3 print:text-emerald-700">
      <Icon className="w-4 h-4" /> {title}
    </h3>
    {children}
  </section>
);

const List: React.FC<{ items?: string[]; numbered?: boolean }> = ({ items = [], numbered }) => {
  const Tag = numbered ? 'ol' : 'ul';
  return (
    <Tag className={`space-y-1.5 text-sm text-slate-300 print:text-slate-800 ${numbered ? 'list-decimal' : 'list-disc'} pl-5`}>
      {items.map((x, i) => (
        <li key={i}>{x}</li>
      ))}
    </Tag>
  );
};

export function ReportView({ report, name, country }: { report: Report; name?: string; country?: string }) {
  const e = ELIG[report.eligibility] ?? ELIG.moderate;
  return (
    <div className="space-y-4 print:text-black">
      <div className="rounded-2xl border border-emerald-500/30 bg-gradient-to-br from-emerald-500/10 to-sky-500/5 p-6 print:bg-white print:border-slate-300">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-xs font-mono text-slate-400 print:text-slate-600">GoFlyVisa pre-assessment report · {new Date().toLocaleDateString('en-GB')}</div>
            <h2 className="text-2xl font-extrabold text-white mt-1 print:text-black">
              {name ? `${name}'s` : 'Your'} study plan{country ? ` for ${country}` : ''}
            </h2>
          </div>
          <span className={`px-3 py-1 rounded-full border text-xs font-bold ${e.cls}`}>{e.label}</span>
        </div>
        <p className="mt-3 text-sm text-slate-300 leading-relaxed print:text-slate-800">{report.summary}</p>
        <p className="mt-2 text-xs text-slate-400 print:text-slate-600">{report.eligibility_reason}</p>
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Stat label="Recommended route" value={report.recommended_route} />
          <Stat label="Total time needed" value={report.total_time} />
          <Stat label="First-year cost" value={report.total_cost_pkr} />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card title="Timeline" icon={CalendarClock}>
          <ol className="relative border-l border-slate-700 ml-2 space-y-3">
            {report.timeline?.map((t, i) => (
              <li key={i} className="pl-4">
                <span className="absolute -left-1.5 mt-1.5 w-3 h-3 rounded-full bg-emerald-500" />
                <div className="text-sm text-white font-semibold print:text-black">{t.step}</div>
                <div className="text-xs text-slate-400 print:text-slate-600">{t.duration}</div>
              </li>
            ))}
          </ol>
        </Card>

        <Card title="Money needed" icon={Wallet}>
          <table className="w-full text-sm">
            <tbody>
              {report.costs?.map((c, i) => (
                <tr key={i} className="border-b border-slate-800 print:border-slate-200">
                  <td className="py-1.5 pr-2 text-slate-300 print:text-slate-800">{c.item}</td>
                  <td className="py-1.5 text-right font-mono text-white whitespace-nowrap print:text-black">{c.amount_pkr}</td>
                </tr>
              ))}
              <tr>
                <td className="pt-2 font-bold text-emerald-300 print:text-emerald-700">First-year total</td>
                <td className="pt-2 text-right font-bold font-mono text-emerald-300 print:text-emerald-700">{report.total_cost_pkr}</td>
              </tr>
            </tbody>
          </table>
          <div className="mt-3 flex gap-2 text-xs text-slate-400 print:text-slate-600">
            <Landmark className="w-4 h-4 shrink-0 text-sky-400" />
            <span>
              <b className="text-slate-200 print:text-black">Funds to show:</b> {report.funds_to_show}
            </span>
          </div>
        </Card>

        <Card title="Documents you need" icon={FileCheck2}>
          <List items={report.documents} />
        </Card>

        <div className="space-y-4">
          <Card title="English test" icon={Languages}>
            <p className="text-sm text-slate-300 print:text-slate-800">{report.english_test}</p>
          </Card>
          <Card title="Risks to fix" icon={AlertTriangle}>
            <List items={report.risks} />
          </Card>
        </div>

        <Card title="Your next steps" icon={ArrowRight}>
          <List items={report.next_steps} numbered />
        </Card>

        <Card title="Other options for your profile" icon={Compass}>
          <List items={report.alternatives} />
        </Card>
      </div>

      <p className="text-[11px] text-slate-500 text-center print:text-slate-600">
        This report is guidance based on the information you gave and current published requirements. It is not a visa guarantee.
        Fees and exchange rates change; a GoFlyVisa counsellor will confirm the figures with you.
      </p>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-3 print:bg-white print:border-slate-300">
      <div className="text-[10px] uppercase tracking-wider text-slate-500">{label}</div>
      <div className="text-sm font-bold text-white mt-0.5 print:text-black">{value}</div>
    </div>
  );
}
