import type { DB, PurchaseRequest, Quotation, RequestItem, User } from '../../types';
import { awardTotals, savedRate } from '../calculations';
import { addDays, now, today } from '../clock';
import { money } from '../format';
import { reopen } from './admin';
import { allow, event, fail, find, log, need, nextNo, nonNegative, notify, positive, uid } from './common';

export interface RequestInput { id?: string; siteId: string; requiredDate: string; priority: 'Normal' | 'Urgent'; remarks: string; items: { materialId: string; qty: number }[] }

export function saveRequest(db: DB, user: User, input: RequestInput, submit: boolean) {
  need(input.siteId, 'Site');
  allow(db, user, 'request.create', input.siteId);
  need(input.requiredDate, 'Required delivery date');
  const override = user.role === 'owner' && !!input.id;
  if (!override && input.requiredDate < today()) fail('Required delivery date cannot be in the past.');
  if (!input.items.length) fail('Add at least one material.');
  const seen = new Set<string>();
  for (const i of input.items) {
    need(i.materialId, 'Material'); positive(i.qty, 'Quantity');
    if (seen.has(i.materialId)) fail('The same material is added twice. Combine the quantities.');
    seen.add(i.materialId);
  }
  let r = input.id ? find(db.requests, input.id, 'Request') : undefined;
  const locked = !!r && !['Draft', 'Returned'].includes(r.status);
  if (locked && !override) fail('This request is already submitted and cannot be edited.');
  if (r && db.orders.some((o) => o.requestId === r!.id)) fail('A Purchase Order exists. Delete it before editing the request.');
  if (r) allow(db, user, 'request.create', r.siteId);
  if (!r) {
    r = { id: uid(), no: nextNo(db, 'PR'), siteId: input.siteId, date: today(), requiredDate: '', priority: 'Normal', remarks: '', status: 'Draft', requestedBy: user.id, items: [], awards: {}, history: [event(user, 'Created')] };
    db.requests.push(r);
  }
  Object.assign(r, { siteId: input.siteId, requiredDate: input.requiredDate, priority: input.priority, remarks: input.remarks, items: input.items.map((i) => {
    const old = r!.items.find((x) => x.materialId === i.materialId); // keep ids so quotations stay linked
    return { id: old?.id ?? uid(), method: old?.method, materialId: i.materialId, qty: i.qty };
  }) });
  if (locked) {
    // Match the vendors' quotations to the new material list.
    const quotes = db.quotations.filter((q) => q.requestId === r!.id);
    for (const q of quotes) {
      q.lines = q.lines.filter((l) => r!.items.some((i) => i.id === l.itemId));
      for (const i of r.items) if (!q.lines.some((l) => l.itemId === i.id)) q.lines.push({ itemId: i.id, rate: 0, gst: find(db.materials, i.materialId, 'Material').gst, fixed: false });
    }
    reopen(db, r.id);
    r.history.push(event(user, 'Edited by Admin'));
    log(db, user, 'Edited request', r.no, 'Changed by Admin');
    return r.id;
  }
  if (submit) {
    r.status = 'Pending Review';
    r.history.push(event(user, 'Submitted', input.remarks));
    log(db, user, 'Submitted request', r.no, `${r.items.length} material(s) requested`);
    notify(db, ['purchase'], `New material request ${r.no}${r.priority === 'Urgent' ? ' (Urgent)' : ''}`, `/requests/${r.id}`);
  }
  return r.id;
}

export function deleteDraft(db: DB, user: User, id: string) {
  const r = find(db.requests, id, 'Request');
  allow(db, user, 'request.create', r.siteId);
  if (r.status !== 'Draft') fail('Only drafts can be deleted.');
  db.requests = db.requests.filter((x) => x.id !== id);
  log(db, user, 'Deleted draft', r.no, 'Draft request removed');
}

export function reviewRequest(db: DB, user: User, id: string, decision: 'reject' | 'return', remarks: string) {
  allow(db, user, 'request.review');
  const r = find(db.requests, id, 'Request');
  if (r.status !== 'Pending Review') fail('This request is not waiting for review.');
  need(remarks, 'A reason');
  r.status = decision === 'reject' ? 'Rejected' : 'Returned';
  r.history.push(event(user, decision === 'reject' ? 'Rejected' : 'Returned for clarification', remarks));
  log(db, user, `${r.status} request`, r.no, remarks);
  notify(db, ['engineer'], `Request ${r.no} was ${r.status.toLowerCase()}: ${remarks}`, `/requests/${r.id}`, r.siteId);
}

export interface SourcingLine { itemId: string; method: 'fixed' | 'quote'; vendorIds: string[]; fixedRate?: number }

/** "Approve for quotation": fixed-rate items are priced immediately, others are sent to the chosen vendors. */
export function startSourcing(db: DB, user: User, id: string, plan: SourcingLine[], validUntil: string) {
  allow(db, user, 'request.review');
  allow(db, user, 'quote.manage');
  const r = find(db.requests, id, 'Request');
  if (r.status !== 'Pending Review') fail('This request is not waiting for review.');
  need(validUntil, 'Quotation validity date');
  if (validUntil < today()) fail('Quotation validity cannot be in the past.');
  const byVendor = new Map<string, Quotation>();
  const quoteFor = (vendorId: string) => {
    let q = byVendor.get(vendorId);
    if (!q) {
      q = { id: uid(), token: uid() + uid(), requestId: r.id, vendorId, status: 'Invited', validUntil, lines: [], discountPct: 0, transport: 0, deliveryDays: 0, remarks: '', allowRevision: false, revision: 0 };
      byVendor.set(vendorId, q);
    }
    return q;
  };
  for (const item of r.items) {
    const p = plan.find((x) => x.itemId === item.id) ?? fail('Choose a purchase method for every material.');
    const m = find(db.materials, item.materialId, 'Material');
    if (!p.vendorIds.length) fail(`Select at least one vendor for ${m.name}.`);
    item.method = p.method;
    if (p.method === 'fixed') {
      if (p.vendorIds.length !== 1) fail(`Fixed-rate purchase of ${m.name} needs exactly one vendor.`);
      const vendorId = p.vendorIds[0];
      const rate = p.fixedRate ?? savedRate(db, vendorId, m.id) ?? 0;
      positive(rate, `Fixed rate for ${m.name}`);
      if (rate !== savedRate(db, vendorId, m.id)) db.rates.push({ id: uid(), vendorId, materialId: m.id, rate, date: today(), source: `Fixed rate updated on ${r.no}`, userId: user.id });
      quoteFor(vendorId).lines.push({ itemId: item.id, rate, gst: m.gst, fixed: true });
    } else {
      for (const v of p.vendorIds) quoteFor(v).lines.push({ itemId: item.id, rate: 0, gst: m.gst, fixed: false });
    }
  }
  for (const q of byVendor.values()) {
    if (q.lines.every((l) => l.fixed)) Object.assign(q, { status: 'Submitted', via: 'fixed', submittedAt: now().toISOString() });
    db.quotations.push(q);
  }
  r.status = 'Sourcing';
  r.history.push(event(user, 'Approved for quotation', `${byVendor.size} vendor(s) selected`));
  log(db, user, 'Started sourcing', r.no, `${byVendor.size} vendor(s) selected`);
}

export interface QuoteInput { lines: { itemId: string; rate: number; gst: number }[]; discountPct: number; transport: number; deliveryDays: number; remarks: string; validUntil: string }

function applyQuote(db: DB, q: Quotation, r: PurchaseRequest, input: QuoteInput, override = false) {
  if (!override && !['Sourcing', 'Returned to Purchase'].includes(r.status)) fail('This quotation request is closed.');
  if (db.orders.some((o) => o.requestId === r.id)) fail('A Purchase Order exists. Delete it before changing quotations.');
  nonNegative(input.transport, 'Transport charges');
  nonNegative(input.deliveryDays, 'Delivery timeline');
  if (!(input.discountPct >= 0 && input.discountPct <= 100)) fail('Discount must be between 0 and 100%.');
  need(input.validUntil, 'Quotation validity');
  if (input.validUntil < today()) fail('Quotation validity cannot be in the past.');
  let priced = 0;
  for (const line of q.lines.filter((l) => override || !l.fixed)) {
    const v = input.lines.find((x) => x.itemId === line.itemId);
    if (!v) continue;
    nonNegative(v.rate || 0, 'Rate');
    if (!(v.gst >= 0 && v.gst <= 100)) fail('GST must be between 0 and 100%.');
    line.rate = v.rate || 0; line.gst = v.gst;
    if (line.rate > 0) priced++;
  }
  if (!priced) fail('Enter a rate for at least one material.');
  if (r.status === 'Approved' && q.lines.some((l) => r.awards[l.itemId] === q.vendorId && !(l.rate > 0))) fail('This vendor is already approved for a material. Its rate cannot be blank.');
  Object.assign(q, { discountPct: input.discountPct, transport: input.transport, deliveryDays: input.deliveryDays, remarks: input.remarks, validUntil: input.validUntil, submittedAt: now().toISOString(), status: 'Submitted', allowRevision: false, revision: q.revision + 1 });
  const vendor = find(db.vendors, q.vendorId, 'Vendor');
  for (const l of q.lines.filter((x) => !x.fixed && x.rate > 0))
    db.rates.push({ id: uid(), vendorId: q.vendorId, materialId: r.items.find((i) => i.id === l.itemId)!.materialId, rate: l.rate, date: today(), source: `Quotation for ${r.no}`, userId: 'vendor' });
  notify(db, ['purchase'], `Quotation received from ${vendor.name} for ${r.no}`, `/comparison/${r.id}`);
}

/** Public vendor page: no login; the unguessable token identifies the vendor. */
export function submitQuoteByToken(db: DB, token: string, input: QuoteInput) {
  const q = db.quotations.find((x) => x.token === token) ?? fail('This quotation link is not valid.');
  if (q.status === 'Submitted' && !q.allowRevision) fail('Your quotation has already been submitted. Contact PSY Group if you need to revise it.');
  const r = find(db.requests, q.requestId, 'Request');
  if (q.status === 'Invited' && q.validUntil < today()) fail('The date to submit this quotation has passed.');
  applyQuote(db, q, r, input);
  q.via = 'link';
  log(db, null, 'Vendor quotation', r.no, `${find(db.vendors, q.vendorId).name} submitted rates online`);
}
export function enterQuoteManually(db: DB, user: User, quoteId: string, input: QuoteInput) {
  allow(db, user, 'quote.manage');
  const q = find(db.quotations, quoteId, 'Quotation');
  const r = find(db.requests, q.requestId, 'Request');
  applyQuote(db, q, r, input, user.role === 'owner');
  q.via = 'manual';
  log(db, user, 'Entered quotation', r.no, `Rates entered for ${find(db.vendors, q.vendorId).name}`);
}
/** Admin adds a vendor to any request, without going through vendor selection. */
export function addQuotation(db: DB, user: User, requestId: string, vendorId: string) {
  if (user.role !== 'owner') fail('Only the Owner / Admin can add a quotation.');
  const r = find(db.requests, requestId, 'Request');
  const vendor = find(db.vendors, vendorId, 'Vendor');
  if (db.orders.some((o) => o.requestId === r.id)) fail('A Purchase Order exists for this request.');
  if (db.quotations.some((q) => q.requestId === r.id && q.vendorId === vendorId)) fail('This vendor already has a quotation for the request.');
  const q: Quotation = { id: uid(), token: uid() + uid(), requestId, vendorId, status: 'Invited', validUntil: addDays(7), lines: r.items.map((i) => ({ itemId: i.id, rate: 0, gst: find(db.materials, i.materialId, 'Material').gst, fixed: false })), discountPct: 0, transport: 0, deliveryDays: 0, remarks: '', allowRevision: false, revision: 0 };
  db.quotations.push(q);
  if (['Draft', 'Pending Review', 'Returned', 'Rejected'].includes(r.status)) { r.status = 'Sourcing'; r.history.push(event(user, 'Approved for quotation', vendor.name)); }
  log(db, user, 'Added quotation', r.no, vendor.name);
  return q.id;
}
export function markShared(db: DB, user: User, quoteId: string) {
  allow(db, user, 'quote.manage');
  const q = find(db.quotations, quoteId, 'Quotation');
  q.sharedAt = now().toISOString();
  log(db, user, 'Shared quotation request', find(db.requests, q.requestId).no, `WhatsApp to ${find(db.vendors, q.vendorId).name}`);
}
export function allowRevision(db: DB, user: User, quoteId: string) {
  allow(db, user, 'quote.manage');
  find(db.quotations, quoteId, 'Quotation').allowRevision = true;
}

export function sendToPartner(db: DB, user: User, requestId: string, remarks = '', awards: Record<string, string> = {}) {
  allow(db, user, 'quote.manage');
  const r = find(db.requests, requestId, 'Request');
  if (!['Sourcing', 'Returned to Purchase'].includes(r.status)) fail('This request is not in the quotation stage.');
  const quotes = db.quotations.filter((q) => q.requestId === r.id && q.status === 'Submitted');
  const missing = r.items.find((i: RequestItem) => !quotes.some((q) => q.lines.some((l) => l.itemId === i.id && l.rate > 0)));
  if (missing) fail(`No rate received yet for ${find(db.materials, missing.materialId).name}.`);
  // The Purchase Manager's proposed vendor per material; the Partner can change it before approving.
  for (const [itemId, vendorId] of Object.entries(awards))
    if (!quotes.some((q) => q.vendorId === vendorId && q.lines.some((l) => l.itemId === itemId && l.rate > 0))) fail('The selected vendor has not quoted this material.');
  r.awards = { ...awards };
  const chosen = [...new Set(Object.values(awards))].map((v) => find(db.vendors, v, 'Vendor').name).join(', ');
  r.status = 'Partner Approval';
  r.history.push(event(user, 'Sent for Partner approval', [chosen && `Selected: ${chosen}.`, remarks].filter(Boolean).join(' ')));
  log(db, user, 'Sent for approval', r.no, 'Comparison sent to Partner');
  notify(db, ['partner'], `Purchase approval pending for ${r.no}`, `/comparison/${r.id}`);
}

export function decideSelection(db: DB, user: User, requestId: string, decision: 'approve' | 'reject' | 'return', awards: Record<string, string>, remarks: string) {
  allow(db, user, 'selection.approve');
  const r = find(db.requests, requestId, 'Request');
  if (r.status !== 'Partner Approval') fail('This request is not waiting for Partner approval.');
  if (decision === 'approve') {
    for (const item of r.items) {
      const q = db.quotations.find((x) => x.requestId === r.id && x.vendorId === awards[item.id] && x.status === 'Submitted');
      if (!q?.lines.some((l) => l.itemId === item.id && l.rate > 0)) fail(`Select a vendor who has quoted ${find(db.materials, item.materialId).name}.`);
    }
    r.awards = { ...awards };
    r.status = 'Approved';
    r.history.push(event(user, 'Approved', `${remarks} (value ${money(awardTotals(db, r, awards).total)})`.trim()));
    notify(db, ['purchase'], `${r.no} approved – generate the Purchase Order`, `/comparison/${r.id}`);
  } else {
    need(remarks, 'A reason');
    r.status = decision === 'reject' ? 'Rejected' : 'Returned to Purchase';
    r.history.push(event(user, decision === 'reject' ? 'Rejected' : 'Returned to Purchase Manager', remarks));
    notify(db, ['purchase'], `${r.no}: ${r.status.toLowerCase()} by Partner – ${remarks}`, `/comparison/${r.id}`);
  }
  log(db, user, `${r.status}`, r.no, remarks || 'Vendor selection approved');
}

/** One PO per approved vendor; rates and terms come straight from the approved quotation. */
export function generatePOs(db: DB, user: User, requestId: string) {
  allow(db, user, 'po.create');
  const r = find(db.requests, requestId, 'Request');
  if (r.status !== 'Approved') fail(r.status === 'PO Issued' ? 'Purchase Order is already generated.' : 'Partner approval is required before a Purchase Order.');
  const approvedBy = [...r.history].reverse().find((h) => h.action === 'Approved')!.userId;
  const ids = [...new Set(Object.values(r.awards))].filter((v) => !db.orders.some((o) => o.requestId === r.id && o.vendorId === v)).map((vendorId) => {
    const q = db.quotations.find((x) => x.requestId === r.id && x.vendorId === vendorId)!;
    const vendor = find(db.vendors, vendorId, 'Vendor');
    const po = {
      id: uid(), no: nextNo(db, 'PO'), date: today(), requestId: r.id, vendorId, siteId: r.siteId,
      lines: r.items.filter((i) => r.awards[i.id] === vendorId).map((i) => {
        const l = q.lines.find((x) => x.itemId === i.id)!;
        return { id: uid(), itemId: i.id, materialId: i.materialId, qty: i.qty, rate: l.rate, gst: l.gst };
      }),
      discountPct: q.discountPct, transport: q.transport, deliveryDays: q.deliveryDays || Math.max(1, Math.round((+new Date(r.requiredDate) - +new Date(today())) / 864e5)),
      terms: vendor.terms, remarks: q.remarks, approvedBy, createdBy: user.id,
    };
    db.orders.push(po);
    log(db, user, 'Generated PO', po.no, `For ${vendor.name} against ${r.no}`);
    notify(db, ['storekeeper', 'partner', 'accountant'], `PO ${po.no} generated – delivery expected by ${addDays(po.deliveryDays)}`, `/orders/${po.id}`, r.siteId);
    return po.id;
  });
  r.status = 'PO Issued';
  r.history.push(event(user, 'Purchase Order generated', `${ids.length} PO(s)`));
  return ids;
}
