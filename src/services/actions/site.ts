import type { DB, User } from '../../types';
import { available, poProgress, round } from '../calculations';
import { today } from '../clock';
import { can } from '../../app/permissions';
import { allow, fail, find, log, need, nextNo, nonNegative, notify, positive, uid } from './common';

export interface ReceiptInput {
  poId: string; date: string; challanNo: string; vehicle: string; remarks: string; fileId?: string; fileName?: string;
  qty: Record<string, number>; exceptionReason?: string;
}
export function receiveMaterial(db: DB, user: User, input: ReceiptInput) {
  const po = find(db.orders, input.poId, 'Purchase Order');
  allow(db, user, 'grn.create', po.siteId);
  need(input.challanNo, 'Challan number'); need(input.vehicle, 'Vehicle number'); need(input.date, 'Receiving date');
  if (input.date > today()) fail('Receiving date cannot be in the future.');
  if (db.receipts.some((g) => g.challanNo.trim().toLowerCase() === input.challanNo.trim().toLowerCase() && db.orders.find((o) => o.id === g.poId)!.vendorId === po.vendorId))
    fail('This challan number is already recorded for this vendor.');
  let excess = false;
  const lines = poProgress(db, po).lines.flatMap((l) => {
    const qty = round(input.qty[l.id] || 0);
    nonNegative(qty, 'Received quantity');
    if (!qty) return [];
    if (qty > l.pending) {
      // Excess delivery is only possible as an Owner exception with a written reason.
      if (user.role !== 'owner' || !input.exceptionReason?.trim()) fail(`Cannot receive ${qty}; only ${l.pending} is pending on this PO. Excess needs an Owner exception with a reason.`);
      excess = true;
    }
    return [{ poLineId: l.id, materialId: l.materialId, qty }];
  });
  if (!lines.length) fail('Enter the quantity received.');
  const grn = { id: uid(), no: nextNo(db, 'GRN'), poId: po.id, siteId: po.siteId, date: input.date, challanNo: input.challanNo.trim(), vehicle: input.vehicle.trim().toUpperCase(), fileId: input.fileId, fileName: input.fileName, remarks: input.remarks, userId: user.id, exceptionReason: excess ? input.exceptionReason : undefined, lines };
  db.receipts.push(grn);
  const status = poProgress(db, po).status;
  log(db, user, 'Received material', grn.no, `${po.no}: ${status}`);
  notify(db, ['purchase', 'accountant', 'engineer'], `Material received on ${po.no} (${status}${status === 'Partially Received' ? ' – balance delivery pending' : ''})`, `/orders/${po.id}`, po.siteId);
  return grn.id;
}

export interface IssueInput { siteId: string; contractorId: string; materialId: string; qty: number; rate: number; date: string; purpose: string; remarks: string; authorizedBy: string }
export function issueMaterial(db: DB, user: User, input: IssueInput) {
  need(input.siteId, 'Site');
  allow(db, user, 'issue.create', input.siteId);
  const c = find(db.contractors, input.contractorId, 'Contractor');
  if (c.siteId !== input.siteId) fail('This contractor is not assigned to the selected site.');
  const m = find(db.materials, input.materialId, 'Material');
  positive(input.qty, 'Issue quantity'); nonNegative(input.rate, 'Chargeable rate');
  need(input.purpose, 'Purpose'); need(input.authorizedBy, 'Authorized by'); need(input.date, 'Issue date');
  if (input.date > today()) fail('Issue date cannot be in the future.');
  const stock = available(db, input.siteId, m.id);
  if (input.qty > stock) fail(`Only ${stock} ${m.unit} available. Stock cannot become negative.`);
  const issue = { ...input, id: uid(), no: nextNo(db, 'MI'), userId: user.id };
  db.issues.push(issue);
  log(db, user, 'Issued material', issue.no, `${input.qty} ${m.unit} ${m.name} to ${c.name}`);
  notify(db, ['engineer', 'storekeeper'], `Stock issued: ${input.qty} ${m.unit} ${m.name} to ${c.name}`, '/issues', input.siteId);
  return issue.id;
}

export function addStockEntry(db: DB, user: User, input: { siteId: string; materialId: string; type: 'Opening' | 'Adjustment'; qty: number; remarks: string }) {
  need(input.siteId, 'Site'); need(input.materialId, 'Material'); need(input.remarks, 'Reason');
  allow(db, user, 'stock.adjust', input.siteId);
  if (!Number.isFinite(input.qty) || !input.qty) fail('Enter a quantity.');
  if (input.type === 'Opening') {
    positive(input.qty, 'Opening stock');
    if (db.stock.some((s) => s.type === 'Opening' && s.siteId === input.siteId && s.materialId === input.materialId)) fail('Opening stock is already entered. Use an adjustment.');
  }
  if (available(db, input.siteId, input.materialId) + input.qty < 0) fail('Adjustment would make stock negative.');
  const m = find(db.materials, input.materialId);
  db.stock.push({ ...input, id: uid(), date: today(), userId: user.id });
  log(db, user, `${input.type} stock`, m.code, `${input.qty} ${m.unit} – ${input.remarks}`);
}
export const canException = (db: DB, user: User) => can(db, user, 'grn.create') && user.role === 'owner';
