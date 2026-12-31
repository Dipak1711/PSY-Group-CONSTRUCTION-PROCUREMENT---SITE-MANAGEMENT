import type { DB, Event, Role, User } from '../../types';
import { can, siteIdsFor, type Action } from '../../app/permissions';
import { now, today } from '../clock';

export const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
export function fail(message: string): never { throw new Error(message); }
export const need = (v: unknown, label: string) => { if (v === '' || v === undefined || v === null || (typeof v === 'string' && !v.trim())) fail(`${label} is required.`); };
export const positive = (n: number, label: string) => { if (!Number.isFinite(n) || n <= 0) fail(`${label} must be greater than zero.`); };
export const nonNegative = (n: number, label: string) => { if (!Number.isFinite(n) || n < 0) fail(`${label} cannot be negative.`); };

export function allow(db: DB, user: User, action: Action, siteId?: string) {
  if (!can(db, user, action)) fail('You do not have permission for this action.');
  if (siteId && !siteIdsFor(db, user).includes(siteId)) fail('This site is not assigned to you.');
}
export const find = <T extends { id: string }>(list: T[], id: string, label = 'Record'): T => list.find((x) => x.id === id) ?? fail(`${label} not found.`);
/** Automatic document number, e.g. PSY/PO/2027/0001. */
export function nextNo(db: DB, code: string) {
  const key = `${code}/${today().slice(0, 4)}`;
  db.counters[key] = (db.counters[key] ?? 0) + 1;
  return `PSY/${key}/${String(db.counters[key]).padStart(4, '0')}`;
}
export const event = (user: User | null, action: string, remarks = ''): Event => ({ at: now().toISOString(), userId: user?.id ?? 'vendor', action, remarks });
export function log(db: DB, user: User | null, action: string, record: string, description: string) {
  db.activity.push({ id: uid(), at: now().toISOString(), userId: user?.id ?? 'vendor', action, record, description });
}
export function notify(db: DB, roles: Role[], text: string, link: string, siteId?: string) {
  db.notifications.push({ id: uid(), at: now().toISOString(), text, link, roles: [...new Set<Role>([...roles, 'owner'])], siteId, readBy: [] });
}
