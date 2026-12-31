import { DeleteButton } from '../../components/common/DeleteButton';
import { useState } from 'react';
import { Download, Plus } from 'lucide-react';
import { useApp } from '../../app/session';
import { can } from '../../app/permissions';
import { available, previousRate } from '../../services/calculations';
import { issueMaterial } from '../../services/actions/site';
import { download, issuePdf } from '../../services/pdf';
import { today } from '../../services/clock';
import { date, money, num } from '../../services/format';
import { Button, Card, Combo, Field, Input, Modal, NumberInput, PageHeader, Select, Table, inputCls, useAction } from '../../components/common/ui';

export function Issues() {
  const { db, user, siteIds, siteName, contractorName, materialName, unit } = useApp();
  const [open, setOpen] = useState(false);
  const rows = db.issues.filter((i) => siteIds.includes(i.siteId) && (user.role !== 'contractor' || i.contractorId === user.contractorId)).reverse();
  return (
    <>
      <PageHeader title={user.role === 'contractor' ? 'My Material Statement' : 'Material Issue'} hint="Material given to contractors. Stock reduces automatically.">
        {can(db, user, 'issue.create') && <Button onClick={() => setOpen(true)}><Plus size={16} />Issue Material</Button>}
      </PageHeader>
      <Card flush>
        <Table rows={rows} empty="No material issued yet." columns={[
          { head: 'Voucher', cell: (i) => <b>{i.no}</b>, text: (i) => i.no },
          { head: 'Date', cell: (i) => date(i.date) },
          { head: 'Site', cell: (i) => siteName(i.siteId) },
          { head: 'Contractor', cell: (i) => contractorName(i.contractorId) },
          { head: 'Material', cell: (i) => materialName(i.materialId) },
          { head: 'Quantity', right: true, cell: (i) => `${num(i.qty)} ${unit(i.materialId)}` },
          { head: 'Charge', right: true, cell: (i) => (i.rate ? money(i.qty * i.rate) : 'Free issue') },
          { head: 'Purpose', cell: (i) => i.purpose },
          { head: 'Voucher PDF', cell: (i) => <Button small variant="outline" onClick={() => download(issuePdf(db, i), i.no)}><Download size={13} />PDF</Button> },
          ...(user.role === 'owner' ? [{ head: 'Actions', cell: (i: (typeof rows)[number]) => <DeleteButton kind="issues" id={i.id} name={i.no} /> }] : []),
        ]} />
      </Card>
      {open && <IssueForm onClose={() => setOpen(false)} />}
    </>
  );
}

function IssueForm({ onClose }: { onClose: () => void }) {
  const { db, user, siteIds, site, siteName, unit, material } = useApp();
  const act = useAction();
  const first = siteIds.length === 1 ? siteIds[0] : '';
  const [f, setF] = useState({ siteId: first, contractorId: '', materialId: '', qty: 0, rate: 0, date: today(), purpose: '', remarks: '', authorizedBy: site(first)?.manager ?? '' });
  const [charge, setCharge] = useState(false);
  const stock = f.siteId && f.materialId ? available(db, f.siteId, f.materialId) : 0;
  return (
    <Modal title="Issue material to contractor" wide onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (act((d) => issueMaterial(d, user, { ...f, rate: charge ? f.rate : 0 }), 'Material issued. Stock and contractor statement updated.')) onClose(); }}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Site" required><Select value={f.siteId} placeholder="Select site" options={siteIds.map((id) => ({ value: id, label: siteName(id) }))} onChange={(siteId) => setF({ ...f, siteId, contractorId: '', materialId: '', authorizedBy: site(siteId)?.manager ?? '' })} /></Field>
          <Field label="Contractor" required><Select value={f.contractorId} placeholder="Select contractor" options={db.contractors.filter((c) => c.siteId === f.siteId && c.status === 'Active').map((c) => ({ value: c.id, label: c.name }))} onChange={(contractorId) => setF({ ...f, contractorId })} /></Field>
          <Field label="Material (in stock at site)" required><Combo value={f.materialId} placeholder={f.siteId ? 'Search material' : 'Select a site first'} options={db.materials.filter((m) => f.siteId && available(db, f.siteId, m.id) > 0).map((m) => ({ value: m.id, label: m.name, hint: `${num(available(db, f.siteId, m.id))} ${m.unit}` }))} onChange={(materialId) => setF({ ...f, materialId, rate: previousRate(db, materialId) ?? material(materialId)!.rate })} /></Field>
          <Field label="Available stock"><Input disabled value={f.materialId ? `${num(stock)} ${unit(f.materialId)}` : ''} /></Field>
          <Field label={`Issue quantity ${unit(f.materialId)}`} required hint={f.qty > stock ? <span className="font-semibold text-red-600">More than available stock</span> : f.qty ? `Balance after issue: ${num(stock - f.qty)}` : undefined}><NumberInput value={f.qty} onChange={(qty) => setF({ ...f, qty })} /></Field>
          <Field label="Issue date" required><Input type="date" max={today()} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
          <Field label="Purpose" required><Input value={f.purpose} onChange={(e) => setF({ ...f, purpose: e.target.value })} placeholder="e.g. 3rd floor wiring" /></Field>
          <Field label="Authorized by" required><Input value={f.authorizedBy} onChange={(e) => setF({ ...f, authorizedBy: e.target.value })} /></Field>
        </div>
        <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" className="accent-[#602127]" checked={charge} onChange={(e) => setCharge(e.target.checked)} />Charge this material to the contractor</label>
        {charge && <Field label={`Rate per ${unit(f.materialId) || 'unit'} (₹)`} className="mt-2 max-w-xs" hint={`Deducted from contractor account: ${money(f.qty * f.rate)}`}><NumberInput value={f.rate} onChange={(rate) => setF({ ...f, rate })} /></Field>}
        <Field label="Remarks" className="mt-3"><textarea className={inputCls} rows={2} value={f.remarks} onChange={(e) => setF({ ...f, remarks: e.target.value })} /></Field>
        <div className="mt-4 flex justify-end"><Button type="submit">Save issue</Button></div>
      </form>
    </Modal>
  );
}
