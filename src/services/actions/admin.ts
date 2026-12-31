/** Owner-only deletes. A record that others depend on is refused, so stock and ledgers can never break. */
import type { DB, User } from '../../types';
import { billedQty, receivedQty, round, stockRows } from '../calculations';
import { fail, find, log } from './common';

export type Kind = 'vendors' | 'materials' | 'contractors' | 'sites' | 'users' | 'requests' | 'quotations' | 'orders' | 'receipts' | 'bills' | 'payments' | 'issues' | 'works' | 'stock';

/** Refuse when anything still points at the record. */
function inUse(name: string, uses: [number, string][], hint: string) {
  const found = uses.filter(([n]) => n > 0).map(([n, what]) => `${n} ${what}`);
  if (found.length) fail(`${name} cannot be deleted: it has ${found.join(', ')}. ${hint}`);
}
const count = <T,>(list: T[], test: (x: T) => unknown) => list.filter(test).length;
const INACTIVE = 'Delete those first, or set its status to Inactive.';
const stockOk = (db: DB) => { if (stockRows(db, db.sites.map((s) => s.id)).some((r) => r.available < 0)) fail('Cannot delete: stock would become negative. Delete the material issues first.'); };
/** Send a request back to quotation stage after its quotations or materials change. */
export function reopen(db: DB, requestId: string) {
  const r = find(db.requests, requestId, 'Request');
  r.status = db.quotations.some((q) => q.requestId === r.id) ? 'Sourcing' : 'Pending Review';
  r.awards = {};
}

export function adminDelete(db: DB, user: User, kind: Kind, id: string) {
  if (user.role !== 'owner') fail('Only the Owner / Admin can delete records.');
  const list = db[kind] as unknown as { id: string; no?: string; name?: string }[];
  const rec = find(list, id);
  const label = rec.no ?? rec.name ?? kind;

  if (kind === 'vendors') {
    inUse(label, [[count(db.quotations, (x) => x.vendorId === id), 'quotation(s)'], [count(db.orders, (x) => x.vendorId === id), 'purchase order(s)'], [count(db.bills, (x) => x.vendorId === id), 'bill(s)'], [count(db.payments, (x) => x.partyId === id), 'payment(s)']], INACTIVE);
    db.rates = db.rates.filter((r) => r.vendorId !== id);
  } else if (kind === 'materials') {
    inUse(label, [[count(db.requests, (x) => x.items.some((i) => i.materialId === id)), 'request(s)'], [count(db.orders, (x) => x.lines.some((l) => l.materialId === id)), 'purchase order(s)'], [count(db.stock, (x) => x.materialId === id), 'stock entry(s)'], [count(db.issues, (x) => x.materialId === id), 'issue(s)']], INACTIVE);
    db.rates = db.rates.filter((r) => r.materialId !== id);
  } else if (kind === 'contractors') {
    inUse(label, [[count(db.issues, (x) => x.contractorId === id), 'issue(s)'], [count(db.works, (x) => x.contractorId === id), 'work bill(s)'], [count(db.payments, (x) => x.partyId === id), 'payment(s)'], [count(db.users, (x) => x.contractorId === id), 'login(s)']], INACTIVE);
  } else if (kind === 'sites') {
    inUse(label, [[count(db.requests, (x) => x.siteId === id), 'request(s)'], [count(db.orders, (x) => x.siteId === id), 'purchase order(s)'], [count(db.stock, (x) => x.siteId === id), 'stock entry(s)'], [count(db.issues, (x) => x.siteId === id), 'issue(s)'], [count(db.contractors, (x) => x.siteId === id), 'contractor(s)'], [count(db.payments, (x) => x.siteId === id), 'payment(s)'], [count(db.users, (x) => x.siteIds.length === 1 && x.siteIds[0] === id), 'user(s) assigned only here']], INACTIVE);
    db.users.forEach((u) => { u.siteIds = u.siteIds.filter((s) => s !== id); });
  } else if (kind === 'users') {
    if (id === user.id) fail('You cannot delete your own account.');
    const { users, notifications, ...records } = db;
    inUse(label, [[JSON.stringify(records).includes(`"${id}"`) ? 1 : 0, 'set of history entries']], 'Set the user to Inactive so the history keeps their name.');
  } else if (kind === 'requests') {
    inUse(label, [[count(db.orders, (x) => x.requestId === id), 'purchase order(s)']], 'Delete the purchase order first.');
    db.quotations = db.quotations.filter((q) => q.requestId !== id);
  } else if (kind === 'orders') {
    inUse(label, [[count(db.receipts, (x) => x.poId === id), 'goods receipt(s)'], [count(db.bills, (x) => x.poId === id), 'bill(s)']], 'Delete those first.');
  } else if (kind === 'bills') {
    const bill = find(db.bills, id);
    inUse(label, [[count(db.payments, (x) => x.billId === id), 'payment(s)'], [bill.poTransport ? count(db.bills, (x) => x.poId === bill.poId && x.id !== id && x.status !== 'Rejected') : 0, 'other bill(s) on the same PO (this one carries the transport)']], 'Delete those first.');
  }

  const request = kind === 'quotations' ? find(db.quotations, id).requestId : kind === 'orders' ? find(db.orders, id).requestId : '';
  if (kind === 'quotations') inUse('This quotation', [[count(db.orders, (x) => x.requestId === request), 'purchase order(s) on its request']], 'Delete the purchase order first.');

  (db as unknown as Record<Kind, unknown>)[kind] = list.filter((x) => x.id !== id);

  if (kind === 'quotations' && ['Partner Approval', 'Approved', 'Returned to Purchase', 'Sourcing'].includes(find(db.requests, request).status)) reopen(db, request);
  if (kind === 'orders') find(db.requests, request, 'Request').status = 'Approved';
  if (kind === 'receipts') {
    const poLines = (rec as unknown as DB['receipts'][number]).lines.map((l) => l.poLineId);
    if (poLines.some((l) => round(billedQty(db, l) - receivedQty(db, l)) > 0)) fail('This delivery is already billed. Delete the bill first.');
    stockOk(db);
  }
  if (kind === 'stock') stockOk(db);

  db.notifications = db.notifications.filter((n) => !n.link.endsWith(`/${id}`));
  log(db, user, 'Deleted', label, `Removed from ${kind}`);
}
