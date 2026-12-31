import type { Bill, DB, Payment, User } from '../../types';
import { billDue, billedQty, partyBalance, payable, receivedQty, reconcile, round, sum } from '../calculations';
import { now, today } from '../clock';
import { money } from '../format';
import { allow, event, fail, find, log, need, nextNo, nonNegative, notify, positive, uid } from './common';

/** Above this value a bill needs the Owner's final approval even when it matches. */
export const OWNER_APPROVAL_LIMIT = 100000;

export interface BillInput {
  poId: string; invoiceNo: string; invoiceDate: string; fileId?: string; fileName?: string; otherCharges: number; invoiceTotal: number;
  lines: { poLineId: string; qty: number; rate: number; gst: number }[];
}
/** Internal-bill lines: actual received (and not yet billed) quantity at the approved PO rate. */
export function draftBill(db: DB, input: Pick<BillInput, 'poId' | 'lines' | 'otherCharges' | 'invoiceTotal'>) {
  const po = find(db.orders, input.poId, 'Purchase Order');
  const lines = input.lines.filter((l) => l.qty > 0).map((l) => {
    const p = po.lines.find((x) => x.id === l.poLineId)!;
    const receivedQ = receivedQty(db, p.id);
    const unbilled = Math.max(0, round(receivedQ - billedQty(db, p.id)));
    return { poLineId: p.id, materialId: p.materialId, invQty: l.qty, invRate: l.rate, invGst: l.gst, qty: Math.min(l.qty, unbilled), poRate: p.rate, poGst: p.gst, receivedQty: receivedQ };
  });
  // PO transport is payable once, on the first live bill of that PO.
  const transportDone = db.bills.some((b) => b.poId === po.id && b.status !== 'Rejected');
  return { po, lines, discountPct: po.discountPct, poTransport: transportDone ? 0 : po.transport, otherCharges: input.otherCharges || 0, invoiceTotal: input.invoiceTotal || 0 };
}

export function createBill(db: DB, user: User, input: BillInput) {
  allow(db, user, 'bill.create');
  need(input.invoiceNo, 'Invoice number'); need(input.invoiceDate, 'Invoice date');
  if (input.invoiceDate > today()) fail('Invoice date cannot be in the future.');
  positive(input.invoiceTotal, 'Invoice total'); nonNegative(input.otherCharges, 'Other charges');
  input.lines.forEach((l) => { nonNegative(l.qty, 'Invoice quantity'); if (l.qty) positive(l.rate, 'Invoice rate'); nonNegative(l.gst, 'GST'); });
  const { po, ...d } = draftBill(db, input);
  if (!d.lines.length) fail('Enter the invoiced quantity.');
  if (d.lines.every((l) => l.qty === 0)) fail('There is no received, unbilled quantity on this PO. Record the delivery first.');
  if (db.bills.some((b) => b.vendorId === po.vendorId && b.status !== 'Rejected' && b.invoiceNo.trim().toLowerCase() === input.invoiceNo.trim().toLowerCase()))
    fail('This invoice number is already entered for this vendor.');
  const bill: Bill = { ...d, id: uid(), no: nextNo(db, 'BILL'), vendorId: po.vendorId, poId: po.id, siteId: po.siteId, invoiceNo: input.invoiceNo.trim(), invoiceDate: input.invoiceDate, fileId: input.fileId, fileName: input.fileName, status: 'Pending Verification', exception: false, createdBy: user.id, history: [event(user, 'Invoice entered')] };
  db.bills.push(bill);
  const r = reconcile(bill);
  log(db, user, 'Entered vendor invoice', bill.no, `Invoice ${bill.invoiceNo} ${money(bill.invoiceTotal)}`);
  if (r.issues.length) notify(db, ['accountant', 'partner'], `Discrepancy on ${bill.no}: difference ${money(r.totalDiff)}`, `/bills/${bill.id}`);
  return bill.id;
}

export type BillAction = 'verify' | 'clarification' | 'clarify' | 'forward' | 'approve' | 'exception' | 'return' | 'reject';
export function actOnBill(db: DB, user: User, id: string, action: BillAction, remarks = '') {
  const b = find(db.bills, id, 'Bill');
  const issues = reconcile(b).issues;
  const step = (status: Bill['status'], label: string, roles: Parameters<typeof notify>[1], text: string) => {
    b.status = status;
    b.history.push(event(user, label, remarks));
    log(db, user, label, b.no, remarks || status);
    notify(db, roles, text, `/bills/${b.id}`, roles.includes('engineer') || roles.includes('storekeeper') ? b.siteId : undefined);
  };
  const expect = (...s: Bill['status'][]) => { if (!s.includes(b.status)) fail(`Not allowed while the bill is "${b.status}".`); };
  if (action === 'verify') {
    allow(db, user, 'bill.verify'); expect('Pending Verification');
    if (issues.length) fail('This invoice does not match the PO. Send it for clarification.');
    step('Partner Approval', 'Verified by Accounts', ['partner'], `Bill approval pending: ${b.no}`);
  } else if (action === 'clarification') {
    allow(db, user, 'bill.verify'); expect('Pending Verification', 'Clarified'); need(remarks, 'What needs clarification');
    step('Clarification', 'Sent for clarification', ['purchase', 'engineer', 'storekeeper'], `Please clarify ${b.no}: ${remarks}`);
  } else if (action === 'clarify') {
    allow(db, user, 'bill.clarify', b.siteId); expect('Clarification'); need(remarks, 'Your clarification');
    step('Clarified', 'Clarification given', ['accountant'], `Clarification received on ${b.no}`);
  } else if (action === 'forward') {
    allow(db, user, 'bill.verify'); expect('Clarified'); need(remarks, 'Resolution note');
    step('Partner Approval', 'Resolved and sent to Partner', ['partner'], `Bill approval pending: ${b.no}`);
  } else if (action === 'approve' || action === 'exception') {
    const exception = action === 'exception';
    if (b.status === 'Owner Approval') allow(db, user, 'bill.owner');
    else { allow(db, user, 'bill.partner'); expect('Partner Approval'); }
    if (exception) { allow(db, user, 'bill.owner'); need(remarks, 'A reason for the exception'); if (!issues.length) fail('There is no discrepancy to accept.'); b.exception = true; }
    const ownerNeeded = user.role !== 'owner' && (issues.length > 0 || payable(b) > OWNER_APPROVAL_LIMIT);
    if (ownerNeeded) step('Owner Approval', 'Partner approved', ['accountant'], `Owner final approval pending: ${b.no}`);
    else {
      b.approvedAt = now().toISOString();
      step('Approved', exception ? 'Approved at invoice amount (exception)' : 'Approved', ['accountant'], `${b.no} approved for payment of ${money(payable(b))}`);
    }
  } else if (action === 'return') {
    need(remarks, 'A reason');
    if (b.status === 'Owner Approval') allow(db, user, 'bill.owner'); else { allow(db, user, 'bill.partner'); expect('Partner Approval'); }
    b.exception = false;
    step('Clarified', 'Returned to Accounts', ['accountant'], `${b.no} returned: ${remarks}`);
  } else {
    need(remarks, 'A reason');
    if (b.status === 'Approved' || b.status === 'Rejected') fail('This bill is already closed.');
    if (b.status === 'Owner Approval') allow(db, user, 'bill.owner');
    else if (b.status === 'Partner Approval') allow(db, user, 'bill.partner');
    else allow(db, user, 'bill.verify');
    b.exception = false;
    step('Rejected', 'Rejected', ['accountant', 'purchase'], `${b.no} rejected: ${remarks}`);
  }
}

export interface PaymentInput { partyType: 'vendor' | 'contractor'; partyId: string; siteId: string; billId?: string; date: string; amount: number; mode: string; ref: string; remarks: string; advance: boolean }
export function createPayment(db: DB, user: User, input: PaymentInput) {
  allow(db, user, 'payment.create');
  need(input.partyId, input.partyType === 'vendor' ? 'Vendor' : 'Contractor');
  positive(input.amount, 'Amount'); need(input.date, 'Payment date'); need(input.mode, 'Payment mode');
  if (input.date > today()) fail('Payment date cannot be in the future.');
  if (input.mode !== 'Cash') need(input.ref, 'Transaction reference');
  if (input.ref && db.payments.some((p) => p.status !== 'Rejected' && p.partyId === input.partyId && p.ref.toLowerCase() === input.ref.trim().toLowerCase())) fail('This transaction reference is already recorded.');
  const data = { ...input, ref: input.ref.trim() };
  if (input.advance) { delete data.billId; need(input.siteId, 'Site'); need(input.remarks, 'Reason for advance'); }
  else if (input.partyType === 'vendor') {
    const bill = find(db.bills, input.billId ?? '', 'Approved bill');
    if (bill.vendorId !== input.partyId) fail('The bill belongs to another vendor.');
    if (bill.status !== 'Approved') fail('This bill cannot be paid before it is fully approved.');
    const advances = Math.max(0, sum(db.payments.filter((p) => p.partyId === input.partyId && p.advance && p.status === 'Posted'), (p) => p.amount));
    const due = Math.min(billDue(db, bill), Math.max(0, partyBalance(db, 'vendor', input.partyId)));
    if (input.amount > due + 0.001) fail(`Only ${money(due)} is outstanding${advances ? ' after advances already paid' : ''}. Use an advance entry to pay more.`);
    data.siteId = bill.siteId;
  } else {
    delete data.billId;
    const c = find(db.contractors, input.partyId, 'Contractor');
    const due = Math.max(0, partyBalance(db, 'contractor', c.id));
    if (input.amount > due + 0.001) fail(`Only ${money(due)} is outstanding. Use an advance entry to pay more.`);
    data.siteId = c.siteId;
  }
  // Advances need the Owner's authorisation before they reach the ledger.
  const posted = !input.advance || user.role === 'owner';
  const p: Payment = { ...data, id: uid(), no: nextNo(db, 'PAY'), status: posted ? 'Posted' : 'Pending Approval', userId: user.id, history: [event(user, posted ? 'Recorded' : 'Advance requested', input.remarks)] };
  db.payments.push(p);
  log(db, user, posted ? 'Recorded payment' : 'Requested advance', p.no, money(p.amount));
  notify(db, posted ? ['partner', 'accountant'] : [], posted ? `Payment completed: ${p.no} ${money(p.amount)}` : `Advance payment approval pending: ${p.no} ${money(p.amount)}`, posted ? '/payments' : '/approvals');
  return p.id;
}
export function decidePayment(db: DB, user: User, id: string, approve: boolean, remarks: string) {
  allow(db, user, 'payment.approve');
  const p = find(db.payments, id, 'Payment');
  if (p.status !== 'Pending Approval') fail('This payment is already decided.');
  if (!approve) need(remarks, 'A reason');
  p.status = approve ? 'Posted' : 'Rejected';
  p.history.push(event(user, approve ? 'Approved' : 'Rejected', remarks));
  log(db, user, approve ? 'Approved advance' : 'Rejected advance', p.no, remarks);
  notify(db, ['accountant'], `Advance ${p.no} ${approve ? 'approved' : 'rejected'}`, '/payments');
}

export function addWork(db: DB, user: User, input: { contractorId: string; date: string; amount: number; description: string }) {
  allow(db, user, 'work.create');
  const c = find(db.contractors, input.contractorId, 'Contractor');
  positive(input.amount, 'Amount'); need(input.description, 'Description'); need(input.date, 'Date');
  if (input.date > today()) fail('Date cannot be in the future.');
  const w = { ...input, id: uid(), no: nextNo(db, 'WB'), siteId: c.siteId, userId: user.id };
  db.works.push(w);
  log(db, user, 'Added contractor work bill', w.no, `${c.name} ${money(w.amount)}`);
}
