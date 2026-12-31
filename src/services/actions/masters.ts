import type { DB, User } from '../../types';
import { today } from '../clock';
import { allow, fail, log, need, nonNegative, uid } from './common';
import type { Action } from '../../app/permissions';

export type MasterKind = 'sites' | 'materials' | 'vendors' | 'contractors' | 'users';
const RULES: Record<MasterKind, { action: Action; required: string[]; unique: string }> = {
  sites: { action: 'master.sites', required: ['name', 'code', 'address'], unique: 'code' },
  materials: { action: 'master.materials', required: ['name', 'code', 'category', 'unit'], unique: 'code' },
  vendors: { action: 'master.vendors', required: ['name', 'contact', 'whatsapp'], unique: 'name' },
  contractors: { action: 'master.contractors', required: ['name', 'phone', 'siteId', 'category'], unique: 'name' },
  users: { action: 'master.users', required: ['name', 'username', 'password', 'role'], unique: 'username' },
};

export function saveMaster(db: DB, user: User, kind: MasterKind, record: Record<string, any>) {
  const rule = RULES[kind];
  allow(db, user, rule.action);
  rule.required.forEach((k) => need(record[k], k[0].toUpperCase() + k.slice(1)));
  const list = db[kind] as unknown as Record<string, any>[];
  if (list.some((x) => x.id !== record.id && String(x[rule.unique]).toLowerCase() === String(record[rule.unique]).trim().toLowerCase())) fail(`Another record already uses this ${rule.unique}.`);
  if (kind === 'materials') { nonNegative(record.rate, 'Default rate'); nonNegative(record.gst, 'GST'); }
  if (kind === 'contractors') nonNegative(record.opening, 'Opening balance');
  if (kind === 'vendors' && !record.categories?.length) fail('Select at least one material category.');
  if (kind === 'users') {
    if (record.id === user.id && (record.status !== 'Active' || record.role !== user.role)) fail('You cannot deactivate or change the role of your own account.');
    if (['engineer', 'storekeeper'].includes(record.role) && !record.siteIds?.length) fail('Assign a site to this user.');
    if (record.role === 'contractor') {
      const c = db.contractors.find((x) => x.id === record.contractorId) ?? fail('Link this login to a contractor.');
      record.siteIds = [c.siteId];
    }
  }
  const existing = list.find((x) => x.id === record.id);
  if (existing) Object.assign(existing, record);
  else list.push({ ...record, id: uid() });
  log(db, user, existing ? 'Updated' : 'Added', kind, record.name);
}

export function setRate(db: DB, user: User, vendorId: string, materialId: string, rate: number) {
  allow(db, user, 'master.vendors');
  need(materialId, 'Material');
  if (!(rate > 0)) fail('Rate must be greater than zero.');
  db.rates.push({ id: uid(), vendorId, materialId, rate, date: today(), source: 'Rate card', userId: user.id });
  log(db, user, 'Updated rate', 'vendors', db.vendors.find((v) => v.id === vendorId)!.name);
}
export function markRead(db: DB, user: User, ids: string[]) {
  db.notifications.forEach((n) => { if (ids.includes(n.id) && !n.readBy.includes(user.id)) n.readBy.push(user.id); });
}
