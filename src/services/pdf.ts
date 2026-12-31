import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { COMPANY } from './company';
import { date as fmtDate, num } from './format';
import { billDue, payable, poTotals, reconcile, round } from './calculations';
import type { Bill, DB, Issue, Payment, PurchaseOrder } from '../types';

// The standard PDF fonts have no rupee glyph.
const rs = (n: number) => 'Rs. ' + (n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const clean = (s: string) => s.replace(/₹/g, 'Rs. ').replace(/[–—]/g, '-');
const MAROON: [number, number, number] = [96, 33, 39];
const GOLD: [number, number, number] = [149, 120, 89];

let logo: string | null = null;
/** Rasterise the official SVG logo once so it can be embedded in PDFs. */
export async function loadLogo() {
  try {
    const img = new Image();
    img.src = '/logo.svg';
    await img.decode();
    const c = document.createElement('canvas');
    c.width = 845; c.height = 326;
    c.getContext('2d')!.drawImage(img, 0, 0, 845, 326);
    logo = c.toDataURL('image/png');
  } catch { logo = null; }
}

function start(title: string, landscape = false) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: landscape ? 'landscape' : 'portrait' });
  const w = doc.internal.pageSize.getWidth();
  if (logo) doc.addImage(logo, 'PNG', 14, 6, 40, 15.4, undefined, 'FAST');
  else doc.setFontSize(18).setTextColor(...MAROON).text(COMPANY.name, 14, 19);
  doc.setFontSize(8).setTextColor(110).setFont('helvetica', 'normal');
  doc.text([COMPANY.tagline.replace('·', '-'), COMPANY.address, COMPANY.website], 14, 26.5);
  doc.setFont('helvetica', 'bold').setFontSize(15).setTextColor(...MAROON).text(title.toUpperCase(), w - 14, 18, { align: 'right' });
  doc.setDrawColor(...GOLD).setLineWidth(0.7).line(14, 37, w - 14, 37);
  return doc;
}
type Pair = [string, string];
function meta(doc: jsPDF, left: Pair[], right: Pair[], y = 44) {
  const w = doc.internal.pageSize.getWidth();
  const block = (pairs: Pair[], x: number, width: number) => {
    let cy = y;
    for (const [k, v] of pairs) {
      doc.setFont('helvetica', 'bold').setFontSize(7.5).setTextColor(...GOLD).text(k.toUpperCase(), x, cy);
      const lines = doc.setFont('helvetica', 'normal').setFontSize(9.5).setTextColor(35).splitTextToSize(clean(v || '-'), width) as string[];
      doc.text(lines, x, cy + 4.2);
      cy += 7 + lines.length * 4.2;
    }
    return cy;
  };
  return Math.max(block(left, 14, w / 2 - 24), block(right, w / 2 + 6, w / 2 - 20));
}
function table(doc: jsPDF, startY: number, head: string[], body: (string | number)[][], rightFrom = 99) {
  autoTable(doc, {
    startY, head: [head], body: body.map((r) => r.map((c) => clean(String(c)))), theme: 'striped',
    headStyles: { fillColor: MAROON, fontSize: 8.5 }, styles: { fontSize: 8.5, cellPadding: 2.4 },
    didParseCell: (d) => { if (d.column.index >= rightFrom) d.cell.styles.halign = 'right'; },
    margin: { left: 14, right: 14 },
  });
  return (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;
}
/** Keep a block of the given height on one page. */
const room = (doc: jsPDF, y: number, need: number) => (y + need > doc.internal.pageSize.getHeight() - 14 ? (doc.addPage(), 20) : y);
function sums(doc: jsPDF, y: number, rows: Pair[]) {
  const w = doc.internal.pageSize.getWidth();
  y = room(doc, y, rows.length * 6 + 6);
  rows.forEach(([k, v], i) => {
    const bold = i === rows.length - 1;
    doc.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(bold ? 11 : 9).setTextColor(bold ? MAROON[0] : 60, bold ? MAROON[1] : 60, bold ? MAROON[2] : 60);
    doc.text(k, w - 80, y + 2); doc.text(v, w - 14, y + 2, { align: 'right' });
    y += bold ? 8 : 5.5;
  });
  return y;
}
function sign(doc: jsPDF, y: number, labels: string[]) {
  const w = doc.internal.pageSize.getWidth();
  y = room(doc, y, 30) + 20;
  const step = (w - 28) / labels.length;
  labels.forEach((l, i) => {
    doc.setDrawColor(150).setLineWidth(0.2).line(14 + i * step, y, 14 + i * step + step - 12, y);
    doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(110).text(clean(l), 14 + i * step, y + 4.5);
  });
}
const names = (db: DB) => ({
  site: (id: string) => db.sites.find((s) => s.id === id)!,
  vendor: (id: string) => db.vendors.find((s) => s.id === id)!,
  material: (id: string) => db.materials.find((s) => s.id === id)!,
  contractor: (id: string) => db.contractors.find((s) => s.id === id)!,
  user: (id: string) => db.users.find((s) => s.id === id)?.name ?? '-',
});

export function poPdf(db: DB, po: PurchaseOrder) {
  const n = names(db), v = n.vendor(po.vendorId), s = n.site(po.siteId), t = poTotals(po);
  const doc = start('Purchase Order');
  let y = meta(doc,
    [['Vendor', `${v.name}\n${v.address}\n${v.contact} - ${v.phone}\nGSTIN: ${v.gstin}`], ['Payment terms', po.terms]],
    [['PO Number / Date', `${po.no}   ${fmtDate(po.date)}`], ['Deliver to', `${s.name}\n${s.address}`], ['Delivery terms', `Within ${po.deliveryDays} day(s) of this order, at site`]]);
  y = table(doc, y, ['#', 'Material', 'Qty', 'Unit', 'Rate', 'GST %', 'Amount'], po.lines.map((l, i) => {
    const m = n.material(l.materialId);
    return [i + 1, m.name + (m.description ? ` (${m.description})` : ''), num(l.qty), m.unit, rs(l.rate), l.gst, rs(l.qty * l.rate)];
  }), 4);
  y = sums(doc, y, [['Subtotal', rs(t.subtotal)], [`Discount (${po.discountPct}%)`, '- ' + rs(t.discount)], ['GST', rs(t.gst)], ['Transport', rs(t.transport)], ['Grand Total', rs(t.total)]]);
  if (po.remarks) { y = room(doc, y, 10); doc.setFontSize(8.5).setTextColor(80).text(clean('Remarks: ' + po.remarks), 14, y + 4, { maxWidth: 180 }); y += 10; }
  sign(doc, y, [`Prepared by: ${n.user(po.createdBy)}`, `Approved by: ${n.user(po.approvedBy)}`, 'Vendor acceptance']);
  doc.setProperties({ title: po.no });
  return doc;
}

export function issuePdf(db: DB, i: Issue) {
  const n = names(db), c = n.contractor(i.contractorId), m = n.material(i.materialId);
  const doc = start('Material Issue Voucher');
  let y = meta(doc, [['Issued to', `${c.name}\n${c.category} - ${c.phone}`], ['Purpose', i.purpose], ['Remarks', i.remarks]],
    [['Voucher No.', i.no], ['Date', fmtDate(i.date)], ['Site', n.site(i.siteId).name], ['Authorized by', i.authorizedBy]]);
  y = table(doc, y, ['Material', 'Quantity', 'Unit', 'Chargeable rate', 'Value'], [[m.name, num(i.qty), m.unit, i.rate ? rs(i.rate) : 'Free issue', i.rate ? rs(round(i.qty * i.rate)) : '-']], 1);
  sign(doc, y + 8, [`Storekeeper: ${n.user(i.userId)}`, 'Received by (Contractor)', 'Site Manager']);
  return doc;
}

export function billPdf(db: DB, b: Bill) {
  const n = names(db), v = n.vendor(b.vendorId), r = reconcile(b), po = db.orders.find((p) => p.id === b.poId)!;
  const doc = start('Internal Bill');
  let y = meta(doc, [['Vendor', `${v.name}\nGSTIN: ${v.gstin}`], ['Vendor invoice (reference)', `${b.invoiceNo} dated ${fmtDate(b.invoiceDate)}`]],
    [['Bill No.', b.no], ['Purchase Order', po.no], ['Site', n.site(b.siteId).name], ['Status', b.status]]);
  y = table(doc, y, ['Material', 'Received qty billed', 'Unit', 'PO rate', 'GST %', 'Amount'], b.lines.map((l) => {
    const m = n.material(l.materialId);
    return [m.name, num(l.qty), m.unit, rs(l.poRate), l.poGst, rs(l.qty * l.poRate)];
  }), 1);
  y = sums(doc, y, [['Subtotal', rs(r.internal.subtotal)], ['Discount', '- ' + rs(r.internal.discount)], ['GST', rs(r.internal.gst)], ['Transport', rs(r.internal.transport)], ['Internal bill total', rs(r.internal.total)]]);
  y = table(doc, room(doc, y + 2, 30), ['Comparison', 'As per PO / receipts', 'Vendor invoice', 'Difference'],
    [['Basic value', rs(r.basic.po), rs(r.basic.invoice), rs(r.basicDiff)], ['Total', rs(r.internal.total), rs(b.invoiceTotal), rs(r.totalDiff)]], 1);
  if (b.status === 'Approved') y = sums(doc, y, [['Approved payable', rs(payable(b))], ['Balance due', rs(billDue(db, b))]]);
  if (b.exception) { doc.setFontSize(8.5).setTextColor(...MAROON).text('Approved at the vendor invoice amount as an authorised exception.', 14, y + 3); y += 8; }
  sign(doc, y, ['Accounts', 'Partner', 'Owner']);
  return doc;
}

export function receiptPdf(db: DB, p: Payment) {
  const n = names(db);
  const party = p.partyType === 'vendor' ? n.vendor(p.partyId) : n.contractor(p.partyId);
  const bill = db.bills.find((b) => b.id === p.billId);
  const doc = start(p.advance ? 'Advance Payment Receipt' : 'Payment Receipt');
  const y = meta(doc, [['Paid to', party.name], ['Site', p.siteId ? n.site(p.siteId).name : '-'], ['Remarks', p.remarks]],
    [['Receipt No.', p.no], ['Date', fmtDate(p.date)], ['Mode / Reference', `${p.mode} ${p.ref}`], ['Against', bill ? `${bill.no} (invoice ${bill.invoiceNo})` : p.advance ? 'Advance' : 'Account']]);
  const end = sums(doc, y + 4, [['Amount paid', rs(p.amount)]]);
  sign(doc, end + 6, ['Accounts', 'Received by']);
  return doc;
}

export function reportPdf(title: string, subtitle: string, head: string[], body: (string | number)[][]) {
  const doc = start(title, head.length > 6);
  doc.setFontSize(9).setTextColor(90).text(clean(subtitle), 14, 43);
  table(doc, 47, head, body.map((r) => r.map((c) => (typeof c === 'number' ? c.toLocaleString('en-IN') : c))));
  return doc;
}

export const download = (doc: jsPDF, name: string) => doc.save(name.replace(/[^\w-]+/g, '-') + '.pdf');
export const printPdf = (doc: jsPDF) => { doc.autoPrint(); window.open(doc.output('bloburl'), '_blank'); };
