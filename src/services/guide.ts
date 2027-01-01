/** "What happens next" messages shown after each step of the work, so a new user knows who acts and where. */
import type { DB, Role } from '../types';
import { reconcile, poProgress } from './calculations';
import { money } from './format';

export const STAGES = ['Request', 'Quotation', 'Approval', 'Purchase order', 'Delivery', 'Vendor bill', 'Payment'];

export interface Guide {
  /** What has just happened. */
  done: string;
  /** Index in STAGES of the stage now waiting; STAGES.length when the purchase is finished. */
  stage?: number;
  next?: { role: Role; path: string; todo: string; siteId?: string; userId?: string };
}

const request = (db: DB, id: string) => db.requests.find((x) => x.id === id)!;

export function requestSubmitted(db: DB, id: string): Guide {
  const r = request(db, id);
  return { done: `Material request ${r.no} is sent.`, stage: 0, next: { role: 'purchase', path: `/requests/${r.id}`, todo: 'Check the request, then select vendors and approve it for quotation. It can also be returned or rejected with a reason.' } };
}
export function requestReviewed(db: DB, id: string): Guide {
  const r = request(db, id), returned = r.status === 'Returned';
  return { done: `Request ${r.no} is ${returned ? 'returned for correction' : 'rejected'}.`, stage: 0, next: { role: 'engineer', path: `/requests/${r.id}`, siteId: r.siteId, userId: r.requestedBy, todo: returned ? 'Read the reason, correct the request and submit it again.' : 'Read the reason. This request is closed; raise a new request if the material is still needed.' } };
}
export function sourcingStarted(db: DB, id: string): Guide {
  const r = request(db, id);
  const waiting = db.quotations.filter((q) => q.requestId === id && q.status === 'Invited').length;
  return waiting
    ? { done: `Vendors are selected for ${r.no}.`, stage: 1, next: { role: 'purchase', path: `/quotations?request=${r.id}`, todo: `Send each vendor the quotation link on WhatsApp, or enter the rates yourself. Waiting for ${waiting} vendor(s).` } }
    : { done: `Fixed rates are applied to ${r.no}.`, stage: 1, next: { role: 'purchase', path: `/comparison/${r.id}`, todo: 'Check the rates, choose the vendor and send it to the Partner.' } };
}
export function quoteSaved(db: DB, quoteId: string): Guide {
  const r = request(db, db.quotations.find((q) => q.id === quoteId)!.requestId);
  const waiting = db.quotations.filter((q) => q.requestId === r.id && q.status === 'Invited').length;
  return { done: `Quotation for ${r.no} is saved.`, stage: 1, next: waiting
    ? { role: 'purchase', path: `/quotations?request=${r.id}`, todo: `${waiting} vendor(s) still to reply. Enter their rates, or compare the rates already received.` }
    : { role: 'purchase', path: `/comparison/${r.id}`, todo: 'All rates are in. Compare them, choose the vendor and send it to the Partner.' } };
}
export function sentToPartner(db: DB, id: string): Guide {
  return { done: `Rate comparison of ${request(db, id).no} is sent to the Partner.`, stage: 2, next: { role: 'partner', path: `/comparison/${id}`, todo: 'Check the vendor rates and press Approve. It can also be returned or rejected.' } };
}
export function selectionDecided(db: DB, id: string): Guide {
  const r = request(db, id);
  if (r.status === 'Approved') return { done: `Purchase of ${r.no} is approved.`, stage: 3, next: { role: 'purchase', path: `/comparison/${id}`, todo: 'Press Generate Purchase Order.' } };
  if (r.status === 'Rejected') return { done: `Purchase of ${r.no} is rejected.`, stage: 2, next: { role: 'purchase', path: `/comparison/${id}`, todo: 'Read the reason. This request is closed.' } };
  return { done: `${r.no} is returned to the Purchase Manager.`, stage: 1, next: { role: 'purchase', path: `/comparison/${id}`, todo: 'Read the reason, change the vendor or rates and send it to the Partner again.' } };
}
export function ordersGenerated(db: DB, ids: string[]): Guide {
  const po = db.orders.find((o) => o.id === ids[0])!;
  return { done: ids.length > 1 ? `${ids.length} Purchase Orders are generated.` : `Purchase Order ${po.no} is generated.`, stage: 4, next: { role: 'storekeeper', path: '/receiving', siteId: po.siteId, todo: 'Send the PO to the vendor. When the truck reaches the site, select the PO and enter the quantity received.' } };
}
export function materialReceived(db: DB, grnId: string): Guide {
  const po = db.orders.find((o) => o.id === db.receipts.find((g) => g.id === grnId)!.poId)!;
  const partial = poProgress(db, po).status === 'Partially Received';
  return { done: `Material of ${po.no} is received and added to site stock.${partial ? ' The balance is still pending.' : ''}`, stage: 5, next: { role: 'accountant', path: '/bills', todo: 'When the vendor invoice comes, press Enter Vendor Invoice.' } };
}
export function billUpdated(db: DB, id: string): Guide {
  const b = db.bills.find((x) => x.id === id)!, path = `/bills/${b.id}`;
  const at = (done: string, role: Role, todo: string, stage = 5, to = path): Guide => ({ done, stage, next: { role, path: to, todo, siteId: b.siteId } });
  switch (b.status) {
    case 'Pending Verification': return reconcile(b).issues.length
      ? at(`Bill ${b.no} is saved, but it does not match the PO.`, 'accountant', 'Check the marked differences and press Send for clarification.')
      : at(`Bill ${b.no} is saved and matches the PO.`, 'accountant', 'Press Verify & send to Partner.');
    case 'Clarification': return at(`Clarification is asked for ${b.no}.`, 'purchase', 'Open the bill, write the clarification and submit it.');
    case 'Clarified': return at(`${b.no} is back with Accounts.`, 'accountant', 'Read the reply, then send it to the Partner or reject it.');
    case 'Partner Approval': return at(`Bill ${b.no} is sent to the Partner.`, 'partner', 'Check the bill and approve it.');
    case 'Owner Approval': return at(`Partner has approved ${b.no}.`, 'owner', 'This bill needs the final approval of the Owner.');
    case 'Approved': return at(`Bill ${b.no} is approved.`, 'accountant', 'Record the payment to the vendor.', 6, '/payments');
    default: return at(`Bill ${b.no} is rejected.`, 'accountant', 'Read the reason and ask the vendor for a correct invoice.');
  }
}
export function paymentSaved(db: DB, id: string): Guide {
  const p = db.payments.find((x) => x.id === id)!;
  if (p.status === 'Pending Approval') return { done: `Advance ${money(p.amount)} is requested.`, stage: 6, next: { role: 'owner', path: '/approvals', todo: 'Approve or reject the advance.' } };
  if (p.status === 'Rejected') return { done: `Advance ${p.no} is rejected.`, stage: 6, next: { role: 'accountant', path: '/payments', todo: 'Read the reason given by the Owner.' } };
  return { done: `Payment ${p.no} of ${money(p.amount)} is recorded. This step is complete.`, stage: STAGES.length, next: { role: 'accountant', path: p.partyType === 'vendor' ? '/ledger/vendor' : '/ledger/contractor', todo: 'See the entry and the balance in the ledger.' } };
}
export function materialIssued(db: DB, id: string): Guide {
  const i = db.issues.find((x) => x.id === id)!;
  return { done: `Material ${i.no} is issued and the site stock is reduced.`, next: { role: 'contractor', path: '/issues', siteId: i.siteId, userId: db.users.find((u) => u.contractorId === i.contractorId)?.id, todo: 'The contractor can see the material received. Any charge is added to the contractor ledger.' } };
}
export const workAdded = (): Guide => ({ done: 'Work bill is added to the contractor ledger.', next: { role: 'accountant', path: '/payments', todo: 'Record the payment to the contractor when it is due.' } });
