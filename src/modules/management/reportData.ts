import type { DB } from '../../types';
import { lookups } from '../../app/session';
import * as C from '../../services/calculations';

export interface Filters { from: string; to: string; site: string; vendor: string }
export interface Report { head: string[]; rows: (string | number)[][]; /** filters that do not apply */ skip?: ('date' | 'vendor')[] }
type Rec = { date?: string; siteId?: string; vendorId?: string };

export const REPORTS = ['Site-wise Purchase', 'Vendor-wise Purchase', 'Material Consumption', 'Site Stock', 'Pending PO', 'Material Receiving', 'Contractor Issue', 'Vendor Outstanding', 'Contractor Ledger', 'Bill Discrepancy', 'Payment', 'Monthly Purchase Summary'] as const;

export function buildReport(db: DB, name: (typeof REPORTS)[number], f: Filters, siteIds: string[]): Report {
  const n = lookups(db);
  const ok = (x: Rec) => (!x.date || ((!f.from || x.date >= f.from) && (!f.to || x.date <= f.to))) && (!x.siteId || (siteIds.includes(x.siteId) && (!f.site || x.siteId === f.site))) && (!f.vendor || !x.vendorId || x.vendorId === f.vendor);
  const orders = db.orders.filter(ok);
  const value = (list: typeof orders) => C.round(C.sum(list, (o) => C.poTotals(o).total));
  const group = <T,>(list: T[], key: (x: T) => string) => Object.values(list.reduce<Record<string, T[]>>((a, x) => { (a[key(x)] ??= []).push(x); return a; }, {}));

  switch (name) {
    case 'Site-wise Purchase':
      return { head: ['Site', 'PO', 'Date', 'Vendor', 'Material', 'Quantity', 'Unit', 'Rate', 'Value'], rows: orders.flatMap((o) => o.lines.map((l) => [n.siteName(o.siteId), o.no, o.date, n.vendorName(o.vendorId), n.materialName(l.materialId), l.qty, n.unit(l.materialId), l.rate, C.round(l.qty * l.rate)])).sort((a, b) => String(a[0]).localeCompare(String(b[0]))) };
    case 'Vendor-wise Purchase':
      return { head: ['Vendor', 'Purchase orders', 'Basic value', 'GST', 'Transport', 'Total value'], rows: group(orders, (o) => o.vendorId).map((g) => [n.vendorName(g[0].vendorId), g.length, C.round(C.sum(g, (o) => C.poTotals(o).subtotal)), C.round(C.sum(g, (o) => C.poTotals(o).gst)), C.round(C.sum(g, (o) => o.transport)), value(g)]) };
    case 'Material Consumption':
      return { skip: ['vendor'], head: ['Site', 'Material', 'Unit', 'Quantity issued', 'Issue vouchers'], rows: group(db.issues.filter(ok), (i) => i.siteId + i.materialId).map((g) => [n.siteName(g[0].siteId), n.materialName(g[0].materialId), n.unit(g[0].materialId), C.round(C.sum(g, (i) => i.qty)), g.length]) };
    case 'Site Stock':
      return { skip: ['vendor', 'date'], head: ['Site', 'Material', 'Unit', 'Opening', 'Received', 'Issued', 'Adjusted', 'Available'], rows: C.stockRows(db, siteIds.filter((s) => !f.site || s === f.site)).map((r) => [n.siteName(r.siteId), n.materialName(r.materialId), n.unit(r.materialId), r.opening, r.received, r.issued, r.adjusted, r.available]) };
    case 'Pending PO':
      return { head: ['PO', 'PO date', 'Vendor', 'Site', 'Material', 'Ordered', 'Received', 'Pending', 'Unit'], rows: orders.flatMap((o) => C.poProgress(db, o).lines.filter((l) => l.pending > 0).map((l) => [o.no, o.date, n.vendorName(o.vendorId), n.siteName(o.siteId), n.materialName(l.materialId), l.qty, l.received, l.pending, n.unit(l.materialId)])) };
    case 'Material Receiving':
      return { head: ['GRN', 'Date', 'PO', 'Vendor', 'Site', 'Challan', 'Vehicle', 'Material', 'Quantity', 'Unit'], rows: db.receipts.filter((g) => ok({ ...g, vendorId: n.order(g.poId)!.vendorId })).flatMap((g) => g.lines.map((l) => [g.no, g.date, n.order(g.poId)!.no, n.vendorName(n.order(g.poId)!.vendorId), n.siteName(g.siteId), g.challanNo, g.vehicle, n.materialName(l.materialId), l.qty, n.unit(l.materialId)])) };
    case 'Contractor Issue':
      return { skip: ['vendor'], head: ['Voucher', 'Date', 'Site', 'Contractor', 'Material', 'Quantity', 'Unit', 'Charged value', 'Purpose'], rows: db.issues.filter(ok).map((i) => [i.no, i.date, n.siteName(i.siteId), n.contractorName(i.contractorId), n.materialName(i.materialId), i.qty, n.unit(i.materialId), C.round(i.qty * i.rate), i.purpose]) };
    case 'Vendor Outstanding': {
      const all = C.ledger(db, 'vendor').filter((r) => ok({ date: r.date, siteId: r.siteId, vendorId: r.partyId }));
      return { head: ['Vendor', 'Approved bills', 'Paid', 'Balance outstanding'], rows: group(all, (r) => r.partyId).map((g) => { const c = C.sum(g, (r) => r.credit), d = C.sum(g, (r) => r.debit); return [n.vendorName(g[0].partyId), C.round(c), C.round(d), C.round(c - d)]; }) };
    }
    case 'Contractor Ledger':
      return { skip: ['vendor'], head: ['Contractor', 'Date', 'Transaction', 'Type', 'Particulars', 'Debit', 'Credit', 'Balance'], rows: db.contractors.flatMap((c) => C.withBalance(C.ledger(db, 'contractor').filter((r) => r.partyId === c.id && ok({ siteId: r.siteId }))).filter((r) => ok({ date: r.date || undefined })).map((r) => [c.name, r.date || 'Opening', r.txn, r.type, r.particulars, r.debit, r.credit, r.balance])) };
    case 'Bill Discrepancy':
      return { head: ['Bill', 'Invoice', 'Date', 'Vendor', 'PO', 'Internal bill', 'Invoice amount', 'Difference', 'Status', 'Reason'], rows: db.bills.filter((b) => ok({ date: b.invoiceDate, siteId: b.siteId, vendorId: b.vendorId }) && C.reconcile(b).issues.length).map((b) => { const r = C.reconcile(b); return [b.no, b.invoiceNo, b.invoiceDate, n.vendorName(b.vendorId), n.order(b.poId)!.no, r.internal.total, b.invoiceTotal, r.totalDiff, b.status, r.issues.join('; ')]; }) };
    case 'Payment':
      return { head: ['Receipt', 'Date', 'Paid to', 'Type', 'Site', 'Mode', 'Reference', 'Amount'], rows: db.payments.filter((p) => p.status === 'Posted' && ok({ date: p.date, siteId: p.siteId, vendorId: p.partyType === 'vendor' ? p.partyId : undefined }) && (!f.vendor || p.partyType === 'vendor')).map((p) => [p.no, p.date, p.partyType === 'vendor' ? n.vendorName(p.partyId) : n.contractorName(p.partyId), p.advance ? 'Advance' : p.partyType === 'vendor' ? 'Vendor' : 'Contractor', n.siteName(p.siteId), p.mode, p.ref, p.amount]) };
    case 'Monthly Purchase Summary':
      return { head: ['Month', 'Purchase orders', 'Vendors', 'Total value'], rows: group(orders, (o) => o.date.slice(0, 7)).sort((a, b) => a[0].date.localeCompare(b[0].date)).map((g) => [new Date(g[0].date + 'T00:00:00').toLocaleString('en-GB', { month: 'long', year: 'numeric' }), g.length, new Set(g.map((o) => o.vendorId)).size, value(g)]) };
  }
}
