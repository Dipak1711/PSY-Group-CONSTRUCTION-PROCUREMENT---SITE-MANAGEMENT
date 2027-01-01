import { Link } from 'react-router-dom';
import { ArrowRight, Check, CheckCircle2, X } from 'lucide-react';
import { STAGES, type Guide } from '../../services/guide';
import { getDB } from '../../services/storage';
import { canOpen, pageOf, ROLE_LABEL } from '../../app/permissions';
import { NAV } from '../../app/nav';
import { DEMO_PASSWORD } from '../../data/seed';

const SESSION = 'psy-erp.user';
/** "Purchase Management → Material Requests" */
const pageName = (path: string) => {
  for (const [group, items] of NAV) for (const [to, label] of items) if (to === pageOf(path)) return `${group} → ${label}`;
  return 'Dashboard';
};

export function NextStepPopup({ guide, onClose }: { guide: Guide; onClose: () => void }) {
  const db = getDB();
  const me = db.users.find((u) => u.id === sessionStorage.getItem(SESSION));
  const { next, stage } = guide;
  // The person who has to act: the one named, else someone of that role on that site.
  const people = next ? db.users.filter((u) => u.role === next.role && u.status === 'Active') : [];
  const person = next && (people.find((u) => u.id === next.userId) ?? people.find((u) => next.siteId && u.siteIds.includes(next.siteId)) ?? people[0]);
  const mine = !!me && !!next && me.role === next.role;
  // Demo shortcut to follow the work into the next person's login; never offered once a password has been changed.
  const canSwitch = !mine && person?.password === DEMO_PASSWORD;
  const switchUser = () => { sessionStorage.setItem(SESSION, person!.id); location.hash = next!.path; location.reload(); };
  const button = 'inline-flex items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium';

  return (
    <div className="fixed inset-0 z-[55] flex items-center justify-center overflow-y-auto bg-stone-900/45 p-4">
      <div role="dialog" aria-modal="true" aria-label="What happens next" className="w-full max-w-xl overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-start gap-3 border-b border-emerald-100 bg-emerald-50 px-5 py-4">
          <CheckCircle2 size={24} className="flex-none text-emerald-700" />
          <p className="flex-1 font-semibold text-ink">{guide.done}</p>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded p-1 text-stone-500 hover:bg-emerald-100"><X size={18} /></button>
        </div>
        {stage !== undefined && (
          <ol className="flex items-start px-3 pt-4">
            {STAGES.map((label, i) => (
              <li key={label} className="relative flex flex-1 flex-col items-center gap-1 text-center">
                {i > 0 && <span className={`absolute top-3 right-1/2 h-0.5 w-full ${i <= stage ? 'bg-brand' : 'bg-stone-200'}`} />}
                <span className={`relative grid size-6 place-items-center rounded-full border-2 text-[11px] font-bold ${i < stage ? 'border-brand bg-brand text-white' : i === stage ? 'border-brand bg-white text-brand ring-4 ring-brand/15' : 'border-stone-200 bg-white text-stone-400'}`}>{i < stage ? <Check size={13} /> : i + 1}</span>
                <span className={`text-[11px] leading-tight ${i === stage ? 'font-bold text-brand' : 'text-stone-500'}`}>{label}</span>
              </li>
            ))}
          </ol>
        )}
        {next && (
          <div className="px-5 pt-4">
            <p className="mb-2 text-xs font-bold tracking-wide text-gold uppercase">{stage === STAGES.length ? 'Where to see it' : 'Next step'}</p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-xl border border-stone-200 p-4 text-sm">
              <dt className="text-stone-500">Who</dt><dd className="font-semibold text-ink">{ROLE_LABEL[next.role]}{mine ? ' (you)' : person ? ` — ${person.name}, login “${person.username}”` : ''}</dd>
              <dt className="text-stone-500">Page</dt><dd className="font-semibold text-ink">{pageName(next.path)}</dd>
              <dt className="text-stone-500">Do this</dt><dd className="text-ink">{next.todo}</dd>
            </dl>
          </div>
        )}
        <div className="flex flex-wrap justify-end gap-2 px-5 py-4">
          <button type="button" onClick={onClose} className={`${button} mr-auto text-stone-600 hover:bg-stone-100`}>Stay here</button>
          {next && me && canOpen(db, me, next.path) && (
            <Link to={next.path} onClick={onClose} className={`${button} ${canSwitch ? 'border border-stone-300 bg-white text-ink hover:bg-stone-50' : 'bg-brand text-white hover:bg-brand-dark'}`}>Open page</Link>
          )}
          {next && canSwitch && <button type="button" onClick={switchUser} className={`${button} bg-brand text-white hover:bg-brand-dark`}>Continue as {ROLE_LABEL[next.role]}<ArrowRight size={15} /></button>}
        </div>
      </div>
    </div>
  );
}
