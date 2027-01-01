import { useEffect, useMemo, useRef, useState, createContext, useContext, isValidElement, type ReactNode } from 'react';
import { ChevronDown, ChevronLeft, Inbox, LayoutDashboard, X, CheckCircle2, AlertCircle, Paperclip } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { NAV } from '../../app/nav';
import { Kpi, type Tone } from './Kpi';
import { commit, getDB, getFile } from '../../services/storage';
import type { Guide } from '../../services/guide';
import { NextStepPopup } from './NextStepPopup';
import type { DB } from '../../types';

/* ---------- Feedback: toasts and confirmation ---------- */
interface Feedback { guide: (g: Guide) => void; toast: (msg: string, bad?: boolean) => void; confirm: (title: string, body?: string, ok?: string) => Promise<boolean> }
const Ctx = createContext<Feedback>(null!);
export const useFeedback = () => useContext(Ctx);
export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<{ id: number; msg: string; bad?: boolean }[]>([]);
  const [ask, setAsk] = useState<{ title: string; body?: string; ok: string; done: (v: boolean) => void }>();
  const [next, setNext] = useState<Guide>();
  const api = useMemo<Feedback>(() => ({
    guide: setNext,
    toast: (msg, bad) => { const id = Math.random(); setToasts((t) => [...t, { id, msg, bad }]); setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), bad ? 6000 : 3500); },
    confirm: (title, body, ok = 'Confirm') => new Promise((done) => setAsk({ title, body, ok, done })),
  }), []);
  const close = (v: boolean) => { ask?.done(v); setAsk(undefined); };
  return (
    <Ctx.Provider value={api}>
      {children}
      {next && <NextStepPopup guide={next} onClose={() => setNext(undefined)} />}
      {ask && (
        <Modal title={ask.title} onClose={() => close(false)}>
          {ask.body && <p className="text-sm text-stone-600">{ask.body}</p>}
          <div className="mt-5 flex justify-end gap-2"><Button variant="ghost" onClick={() => close(false)}>Cancel</Button><Button onClick={() => close(true)}>{ask.ok}</Button></div>
        </Modal>
      )}
      <div className="fixed right-4 bottom-4 z-[60] space-y-2" role="status">
        {toasts.map((t) => (
          <div key={t.id} className={`flex max-w-sm items-start gap-2 rounded-lg px-4 py-3 text-sm text-white shadow-lg ${t.bad ? 'bg-red-700' : 'bg-emerald-700'}`}>
            {t.bad ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}{t.msg}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}
/** Run a business action atomically and report the outcome. Returns undefined if it failed. */
export function useAction() {
  const { toast, guide } = useFeedback();
  // `success` is a short message, or builds the "what happens next" popup from the saved data.
  return <T,>(fn: (db: DB) => T, success?: string | ((db: DB, value: T) => string | Guide)): { value: T } | undefined => {
    try {
      const value = commit(fn);
      const done = typeof success === 'function' ? success(getDB(), value) : success;
      if (typeof done === 'string') toast(done); else if (done) guide(done);
      return { value };
    }
    catch (e) { toast((e as Error).message, true); return undefined; }
  };
}

/* ---------- Basics ---------- */
const VARIANTS = {
  primary: 'bg-brand text-white hover:bg-brand-dark',
  outline: 'border border-stone-300 bg-white text-stone-700 hover:bg-stone-50',
  ghost: 'text-stone-600 hover:bg-stone-100',
  success: 'bg-emerald-700 text-white hover:bg-emerald-800',
  danger: 'border border-red-200 bg-white text-red-700 hover:bg-red-50',
};
export function Button({ variant = 'primary', small, className = '', ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof VARIANTS; small?: boolean }) {
  return <button type="button" {...p} className={`inline-flex items-center justify-center gap-1.5 rounded-lg font-medium whitespace-nowrap transition disabled:cursor-not-allowed disabled:opacity-40 ${small ? 'px-2.5 py-1.5 text-xs' : 'px-4 py-2 text-sm'} ${VARIANTS[variant]} ${className}`} />;
}
export const Card = ({ title, action, children, className = '', flush }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; flush?: boolean }) => (
  // A searchable list draws its own overview cards and table panel, so it is not boxed again.
  isValidElement<{ search?: boolean }>(children) && children.type === Table && children.props.search !== false ? (
    <section className={`min-w-0 ${className}`}>
      {title && <header className="mb-2 flex flex-wrap items-center justify-between gap-2"><h2 className="text-sm font-semibold text-ink">{title}</h2>{action}</header>}
      {children}
    </section>
  ) : (
  <section className={`min-w-0 rounded-xl border border-stone-200 bg-white ${className}`}>
    {title && <header className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 px-5 py-3"><h2 className="text-sm font-semibold text-ink">{title}</h2>{action}</header>}
    <div className={flush ? '' : 'p-5'}>{children}</div>
  </section>
  )
);
export const PageHeader = ({ title, hint, children, back }: { title: string; hint?: string; children?: ReactNode; back?: string }) => {
  const { pathname } = useLocation();
  const Icon = NAV.flatMap(([, items]) => items).filter(([to]) => to !== '/').find(([to]) => pathname === to || pathname.startsWith(`${to}/`))?.[2] ?? LayoutDashboard;
  return (
    <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-3">
      {back && <Link to={back} className="-mb-1 flex w-full items-center text-xs font-medium text-gold hover:underline"><ChevronLeft size={14} />Back</Link>}
      <i className="grid h-11 w-11 flex-none place-items-center rounded-xl bg-brand/10 text-brand"><Icon size={21} /></i>
      <div className="min-w-0 flex-1 basis-64">
        <h1 className="text-xl font-bold tracking-tight text-ink">{title}</h1>
        {hint && <p className="text-sm text-stone-500">{hint}</p>}
      </div>
      <div className="ml-auto flex flex-wrap items-center justify-end gap-2 [&_select]:!w-auto [&_select]:max-w-64"><div id="page-exports" className="flex gap-2 empty:hidden" />{children}</div>
    </div>
  );
};
/** Tells a non-technical user what to do next. */
export const NextStep = ({ children, action, tone = 'gold' }: { children: ReactNode; action?: ReactNode; tone?: 'gold' | 'red' | 'green' }) => (
  <div className={`mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${{ gold: 'border-amber-200 bg-amber-50 text-amber-900', red: 'border-red-200 bg-red-50 text-red-800', green: 'border-emerald-200 bg-emerald-50 text-emerald-800' }[tone]}`}>
    <div className="min-w-0 flex-1">{children}</div>{action}
  </div>
);
const TONES: [RegExp, string][] = [
  [/reject|discrepan|inactive|urgent|mismatch/i, 'bg-red-50 text-red-700 ring-red-200'],
  [/clarif|return|partial|pending|approval|invited|awaiting|advance/i, 'bg-amber-50 text-amber-800 ring-amber-200'],
  [/approved|fully|received|paid|posted|submitted|active|matched|po issued|complete/i, 'bg-emerald-50 text-emerald-700 ring-emerald-200'],
  [/sourcing|issued|review|clarified|open/i, 'bg-sky-50 text-sky-700 ring-sky-200'],
];
export const Badge = ({ children }: { children: string }) => (
  <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset ${TONES.find(([re]) => re.test(children))?.[1] ?? 'bg-stone-100 text-stone-600 ring-stone-200'}`}>{children}</span>
);
export const Empty = ({ text }: { text: string }) => <div className="flex flex-col items-center gap-2 py-10 text-sm text-stone-400"><Inbox size={28} />{text}</div>;
export const Stat = ({ label, value, to, icon, alert }: { label: string; value: ReactNode; to?: string; icon?: ReactNode; alert?: boolean }) => {
  const tone: Tone = alert ? 'amber' : /outstanding|overdue|payable|discrepan/i.test(label) ? 'red' : /value|stock|paid|active|credit|received/i.test(label) ? 'green' : /order|deliver|request|debit/i.test(label) ? 'blue' : 'brand';
  const body = <Kpi label={label} value={value} icon={icon} tone={tone} />;
  return to ? <Link to={to} className="block transition hover:-translate-y-0.5">{body}</Link> : body;
};
export function Modal({ title, children, onClose, wide }: { title: string; children: ReactNode; onClose: () => void; wide?: boolean }) {
  useEffect(() => { const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-stone-900/40 p-4 sm:pt-16">
      <div role="dialog" aria-label={title} className={`w-full rounded-2xl bg-white shadow-xl ${wide ? 'max-w-3xl' : 'max-w-lg'}`}>
        <div className="flex items-center justify-between border-b border-stone-100 px-5 py-3.5"><h3 className="font-semibold text-ink">{title}</h3><button onClick={onClose} aria-label="Close" className="rounded p-1 text-stone-400 hover:bg-stone-100"><X size={18} /></button></div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

/* ---------- Form controls ---------- */
export const Field = ({ label, required, hint, children, className = '' }: { label: string; required?: boolean; hint?: ReactNode; children: ReactNode; className?: string }) => (
  <div className={`min-w-0 ${className}`}>
    <label className="mb-1 block text-xs font-semibold text-stone-600">{label}{required && <span className="text-red-600"> *</span>}</label>
    {children}
    {hint && <p className="mt-1 text-xs text-stone-400">{hint}</p>}
  </div>
);
export const inputCls = 'w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/10 disabled:bg-stone-50 disabled:text-stone-500';
export const Input = (p: React.InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={`${inputCls} ${p.className ?? ''}`} />;
export const NumberInput = ({ value, onChange, ...p }: Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> & { value: number | ''; onChange: (n: number) => void }) => (
  <Input type="number" min={0} step="any" inputMode="decimal" {...p} value={value === 0 ? '' : value} placeholder={p.placeholder ?? '0'} onChange={(e) => onChange(Number(e.target.value))} />
);
export type Option = { value: string; label: string; hint?: string };
export const Select = ({ options, value, onChange, placeholder, ...p }: Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'onChange'> & { options: (Option | string)[]; onChange: (v: string) => void; placeholder?: string }) => (
  <select {...p} value={value} onChange={(e) => onChange(e.target.value)} className={`${inputCls} ${p.className ?? ''}`}>
    {placeholder !== undefined && <option value="">{placeholder}</option>}
    {options.map((o) => (typeof o === 'string' ? <option key={o}>{o}</option> : <option key={o.value} value={o.value}>{o.label}</option>))}
  </select>
);
/** Searchable dropdown. */
export function Combo({ options, value, onChange, placeholder = 'Search…' }: { options: Option[]; value: string; onChange: (v: string) => void; placeholder?: string }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const picked = options.find((o) => o.value === value);
  const list = options.filter((o) => `${o.label} ${o.hint ?? ''}`.toLowerCase().includes(q.toLowerCase()));
  useEffect(() => { const h = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false); document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h); }, []);
  const pick = (v: string) => { onChange(v); setOpen(false); };
  return (
    <div className="relative" ref={box}>
      <input
        className={`${inputCls} pr-8`} role="combobox" aria-expanded={open} placeholder={placeholder}
        value={open ? q : picked?.label ?? ''}
        onFocus={() => { setQ(''); setOpen(true); }}
        onChange={(e) => { setQ(e.target.value); setOpen(true); }}
        onKeyDown={(e) => { if (e.key === 'Enter' && list[0]) { e.preventDefault(); pick(list[0].value); e.currentTarget.blur(); } if (e.key === 'Escape' || e.key === 'Tab') setOpen(false); }}
      />
      <ChevronDown size={16} className="pointer-events-none absolute top-2.5 right-2.5 text-stone-400" />
      {open && (
        <ul className="absolute z-30 mt-1 max-h-56 w-full min-w-52 overflow-auto rounded-lg border border-stone-200 bg-white py-1 text-sm shadow-lg">
          {list.map((o) => (
            <li key={o.value}><button type="button" onClick={() => pick(o.value)} className={`flex w-full justify-between gap-3 px-3 py-2 text-left hover:bg-stone-50 ${o.value === value ? 'font-semibold text-brand' : ''}`}><span>{o.label}</span><span className="text-xs text-stone-400">{o.hint}</span></button></li>
          ))}
          {!list.length && <li className="px-3 py-2 text-stone-400">No match found</li>}
        </ul>
      )}
    </div>
  );
}

/* ---------- Data table ---------- */
import { Table } from './DataTable';
export { Table };
export type { Column } from './DataTable';

export const Tabs = ({ tabs, value, onChange }: { tabs: string[]; value: string; onChange: (t: string) => void }) => (
  <div className="mb-4 flex flex-wrap gap-1 rounded-lg bg-stone-100 p-1 text-sm">
    {tabs.map((t) => <button key={t} onClick={() => onChange(t)} className={`rounded-md px-3 py-1.5 font-medium ${value === t ? 'bg-white text-brand shadow-sm' : 'text-stone-500'}`}>{t}</button>)}
  </div>
);
export const Details = ({ items }: { items: [string, ReactNode][] }) => (
  <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm md:grid-cols-4">
    {items.map(([k, v]) => <div key={k} className="min-w-0"><dt className="text-xs text-stone-400">{k}</dt><dd className="font-medium break-words text-ink">{v || '—'}</dd></div>)}
  </dl>
);
export function Attachment({ id, name }: { id?: string; name?: string }) {
  const [open, setOpen] = useState(false);
  const data = id ? getFile(id) : null;
  if (!id || !data) return <span className="text-xs text-stone-400">{name ? `${name} (not stored)` : 'No file'}</span>;
  return (
    <>
      <button type="button" onClick={(e) => { e.stopPropagation(); setOpen(true); }} className="inline-flex items-center gap-1 text-sm font-medium text-brand hover:underline"><Paperclip size={14} />View</button>
      {open && (
        <Modal title={name ?? 'Attachment'} wide onClose={() => setOpen(false)}>
          {data.startsWith('data:image') ? <img src={data} alt={name} className="mx-auto max-h-[65vh]" /> : <iframe title={name} src={data} className="h-[65vh] w-full" />}
          <a href={data} download={name} className="mt-3 inline-block text-sm font-medium text-brand underline">Download file</a>
        </Modal>
      )}
    </>
  );
}
