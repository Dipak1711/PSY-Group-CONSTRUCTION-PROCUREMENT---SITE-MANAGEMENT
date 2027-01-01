import { DeleteButton } from '../../components/common/DeleteButton';
import { Fragment, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Check, Download, History as HistoryIcon, Plus, X } from 'lucide-react';
import { useApp } from '../../app/session';
import { can, canOpen } from '../../app/permissions';
import * as C from '../../services/calculations';
import * as A from '../../services/actions/accounts';
import { billPdf, download } from '../../services/pdf';
import { storeAttachment } from '../../services/attachments';
import { removeFile } from '../../services/storage';
import { today } from '../../services/clock';
import { date, money, num } from '../../services/format';
import type { Bill } from '../../types';
import { Attachment, Badge, Button, Card, Empty, Field, Input, Modal, NextStep, NumberInput, PageHeader, Select, Table, Tabs, inputCls, useAction, useFeedback } from '../../components/common/ui';
import { History } from '../../components/common/History';
import * as G from '../../services/guide';

const match = (b: Bill) => (C.reconcile(b).issues.length ? 'Discrepancy' : 'Matched');

export function Bills() {
  const { db, user, siteIds, vendorName, order } = useApp();
  const go = useNavigate();
  const [adding, setAdding] = useState(false);
  const rows = db.bills.filter((b) => siteIds.includes(b.siteId)).reverse();
  return (
    <>
      <PageHeader title="Vendor Bills">
        {can(db, user, 'bill.create') && <Button onClick={() => setAdding(true)}><Plus size={16} />Enter Vendor Invoice</Button>}
      </PageHeader>
      <Card flush>
        <Table rows={rows} onRow={(b) => go(`/bills/${b.id}`)} empty="No vendor invoices entered." columns={[
          { head: 'Internal bill', cell: (b) => <b>{b.no}</b>, text: (b) => b.no },
          { head: 'Invoice', cell: (b) => <span>{b.invoiceNo}<span className="block text-xs text-stone-400">{date(b.invoiceDate)}</span></span>, text: (b) => b.invoiceNo },
          { head: 'Vendor', cell: (b) => vendorName(b.vendorId) },
          { head: 'PO', cell: (b) => order(b.poId)!.no },
          { head: 'Internal amount', right: true, cell: (b) => money(C.reconcile(b).internal.total) },
          { head: 'Invoice amount', right: true, cell: (b) => money(b.invoiceTotal) },
          { head: 'Check', cell: (b) => <Badge>{match(b)}</Badge>, text: match },
          { head: 'Status', cell: (b) => <Badge>{b.status === 'Approved' && !C.billDue(db, b) ? 'Paid' : b.status}</Badge>, text: (b) => b.status },
          ...(user.role === 'owner' ? [{ head: 'Actions', cell: (b: (typeof rows)[number]) => <DeleteButton kind="bills" id={b.id} name={b.no} fileId={b.fileId} /> }] : []),
        ]} />
      </Card>
      {adding && <InvoiceForm onClose={() => setAdding(false)} />}
    </>
  );
}

function InvoiceForm({ onClose }: { onClose: () => void }) {
  const { db, user, vendorName, materialName, unit } = useApp();
  const act = useAction();
  const go = useNavigate();
  const { toast } = useFeedback();
  const unbilled = (poId: string) => db.orders.find((o) => o.id === poId)!.lines.map((l) => ({ l, qty: Math.max(0, C.round(C.receivedQty(db, l.id) - C.billedQty(db, l.id))) }));
  const ready = db.orders.filter((o) => unbilled(o.id).some((x) => x.qty > 0));
  const [vendorId, setVendor] = useState('');
  const [poId, setPo] = useState('');
  const [lines, setLines] = useState<A.BillInput['lines']>([]);
  const [f, setF] = useState({ invoiceNo: '', invoiceDate: today(), otherCharges: 0, invoiceTotal: '' });
  const [file, setFile] = useState<File>();
  const [busy, setBusy] = useState(false);

  const choosePo = (id: string) => {
    setPo(id);
    if (!id) return setLines([]);
    const po = db.orders.find((o) => o.id === id)!;
    setLines(unbilled(id).map(({ l, qty }) => ({ poLineId: l.id, qty, rate: l.rate, gst: l.gst })));
    setF((x) => ({ ...x, otherCharges: db.bills.some((b) => b.poId === id && b.status !== 'Rejected') ? 0 : po.transport, invoiceTotal: '' }));
  };
  const set = (id: string, patch: object) => setLines(lines.map((l) => (l.poLineId === id ? { ...l, ...patch } : l)));
  const po = db.orders.find((o) => o.id === poId);
  // Expected invoice value: invoiced lines less the PO discount, plus charges.
  const suggested = C.totals(lines, po?.discountPct ?? 0, f.otherCharges).total;
  const invoiceTotal = f.invoiceTotal === '' ? suggested : Number(f.invoiceTotal);
  const draft = po ? A.draftBill(db, { poId, lines, otherCharges: f.otherCharges, invoiceTotal }) : undefined;
  const r = draft && draft.lines.length ? C.reconcile(draft) : undefined;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!po) return toast('Select the Purchase Order.', true);
    setBusy(true);
    let stored: { fileId: string; fileName: string } | undefined;
    try { if (file) stored = await storeAttachment(file); } catch (err) { toast((err as Error).message, true); setBusy(false); return; }
    const res = act((d) => A.createBill(d, user, { ...f, ...stored, poId, lines, invoiceTotal }), G.billUpdated);
    if (!res && stored) removeFile(stored.fileId);
    setBusy(false);
    if (res) { onClose(); go(`/bills/${res.value}`); }
  };
  return (
    <Modal title="Enter vendor invoice" wide onClose={onClose}>
      <form onSubmit={save}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Vendor" required><Select value={vendorId} placeholder={ready.length ? 'Select vendor' : 'No delivered material awaiting a bill'} options={[...new Set(ready.map((o) => o.vendorId))].map((id) => ({ value: id, label: vendorName(id) }))} onChange={(v) => { setVendor(v); choosePo(''); }} /></Field>
          <Field label="PO number" required><Select value={poId} placeholder="Select PO" options={ready.filter((o) => o.vendorId === vendorId).map((o) => ({ value: o.id, label: o.no }))} onChange={choosePo} /></Field>
          <Field label="Invoice number" required><Input value={f.invoiceNo} onChange={(e) => setF({ ...f, invoiceNo: e.target.value })} /></Field>
          <Field label="Invoice date" required><Input type="date" max={today()} value={f.invoiceDate} onChange={(e) => setF({ ...f, invoiceDate: e.target.value })} /></Field>
        </div>
        {po && lines.map((l) => {
          const pl = po.lines.find((x) => x.id === l.poLineId)!;
          const open = unbilled(po.id).find((x) => x.l.id === pl.id)!.qty;
          return (
            <div key={l.poLineId} className="mt-3 rounded-xl border border-stone-200 p-3">
              <p className="mb-2 text-sm"><b>{materialName(pl.materialId)}</b> <span className="text-xs text-stone-500">PO: {num(pl.qty)} {unit(pl.materialId)} @ {money(pl.rate)} · Received (GRN): {num(C.receivedQty(db, pl.id))} · Unbilled: {num(open)} · Still to arrive: {num(Math.max(0, pl.qty - C.receivedQty(db, pl.id)))}</span></p>
              <div className="grid grid-cols-3 gap-3">
                <Field label="Invoice quantity"><NumberInput aria-label={`Invoice quantity ${materialName(pl.materialId)}`} value={l.qty} onChange={(qty) => set(l.poLineId, { qty })} /></Field>
                <Field label="Invoice rate (₹)"><NumberInput aria-label={`Invoice rate ${materialName(pl.materialId)}`} value={l.rate} onChange={(rate) => set(l.poLineId, { rate })} /></Field>
                <Field label="GST %"><NumberInput aria-label={`GST ${materialName(pl.materialId)}`} value={l.gst} onChange={(gst) => set(l.poLineId, { gst })} /></Field>
              </div>
            </div>
          );
        })}
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <Field label="Transport / other charges (₹)"><NumberInput value={f.otherCharges} onChange={(otherCharges) => setF({ ...f, otherCharges })} /></Field>
          <Field label="Invoice total (₹)" required><Input type="number" step="any" min={0} value={f.invoiceTotal === '' ? suggested || '' : f.invoiceTotal} onChange={(e) => setF({ ...f, invoiceTotal: e.target.value })} /></Field>
          <Field label="Invoice photo / PDF"><input type="file" accept="image/*,application/pdf" className={inputCls} onChange={(e) => setFile(e.target.files?.[0])} /></Field>
        </div>
        {r && (
          <NextStep tone={r.issues.length ? 'red' : 'green'}>
            Internal bill (PO rate × received): <b>{money(r.internal.total)}</b> · Vendor invoice: <b>{money(invoiceTotal)}</b>{r.issues.length ? <> · Difference <b>{money(r.basicDiff)}</b> before GST, <b>{money(r.totalDiff)}</b> in total — will be held for clarification.</> : ' · Matches the PO.'}
          </NextStep>
        )}
        <div className="flex justify-end"><Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save invoice'}</Button></div>
      </form>
    </Modal>
  );
}

export function BillDetail() {
  const { db, user, siteIds, vendorName, siteName, materialName, unit, order, userName } = useApp();
  const go = useNavigate();
  const { id } = useParams();
  const act = useAction();
  const [remarks, setRemarks] = useState('');
  const [log, setLog] = useState(false);
  const b = db.bills.find((x) => x.id === id);
  if (!b || !siteIds.includes(b.siteId)) return <Empty text="Bill not found." />;
  const r = C.reconcile(b), po = order(b.poId)!;
  const due = C.billDue(db, b);
  const run = (a: A.BillAction) => { if (act((d) => A.actOnBill(d, user, b.id, a, remarks), (d) => G.billUpdated(d, b.id))) setRemarks(''); };
  const s = b.status;
  const buttons: [boolean, A.BillAction, string, 'success' | 'primary' | 'outline' | 'danger'][] = [
    [s === 'Pending Verification' && can(db, user, 'bill.verify') && !r.issues.length, 'verify', 'Verify & send to Partner', 'success'],
    [['Pending Verification', 'Clarified'].includes(s) && can(db, user, 'bill.verify'), 'clarification', 'Send for clarification', 'outline'],
    [s === 'Clarification' && can(db, user, 'bill.clarify'), 'clarify', 'Submit clarification', 'primary'],
    [s === 'Clarified' && can(db, user, 'bill.verify'), 'forward', 'Resolved – send to Partner (pay PO amount)', 'success'],
    [(s === 'Partner Approval' && can(db, user, 'bill.partner')) || (s === 'Owner Approval' && can(db, user, 'bill.owner')), 'approve', r.issues.length ? `Approve ${money(r.internal.total)} (PO amount)` : 'Approve', 'success'],
    [r.issues.length > 0 && ['Partner Approval', 'Owner Approval'].includes(s) && can(db, user, 'bill.owner'), 'exception', `Exception: accept invoice ${money(b.invoiceTotal)}`, 'outline'],
    [(s === 'Partner Approval' && can(db, user, 'bill.partner')) || (s === 'Owner Approval' && can(db, user, 'bill.owner')), 'return', 'Return to Accounts', 'outline'],
    [(['Pending Verification', 'Clarified'].includes(s) && can(db, user, 'bill.verify')) || (s === 'Partner Approval' && can(db, user, 'bill.partner')) || (s === 'Owner Approval' && can(db, user, 'bill.owner')), 'reject', 'Reject', 'danger'],
  ];
  const actions = buttons.filter(([show]) => show);
  const WAIT: Record<string, string> = {
    'Pending Verification': 'Accounts to verify this invoice.', Clarification: 'Held. Purchase / Site team to explain the difference.',
    Clarified: 'Accounts to review the clarification.', 'Partner Approval': 'Waiting for Partner approval.', 'Owner Approval': 'Waiting for Owner final approval.',
    Approved: due ? `Approved. ${money(due)} is eligible for payment.` : 'Approved and fully paid.', Rejected: 'Rejected. This invoice will not be paid.',
  };
  const note = [...b.history].reverse().find((h) => h.remarks);
  const paid = C.paidOnBill(db, b.id);
  const cmpRow = (label: string, ours: string, inv: string, bad: boolean, strong = false) => (
    <tr className={`border-b border-stone-100 ${strong ? 'bg-stone-50 text-base font-bold' : ''}`}>
      <td className={`px-6 py-1.5 ${strong ? 'text-ink' : 'text-stone-500'}`}>{label}</td>
      <td className="px-4 text-right tabular-nums">{ours}</td>
      <td className={`px-4 text-right tabular-nums ${bad ? 'bg-red-50 font-bold text-red-700' : ''}`}>{inv}</td>
      <td className="w-24 px-6 text-center">{bad ? <X size={16} className="inline text-red-600" aria-label="Does not match" /> : <Check size={16} className="inline text-emerald-600" aria-label="Matches" />}</td>
    </tr>
  );
  return (
    // Fills the window below the top bar and breadcrumb.
    <div className="flex min-h-[calc(100dvh-141px)] flex-col">
      <PageHeader title={b.no} hint={`Invoice ${b.invoiceNo} · ${vendorName(b.vendorId)}`} back="/bills">
        <DeleteButton kind="bills" id={b.id} name={b.no} fileId={b.fileId} label="Delete" onDone={() => go('/bills')} />
        <Button variant="outline" onClick={() => setLog(true)}><HistoryIcon size={15} />History</Button>
        <Button variant="outline" onClick={() => download(billPdf(db, b), b.no)}><Download size={15} />Internal Bill PDF</Button>
        {due > 0 && can(db, user, 'payment.create') && canOpen(db, user, '/payments') && <Link to={`/payments?bill=${b.id}`}><Button variant="success">Record payment</Button></Link>}
        <span className="self-center"><Badge>{s}</Badge></span>
      </PageHeader>

      <div className="mb-3 flex flex-wrap items-center gap-x-8 gap-y-2 rounded-xl bg-gradient-to-br from-brand to-brand-dark px-5 py-3 text-white">
        <div className="mr-auto min-w-0">
          <p className="text-[11px] font-semibold tracking-widest text-white/60 uppercase">{b.exception ? 'Payable (exception)' : 'Payable amount'}</p>
          <p className="flex flex-wrap items-baseline gap-x-3 text-sm"><span className="text-2xl font-bold tabular-nums">{money(C.payable(b))}</span>{WAIT[s]}</p>
        </div>
        {([['Vendor invoice', money(b.invoiceTotal)], ['Difference', money(r.totalDiff)], ['Paid', money(paid)], ['Balance due', money(due)]] as const).map(([label, text]) => (
          <div key={label} className="border-l border-white/15 pl-4">
            <p className="text-[11px] font-semibold tracking-widest text-white/60 uppercase">{label}</p>
            <p className="text-base font-bold tabular-nums">{text}</p>
          </div>
        ))}
      </div>

      <section className="flex min-w-0 flex-1 flex-col rounded-xl border border-stone-200 bg-white">
        <div className="flex flex-wrap gap-x-10 gap-y-2 border-b border-stone-200 px-6 py-2.5 text-sm">
          {([['Purchase Order', canOpen(db, user, '/orders') ? <Link className="text-brand" to={`/orders/${po.id}`}>{po.no}</Link> : po.no], ['Site', siteName(b.siteId)], ['Invoice date', date(b.invoiceDate)], ['Invoice file', <Attachment id={b.fileId} name={b.fileName} />]] as const).map(([label, value]) => (
            <div key={label}><p className="text-xs text-stone-400">{label}</p><div className="font-semibold text-ink">{value}</div></div>
          ))}
        </div>
        {r.issues.length > 0 && <ul className="border-b border-red-100 bg-red-50 px-6 py-2 text-sm text-red-800">{r.issues.map((x) => <li key={x}>{x}</li>)}</ul>}
        {note && <p className="border-b border-amber-100 bg-amber-50 px-6 py-2 text-sm text-amber-900"><b>{userName(note.userId)}:</b> {note.remarks}</p>}
        <div className="flex flex-1 flex-col overflow-x-auto">
          <table className="w-full min-w-[560px] flex-1 text-sm">
            <thead><tr className="border-b border-stone-200 text-xs text-stone-500"><th className="px-6 py-2 text-left">Particular</th><th className="px-4 text-right">PO / Company</th><th className="px-4 text-right">Vendor invoice</th><th className="px-6 text-center">Match</th></tr></thead>
            <tbody>
              {b.lines.map((l) => (
                <Fragment key={l.poLineId}>
                  <tr className="border-b border-stone-100 bg-stone-50"><td colSpan={4} className="px-6 py-1 text-xs font-bold text-gold uppercase">{materialName(l.materialId)} · received {num(l.receivedQty)} {unit(l.materialId)}</td></tr>
                  {cmpRow('Rate', money(l.poRate), money(l.invRate), l.invRate !== l.poRate)}
                  {cmpRow('Quantity', num(l.qty), num(l.invQty), l.invQty !== l.qty)}
                  {cmpRow('GST %', `${l.poGst}%`, `${l.invGst}%`, l.poGst !== l.invGst)}
                </Fragment>
              ))}
              <tr className="border-b border-stone-100 bg-stone-50"><td colSpan={4} className="px-6 py-1 text-xs font-bold text-gold uppercase">Bill total</td></tr>
              {cmpRow('Basic value', money(r.basic.po), money(r.basic.invoice), r.basicDiff !== 0)}
              {r.internal.discount > 0 && cmpRow('Discount', '− ' + money(r.internal.discount), '—', false)}
              {cmpRow('GST', money(r.internal.gst), money(r.invoice.gst), Math.abs(r.invoice.gst - r.internal.gst) > 1)}
              {(r.internal.transport > 0 || b.otherCharges > 0) && cmpRow('Transport / other', money(r.internal.transport), money(b.otherCharges), b.otherCharges > r.internal.transport)}
              {cmpRow('Total', money(r.internal.total), money(b.invoiceTotal), Math.abs(r.totalDiff) > 1, true)}
            </tbody>
          </table>
        </div>
        {actions.length > 0 && (
          <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-end gap-3 rounded-b-xl border-t border-stone-200 bg-stone-50 px-5 py-2.5">
            <input className={`${inputCls} mr-auto !w-80 max-w-full`} aria-label="Remarks" placeholder="Remarks (needed to clarify, return or reject)" value={remarks} onChange={(e) => setRemarks(e.target.value)} />
            {actions.map(([, a, label, variant]) => <Button key={a} variant={variant} onClick={() => run(a)}>{label}</Button>)}
          </div>
        )}
      </section>
      {log && <Modal title="History" onClose={() => setLog(false)}><History events={b.history} /></Modal>}
    </div>
  );
}

export function Reconciliation() {
  const { db, siteIds, vendorName, order } = useApp();
  const go = useNavigate();
  const [tab, setTab] = useState('Discrepancies');
  const rows = db.bills.filter((b) => siteIds.includes(b.siteId) && (tab === 'All' || (tab === 'Discrepancies') === (match(b) === 'Discrepancy'))).reverse();
  return (
    <>
      <PageHeader title="Bill Reconciliation" />
      <Tabs tabs={['Discrepancies', 'Matched', 'All']} value={tab} onChange={setTab} />
      <Card flush>
        <Table rows={rows} onRow={(b) => go(`/bills/${b.id}`)} empty="No bills in this view." columns={[
          { head: 'Bill', cell: (b) => <b>{b.no}</b>, text: (b) => b.no },
          { head: 'Vendor', cell: (b) => vendorName(b.vendorId) },
          { head: 'PO', cell: (b) => order(b.poId)!.no },
          { head: 'Basic as per PO', right: true, cell: (b) => money(C.reconcile(b).basic.po) },
          { head: 'Basic invoiced', right: true, cell: (b) => money(C.reconcile(b).basic.invoice) },
          { head: 'Difference before GST', right: true, cell: (b) => money(C.reconcile(b).basicDiff) },
          { head: 'Total difference', right: true, cell: (b) => { const d = C.reconcile(b); return <b className={d.issues.length ? 'text-red-600' : 'text-emerald-700'}>{money(d.totalDiff)}</b>; } },
          { head: 'Status', cell: (b) => <Badge>{b.status}</Badge>, text: (b) => b.status },
        ]} />
      </Card>
    </>
  );
}
