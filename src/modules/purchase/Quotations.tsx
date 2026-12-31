import { DeleteButton } from '../../components/common/DeleteButton';
import { Fragment, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Award, Check, Copy, ExternalLink, MessageCircle, Pencil, PencilLine, Plus, RotateCcw } from 'lucide-react';
import { useApp } from '../../app/session';
import { can } from '../../app/permissions';
import * as C from '../../services/calculations';
import * as P from '../../services/actions/purchase';
import { quoteLink, quoteMessage, waLink } from '../../services/whatsapp';
import { commit } from '../../services/storage';
import { date, money, num } from '../../services/format';
import { Badge, Button, Card, Empty, Field, Modal, NextStep, PageHeader, Select, Table, inputCls, useAction, useFeedback } from '../../components/common/ui';
import { History } from '../../components/common/History';
import { QuoteForm } from './QuoteForm';

export function Quotations() {
  const { db, user, request, vendor, vendorName, materialName } = useApp();
  const [params, setParams] = useSearchParams();
  const act = useAction();
  const { toast } = useFeedback();
  const [entry, setEntry] = useState<string>();
  const [adding, setAdding] = useState(false);
  const admin = user.role === 'owner';
  const ordered = (requestId: string) => db.orders.some((o) => o.requestId === requestId);
  const manage = can(db, user, 'quote.manage');
  const chosen = params.get('request') ?? '';
  const open = (id: string) => ['Sourcing', 'Returned to Purchase'].includes(request(id)!.status);
  const rows = db.quotations.filter((q) => !chosen || q.requestId === chosen).reverse();
  const entering = db.quotations.find((q) => q.id === entry);
  return (
    <>
      <PageHeader title="Quotations" hint="Send each vendor their private link on WhatsApp, or type in rates received by phone.">
        {chosen && <Button variant="outline" onClick={() => setParams({})}>Show all requests</Button>}
        {admin && <Button onClick={() => setAdding(true)}><Plus size={16} />Add Quotation</Button>}
        {chosen && <Link to={`/comparison/${chosen}`}><Button>Compare rates</Button></Link>}
      </PageHeader>
      <Card flush>
        <Table rows={rows} empty="No quotation requests yet. Approve a material request to invite vendors." columns={[
          { head: 'Request', cell: (q) => <Link className="font-semibold text-brand" to={`/comparison/${q.requestId}`}>{request(q.requestId)!.no}</Link>, text: (q) => request(q.requestId)!.no },
          { head: 'Vendor', cell: (q) => <span><b className="block">{vendorName(q.vendorId)}</b><span className="text-xs text-stone-400">{vendor(q.vendorId)!.whatsapp}</span></span>, text: (q) => vendorName(q.vendorId) },
          { head: 'Materials', cell: (q) => q.lines.map((l) => materialName(request(q.requestId)!.items.find((i) => i.id === l.itemId)!.materialId)).join(', ') },
          { head: 'Valid until', cell: (q) => date(q.validUntil) },
          { head: 'Total', right: true, cell: (q) => (q.status === 'Submitted' ? money(C.quoteTotals(request(q.requestId)!, q).total) : '—') },
          { head: 'Status', text: (q) => (q.status === 'Submitted' ? 'Submitted' : 'Awaiting'), cell: (q) => <span><Badge>{q.status === 'Submitted' ? 'Submitted' : 'Awaiting'}</Badge><span className="mt-0.5 block text-[11px] text-stone-400">{q.via ? { link: 'via vendor link', manual: 'entered manually', fixed: 'fixed rate' }[q.via] : q.sharedAt ? 'shared' : 'not yet shared'}</span></span> },
          { head: 'Actions', cell: (q) => (
            <div className="flex items-center justify-end gap-1.5">
              {manage && open(q.requestId) && !q.lines.every((l) => l.fixed) && <>
              <a href={waLink(vendor(q.vendorId)!.whatsapp, quoteMessage(db, q))} target="_blank" rel="noreferrer" onClick={() => commit((d) => P.markShared(d, user, q.id))} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-2.5 py-1.5 text-xs font-medium whitespace-nowrap text-white"><MessageCircle size={14} />WhatsApp</a>
              <Button small variant="outline" title="Copy vendor link" aria-label="Copy vendor link" onClick={() => navigator.clipboard.writeText(quoteLink(q)).then(() => toast('Vendor link copied.'), () => toast(quoteLink(q), true))}><Copy size={14} /></Button>
              <a href={`#/quote/${q.token}`} target="_blank" rel="noreferrer" title="Open vendor page" aria-label="Open vendor page" className="inline-flex items-center rounded-lg border border-stone-300 bg-white px-2.5"><ExternalLink size={14} /></a>
              <Button small variant="outline" title="Enter rates manually" aria-label="Enter rates manually" onClick={() => setEntry(q.id)}><PencilLine size={14} /></Button>
              {q.status === 'Submitted' && !q.allowRevision && <Button small variant="ghost" title="Allow vendor to revise" aria-label="Allow vendor to revise" onClick={() => act((d) => P.allowRevision(d, user, q.id), 'Vendor can now revise using the same link.')}><RotateCcw size={14} /></Button>}
            </>}
              {admin && !ordered(q.requestId) && <>
                {!(open(q.requestId) && !q.lines.every((l) => l.fixed)) && <Button small variant="outline" title="Edit quotation" aria-label="Edit quotation" onClick={() => setEntry(q.id)}><Pencil size={13} /></Button>}
                <DeleteButton kind="quotations" id={q.id} name={`quotation from ${vendorName(q.vendorId)}`} />
              </>}
              {ordered(q.requestId) && <span className="text-xs text-stone-400">PO issued</span>}
            </div>
          ) },
        ]} />
      </Card>
      {entering && (
        <Modal title={`Rates from ${vendorName(entering.vendorId)}`} wide onClose={() => setEntry(undefined)}>
          <QuoteForm key={entering.id} unlockFixed={admin} quote={entering} submitLabel="Save quotation" onSubmit={(input) => { if (act((d) => P.enterQuoteManually(d, user, entering.id, input), 'Quotation saved.')) setEntry(undefined); }} />
        </Modal>
      )}
      {adding && <AddQuotation requestId={chosen} onClose={() => setAdding(false)} onAdded={(id) => { setAdding(false); setEntry(id); }} />}
    </>
  );
}

function AddQuotation({ requestId, onClose, onAdded }: { requestId: string; onClose: () => void; onAdded: (id: string) => void }) {
  const { db, user, siteName } = useApp();
  const act = useAction();
  const open = db.requests.filter((r) => !db.orders.some((o) => o.requestId === r.id)).reverse();
  const [f, setF] = useState({ requestId: open.some((r) => r.id === requestId) ? requestId : '', vendorId: '' });
  return (
    <Modal title="Add quotation" onClose={onClose}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); const res = act((d) => P.addQuotation(d, user, f.requestId, f.vendorId), 'Quotation added. Enter the rates.'); if (res) onAdded(res.value); }}>
        <Field label="Material request" required><Select value={f.requestId} placeholder={open.length ? 'Select request' : 'No open request. Create a material request first.'} options={open.map((r) => ({ value: r.id, label: `${r.no} · ${siteName(r.siteId)} · ${r.status}` }))} onChange={(requestId) => setF({ ...f, requestId })} /></Field>
        <Field label="Vendor" required><Select value={f.vendorId} placeholder="Select vendor" options={db.vendors.filter((v) => v.status === 'Active').map((v) => ({ value: v.id, label: v.name }))} onChange={(vendorId) => setF({ ...f, vendorId })} /></Field>
        <div className="flex justify-end gap-2"><Button variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit">Add and enter rates</Button></div>
      </form>
    </Modal>
  );
}

export function ComparisonList() {
  const { db, siteName, materialName } = useApp();
  const go = useNavigate();
  const rows = db.requests.filter((r) => db.quotations.some((q) => q.requestId === r.id)).reverse();
  return (
    <>
      <PageHeader title="Rate Comparison" hint="Open a request to compare vendor rates side by side." />
      <Card flush>
        <Table rows={rows} onRow={(r) => go(`/comparison/${r.id}`)} empty="No quotations to compare yet." columns={[
          { head: 'Request', cell: (r) => <b>{r.no}</b>, text: (r) => r.no },
          { head: 'Site', cell: (r) => siteName(r.siteId) },
          { head: 'Materials', cell: (r) => r.items.map((i) => materialName(i.materialId)).join(', ') },
          { head: 'Quotes', right: true, cell: (r) => { const q = C.quotesFor(db, r.id); return `${q.filter((x) => x.status === 'Submitted').length} of ${q.length}`; } },
          { head: 'Lowest total', right: true, cell: (r) => { const l = C.compare(db, r).lowest; return l ? money(l.total) : '—'; } },
          { head: 'Status', cell: (r) => <Badge>{r.status}</Badge>, text: (r) => r.status },
        ]} />
      </Card>
    </>
  );
}

export function Comparison() {
  const { db, user, siteName, materialName, unit, vendorName } = useApp();
  const { id } = useParams();
  const go = useNavigate();
  const act = useAction();
  const { confirm } = useFeedback();
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [remarks, setRemarks] = useState('');
  const r = db.requests.find((x) => x.id === id);
  if (!r || !db.quotations.some((q) => q.requestId === r.id)) return <Empty text="No quotations found for this request." />;
  const cmp = C.compare(db, r);
  const collecting = ['Sourcing', 'Returned to Purchase'].includes(r.status);
  const deciding = r.status === 'Partner Approval' && can(db, user, 'selection.approve');
  const decided = ['Approved', 'PO Issued'].includes(r.status);
  const choosing = deciding || (collecting && can(db, user, 'quote.manage'));
  const rateOf = (vendorId: string, itemId: string) => cmp.quotes.find((q) => q.vendorId === vendorId && q.status === 'Submitted')?.lines.find((l) => l.itemId === itemId)?.rate;
  // Saved or clicked choices count only while that vendor still has a rate for the material.
  const valid = (a: Record<string, string>) => Object.fromEntries(Object.entries(a).filter(([item, v]) => rateOf(v, item)));
  const awards = decided ? r.awards : { ...cmp.recommended, ...valid(r.awards), ...(choosing ? valid(picked) : {}) };
  const wholeOrder = (vendorId: string) => setPicked(Object.fromEntries(r.items.map((i) => [i.id, vendorId])));
  const selected = (vendorId: string) => r.items.length > 0 && r.items.every((i) => awards[i.id] === vendorId);
  const value = C.awardTotals(db, r, awards);
  // Columns run from lowest to highest total; partial quotes follow, vendors still awaited come last.
  const rank = (v: (typeof cmp.vendors)[number]) => (v.complete ? 0 : v.quote.status === 'Submitted' && v.count ? 1 : 2);
  const vendors = [...cmp.vendors].sort((a, b) => rank(a) - rank(b) || a.total - b.total);
  const complete = vendors.filter((v) => v.complete);
  /** The rate this vendor gave for the material before this request. */
  const earlierRate = (vendorId: string, materialId: string) => [...db.rates].reverse().find((x) => x.vendorId === vendorId && x.materialId === materialId && !x.source.endsWith(r.no))?.rate;
  const highest = Math.max(0, ...complete.map((v) => v.total));
  const orders = db.orders.filter((o) => o.requestId === r.id);
  const itemLabel = (itemId: string) => materialName(r.items.find((i) => i.id === itemId)!.materialId);

  const decide = async (decision: 'approve' | 'reject' | 'return') => {
    if (decision === 'approve' && !(await confirm('Approve this purchase?', `Estimated value ${money(value.total)} across ${value.perVendor.length} vendor(s).`, 'Approve'))) return;
    act((d) => P.decideSelection(d, user, r.id, decision, awards, remarks), decision === 'approve' ? 'Purchase approved.' : 'Decision recorded.');
  };
  /** A vendor's cells behave as one button: clicking any of them selects that vendor for the whole order. */
  const column = (v: (typeof cmp.vendors)[number], className: string, highlight = '') => {
    const id = v.quote.vendorId, pick = choosing && v.complete;
    return {
      className: `${className} ${highlight} ${pick ? 'cursor-pointer' : ''}`,
      ...(pick && { onClick: () => wholeOrder(id) }),
    };
  };
  const pinned = 'sticky left-0 z-10 w-48 min-w-40 px-4 shadow-[1px_0_0_#e7e5e4]';
  const sumRow = (label: string, f: (v: (typeof cmp.vendors)[number]) => string, strong = false) => (
    <tr className={`border-t border-stone-100 ${strong ? 'bg-stone-50 text-base font-bold' : ''}`}>
      <td className={`${pinned} py-2 text-stone-500 ${strong ? 'bg-stone-50' : 'bg-white'}`}>{label}</td>
      {vendors.map((v) => <td key={v.quote.id} {...column(v, 'px-4 py-2 text-right tabular-nums', strong && v.quote.id === cmp.lowest?.quote.id ? 'bg-emerald-100 text-emerald-800' : '')}>{v.quote.status === 'Submitted' && v.count ? f(v) : '—'}</td>)}
    </tr>
  );

  return (
    <>
      <PageHeader title={`Rate Comparison · ${r.no}`} hint={`${siteName(r.siteId)} · required by ${date(r.requiredDate)}`} back="/comparison">
        {collecting && can(db, user, 'quote.manage') && <><Button variant="outline" onClick={() => go(`/quotations?request=${r.id}`)}>Manage quotations</Button><Button onClick={() => act((d) => P.sendToPartner(d, user, r.id, remarks, awards), 'Sent to Partner for approval.')}>Send to Partner for Approval</Button></>}
        {r.status === 'Approved' && can(db, user, 'po.create') && <Button variant="success" onClick={() => { const res = act((d) => P.generatePOs(d, user, r.id), 'Purchase Order generated.'); if (res) go(res.value.length === 1 ? `/orders/${res.value[0]}` : '/orders'); }}>Generate Purchase Order</Button>}
        <span className="self-center"><Badge>{r.status}</Badge></span>
      </PageHeader>
      {collecting && <NextStep tone={r.status === 'Returned to Purchase' ? 'red' : 'gold'}>{r.status === 'Returned to Purchase' ? <>Partner returned this: <b>{r.history[r.history.length - 1].remarks}</b></> : <>Once rates are in, <b>click a vendor's column</b> to select it and send it to the <b>Partner</b>. No order is placed automatically.</>}</NextStep>}
      {r.status === 'Partner Approval' && <NextStep>{deciding ? <>Check the selected vendor, change it in the table if needed, then <b>Approve</b>.</> : 'Waiting for Partner approval.'}</NextStep>}
      {r.status === 'Approved' && <NextStep tone="green">Approved. {can(db, user, 'po.create') ? <>Click <b>Generate Purchase Order</b>.</> : 'The Purchase Manager will generate the PO.'}</NextStep>}
      {orders.length > 0 && <NextStep tone="green">Purchase Order(s): {orders.map((o) => <Link key={o.id} to={`/orders/${o.id}`} className="mr-3 font-bold underline">{o.no}</Link>)}</NextStep>}

      <div className="mb-4 grid gap-3 md:grid-cols-3">
        <Card>
          <p className="flex items-center gap-1.5 text-xs font-semibold text-gold"><Award size={15} />LOWEST COMPLETE ORDER</p>
          {cmp.lowest ? <><p className="mt-1 font-bold text-ink">{vendorName(cmp.lowest.quote.vendorId)}</p><p className="text-2xl font-bold text-emerald-700">{money(cmp.lowest.total)}</p><p className="text-xs text-stone-500">{complete.length > 1 ? `Saves up to ${money(highest - cmp.lowest.total)} against the other vendors` : 'Only one complete quotation'}</p></> : <p className="mt-1 text-sm text-stone-500">No single vendor has quoted every material yet.</p>}
        </Card>
        <Card>
          <p className="text-xs font-semibold text-gold">ITEM-WISE BEST RATES</p>
          {Object.entries(cmp.best).map(([item, b]) => <p key={item} className="mt-1 flex justify-between gap-2 text-sm"><span>{itemLabel(item)} · {vendorName(b.vendorId)}</span><b>{money(b.rate)}</b></p>)}
          {Object.keys(cmp.best).length > 0 && <p className="mt-2 border-t border-stone-100 pt-1.5 text-xs text-stone-500">Buying each item at its best rate: <b>{money(cmp.split.total)}</b> (includes each vendor's transport)</p>}
        </Card>
        <Card>
          <p className="text-xs font-semibold text-gold">{decided ? 'APPROVED SELECTION' : r.status === 'Partner Approval' && !deciding ? 'SENT FOR APPROVAL' : choosing ? 'SELECTED VENDOR' : 'RECOMMENDED'}</p>
          {value.perVendor.map((v) => <p key={v.vendorId} className="mt-1 flex justify-between gap-2 text-sm"><span>{vendorName(v.vendorId)} ({v.count} item)</span><b>{money(v.total)}</b></p>)}
          <p className="mt-2 border-t border-stone-100 pt-1.5 text-sm">Estimated purchase: <b className="text-lg">{money(value.total)}</b></p>
          {cmp.lowest && cmp.split.count === r.items.length && cmp.split.total < cmp.lowest.total && <p className="text-xs text-amber-700">Splitting the order by best rate would save {money(cmp.lowest.total - cmp.split.total)} more.</p>}
        </Card>
      </div>

      <Card title="Vendor comparison" flush className="mb-4">
        <div className="compare-scroll overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-stone-200 bg-stone-50 text-left text-xs text-stone-500">
                <th className={`${pinned} bg-stone-50 py-2.5`}>Material / Qty</th>
                {vendors.map((v) => <th key={v.quote.id} {...column(v, 'min-w-48 px-4 py-2.5 text-right')}><span className="block text-sm text-ink">{vendorName(v.quote.vendorId)}</span>{v.quote.status === 'Invited' ? <Badge>Awaiting</Badge> : !v.complete ? <Badge>Partial quote</Badge> : v.quote.id === cmp.lowest?.quote.id ? <Badge>Lowest · Submitted</Badge> : <span className="font-normal">delivery {v.quote.deliveryDays || '—'} days</span>}
                  {choosing && v.complete && <span className="mt-1.5 block"><Button small variant={selected(v.quote.vendorId) ? 'success' : 'outline'} aria-pressed={selected(v.quote.vendorId)} onClick={() => wholeOrder(v.quote.vendorId)}>{selected(v.quote.vendorId) ? <><Check size={13} />Selected</> : 'Select'}</Button></span>}
                </th>)}
              </tr>
            </thead>
            <tbody>
              {r.items.map((item) => (
                <Fragment key={item.id}>
                  <tr>
                    <td className={`${pinned} bg-white py-3`}><b>{materialName(item.materialId)}</b><span className="block text-xs text-stone-400">{num(item.qty)} {unit(item.materialId)}</span></td>
                    {vendors.map((v) => {
                      const line = v.quote.lines.find((l) => l.itemId === item.id);
                      const rate = v.quote.status === 'Submitted' ? line?.rate : 0;
                      return (
                        <td key={v.quote.id} {...column(v, 'px-4 py-3 text-right tabular-nums', cmp.best[item.id]?.rate === rate && rate ? 'bg-emerald-50 font-bold text-emerald-800' : '')}>
                          {rate ? <>{choosing && r.items.length > 1 ? <label className="inline-flex cursor-pointer items-center gap-1.5" onClick={(e) => e.stopPropagation()}><input type="radio" className="accent-[#602127]" name={`vendor-${item.id}`} aria-label={`Buy ${materialName(item.materialId)} from ${vendorName(v.quote.vendorId)}`} checked={awards[item.id] === v.quote.vendorId} onChange={() => setPicked({ ...awards, [item.id]: v.quote.vendorId })} />{money(rate)}</label> : money(rate)}<span className="block text-[11px] font-normal text-stone-400">GST {line!.gst}%{line!.fixed && ' · fixed'}</span></> : <span className="text-xs text-stone-400">{!line ? 'Not asked' : v.quote.status === 'Invited' ? 'Awaiting' : 'Not quoted'}</span>}
                        </td>
                      );
                    })}
                  </tr>
                  <tr className="border-b border-stone-100 text-xs text-stone-500">
                    <td className={`${pinned} bg-white pb-2`}>Previous rate</td>
                    {vendors.map((v) => {
                      const before = earlierRate(v.quote.vendorId, item.materialId);
                      const now = v.quote.status === 'Submitted' ? v.quote.lines.find((l) => l.itemId === item.id)?.rate : 0;
                      return (
                        <td key={v.quote.id} {...column(v, 'px-4 pb-2 text-right tabular-nums')}>
                          {before ? money(before) : '—'}
                          {!!before && !!now && now !== before && <span className={`ml-1.5 font-semibold ${now > before ? 'text-red-600' : 'text-emerald-700'}`}>{now > before ? '▲' : '▼'} {money(Math.abs(now - before))}</span>}
                        </td>
                      );
                    })}
                  </tr>
                </Fragment>
              ))}
              {sumRow('Subtotal', (v) => money(v.subtotal))}
              {sumRow('Discount', (v) => (v.discount ? '− ' + money(v.discount) : '—'))}
              {sumRow('GST', (v) => money(v.gst))}
              {sumRow('Transport', (v) => money(v.transport))}
              {sumRow('Final total', (v) => money(v.total) + (v.complete ? '' : ' (partial)'), true)}
              {sumRow('Difference from lowest', (v) => (!v.complete || !cmp.lowest ? '—' : v.total === cmp.lowest.total ? 'Lowest' : '+ ' + money(v.total - cmp.lowest.total)))}
            </tbody>
          </table>
        </div>
      </Card>

      {(deciding || (collecting && can(db, user, 'quote.manage'))) && (
        <Card title={deciding ? 'Partner decision' : 'Note for Partner (optional)'} className="mb-4">
          {deciding && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>Buying from: {r.items.map((item) => `${materialName(item.materialId)} → ${awards[item.id] ? vendorName(awards[item.id]) : 'not selected'}`).join(' · ')}</span>
              {r.items.length > 1 && <Button small variant="outline" onClick={() => setPicked(cmp.splitAwards)}>Best rate per item</Button>}
            </div>
          )}
          <textarea className={inputCls} rows={2} aria-label="Remarks" placeholder="Approval remarks (required to reject or return)" value={remarks} onChange={(e) => setRemarks(e.target.value)} />
          {deciding && <div className="mt-3 flex flex-wrap justify-end gap-2"><Button variant="danger" onClick={() => decide('reject')}>Reject</Button><Button variant="outline" onClick={() => decide('return')}>Return to Purchase Manager</Button><Button variant="success" onClick={() => decide('approve')}>Approve</Button></div>}
        </Card>
      )}
      <History events={r.history} />
    </>
  );
}
