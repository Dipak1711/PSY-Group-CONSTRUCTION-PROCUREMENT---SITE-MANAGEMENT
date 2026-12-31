import { DeleteButton } from '../../components/common/DeleteButton';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useApp } from '../../app/session';
import { can } from '../../app/permissions';
import * as C from '../../services/calculations';
import { receiveMaterial } from '../../services/actions/site';
import { storeAttachment } from '../../services/attachments';
import { removeFile } from '../../services/storage';
import { today } from '../../services/clock';
import { date, num } from '../../services/format';
import { Attachment, Badge, Card, Empty, Field, Input, NextStep, NumberInput, PageHeader, Table, Button, inputCls, useAction, useFeedback } from '../../components/common/ui';

export function Receiving() {
  const { db, user, siteIds, siteName, vendorName } = useApp();
  const [params, setParams] = useSearchParams();
  const poId = params.get('po') ?? '';
  const open = C.openOrders(db).filter((o) => siteIds.includes(o.siteId));
  const po = open.find((o) => o.id === poId);
  const receiver = can(db, user, 'grn.create');
  return (
    <>
      <PageHeader title="Material Receiving" back={po ? '/receiving' : undefined} hint={po ? 'Enter what arrived.' : 'Click a purchase order to record its delivery.'} />
      {po ? (receiver ? <ReceiveForm key={po.id} poId={po.id} onDone={() => setParams({})} /> : <NextStep>Only the Storekeeper can record a receipt. <Link className="font-bold underline" to={`/orders/${po.id}`}>View delivery status</Link></NextStep>) : (
        <Card flush>
          <Table name="Deliveries awaited" rows={open} empty="All purchase orders are fully received." onRow={(o) => setParams({ po: o.id })} columns={[
            { head: 'PO', cell: (o) => <b>{o.no}</b>, text: (o) => o.no },
            { head: 'Vendor', cell: (o) => vendorName(o.vendorId) },
            { head: 'Site', cell: (o) => siteName(o.siteId) },
            { head: 'PO date', cell: (o) => date(o.date) },
            { head: 'Status', cell: (o) => <Badge>{C.poProgress(db, o).status}</Badge> },
          ]} />
        </Card>
      )}
    </>
  );
}

function ReceiveForm({ poId, onDone }: { poId: string; onDone: () => void }) {
  const { db, user, order, materialName, unit } = useApp();
  const act = useAction();
  const { toast } = useFeedback();
  const po = order(poId)!;
  const [qty, setQty] = useState<Record<string, number>>({});
  const [f, setF] = useState({ date: today(), challanNo: '', vehicle: '', remarks: '', exceptionReason: '' });
  const [file, setFile] = useState<File>();
  const [busy, setBusy] = useState(false);
  const progress = C.poProgress(db, po);
  const excess = progress.lines.some((l) => (qty[l.id] || 0) > l.pending);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    let stored: { fileId: string; fileName: string } | undefined;
    try { if (file) stored = await storeAttachment(file); } catch (err) { toast((err as Error).message, true); setBusy(false); return; }
    const res = act((d) => receiveMaterial(d, user, { ...f, ...stored, poId, qty }), 'Receipt saved. Stock updated.');
    if (!res && stored) removeFile(stored.fileId);
    setBusy(false);
    if (res) onDone();
  };
  return (
    <form onSubmit={save}>
      <Card title={`${po.no} — enter quantity received now`} flush className="mb-4">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-stone-200 bg-stone-50 text-xs text-stone-500">{['Material', 'Ordered', 'Previously received', 'Pending', 'Received now', 'Pending after'].map((h, i) => <th key={h} className={`px-4 py-2.5 ${i ? 'text-right' : 'text-left'}`}>{h}</th>)}</tr></thead>
            <tbody>
              {progress.lines.map((l) => (
                <tr key={l.id} className="border-b border-stone-100">
                  <td className="px-4 py-3 font-semibold">{materialName(l.materialId)} <span className="font-normal text-stone-400">({unit(l.materialId)})</span></td>
                  <td className="px-4 text-right">{num(l.qty)}</td><td className="px-4 text-right">{num(l.received)}</td><td className="px-4 text-right font-semibold">{num(l.pending)}</td>
                  <td className="px-4 py-2 text-right"><NumberInput aria-label={`Received quantity ${materialName(l.materialId)}`} className="!w-28 text-right" value={qty[l.id] ?? 0} disabled={!l.pending && user.role !== 'owner'} onChange={(n) => setQty({ ...qty, [l.id]: n })} /></td>
                  <td className={`px-4 text-right ${(qty[l.id] || 0) > l.pending ? 'font-bold text-red-600' : ''}`}>{num(l.pending - (qty[l.id] || 0))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="p-3"><Button small variant="outline" onClick={() => setQty(Object.fromEntries(progress.lines.map((l) => [l.id, l.pending])))}>Full pending quantity arrived</Button></div>
      </Card>
      {excess && <NextStep tone="red">{user.role === 'owner' ? <>Receiving more than ordered. Enter the reason to authorise this exception:<Input className="mt-2" value={f.exceptionReason} onChange={(e) => setF({ ...f, exceptionReason: e.target.value })} /></> : 'Quantity is more than what is pending on the PO. Only the Owner can authorise excess material.'}</NextStep>}
      <Card title="Delivery challan">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Receiving date" required><Input type="date" max={today()} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
          <Field label="Challan number" required><Input value={f.challanNo} onChange={(e) => setF({ ...f, challanNo: e.target.value })} placeholder="CH-1024" /></Field>
          <Field label="Vehicle number" required><Input value={f.vehicle} onChange={(e) => setF({ ...f, vehicle: e.target.value })} placeholder="GJ18AB1234" /></Field>
          <Field label="Challan photo / PDF" hint="Photos are compressed automatically. PDF up to 700 KB."><input type="file" accept="image/*,application/pdf" className={inputCls} onChange={(e) => setFile(e.target.files?.[0])} /></Field>
          <Field label="Remarks" className="sm:col-span-2"><Input value={f.remarks} onChange={(e) => setF({ ...f, remarks: e.target.value })} /></Field>
        </div>
        <div className="mt-4 flex justify-end"><Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save Receiving'}</Button></div>
      </Card>
    </form>
  );
}

export function Challans() {
  const { db, user, siteIds, siteName, vendorName, materialName, unit, order, userName } = useApp();
  const rows = db.receipts.filter((g) => siteIds.includes(g.siteId)).reverse();
  if (!siteIds.length) return <Empty text="No site assigned." />;
  return (
    <>
      <PageHeader title="Delivery Challans" hint="Every delivery received at site, with its GRN." />
      <Card flush>
        <Table rows={rows} columns={[
          { head: 'GRN', cell: (g) => <b>{g.no}</b>, text: (g) => g.no },
          { head: 'Date', cell: (g) => date(g.date) },
          { head: 'Challan / Vehicle', cell: (g) => `${g.challanNo} · ${g.vehicle}` },
          { head: 'PO', cell: (g) => <Link className="text-brand" to={`/orders/${g.poId}`}>{order(g.poId)!.no}</Link>, text: (g) => order(g.poId)!.no },
          { head: 'Vendor', cell: (g) => vendorName(order(g.poId)!.vendorId) },
          { head: 'Site', cell: (g) => siteName(g.siteId) },
          { head: 'Received', cell: (g) => <span>{g.lines.map((l) => `${num(l.qty)} ${unit(l.materialId)} ${materialName(l.materialId)}`).join(', ')}{g.exceptionReason && <span className="block text-xs text-red-600">Excess approved: {g.exceptionReason}</span>}</span>, text: (g) => g.lines.map((l) => materialName(l.materialId)).join(' ') },
          { head: 'By', cell: (g) => userName(g.userId) },
          { head: 'File', cell: (g) => <Attachment id={g.fileId} name={g.fileName} /> },
          ...(user.role === 'owner' ? [{ head: 'Actions', cell: (g: (typeof rows)[number]) => <DeleteButton kind="receipts" id={g.id} name={g.no} fileId={g.fileId} /> }] : []),
        ]} />
      </Card>
    </>
  );
}
