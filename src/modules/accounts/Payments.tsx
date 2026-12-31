import { DeleteButton } from '../../components/common/DeleteButton';
import { listOf, withValue } from '../../services/lists';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Download, FileSpreadsheet, Plus } from 'lucide-react';
import { useApp } from '../../app/session';
import { can } from '../../app/permissions';
import * as C from '../../services/calculations';
import { createPayment, type PaymentInput } from '../../services/actions/accounts';
import { download, receiptPdf, reportPdf } from '../../services/pdf';
import { exportExcel } from '../../services/excel';
import type { Payment } from '../../types';
import { today } from '../../services/clock';
import { date, money } from '../../services/format';
import { Badge, Button, Empty, Field, Input, Modal, NumberInput, PageHeader, Select, useAction, useFeedback } from '../../components/common/ui';

export function Payments() {
  const { db, user, vendorName, contractorName, siteName } = useApp();
  const { toast } = useFeedback();
  const [params, setParams] = useSearchParams();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ status: '', q: '', site: '', from: '', to: '' });
  const billId = params.get('bill') ?? '';
  const creator = can(db, user, 'payment.create');
  const party = (p: { partyType: string; partyId: string }) => (p.partyType === 'vendor' ? vendorName(p.partyId) : contractorName(p.partyId));
  const against = (p: Payment) => (p.advance ? 'Advance' : db.bills.find((b) => b.id === p.billId)?.no ?? 'On account');
  const due = db.bills.filter((b) => C.billDue(db, b) > 0);
  const total = (list: Payment[]) => C.sum(list, (p) => p.amount);
  const posted = db.payments.filter((p) => p.status === 'Posted');
  const waiting = db.payments.filter((p) => p.status === 'Pending Approval');

  const matching = db.payments.filter((p) => (!f.site || p.siteId === f.site) && (!f.from || p.date >= f.from) && (!f.to || p.date <= f.to)
    && `${p.no} ${party(p)} ${p.mode} ${p.ref} ${against(p)}`.toLowerCase().includes(f.q.toLowerCase()));
  const rows = matching.filter((p) => !f.status || p.status === f.status).sort((a, b) => b.date.localeCompare(a.date) || b.no.localeCompare(a.no));
  const months = [...new Set(rows.map((p) => p.date.slice(0, 7)))];
  const statuses = ['', ...new Set(db.payments.map((p) => p.status))];

  const head = ['Receipt', 'Date', 'Paid to', 'Site', 'Against', 'Mode', 'Reference', 'Amount', 'Status'];
  const data = () => rows.map((p) => [p.no, date(p.date), party(p), siteName(p.siteId), against(p), p.mode, p.ref, p.amount, p.status]);
  const excel = () => exportExcel('Payments', head, data()).catch(() => toast('Excel export failed.', true));
  const pdf = () => download(reportPdf('Payments', `${rows.length} record(s)`, head, data()), 'Payments');
  const control = 'h-9 rounded-lg border border-stone-300 bg-white px-3 text-[13px] outline-none focus:border-brand';

  return (
    <>
      <PageHeader title="Payments" hint="Only fully approved bills can be paid. Advances need Owner authorisation.">
        <Button variant="outline" disabled={!rows.length} onClick={excel}><FileSpreadsheet size={15} />Excel</Button>
        <Button variant="outline" disabled={!rows.length} onClick={pdf}><Download size={15} />PDF</Button>
        {creator && <Button onClick={() => setOpen(true)}><Plus size={16} />Record Payment</Button>}
      </PageHeader>

      <div className="mb-4 grid divide-y divide-white/15 rounded-2xl bg-gradient-to-br from-brand to-brand-dark text-white shadow-sm sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {([['Total paid', total(posted), `${posted.length} payment(s)`], ['Due now', C.sum(due, (b) => C.billDue(db, b)), `${due.length} approved bill(s)`], ['Awaiting approval', total(waiting), `${waiting.length} advance(s)`]] as const).map(([label, amount, note]) => (
          <div key={label} className="px-6 py-4">
            <p className="text-xs font-medium tracking-wide text-white/70 uppercase">{label}</p>
            <p className="mt-1 text-2xl font-bold tabular-nums">{money(amount)}</p>
            <p className="text-xs text-white/60">{note}</p>
          </div>
        ))}
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_330px]">
        <section className="min-w-0 rounded-2xl border border-stone-200 bg-white xl:order-1">
          <div className="space-y-2 border-b border-stone-100 p-3">
            <div className="flex flex-wrap gap-1.5">
              {statuses.map((s) => (
                <button key={s} type="button" aria-pressed={f.status === s} onClick={() => setF({ ...f, status: s })}
                  className={`rounded-full border px-3 py-1 text-xs font-semibold ${f.status === s ? 'border-brand bg-brand text-white' : 'border-stone-200 text-stone-600 hover:bg-stone-50'}`}>
                  {s || 'All'} <span className="opacity-60">{s ? matching.filter((p) => p.status === s).length : matching.length}</span>
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <input aria-label="Search payments" placeholder="Search name, receipt, reference…" className={`${control} min-w-48 flex-1`} value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
              <select aria-label="Site" className={control} value={f.site} onChange={(e) => setF({ ...f, site: e.target.value })}>
                <option value="">All sites</option>
                {db.sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
              <input type="date" aria-label="From date" title="From date" className={control} value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} />
              <input type="date" aria-label="To date" title="To date" className={control} value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} />
            </div>
          </div>
          {months.map((m) => {
            const list = rows.filter((p) => p.date.startsWith(m));
            return (
              <div key={m}>
                <h3 className="flex justify-between bg-stone-50 px-4 py-2 text-[11px] font-bold tracking-widest text-gold uppercase">
                  <span>{new Date(`${m}-01T00:00:00`).toLocaleString('en-GB', { month: 'long', year: 'numeric' })}</span>
                  <span className="tracking-normal" title="Posted payments">{money(total(list.filter((p) => p.status === 'Posted')))}</span>
                </h3>
                <ul>
                  {list.map((p) => (
                    <li key={p.id} className="flex flex-wrap items-center gap-3 border-b border-stone-100 px-4 py-3 hover:bg-stone-50/60">
                      <i className="grid h-10 w-10 flex-none place-items-center rounded-full bg-brand/10 text-xs font-bold text-brand not-italic">{party(p).split(' ').map((w) => w[0]).join('').slice(0, 2)}</i>
                      <div className="min-w-0 flex-1 basis-52">
                        <p className="truncate text-sm font-semibold text-ink">{party(p)}</p>
                        <p className="text-xs text-stone-500">{date(p.date)} · {p.mode} {p.ref} · {against(p)}</p>
                        <p className="truncate text-xs text-stone-400">{p.no} · {siteName(p.siteId)}</p>
                      </div>
                      <div className="ml-auto text-right">
                        <p className="text-base font-bold text-ink tabular-nums">{money(p.amount)}</p>
                        <Badge>{p.status}</Badge>
                      </div>
                      <div className="flex w-[76px] justify-end gap-1.5">
                        {p.status === 'Posted' && <Button small variant="outline" title="Receipt PDF" aria-label={`Receipt PDF ${p.no}`} onClick={() => download(receiptPdf(db, p), p.no)}><Download size={13} /></Button>}
                        <DeleteButton kind="payments" id={p.id} name={p.no} />
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
          {!rows.length && <Empty text="No payments match this selection." />}
        </section>

        <aside className="order-first rounded-2xl border border-stone-200 bg-white p-3 xl:sticky xl:top-20 xl:order-2">
          <h2 className="mb-2 px-1 text-sm font-semibold text-ink">To be paid <span className="text-stone-400">({due.length})</span></h2>
          <div className="space-y-2">
            {due.map((b) => {
              const paid = C.paidOnBill(db, b.id), payable = C.payable(b);
              return (
                <div key={b.id} className="rounded-xl border border-stone-200 p-3">
                  <p className="truncate text-sm font-semibold text-ink">{vendorName(b.vendorId)}</p>
                  <p className="text-xs text-stone-400">{b.no} · {b.invoiceNo}</p>
                  <div className="mt-2 h-1.5 rounded-full bg-stone-100"><div className="h-full rounded-full bg-emerald-600" style={{ width: `${Math.min(100, (paid / payable) * 100)}%` }} /></div>
                  <p className="mt-1 text-xs text-stone-500">{money(paid)} paid of {money(payable)}</p>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <b className="text-lg text-brand tabular-nums">{money(C.billDue(db, b))}</b>
                    {creator && <Button small variant="success" onClick={() => setParams({ bill: b.id })}>Pay</Button>}
                  </div>
                </div>
              );
            })}
            {!due.length && <p className="py-6 text-center text-sm text-stone-400">Nothing is due for payment.</p>}
          </div>
        </aside>
      </div>
      {creator && (open || billId) && <PaymentForm billId={billId} onClose={() => { setOpen(false); setParams({}); }} />}
    </>
  );
}

function PaymentForm({ billId, onClose }: { billId: string; onClose: () => void }) {
  const { db, user } = useApp();
  const act = useAction();
  const bill = db.bills.find((b) => b.id === billId && C.billDue(db, b) > 0);
  const [f, setF] = useState<PaymentInput>({ partyType: 'vendor', partyId: bill?.vendorId ?? '', siteId: bill?.siteId ?? '', billId: bill?.id, date: today(), amount: bill ? C.billDue(db, bill) : 0, mode: 'Bank Transfer', ref: '', remarks: '', advance: false });
  const vendor = f.partyType === 'vendor';
  const bills = db.bills.filter((b) => b.vendorId === f.partyId && C.billDue(db, b) > 0);
  const balance = f.partyId ? C.partyBalance(db, f.partyType, f.partyId) : 0;
  return (
    <Modal title="Record payment" wide onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (act((d) => createPayment(d, user, f), f.advance && user.role !== 'owner' ? 'Advance sent to Owner for authorisation.' : 'Payment recorded in the ledger.')) onClose(); }}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Pay to"><Select value={f.partyType} options={[{ value: 'vendor', label: 'Vendor' }, { value: 'contractor', label: 'Contractor' }]} onChange={(t) => setF({ ...f, partyType: t as 'vendor', partyId: '', billId: undefined, amount: 0 })} /></Field>
          <Field label={vendor ? 'Vendor' : 'Contractor'} required hint={f.partyId ? `Outstanding: ${money(Math.max(0, balance))}` : undefined}><Select value={f.partyId} placeholder="Select" options={(vendor ? db.vendors : db.contractors).map((p) => ({ value: p.id, label: p.name }))} onChange={(partyId) => setF({ ...f, partyId, billId: undefined, amount: vendor ? 0 : Math.max(0, C.partyBalance(db, 'contractor', partyId)) })} /></Field>
          <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" className="accent-[#602127]" checked={f.advance} onChange={(e) => setF({ ...f, advance: e.target.checked, billId: undefined })} />This is an advance payment (needs Owner authorisation)</label>
          {vendor && !f.advance && <Field label="Bill reference" required hint={f.partyId && !bills.length ? 'No approved unpaid bill for this vendor.' : undefined}><Select value={f.billId ?? ''} placeholder="Select approved bill" options={bills.map((b) => ({ value: b.id, label: `${b.no} · ${b.invoiceNo} · due ${money(C.billDue(db, b))}` }))} onChange={(id) => setF({ ...f, billId: id, amount: id ? C.billDue(db, db.bills.find((b) => b.id === id)!) : 0 })} /></Field>}
          {f.advance && <Field label="Site" required><Select value={f.siteId} placeholder="Select site" options={db.sites.map((s) => ({ value: s.id, label: s.name }))} onChange={(siteId) => setF({ ...f, siteId })} /></Field>}
          <Field label="Payment date" required><Input type="date" max={today()} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
          <Field label="Amount (₹)" required hint="Part payment is allowed."><NumberInput value={f.amount} onChange={(amount) => setF({ ...f, amount })} /></Field>
          <Field label="Payment mode" required><Select value={f.mode} options={withValue(listOf(db, 'payModes'), f.mode)} onChange={(mode) => setF({ ...f, mode })} /></Field>
          <Field label="Transaction reference" required={f.mode !== 'Cash'}><Input value={f.ref} onChange={(e) => setF({ ...f, ref: e.target.value })} placeholder="UTR / cheque number" /></Field>
          <Field label="Remarks" required={f.advance} className="sm:col-span-2"><Input value={f.remarks} onChange={(e) => setF({ ...f, remarks: e.target.value })} /></Field>
        </div>
        <div className="mt-4 flex justify-end"><Button type="submit">Save payment</Button></div>
      </form>
    </Modal>
  );
}
