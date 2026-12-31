import type { AppSettings, DB, User } from '../../types';
import { canWrite, CONFIG_ROLES, OWNER_PAGES } from '../../app/permissions';
import { LIST_LABELS, type ListKey } from '../lists';
import { allow, fail, log } from './common';

export function saveAccess(db: DB, user: User, access: NonNullable<AppSettings['access']>) {
  allow(db, user, 'settings.manage');
  for (const [role, pages] of Object.entries(access)) {
    if (!CONFIG_ROLES.includes(role as User['role'])) fail('Owner access cannot be changed.');
    for (const [page, level] of Object.entries(pages))
      if (level !== 'hidden' && (OWNER_PAGES.includes(page) || (level === 'write' && !canWrite(role as User['role'], page)))) fail(`This access cannot be granted: ${page}.`);
  }
  db.settings = { ...db.settings, access: { ...db.settings?.access, ...access } };
  log(db, user, 'Updated', 'access control', Object.keys(access).join(', '));
}

export function saveList(db: DB, user: User, key: ListKey, items: string[]) {
  allow(db, user, 'settings.manage');
  const clean = items.map((x) => x.trim()).filter(Boolean);
  if (!clean.length) fail('Keep at least one choice.');
  if (new Set(clean.map((x) => x.toLowerCase())).size !== clean.length) fail('The same choice is listed twice.');
  // "Cash" is the one payment mode that needs no transaction reference.
  if (key === 'payModes' && !clean.includes('Cash')) fail('"Cash" cannot be renamed or removed.');
  db.settings = { ...db.settings, lists: { ...db.settings?.lists, [key]: clean } };
  log(db, user, 'Updated list', 'settings', LIST_LABELS[key]);
  return clean;
}
