import { useState } from 'react';
import { Eye, EyeOff, Lock, Pencil, RotateCcw, Save, ShieldCheck } from 'lucide-react';
import { useApp } from '../../app/session';
import { NAV } from '../../app/nav';
import { canWrite, CONFIG_ROLES, levelOf, OWNER_PAGES, ROLE_LABEL, standardLevel } from '../../app/permissions';
import { saveAccess } from '../../services/actions/settings';
import type { AppSettings, Level, Role } from '../../types';
import { useAction } from '../../components/common/ui';
import './settings.css';

const LEVELS = [['hidden', 'Hidden', EyeOff], ['read', 'Read', Eye], ['write', 'Write', Pencil]] as const;
const GROUPS = NAV.map(([group, items]) => [group, items.filter(([to]) => to !== '/' && !OWNER_PAGES.includes(to))] as const).filter(([, items]) => items.length);
const PAGE_LIST = GROUPS.flatMap(([, items]) => items.map(([to]) => to));

export function AccessControl() {
  const { db, user } = useApp();
  const act = useAction();
  const [role, setRole] = useState<Role>(CONFIG_ROLES[0]);
  const [drafts, setDrafts] = useState<NonNullable<AppSettings['access']>>({});
  const savedFor = (r: Role) => Object.fromEntries(PAGE_LIST.map((p) => [p, levelOf(db, r, p)]));
  const current = drafts[role] ?? savedFor(role);
  const changed = CONFIG_ROLES.filter((r) => drafts[r] && PAGE_LIST.some((p) => drafts[r]![p] !== savedFor(r)[p]));
  const edit = (pages: Record<string, Level>) => setDrafts((d) => ({ ...d, [role]: { ...current, ...pages } }));
  const allowed = (page: string, level: Level): Level => (level === 'write' && !canWrite(role, page) ? 'read' : level);

  return (
    <div className="vx">
      <div className="vx-head"><i><ShieldCheck size={22} /></i><h1>Access Control</h1></div>
      <section className="card">
        <div className="card-body">
          <div className="note"><Lock size={14} /><span><b>Owner / Admin</b> always has full access and cannot be changed. Write is offered only where the role does that job.</span></div>
          <div className="role-tabs">{CONFIG_ROLES.map((r) => <button key={r} type="button" aria-pressed={r === role} className={r === role ? 'on' : ''} onClick={() => setRole(r)}>{ROLE_LABEL[r]}</button>)}</div>
          <div className="acc-sum">
            <span>{[...LEVELS].reverse().map(([v, label]) => <b key={v}>{PAGE_LIST.filter((p) => current[p] === v).length} {label}</b>)}</span>
            <button type="button" className="btn ghost sm" onClick={() => edit(Object.fromEntries(PAGE_LIST.map((p) => [p, standardLevel(role, p)])))}><RotateCcw size={14} />Reset to standard</button>
          </div>
          <div className="acc-head"><h3>Pages</h3><span>Set all: {LEVELS.map(([v, label]) => <button key={v} type="button" className="btn ghost sm" onClick={() => edit(Object.fromEntries(PAGE_LIST.map((p) => [p, allowed(p, v)])))}>{label}</button>)}</span></div>
          {GROUPS.map(([group, items]) => (
            <div className="acc-sec" key={group}>
              <h4>{group}</h4>
              {items.map(([to, label]) => (
                <div className="acc-row" key={to}>
                  <b>{label}</b>
                  <div className="seg" role="radiogroup" aria-label={`${label} for ${ROLE_LABEL[role]}`}>
                    {LEVELS.filter(([v]) => v !== 'write' || canWrite(role, to)).map(([v, text, Icon]) => (
                      <button key={v} type="button" role="radio" aria-checked={current[to] === v} className={current[to] === v ? 'on' : ''} onClick={() => edit({ [to]: v })}><Icon size={14} />{text}</button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ))}
          {changed.length > 0 && (
            <div className="sticky-actions">
              <span>Unsaved changes for <b>{changed.map((r) => ROLE_LABEL[r]).join(', ')}</b></span>
              <button type="button" className="btn" onClick={() => setDrafts({})}>Discard</button>
              <button type="button" className="btn primary" onClick={() => { if (act((d) => saveAccess(d, user, Object.fromEntries(changed.map((r) => [r, drafts[r]]))), 'Access saved.')) setDrafts({}); }}><Save size={14} />Save changes</button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
