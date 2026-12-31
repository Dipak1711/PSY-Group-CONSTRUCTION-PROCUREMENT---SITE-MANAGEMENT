import { DeleteButton } from '../../components/common/DeleteButton';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../../app/session';
import { can } from '../../app/permissions';
import * as P from '../../services/actions/purchase';
import * as C from '../../services/calculations';
import { addDays, today } from '../../services/clock';
import { date, money, num } from '../../services/format';
import { Badge, Button, Card, Combo, Details, Empty, Field, Input, Modal, NextStep, NumberInput, PageHeader, Select, Table, Tabs, inputCls, useAction, useFeedback } from '../../components/common/ui';
import { History } from '../../components/common/History';
import { RequestProgress } from './RequestProgress';

export function Requests() {
  const { db, user, siteIds, siteName, materialName, userName } = useApp();
  const go = useNavigate();
  const [tab, setTab] = useState('All');
  const groups: Record<string, string[]> = { All: [], 'Pending Review': ['Pending Review'], 'In Progress': ['Sourcing', 'Partner Approval', 'Returned to Purchase', 'Approved'], 'Needs Attention': ['Returned', 'Draft'], Completed: ['PO Issued', 'Rejected'] };
  const rows = db.requests.filter((r) => siteIds.includes(r.siteId) && (r.status !== 'Draft' || r.requestedBy === user.id || user.role === 'owner') && (tab === 'All' || groups[tab].includes(r.status))).reverse();
  return (
    <>
      <PageHeader title="Material Requests" hint="Site requirements and their progress. Click a row to open it.">
        {can(db, user, 'request.create') && <Button onClick={() => go('/requests/new')}><Plus size={16} />New Request</Button>}
      </PageHeader>
      <Tabs tabs={Object.keys(groups)} value={tab} onChange={setTab} />
      <Card flush>
        <Table rows={rows} onRow={(r) => go(`/requests/${r.id}`)} columns={[
          { head: 'Request', cell: (r) => <b>{r.no}</b>, text: (r) => r.no },
          { head: 'Site', cell: (r) => siteName(r.siteId) },
          { head: 'Materials', cell: (r) => r.items.map((i) => materialName(i.materialId)).join(', ') },
          { head: 'Required by', cell: (r) => date(r.requiredDate) },
          { head: 'Requested by', cell: (r) => userName(r.requestedBy) },
          { head: 'Priority', cell: (r) => <Badge>{r.priority}</Badge>, text: (r) => r.priority },
          { head: 'Status', cell: (r) => <Badge>{r.status}</Badge>, text: (r) => r.status },
          ...(user.role === 'owner' ? [{ head: 'Actions', cell: (r: (typeof rows)[number]) => (
            <span className="flex gap-1.5" onClick={(e) => e.stopPropagation()}>
              {r.status !== 'PO Issued' && <Button small variant="outline" title={`Edit ${r.no}`} aria-label={`Edit ${r.no}`} onClick={() => go(`/requests/${r.id}/edit`)}><Pencil size={13} /></Button>}
              <DeleteButton kind="requests" id={r.id} name={r.no} />
            </span>
          ) }] : []),
        ]} />
      </Card>
    </>
  );
}

export function RequestForm() {
  const { db, user, siteIds, unit, siteName } = useApp();
  const { id } = useParams();
  const go = useNavigate();
  const act = useAction();
  const existing = db.requests.find((r) => r.id === id);
  const [f, setF] = useState(() => ({
    siteId: existing?.siteId ?? (siteIds.length === 1 ? siteIds[0] : ''),
    requiredDate: existing?.requiredDate ?? addDays(7),
    priority: existing?.priority ?? ('Normal' as 'Normal' | 'Urgent'),
    remarks: existing?.remarks ?? '',
    items: existing?.items.map((i) => ({ materialId: i.materialId, qty: i.qty })) ?? [{ materialId: '', qty: 0 }],
  }));
  const override = !!existing && !['Draft', 'Returned'].includes(existing.status) && user.role === 'owner' && existing.status !== 'PO Issued';
  if (existing && !['Draft', 'Returned'].includes(existing.status) && !override) return <Empty text="This request is already submitted and cannot be edited." />;
  const setItem = (n: number, patch: Partial<(typeof f.items)[number]>) => setF({ ...f, items: f.items.map((x, i) => (i === n ? { ...x, ...patch } : x)) });
  const options = db.materials.filter((m) => m.status === 'Active').map((m) => ({ value: m.id, label: m.name, hint: `${m.category} · ${m.unit}` }));
  const save = (submit: boolean) => {
    const res = act((d) => P.saveRequest(d, user, { ...f, id: existing?.id }, submit), submit ? 'Request submitted to the Purchase Manager.' : override ? 'Request updated.' : 'Draft saved.');
    if (res) go(`/requests/${res.value}`);
  };
  return (
    <>
      <PageHeader title={existing ? `Edit ${existing.no}` : 'New Material Request'} hint="Request number and date are filled automatically." back="/requests" />
      <Card className="mb-4">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Site" required><Select value={f.siteId} placeholder="Select site" onChange={(siteId) => setF({ ...f, siteId })} options={db.sites.filter((s) => siteIds.includes(s.id) && s.status === 'Active').map((s) => ({ value: s.id, label: siteName(s.id) }))} /></Field>
          <Field label="Request date"><Input value={date(existing?.date ?? today())} disabled /></Field>
          <Field label="Required delivery date" required><Input type="date" min={override ? undefined : today()} value={f.requiredDate} onChange={(e) => setF({ ...f, requiredDate: e.target.value })} /></Field>
          <Field label="Priority"><Select value={f.priority} options={['Normal', 'Urgent']} onChange={(v) => setF({ ...f, priority: v as 'Normal' })} /></Field>
        </div>
      </Card>
      <Card title="Materials required" className="mb-4">
        <div className="space-y-3">
          {f.items.map((item, n) => (
            <div key={n} className="grid grid-cols-[1fr_1fr_auto] items-end gap-3 sm:grid-cols-[3fr_1fr_1fr_auto]">
              <Field label="Material" required className="col-span-3 sm:col-span-1"><Combo options={options} value={item.materialId} onChange={(materialId) => setItem(n, { materialId })} placeholder="Type to search material" /></Field>
              <Field label="Quantity" required><NumberInput value={item.qty} onChange={(qty) => setItem(n, { qty })} /></Field>
              <Field label="Unit"><input className={inputCls} disabled value={unit(item.materialId)} placeholder="Auto" /></Field>
              <Button variant="ghost" aria-label="Remove material" disabled={f.items.length === 1} onClick={() => setF({ ...f, items: f.items.filter((_, i) => i !== n) })}><Trash2 size={16} /></Button>
            </div>
          ))}
        </div>
        <Button variant="outline" className="mt-3" onClick={() => setF({ ...f, items: [...f.items, { materialId: '', qty: 0 }] })}><Plus size={15} />Add Material</Button>
        <Field label="Remarks (optional)" className="mt-4"><textarea className={inputCls} rows={2} value={f.remarks} onChange={(e) => setF({ ...f, remarks: e.target.value })} /></Field>
      </Card>
      {override && <NextStep>Admin edit: saving clears any approval and sends this request back to the quotation stage.</NextStep>}
      <div className="flex justify-end gap-2">{override ? <Button onClick={() => save(false)}>Save changes</Button> : <><Button variant="outline" onClick={() => save(false)}>Save Draft</Button><Button onClick={() => save(true)}>Submit Request</Button></>}</div>
    </>
  );
}

export function RequestDetail() {
  const { db, user, siteIds, siteName, materialName, unit, userName } = useApp();
  const { id } = useParams();
  const go = useNavigate();
  const act = useAction();
  const { confirm } = useFeedback();
  const [decide, setDecide] = useState<'reject' | 'return'>();
  const [reason, setReason] = useState('');
  const [sourcing, setSourcing] = useState(false);
  const r = db.requests.find((x) => x.id === id);
  if (!r || !siteIds.includes(r.siteId)) return <Empty text="Request not found, or it belongs to a site that is not assigned to you." />;
  const orders = db.orders.filter((o) => o.requestId === r.id);
  const reviewer = can(db, user, 'request.review') && r.status === 'Pending Review';
  const editable = can(db, user, 'request.create') && ['Draft', 'Returned'].includes(r.status);
  const sourced = !['Draft', 'Pending Review', 'Returned'].includes(r.status) && db.quotations.some((q) => q.requestId === r.id);
  return (
    <>
      <PageHeader title={r.no} hint={`Requested by ${userName(r.requestedBy)} on ${date(r.date)}`} back="/requests">
        {editable && <Button variant="outline" onClick={() => go(`/requests/${r.id}/edit`)}>Edit / Resubmit</Button>}
        {user.role === 'owner' && !editable && r.status !== 'PO Issued' && <Button variant="outline" onClick={() => go(`/requests/${r.id}/edit`)}>Edit</Button>}
        <DeleteButton kind="requests" id={r.id} name={r.no} label="Delete" onDone={() => go('/requests')} />
        {editable && user.role !== 'owner' && r.status === 'Draft' && <Button variant="danger" onClick={async () => { if (await confirm('Delete this draft?', 'This cannot be undone.', 'Delete') && act((d) => P.deleteDraft(d, user, r.id), 'Draft deleted.')) go('/requests'); }}>Delete draft</Button>}
        {reviewer && <><Button variant="danger" onClick={() => setDecide('reject')}>Reject</Button><Button variant="outline" onClick={() => setDecide('return')}>Return for Clarification</Button><Button variant="success" onClick={() => setSourcing(true)}>Approve for Quotation</Button></>}
        {sourced && (user.role === 'owner' || user.role === 'purchase' || user.role === 'partner') && <Button onClick={() => go(`/comparison/${r.id}`)}>Open Rate Comparison</Button>}
      </PageHeader>
      {reviewer && <NextStep>Check the materials below, then <b>Approve for Quotation</b> and choose vendors.</NextStep>}
      {r.status === 'Returned' && <NextStep tone="red">Returned for clarification: <b>{r.history[r.history.length - 1].remarks}</b>. Edit and resubmit.</NextStep>}
      <RequestProgress request={r} />
      <Card className="mb-4">
        <Details items={[['Site', siteName(r.siteId)], ['Required by', date(r.requiredDate)], ['Priority', <Badge>{r.priority}</Badge>], ['Remarks', r.remarks]]} />
      </Card>
      <Card title="Materials" flush className="mb-4">
        <Table search={false} rows={r.items} columns={[
          { head: 'Material', cell: (i) => <b>{materialName(i.materialId)}</b> },
          { head: 'Quantity', right: true, cell: (i) => num(i.qty) },
          { head: 'Unit', cell: (i) => unit(i.materialId) },
          { head: 'Purchase method', cell: (i) => (i.method === 'fixed' ? 'Fixed rate' : i.method === 'quote' ? 'Quotation' : '—') },
          { head: 'Previous rate', right: true, cell: (i) => { const p = C.previousRate(db, i.materialId, r.id); return p ? money(p) : '—'; } },
          { head: `In stock at site`, right: true, cell: (i) => num(C.available(db, r.siteId, i.materialId)) },
        ]} />
      </Card>
      {orders.length > 0 && (
        <Card title="Purchase Orders" className="mb-4">
          {orders.map((o) => <p key={o.id} className="text-sm">{['engineer'].includes(user.role) ? <b>{o.no}</b> : <Link className="font-semibold text-brand" to={`/orders/${o.id}`}>{o.no}</Link>} · <Badge>{C.poProgress(db, o).status}</Badge></p>)}
        </Card>
      )}
      <History events={r.history} />
      {decide && (
        <Modal title={decide === 'reject' ? 'Reject request' : 'Return for clarification'} onClose={() => setDecide(undefined)}>
          <Field label="Reason" required><textarea autoFocus className={inputCls} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
          <div className="mt-4 flex justify-end"><Button onClick={() => { if (act((d) => P.reviewRequest(d, user, r.id, decide, reason), 'Saved and Site Engineer notified.')) { setDecide(undefined); setReason(''); } }}>Confirm</Button></div>
        </Modal>
      )}
      {sourcing && <SourcingModal requestId={r.id} onClose={() => setSourcing(false)} />}
    </>
  );
}

function SourcingModal({ requestId, onClose }: { requestId: string; onClose: () => void }) {
  const { db, user, request, material, vendorName } = useApp();
  const act = useAction();
  const go = useNavigate();
  const r = request(requestId)!;
  const vendorsFor = (materialId: string) => db.vendors.filter((v) => v.status === 'Active' && v.categories.includes(material(materialId)!.category));
  const [validUntil, setValid] = useState(addDays(3));
  const [plan, setPlan] = useState<P.SourcingLine[]>(() => r.items.map((i) => ({ itemId: i.id, method: 'quote', vendorIds: vendorsFor(i.materialId).slice(0, 4).map((v) => v.id) })));
  const set = (n: number, patch: Partial<P.SourcingLine>) => setPlan(plan.map((p, i) => (i === n ? { ...p, ...patch } : p)));
  return (
    <Modal title="Choose vendors" wide onClose={onClose}>
      <p className="mb-3 text-sm text-stone-500">Use <b>Fixed rate</b> for regular materials with a standing price, or <b>Get quotations</b> to compare vendors.</p>
      {r.items.map((item, n) => {
        const p = plan[n], m = material(item.materialId)!;
        const setMethod = (method: 'fixed' | 'quote') => {
          const first = vendorsFor(m.id).find((v) => C.savedRate(db, v.id, m.id)) ?? vendorsFor(m.id)[0];
          set(n, method === 'fixed' ? { method, vendorIds: first ? [first.id] : [], fixedRate: first ? C.savedRate(db, first.id, m.id) : undefined } : { method, vendorIds: vendorsFor(m.id).slice(0, 4).map((v) => v.id), fixedRate: undefined });
        };
        return (
          <div key={item.id} className="mb-3 rounded-xl border border-stone-200 p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <b className="text-sm">{m.name} — {num(item.qty)} {m.unit}</b>
              <Select className="!w-44" aria-label="Purchase method" value={p.method} onChange={(v) => setMethod(v as 'fixed')} options={[{ value: 'quote', label: 'Get quotations' }, { value: 'fixed', label: 'Fixed rate' }]} />
            </div>
            {p.method === 'quote' ? (
              <div className="flex flex-wrap gap-2">
                {vendorsFor(m.id).map((v) => (
                  <label key={v.id} className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-sm ${p.vendorIds.includes(v.id) ? 'border-brand bg-brand/5' : 'border-stone-200'}`}>
                    <input type="checkbox" className="accent-[#602127]" checked={p.vendorIds.includes(v.id)} onChange={(e) => set(n, { vendorIds: e.target.checked ? [...p.vendorIds, v.id] : p.vendorIds.filter((x) => x !== v.id) })} />
                    {v.name}
                  </label>
                ))}
                {!vendorsFor(m.id).length && <span className="text-sm text-red-600">No vendor supplies {m.category}. Add one under Vendors.</span>}
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Vendor"><Select value={p.vendorIds[0] ?? ''} placeholder="Select vendor" options={vendorsFor(m.id).map((v) => ({ value: v.id, label: vendorName(v.id) }))} onChange={(v) => set(n, { vendorIds: v ? [v] : [], fixedRate: C.savedRate(db, v, m.id) })} /></Field>
                <Field label={`Rate per ${m.unit} (₹)`} hint="Saved rate is filled in. A change is recorded in rate history."><NumberInput value={p.fixedRate ?? 0} onChange={(fixedRate) => set(n, { fixedRate })} /></Field>
              </div>
            )}
          </div>
        );
      })}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Field label="Quotation valid / submit by" required><Input type="date" min={today()} value={validUntil} onChange={(e) => setValid(e.target.value)} /></Field>
        <Button variant="success" onClick={() => {
          if (!act((d) => P.startSourcing(d, user, r.id, plan, validUntil), 'Vendors selected.')) return;
          onClose(); go(plan.some((p) => p.method === 'quote') ? `/quotations?request=${r.id}` : `/comparison/${r.id}`);
        }}>Approve for Quotation</Button>
      </div>
    </Modal>
  );
}
