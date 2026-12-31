import type { Bill, DB, PurchaseOrder, PurchaseRequest, Quotation } from '../types';

export const round = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
export const sum = <T,>(list: T[], f: (x: T) => number) => list.reduce((a, x) => a + f(x), 0);

/** One rule everywhere: discount on basic value, GST on the discounted value, transport added after tax. */
export function totals(lines: { qty: number; rate: number; gst: number }[], discountPct = 0, transport = 0) {
  const subtotal = round(sum(lines, (l) => l.qty * l.rate));
  const discount = round(sum(lines, (l) => (l.qty * l.rate * discountPct) / 100));
  const gst = round(sum(lines, (l) => (l.qty * l.rate * (1 - discountPct / 100) * l.gst) / 100));
  return { subtotal, discount, gst, transport: round(transport), total: round(subtotal - discount + gst + transport) };
}
export const poTotals = (po: PurchaseOrder) => totals(po.lines, po.discountPct, po.transport);

/* ---------- Quotations & comparison ---------- */
export const quotesFor = (db: DB, requestId: string) => db.quotations.filter((q) => q.requestId === requestId);

export function quoteTotals(r: PurchaseRequest, q: Quotation, itemIds?: string[]) {
  const lines = q.lines
    .filter((l) => l.rate > 0 && (!itemIds || itemIds.includes(l.itemId)))
    .map((l) => ({ qty: r.items.find((i) => i.id === l.itemId)!.qty, rate: l.rate, gst: l.gst }));
  return { ...totals(lines, q.discountPct, lines.length ? q.transport : 0), count: lines.length };
}

export function compare(db: DB, r: PurchaseRequest) {
  const quotes = quotesFor(db, r.id);
  const submitted = quotes.filter((q) => q.status === 'Submitted');
  const vendors = quotes.map((q) => {
    const t = quoteTotals(r, q);
    return { quote: q, ...t, complete: q.status === 'Submitted' && t.count === r.items.length };
  });
  const best: Record<string, { vendorId: string; rate: number }> = {};
  for (const item of r.items)
    for (const q of submitted) {
      const line = q.lines.find((l) => l.itemId === item.id);
      if (line && line.rate > 0 && (!best[item.id] || line.rate < best[item.id].rate)) best[item.id] = { vendorId: q.vendorId, rate: line.rate };
    }
  const complete = vendors.filter((v) => v.complete).sort((a, b) => a.total - b.total);
  const lowest = complete[0];
  const splitAwards: Record<string, string> = Object.fromEntries(Object.entries(best).map(([k, v]) => [k, v.vendorId]));
  const split = awardTotals(db, r, splitAwards);
  return { quotes, vendors, best, lowest, splitAwards, split, recommended: (lowest ? Object.fromEntries(r.items.map((i) => [i.id, lowest.quote.vendorId])) : splitAwards) as Record<string, string> };
}

/** Value of a selection where each item may go to a different vendor (each vendor charges its own transport). */
export function awardTotals(db: DB, r: PurchaseRequest, awards: Record<string, string>) {
  const perVendor = [...new Set(Object.values(awards))].map((vendorId) => {
    const q = db.quotations.find((x) => x.requestId === r.id && x.vendorId === vendorId)!;
    return { vendorId, ...quoteTotals(r, q, r.items.filter((i) => awards[i.id] === vendorId).map((i) => i.id)) };
  });
  return { perVendor, total: round(sum(perVendor, (v) => v.total)), count: sum(perVendor, (v) => v.count) };
}

/** Most recent approved PO rate for a material (optionally from one vendor). */
export function previousRate(db: DB, materialId: string, excludeRequestId?: string, vendorId?: string) {
  for (const po of [...db.orders].reverse()) {
    if (po.requestId === excludeRequestId || (vendorId && po.vendorId !== vendorId)) continue;
    const line = po.lines.find((l) => l.materialId === materialId);
    if (line) return line.rate;
  }
  return undefined;
}
export const savedRate = (db: DB, vendorId: string, materialId: string) =>
  [...db.rates].reverse().find((r) => r.vendorId === vendorId && r.materialId === materialId)?.rate;

/* ---------- Purchase order progress ---------- */
export const receivedQty = (db: DB, poLineId: string) => round(sum(db.receipts.flatMap((g) => g.lines).filter((l) => l.poLineId === poLineId), (l) => l.qty));
export function poProgress(db: DB, po: PurchaseOrder) {
  const lines = po.lines.map((l) => {
    const received = receivedQty(db, l.id);
    return { ...l, received, pending: Math.max(0, round(l.qty - received)) };
  });
  const status = lines.every((l) => l.pending === 0) ? 'Fully Received' : lines.some((l) => l.received > 0) ? 'Partially Received' : 'Issued';
  return { lines, status };
}
export const openOrders = (db: DB) => db.orders.filter((p) => poProgress(db, p).status !== 'Fully Received');

/* ---------- Stock (always derived from transactions) ---------- */
export interface Movement { date: string; siteId: string; materialId: string; type: 'Opening' | 'Adjustment' | 'Received' | 'Issued'; qty: number; ref: string; note: string; stockId?: string }
export function movements(db: DB): Movement[] {
  return [
    ...db.stock.map((s) => ({ date: s.date, siteId: s.siteId, materialId: s.materialId, type: s.type, qty: s.qty, ref: s.type, note: s.remarks, stockId: s.id })),
    ...db.receipts.flatMap((g) => g.lines.map((l) => ({ date: g.date, siteId: g.siteId, materialId: l.materialId, type: 'Received' as const, qty: l.qty, ref: g.no, note: 'Challan ' + g.challanNo }))),
    ...db.issues.map((i) => ({ date: i.date, siteId: i.siteId, materialId: i.materialId, type: 'Issued' as const, qty: -i.qty, ref: i.no, note: db.contractors.find((c) => c.id === i.contractorId)?.name ?? '' })),
  ].sort((a, b) => a.date.localeCompare(b.date));
}
export function stockRows(db: DB, siteIds: string[]) {
  const map = new Map<string, { siteId: string; materialId: string; opening: number; received: number; issued: number; adjusted: number; available: number }>();
  for (const m of movements(db)) {
    if (!siteIds.includes(m.siteId)) continue;
    const key = m.siteId + m.materialId;
    const row = map.get(key) ?? { siteId: m.siteId, materialId: m.materialId, opening: 0, received: 0, issued: 0, adjusted: 0, available: 0 };
    if (m.type === 'Opening') row.opening = round(row.opening + m.qty);
    else if (m.type === 'Received') row.received = round(row.received + m.qty);
    else if (m.type === 'Issued') row.issued = round(row.issued - m.qty);
    else row.adjusted = round(row.adjusted + m.qty);
    row.available = round(row.available + m.qty);
    map.set(key, row);
  }
  return [...map.values()];
}
export const available = (db: DB, siteId: string, materialId: string) => stockRows(db, [siteId]).find((r) => r.materialId === materialId)?.available ?? 0;

/* ---------- Bills ---------- */
export const billedQty = (db: DB, poLineId: string) =>
  round(sum(db.bills.filter((b) => b.status !== 'Rejected').flatMap((b) => b.lines).filter((l) => l.poLineId === poLineId), (l) => l.qty));

export function reconcile(b: Pick<Bill, 'lines' | 'discountPct' | 'poTransport' | 'otherCharges' | 'invoiceTotal'>) {
  const internal = totals(b.lines.map((l) => ({ qty: l.qty, rate: l.poRate, gst: l.poGst })), b.discountPct, b.poTransport);
  const invoice = totals(b.lines.map((l) => ({ qty: l.invQty, rate: l.invRate, gst: l.invGst })), 0, b.otherCharges);
  const issues: string[] = [];
  for (const [i, l] of b.lines.entries()) {
    const n = b.lines.length > 1 ? `Line ${i + 1}: ` : '';
    if (l.invRate !== l.poRate) issues.push(`${n}Invoice rate ₹${l.invRate} differs from PO rate ₹${l.poRate}`);
    if (l.invQty > l.qty) issues.push(`${n}Invoice quantity ${l.invQty} is more than the unbilled received quantity ${l.qty}`);
    if (l.invGst !== l.poGst) issues.push(`${n}Invoice GST ${l.invGst}% differs from PO GST ${l.poGst}%`);
  }
  if (b.otherCharges > b.poTransport + 0.5) issues.push(`Other charges ₹${b.otherCharges} exceed the PO transport of ₹${b.poTransport}`);
  // A discount agreed on the PO may be shown as a lower invoice total; only an unexplained excess is an issue.
  if (b.invoiceTotal - invoice.total > 1) issues.push(`Invoice total ₹${b.invoiceTotal} is more than its own lines add up to (₹${invoice.total})`);
  const basic = { po: round(sum(b.lines, (l) => l.qty * l.poRate)), invoice: round(sum(b.lines, (l) => l.invQty * l.invRate)) };
  return { internal, invoice, basic, basicDiff: round(basic.invoice - basic.po), totalDiff: round(b.invoiceTotal - internal.total), issues };
}
/** What PSY actually owes: the internal bill, unless an authorised exception accepted the invoice amount. */
export const payable = (b: Bill) => (b.exception ? b.invoiceTotal : reconcile(b).internal.total);
export const paidOnBill = (db: DB, billId: string) => round(sum(db.payments.filter((p) => p.billId === billId && p.status === 'Posted'), (p) => p.amount));
export const billDue = (db: DB, b: Bill) => (b.status === 'Approved' ? Math.max(0, round(payable(b) - paidOnBill(db, b.id))) : 0);

/* ---------- Ledgers ---------- */
export interface LedgerRow {
  date: string; txn: string; type: 'Opening' | 'Bill' | 'Payment' | 'Advance' | 'Work' | 'Material Issue'; partyId: string; siteId: string;
  po: string; bill: string; particulars: string; qty?: number; debit: number; credit: number; balance: number;
}
/** Credit = PSY owes the party, Debit = PSY paid (or recovered). Balance = credit − debit. */
export function ledger(db: DB, type: 'vendor' | 'contractor'): LedgerRow[] {
  const base = { po: '', bill: '', debit: 0, credit: 0, balance: 0, siteId: '' };
  const rows: LedgerRow[] = [];
  if (type === 'vendor') {
    for (const b of db.bills.filter((x) => x.status === 'Approved'))
      rows.push({ ...base, date: b.approvedAt!.slice(0, 10), txn: b.no, type: 'Bill', partyId: b.vendorId, siteId: b.siteId, po: db.orders.find((p) => p.id === b.poId)!.no, bill: b.invoiceNo, particulars: 'Approved bill', credit: payable(b) });
  } else {
    for (const c of db.contractors) if (c.opening) rows.push({ ...base, date: '', txn: 'OPENING', type: 'Opening', partyId: c.id, siteId: c.siteId, particulars: 'Opening balance', credit: c.opening });
    for (const w of db.works) rows.push({ ...base, date: w.date, txn: w.no, type: 'Work', partyId: w.contractorId, siteId: w.siteId, particulars: w.description, credit: w.amount });
    for (const i of db.issues) {
      const m = db.materials.find((x) => x.id === i.materialId)!;
      rows.push({ ...base, date: i.date, txn: i.no, type: 'Material Issue', partyId: i.contractorId, siteId: i.siteId, particulars: `${m.name} (${m.unit})${i.rate ? '' : ' – free issue'}`, qty: i.qty, debit: round(i.qty * i.rate) });
    }
  }
  for (const p of db.payments.filter((x) => x.partyType === type && x.status === 'Posted')) {
    const b = db.bills.find((x) => x.id === p.billId);
    rows.push({ ...base, date: p.date, txn: p.no, type: p.advance ? 'Advance' : 'Payment', partyId: p.partyId, siteId: p.siteId, bill: b?.invoiceNo ?? '', po: b ? db.orders.find((o) => o.id === b.poId)!.no : '', particulars: `${p.mode} ${p.ref}`, debit: p.amount });
  }
  return rows.sort((a, b) => a.date.localeCompare(b.date));
}
export function withBalance(rows: LedgerRow[]) {
  let bal = 0;
  return rows.map((r) => ({ ...r, balance: (bal = round(bal + r.credit - r.debit)) }));
}
export const partyBalance = (db: DB, type: 'vendor' | 'contractor', id: string) => round(sum(ledger(db, type).filter((r) => r.partyId === id), (r) => r.credit - r.debit));
/** Outstanding = amounts still owed (parties holding an advance are not netted against others). */
export const outstanding = (db: DB, type: 'vendor' | 'contractor') =>
  round(sum<{ id: string }>(type === 'vendor' ? db.vendors : db.contractors, (p) => Math.max(0, partyBalance(db, type, p.id))));
