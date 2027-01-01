import { describe, expect, it } from 'vitest';
import { seed } from '../src/data/seed';
import * as C from '../src/services/calculations';
import * as P from '../src/services/actions/purchase';
import { adminDelete, type Kind } from '../src/services/actions/admin';
import { saveMaster } from '../src/services/actions/masters';
import { addDays } from '../src/services/clock';
import type { DB } from '../src/types';

const owner = (db: DB) => db.users[0];
const newRequest = (db: DB) => P.saveRequest(db, owner(db), { siteId: 's1', requiredDate: addDays(7), priority: 'Normal', remarks: '', items: [{ materialId: 'm1', qty: 10 }] }, true);
const rates = (db: DB, rid: string, rate: number) => ({ lines: db.requests.find((r) => r.id === rid)!.items.map((i) => ({ itemId: i.id, rate, gst: 18 })), discountPct: 0, transport: 0, deliveryDays: 2, remarks: '', validUntil: addDays(5) });

describe('admin control', () => {
  it('gives a new site to the engineer and storekeeper named on it, and moves it when they change', () => {
    const db = seed(), o = owner(db);
    const [first, second] = db.users.filter((u) => u.role === 'engineer');
    const keeper = db.users.find((u) => u.role === 'storekeeper')!;
    saveMaster(db, o, 'sites', { name: 'New Site', code: 'NEW', address: 'x', engineerId: first.id, storekeeperId: keeper.id, status: 'Active' });
    const site = db.sites[db.sites.length - 1];
    expect(first.siteIds).toContain(site.id);
    expect(keeper.siteIds).toContain(site.id);
    saveMaster(db, o, 'sites', { ...site, engineerId: second.id });
    expect(first.siteIds).not.toContain(site.id);
    expect(second.siteIds).toContain(site.id);
    saveMaster(db, o, 'users', { ...second, siteIds: second.siteIds.filter((s) => s !== site.id) });
    expect(db.sites.find((s) => s.id === site.id)!.engineerId).toBe('');
  });

  it('adds, edits and deletes unused records; refuses used ones and non-admins', () => {
    const db = seed();
    saveMaster(db, owner(db), 'vendors', { name: 'Temp Vendor', contact: 'A', whatsapp: '9', categories: ['Steel'], status: 'Active' });
    const id = db.vendors[db.vendors.length - 1].id;
    expect(() => adminDelete(db, db.users[2], 'vendors', id)).toThrow(/Only the Owner/);
    adminDelete(db, owner(db), 'vendors', id);
    expect(db.vendors.some((v) => v.id === id)).toBe(false);
    expect(() => adminDelete(db, owner(db), 'vendors', 'v1')).toThrow(/cannot be deleted/);
    expect(() => adminDelete(db, owner(db), 'users', owner(db).id)).toThrow(/own account/);
  });

  it('controls quotations from add to delete, and can edit a submitted request', () => {
    const db = seed(), o = owner(db);
    const rid = newRequest(db);
    const qid = P.addQuotation(db, o, rid, 'v1');
    P.enterQuoteManually(db, o, qid, rates(db, rid, 100));
    P.enterQuoteManually(db, o, qid, rates(db, rid, 90)); // admin may revise at any time
    expect(db.quotations.find((q) => q.id === qid)!.lines[0].rate).toBe(90);
    P.saveRequest(db, o, { id: rid, siteId: 's1', requiredDate: addDays(7), priority: 'Urgent', remarks: '', items: [{ materialId: 'm1', qty: 20 }, { materialId: 'm2', qty: 5 }] }, false);
    const q = db.quotations.find((x) => x.id === qid)!;
    expect(q.lines.map((l) => l.rate)).toEqual([90, 0]);
    adminDelete(db, o, 'quotations', qid);
    expect(db.requests.find((r) => r.id === rid)!.status).toBe('Pending Review');
    adminDelete(db, o, 'requests', rid);
    expect(db.requests.some((r) => r.id === rid)).toBe(false);
  });

  it('a whole chain can be deleted in order and the books stay consistent', () => {
    const db = seed(), o = owner(db);
    const order: [Kind, () => string[]][] = [
      ['payments', () => db.payments.map((x) => x.id)],
      ['bills', () => [...db.bills].reverse().map((x) => x.id)],
      ['issues', () => db.issues.map((x) => x.id)],
      ['receipts', () => db.receipts.map((x) => x.id)],
    ];
    expect(() => adminDelete(db, o, 'orders', db.receipts[0].poId)).toThrow(/Delete those first/);
    for (const [kind, ids] of order) for (const id of ids()) adminDelete(db, o, kind, id);
    for (const id of db.orders.map((x) => x.id)) adminDelete(db, o, 'orders', id);
    expect(db.orders).toEqual([]);
    expect(C.outstanding(db, 'vendor')).toBe(0);
    expect(C.stockRows(db, ['s1', 's2', 's3']).every((r) => r.available >= 0)).toBe(true);
  });
});
