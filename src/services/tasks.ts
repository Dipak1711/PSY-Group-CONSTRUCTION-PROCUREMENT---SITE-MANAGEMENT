import type { DB, User } from '../types';
import { canOpen, siteIdsFor } from '../app/permissions';
import { awardTotals, compare, payable, reconcile } from './calculations';

export interface Task { type: string; no: string; amount?: number; by: string; at: string; approver: string; status: string; link: string; id: string; kind: 'request' | 'selection' | 'po' | 'bill' | 'payment' }

/** Everything waiting on this user. Owner sees every pending item. */
export function pendingApprovals(db: DB, user: User): Task[] {
  const sites = siteIdsFor(db, user);
  const is = (...roles: string[]) => user.role === 'owner' || roles.includes(user.role);
  const out: Task[] = [];
  const last = <T,>(a: T[]) => a[a.length - 1];
  for (const r of db.requests.filter((x) => sites.includes(x.siteId))) {
    const e = last(r.history);
    const base = { no: r.no, id: r.id, by: e.userId, at: e.at, status: r.status };
    if (r.status === 'Pending Review' && is('purchase')) out.push({ ...base, kind: 'request', type: 'Purchase request', approver: 'Purchase Manager', link: `/requests/${r.id}` });
    if (r.status === 'Returned to Purchase' && is('purchase')) out.push({ ...base, kind: 'request', type: 'Quotation rework', approver: 'Purchase Manager', link: `/comparison/${r.id}` });
    if (r.status === 'Returned' && is('engineer')) out.push({ ...base, kind: 'request', type: 'Request clarification', approver: 'Site Engineer', link: `/requests/${r.id}` });
    if (r.status === 'Partner Approval' && is('partner')) out.push({ ...base, kind: 'selection', type: 'Quotation / PO approval', approver: 'Partner', amount: awardTotals(db, r, compare(db, r).recommended).total, link: `/comparison/${r.id}` });
    if (r.status === 'Approved' && is('purchase')) out.push({ ...base, kind: 'po', type: 'PO to be generated', approver: 'Purchase Manager', amount: awardTotals(db, r, r.awards).total, link: `/comparison/${r.id}` });
  }
  for (const b of db.bills.filter((x) => sites.includes(x.siteId))) {
    const e = last(b.history);
    const base = { kind: 'bill' as const, no: b.no, id: b.id, by: e.userId, at: e.at, status: b.status, amount: b.status === 'Clarification' ? Math.abs(reconcile(b).totalDiff) : payable(b), link: `/bills/${b.id}` };
    if (b.status === 'Pending Verification' && is('accountant')) out.push({ ...base, type: 'Bill verification', approver: 'Accountant' });
    if (b.status === 'Clarification' && is('purchase', 'engineer', 'storekeeper')) out.push({ ...base, type: 'Discrepancy resolution', approver: 'Purchase / Site' });
    if (b.status === 'Clarified' && is('accountant')) out.push({ ...base, type: 'Discrepancy resolution', approver: 'Accountant' });
    if (b.status === 'Partner Approval' && is('partner')) out.push({ ...base, type: 'Bill approval', approver: 'Partner' });
    if (b.status === 'Owner Approval' && is()) out.push({ ...base, type: 'Bill final approval', approver: 'Owner' });
  }
  if (is()) for (const p of db.payments.filter((x) => x.status === 'Pending Approval'))
    out.push({ kind: 'payment', type: 'Advance payment approval', no: p.no, id: p.id, amount: p.amount, by: p.userId, at: last(p.history).at, approver: 'Owner', status: p.status, link: '/approvals' });
  return out.filter((t) => canOpen(db, user, t.link)).sort((a, b) => b.at.localeCompare(a.at));
}
