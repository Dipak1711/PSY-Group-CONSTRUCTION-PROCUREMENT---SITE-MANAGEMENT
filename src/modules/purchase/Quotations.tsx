import { DeleteButton } from '../../components/common/DeleteButton';
import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Check, Copy, ExternalLink, MessageCircle, Pencil, PencilLine, Plus, RotateCcw } from 'lucide-react';
import { useApp } from '../../app/session';
import { can } from '../../app/permissions';
import * as C from '../../services/calculations';
import * as P from '../../services/actions/purchase';
import { quoteLink, quoteMessage, waLink } from '../../services/whatsapp';
import { commit } from '../../services/storage';
import { date, money, num } from '../../services/format';
import { Badge, Button, Card, Empty, Field, Modal, NextStep, PageHeader, Select, Table, inputCls, useAction, useFeedback } from '../../components/common/ui';
import { QuoteForm } from './QuoteForm';
import * as G from '../../services/guide';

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
      <PageHeader title="Quotations">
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
          <QuoteForm key={entering.id} unlockFixed={admin} quote={entering} submitLabel="Save quotation" onSubmit={(input) => { if (act((d) => P.enterQuoteManually(d, user, entering.id, input), (d) => (['Sourcing', 'Returned to Purchase'].includes(d.requests.find((x) => x.id === entering.requestId)!.status) ? G.quoteSaved(d, entering.id) : 'Quotation saved.'))) setEntry(undefined); }} />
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
      <PageHeader title="Rate Comparison" />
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
  const sending = collecting && can(db, user, 'quote.manage');
  const deciding = r.status === 'Partner Approval' && can(db, user, 'selection.approve');
  const ordering = r.status === 'Approved' && can(db, user, 'po.create');
  const decided = ['Approved', 'PO Issued'].includes(r.status);
  const choosing = deciding || sending;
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
  /** The rate this vendor gave for the material before this request. */
  const earlierRate = (vendorId: string, materialId: string) => [...db.rates].reverse().find((x) => x.vendorId === vendorId && x.materialId === materialId && !x.source.endsWith(r.no))?.rate;
  const orders = db.orders.filter((o) => o.requestId === r.id);

  const decide = async (decision: 'approve' | 'reject' | 'return') => {
    if (decision === 'approve' && !(await confirm('Approve this purchase?', `Estimated value ${money(value.total)} across ${value.perVendor.length} vendor(s).`, 'Approve'))) return;
    act((d) => P.decideSelection(d, user, r.id, decision, awards, remarks), (d) => G.selectionDecided(d, r.id));
  };
  const submitted = cmp.quotes.filter((q) => q.status === 'Submitted').length;
  const highest = Math.max(0, ...cmp.vendors.filter((v) => v.complete).map((v) => v.total));
  const chosen = value.perVendor.map((v) => cmp.quotes.find((q) => q.vendorId === v.vendorId)!);
  const delivery = Math.max(0, ...chosen.map((q) => q.deliveryDays));

  /** A vendor's cells behave as one button: clicking any of them selects that vendor for the whole order. */
  const column = (v: (typeof cmp.vendors)[number], className: string) => ({
    className: `${className} text-center tabular-nums ${selected(v.quote.vendorId) ? 'bg-emerald-50/70' : ''} ${choosing && v.complete ? 'cursor-pointer' : ''}`,
    ...(choosing && v.complete && { onClick: () => wholeOrder(v.quote.vendorId) }),
  });
  const pinned = 'sticky left-0 z-10 w-52 min-w-44 px-6 text-left shadow-[1px_0_0_#e7e5e4]';
  const row = (label: string, cell: (v: (typeof cmp.vendors)[number]) => React.ReactNode) => (
    <tr className="border-b border-stone-100">
      <td className={`${pinned} bg-white py-1.5 text-stone-500`}>{label}</td>
      {vendors.map((v) => <td key={v.quote.id} {...column(v, 'px-4 py-1.5')}>{v.quote.status === 'Submitted' && v.count ? cell(v) : <span className="text-stone-300">—</span>}</td>)}
    </tr>
  );

  return (
    // Fills the window below the top bar and breadcrumb, so no empty space is left under the table.
    <div className="flex min-h-[calc(100dvh-141px)] flex-col">
      <PageHeader title={`Rate Comparison · ${r.no}`} hint={siteName(r.siteId)} back="/comparison">
        {sending && <Button variant="outline" onClick={() => go(`/quotations?request=${r.id}`)}>Manage quotations</Button>}
        <span className="self-center"><Badge>{r.status}</Badge></span>
      </PageHeader>
      {r.status === 'Returned to Purchase' && <NextStep tone="red">Returned by Partner: <b>{r.history[r.history.length - 1].remarks}</b></NextStep>}

      <div className="mb-3 flex flex-wrap items-center gap-x-8 gap-y-2 rounded-xl bg-gradient-to-br from-brand to-brand-dark px-5 py-3 text-white">
        <div className="mr-auto min-w-0">
          <p className="text-[11px] font-semibold tracking-widest text-white/60 uppercase">{decided ? 'Approved vendor' : 'Selected vendor'}</p>
          <p className="flex flex-wrap items-baseline gap-x-3 text-sm font-semibold"><span className="text-2xl font-bold tabular-nums">{money(value.total)}</span>{value.perVendor.map((v) => vendorName(v.vendorId)).join(' + ') || 'Not selected'}</p>
        </div>
        {([
          ['Saves vs highest', highest > value.total ? money(highest - value.total) : '—'],
          ['Quotes received', `${submitted} of ${cmp.quotes.length}`],
          ['Delivery', delivery ? `${delivery} days` : '—'],
          ['Required by', date(r.requiredDate)],
        ] as const).map(([label, text]) => (
          <div key={label} className="border-l border-white/15 pl-4">
            <p className="text-[11px] font-semibold tracking-widest text-white/60 uppercase">{label}</p>
            <p className="text-base font-bold tabular-nums">{text}</p>
          </div>
        ))}
      </div>

      <section className="flex min-w-0 flex-1 flex-col rounded-xl border border-stone-200 bg-white">
        <div className="compare-scroll flex flex-1 flex-col overflow-x-auto">
          <table className="w-full flex-1 text-sm">
            <thead>
              <tr className="align-top">
                <th className={`${pinned} bg-white py-3 align-middle text-sm font-bold whitespace-nowrap text-ink`}>Vendor comparison</th>
                {vendors.map((v, n) => (
                  <th key={v.quote.id} {...column(v, 'min-w-52 px-4 py-3 font-normal')}>
                    <span className="flex items-center justify-center gap-2">
                      <b className="text-ink">{vendorName(v.quote.vendorId)}</b>
                      {v.complete && <span className={`rounded-full px-2 text-[11px] font-bold ring-1 ${n === 0 ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-stone-100 text-stone-600 ring-stone-200'}`}>L{n + 1}</span>}
                    </span>
                    <span className="mt-1 flex h-8 items-center justify-center gap-2">
                      {v.quote.status === 'Invited' ? <Badge>Awaiting</Badge> : !v.count ? '—' : <span className={`text-xl font-bold ${v.complete && n === 0 ? 'text-emerald-700' : 'text-ink'}`}>{money(v.total)}</span>}
                      {v.quote.status === 'Submitted' && !v.complete && <Badge>Partial quote</Badge>}
                      {v.complete && !!cmp.lowest && v.total > cmp.lowest.total && <span className="text-xs font-semibold text-red-600">+ {money(v.total - cmp.lowest.total)}</span>}
                    </span>
                    <span className="mt-1.5 block h-7">
                      {v.complete && (choosing
                        ? <Button small className="w-28 !py-1" variant={selected(v.quote.vendorId) ? 'success' : 'outline'} aria-pressed={selected(v.quote.vendorId)} onClick={() => wholeOrder(v.quote.vendorId)}>{selected(v.quote.vendorId) ? <><Check size={13} />Selected</> : 'Select'}</Button>
                        : selected(v.quote.vendorId) && <Badge>{decided ? 'Approved' : 'Selected'}</Badge>)}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {r.items.map((item) => (
                <tr key={item.id} className="border-b border-stone-100">
                  <td className={`${pinned} bg-white py-1.5`}><b className="text-ink">{materialName(item.materialId)}</b><span className="block text-xs text-stone-400">{num(item.qty)} {unit(item.materialId)}</span></td>
                  {vendors.map((v) => {
                    const rate = v.quote.status === 'Submitted' ? v.quote.lines.find((l) => l.itemId === item.id)?.rate : 0;
                    const before = earlierRate(v.quote.vendorId, item.materialId);
                    const price = rate ? <span className={`text-base font-bold ${cmp.best[item.id]?.rate === rate ? 'text-emerald-700' : 'text-ink'}`}>{money(rate)}</span> : <span className="text-stone-300">—</span>;
                    return (
                      <td key={v.quote.id} {...column(v, 'px-4 py-1.5')}>
                        {choosing && rate && r.items.length > 1
                          ? <label className="inline-flex cursor-pointer items-center gap-1.5" onClick={(e) => e.stopPropagation()}><input type="radio" className="accent-[#602127]" name={`vendor-${item.id}`} aria-label={`Buy ${materialName(item.materialId)} from ${vendorName(v.quote.vendorId)}`} checked={awards[item.id] === v.quote.vendorId} onChange={() => setPicked({ ...awards, [item.id]: v.quote.vendorId })} />{price}</label>
                          : price}
                        {!before ? <span className="block text-xs text-stone-300">No previous rate</span> : <span className="block text-xs text-stone-400">Previous {money(before)}{!!rate && rate !== before && <span className={`ml-1.5 font-semibold ${rate > before ? 'text-red-600' : 'text-emerald-700'}`}>{rate > before ? '▲' : '▼'} {money(Math.abs(rate - before))}</span>}</span>}
                      </td>
                    );
                  })}
                </tr>
              ))}
              {row('Subtotal', (v) => money(v.subtotal))}
              {vendors.some((v) => v.discount) && row('Discount', (v) => (v.discount ? '− ' + money(v.discount) : '—'))}
              {row('GST', (v) => money(v.gst))}
              {vendors.some((v) => v.transport) && row('Transport', (v) => money(v.transport))}
              {row('Delivery', (v) => (v.quote.deliveryDays ? `${v.quote.deliveryDays} days` : '—'))}
              {row('Payment terms', (v) => db.vendors.find((x) => x.id === v.quote.vendorId)?.terms || '—')}
            </tbody>
          </table>
        </div>

        {(choosing || ordering || orders.length > 0) && (
          <div className="sticky bottom-0 z-20 flex flex-wrap items-center justify-end gap-3 rounded-b-xl border-t border-stone-200 bg-stone-50 px-5 py-2.5">
            {choosing && <input className={`${inputCls} mr-auto !w-96 max-w-full`} aria-label="Remarks" placeholder={deciding ? 'Remarks (needed to reject or return)' : 'Note for Partner'} value={remarks} onChange={(e) => setRemarks(e.target.value)} />}
            {choosing && r.items.length > 1 && <Button variant="outline" onClick={() => setPicked(cmp.splitAwards)}>Best rate per item</Button>}
            {sending && <Button onClick={() => act((d) => P.sendToPartner(d, user, r.id, remarks, awards), (d) => G.sentToPartner(d, r.id))}>Send to Partner</Button>}
            {deciding && <><Button variant="danger" onClick={() => decide('reject')}>Reject</Button><Button variant="outline" onClick={() => decide('return')}>Return</Button><Button variant="success" onClick={() => decide('approve')}>Approve</Button></>}
            {ordering && <Button variant="success" onClick={() => { const res = act((d) => P.generatePOs(d, user, r.id), G.ordersGenerated); if (res) go(res.value.length === 1 ? `/orders/${res.value[0]}` : '/orders'); }}>Generate Purchase Order</Button>}
            {orders.map((o) => <Link key={o.id} to={`/orders/${o.id}`}><Button variant="outline">{o.no}</Button></Link>)}
          </div>
        )}
      </section>
    </div>
  );
}
