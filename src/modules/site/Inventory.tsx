import { DeleteButton } from '../../components/common/DeleteButton';
import { useState } from 'react';
import { useApp } from '../../app/session';
import { can } from '../../app/permissions';
import * as C from '../../services/calculations';
import { addStockEntry } from '../../services/actions/site';
import { date, num } from '../../services/format';
import { Button, Card, Combo, Field, Input, Modal, PageHeader, Select, Table, useAction } from '../../components/common/ui';

export function Inventory() {
  const { db, user, siteIds, siteName, material, materialName, unit } = useApp();
  const [siteId, setSite] = useState(siteIds.length === 1 ? siteIds[0] : '');
  const [category, setCategory] = useState('');
  const [history, setHistory] = useState<{ siteId: string; materialId: string }>();
  const [entry, setEntry] = useState(false);
  const sites = siteId ? [siteId] : siteIds;
  const rows = C.stockRows(db, sites).filter((r) => !category || material(r.materialId)!.category === category);
  const categories = [...new Set(db.materials.map((m) => m.category))];
  return (
    <>
      <PageHeader title="Site Inventory" hint="Stock is calculated from receipts, issues and recorded adjustments. Click a row for its movement history.">
        {can(db, user, 'stock.adjust') && <Button onClick={() => setEntry(true)}>Opening stock / Adjustment</Button>}
      </PageHeader>
      <Card flush>
        <Table rows={rows} onRow={setHistory} empty="No stock yet." toolbar={<>
          <Select aria-label="Site" className="!w-64" value={siteId} placeholder="All sites" onChange={setSite} options={siteIds.map((id) => ({ value: id, label: siteName(id) }))} />
          <Select aria-label="Category" className="!w-48" value={category} placeholder="All categories" onChange={setCategory} options={categories} />
        </>} columns={[
          { head: 'Material', cell: (r) => <b>{materialName(r.materialId)}</b>, text: (r) => materialName(r.materialId) },
          { head: 'Site', cell: (r) => siteName(r.siteId) },
          { head: 'Unit', cell: (r) => unit(r.materialId) },
          { head: 'Opening', right: true, cell: (r) => num(r.opening) },
          { head: 'Received', right: true, cell: (r) => num(r.received) },
          { head: 'Issued', right: true, cell: (r) => num(r.issued) },
          { head: 'Adjusted', right: true, cell: (r) => num(r.adjusted) },
          { head: 'Available', right: true, cell: (r) => <b className={r.available ? 'text-emerald-700' : 'text-red-600'}>{num(r.available)}</b> },
        ]} />
      </Card>
      {history && (() => {
        let balance = 0;
        const moves = C.movements(db).filter((m) => m.siteId === history.siteId && m.materialId === history.materialId).map((m) => ({ ...m, balance: (balance = C.round(balance + m.qty)) }));
        return (
          <Modal wide title={`${materialName(history.materialId)} — ${siteName(history.siteId)}`} onClose={() => setHistory(undefined)}>
            <Table search={false} rows={[...moves].reverse()} columns={[
              { head: 'Date', cell: (m) => date(m.date) }, { head: 'Type', cell: (m) => m.type }, { head: 'Reference', cell: (m) => <span>{m.ref}<span className="block text-xs text-stone-400">{m.note}</span></span> },
              { head: 'Quantity', right: true, cell: (m) => <span className={m.qty < 0 ? 'text-red-600' : 'text-emerald-700'}>{m.qty > 0 ? '+' : ''}{num(m.qty)}</span> },
              { head: 'Balance', right: true, cell: (m) => num(m.balance) },
              ...(user.role === 'owner' ? [{ head: 'Actions', cell: (m: (typeof moves)[number]) => (m.stockId ? <DeleteButton kind="stock" id={m.stockId} name={`${m.type} entry`} /> : null) }] : []),
            ]} />
          </Modal>
        );
      })()}
      {entry && <EntryModal onClose={() => setEntry(false)} />}
    </>
  );
}

function EntryModal({ onClose }: { onClose: () => void }) {
  const { db, user, siteIds, siteName, unit } = useApp();
  const act = useAction();
  const [f, setF] = useState({ siteId: siteIds.length === 1 ? siteIds[0] : '', materialId: '', type: 'Adjustment' as 'Adjustment' | 'Opening', qty: '', remarks: '' });
  return (
    <Modal title="Opening stock / Adjustment" onClose={onClose}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (act((d) => addStockEntry(d, user, { ...f, qty: Number(f.qty) }), 'Stock entry recorded.')) onClose(); }}>
        <Field label="Site"><Select value={f.siteId} placeholder="Select site" options={siteIds.map((id) => ({ value: id, label: siteName(id) }))} onChange={(siteId) => setF({ ...f, siteId })} /></Field>
        <Field label="Material"><Combo value={f.materialId} options={db.materials.map((m) => ({ value: m.id, label: m.name, hint: m.unit }))} onChange={(materialId) => setF({ ...f, materialId })} /></Field>
        <Field label="Entry type"><Select value={f.type} options={['Adjustment', 'Opening']} onChange={(t) => setF({ ...f, type: t as 'Opening' })} /></Field>
        <Field label={`Quantity ${unit(f.materialId)}`} hint={f.type === 'Adjustment' ? 'Use a minus sign to reduce stock (damage, loss).' : undefined}><Input type="number" step="any" value={f.qty} onChange={(e) => setF({ ...f, qty: e.target.value })} /></Field>
        <Field label="Reason" required><Input value={f.remarks} onChange={(e) => setF({ ...f, remarks: e.target.value })} /></Field>
        <div className="flex justify-end"><Button type="submit">Save entry</Button></div>
      </form>
    </Modal>
  );
}
