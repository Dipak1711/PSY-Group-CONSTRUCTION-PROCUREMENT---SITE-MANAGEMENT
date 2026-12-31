import { DeleteButton } from '../../components/common/DeleteButton';
import { useState } from 'react';
import { Pencil, Plus } from 'lucide-react';
import { lookups, useApp } from '../../app/session';
import { can, ROLE_LABEL } from '../../app/permissions';
import { saveMaster, setRate, type MasterKind } from '../../services/actions/masters';
import { listOf, withValue, type ListKey } from '../../services/lists';
import * as C from '../../services/calculations';
import { date, money } from '../../services/format';
import type { DB, Role } from '../../types';
import { Badge, Button, Card, Combo, Field, Input, Modal, NumberInput, PageHeader, Select, Table, inputCls, useAction, type Option } from '../../components/common/ui';

interface Def { key: string; label: string; type?: 'number' | 'select' | 'multi' | 'area'; options?: (db: DB, rec: Record<string, any>) => Option[]; required?: boolean; show?: (rec: Record<string, any>) => boolean; table?: boolean }
const opts = (list: string[]) => () => list.map((v) => ({ value: v, label: v }));
const status: Def = { key: 'status', label: 'Status', type: 'select', options: opts(['Active', 'Inactive']), table: true };
const siteOptions = (db: DB) => db.sites.map((s) => ({ value: s.id, label: s.name }));
const userOptions = (role: Role) => (db: DB) => db.users.filter((u) => u.role === role).map((u) => ({ value: u.id, label: u.name }));
const categories = (db: DB) => [...new Set([...listOf(db, 'materialCategories'), ...db.materials.map((m) => m.category)])].map((v) => ({ value: v, label: v }));
/** Owner's drop-down list, keeping the record's saved value even if it was later removed from the list. */
const listed = (list: ListKey, field: string) => (db: DB, rec: Record<string, any>) => opts(withValue(listOf(db, list), rec[field]))();

const CONFIG: Record<MasterKind, { title: string; one: string; blank: Record<string, any>; fields: Def[] }> = {
  sites: { title: 'Sites', one: 'Site', blank: {}, fields: [
    { key: 'name', label: 'Site name', required: true, table: true }, { key: 'code', label: 'Site code', required: true, table: true }, { key: 'address', label: 'Site address', type: 'area', required: true, table: true },
    { key: 'manager', label: 'Site manager', table: true }, { key: 'engineerId', label: 'Site engineer', type: 'select', options: userOptions('engineer'), table: true }, { key: 'storekeeperId', label: 'Storekeeper', type: 'select', options: userOptions('storekeeper'), table: true }, status] },
  materials: { title: 'Materials', one: 'Material', blank: { rate: 0, gst: 18, description: '' }, fields: [
    { key: 'name', label: 'Material name', required: true, table: true }, { key: 'code', label: 'Material code', required: true, table: true }, { key: 'category', label: 'Category', type: 'select', options: listed('materialCategories', 'category'), required: true, table: true },
    { key: 'unit', label: 'Unit', type: 'select', options: listed('units', 'unit'), required: true, table: true },
    { key: 'rate', label: 'Default rate (₹)', type: 'number', table: true }, { key: 'gst', label: 'GST %', type: 'number', table: true }, { key: 'description', label: 'Description', type: 'area' }, status] },
  vendors: { title: 'Vendors', one: 'Vendor', blank: { categories: [], email: '', address: '', gstin: '', terms: '30 days credit', phone: '' }, fields: [
    { key: 'name', label: 'Vendor name', required: true, table: true }, { key: 'contact', label: 'Contact person', required: true, table: true }, { key: 'phone', label: 'Phone number' }, { key: 'whatsapp', label: 'WhatsApp number', required: true, table: true },
    { key: 'email', label: 'Email' }, { key: 'gstin', label: 'GST number' }, { key: 'terms', label: 'Payment terms', type: 'select', options: listed('paymentTerms', 'terms'), table: true }, { key: 'categories', label: 'Material categories', type: 'multi', options: categories, required: true, table: true }, { key: 'address', label: 'Address', type: 'area' }, status] },
  contractors: { title: 'Contractors', one: 'Contractor', blank: { opening: 0, address: '' }, fields: [
    { key: 'name', label: 'Contractor name', required: true, table: true }, { key: 'phone', label: 'Contact number', required: true, table: true }, { key: 'siteId', label: 'Site assignment', type: 'select', options: siteOptions, required: true, table: true },
    { key: 'category', label: 'Work category', type: 'select', options: listed('workCategories', 'category'), required: true, table: true }, { key: 'opening', label: 'Opening balance payable (₹)', type: 'number', table: true }, { key: 'address', label: 'Address', type: 'area' }, status] },
  users: { title: 'User Management', one: 'User', blank: { siteIds: [], role: 'engineer' }, fields: [
    { key: 'name', label: 'Full name', required: true, table: true }, { key: 'username', label: 'Username', required: true, table: true }, { key: 'password', label: 'Password', required: true },
    { key: 'role', label: 'Role', type: 'select', options: () => Object.entries(ROLE_LABEL).map(([value, label]) => ({ value, label })), required: true, table: true },
    { key: 'siteIds', label: 'Assigned sites', type: 'multi', options: siteOptions, show: (r) => ['engineer', 'storekeeper'].includes(r.role), table: true },
    { key: 'contractorId', label: 'Linked contractor', type: 'select', options: (db) => db.contractors.map((c) => ({ value: c.id, label: c.name })), show: (r) => r.role === 'contractor' }, status] },
};

export function Masters({ kind }: { kind: MasterKind }) {
  const { db, user, siteName } = useApp();
  const cfg = CONFIG[kind];
  const [edit, setEdit] = useState<Record<string, any>>();
  const [rates, setRates] = useState<string>();
  const editable = can(db, user, `master.${kind}`);
  const all = db[kind] as unknown as Record<string, any>[];
  const rows = user.role === 'storekeeper' && kind === 'contractors' ? all.filter((c) => user.siteIds.includes(c.siteId)) : all;
  const shown = (f: Def, row: Record<string, any>) => {
    const v = row[f.key];
    if (f.key === 'status') return <Badge>{v}</Badge>;
    if (f.key === 'role') return ROLE_LABEL[v as Role];
    if (f.key === 'siteIds') return (v as string[]).map(siteName).join(', ') || 'All';
    if (f.type === 'multi') return (v as string[]).join(', ');
    if (f.type === 'select' && f.options) return f.options(db, row).find((o) => o.value === v)?.label ?? '—';
    if (f.key === 'rate' || f.key === 'opening') return money(v);
    return v || '—';
  };
  return (
    <>
      <PageHeader title={cfg.title} hint={editable ? 'Click a row to edit. Set status to Inactive instead of deleting, so history stays intact.' : 'View only.'}>
        {editable && <Button onClick={() => setEdit({ ...cfg.blank, status: 'Active' })}><Plus size={16} />Add {cfg.one}</Button>}
      </PageHeader>
      <Card flush>
        <Table viewButton={false} rows={rows} onRow={editable ? (r) => setEdit(structuredClone(r)) : undefined} columns={[
          ...cfg.fields.filter((f) => f.table).map((f) => ({ head: f.label, cell: (r: Record<string, any>) => shown(f, r), text: (r: Record<string, any>) => { const v = shown(f, r); return typeof v === 'string' || typeof v === 'number' ? String(v) : String(r[f.key]); } })),
          ...(kind === 'vendors' ? [{ head: 'Rates', cell: (r: Record<string, any>) => <Button small variant="outline" onClick={() => setRates(r.id)}>View rates</Button> }] : []),
                  ...(editable ? [{ head: 'Actions', cell: (r: Record<string, any>) => (
            <span className="flex gap-1.5" onClick={(e) => e.stopPropagation()}>
              <Button small variant="outline" title={`Edit ${r.name}`} aria-label={`Edit ${r.name}`} onClick={() => setEdit(structuredClone(r))}><Pencil size={13} /></Button>
              <DeleteButton kind={kind} id={r.id} name={r.name} />
            </span>
          ) }] : []),
        ].map((c, i) => (i === 0 ? { ...c, cell: (r: Record<string, any>) => <b onClick={(e) => e.stopPropagation()}><button className={editable ? 'text-left hover:underline' : 'cursor-default text-left'} onClick={() => editable && setEdit(structuredClone(r))}>{r.name}</button></b> } : c))} />
      </Card>
      {edit && <Form kind={kind} initial={edit} onClose={() => setEdit(undefined)} />}
      {rates && <Rates vendorId={rates} onClose={() => setRates(undefined)} />}
    </>
  );
}

function Form({ kind, initial, onClose }: { kind: MasterKind; initial: Record<string, any>; onClose: () => void }) {
  const { db, user } = useApp();
  const act = useAction();
  const cfg = CONFIG[kind];
  const [rec, setRec] = useState(initial);
  return (
    <Modal title={`${initial.id ? 'Edit' : 'Add'} ${cfg.one}`} wide onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (act((d) => saveMaster(d, user, kind, rec), `${cfg.one} saved.`)) onClose(); }}>
        <div className="grid gap-3 sm:grid-cols-2">
          {cfg.fields.filter((f) => !f.show || f.show(rec)).map((f) => {
            const value = rec[f.key] ?? (f.type === 'multi' ? [] : '');
            const set = (v: unknown) => setRec({ ...rec, [f.key]: v });
            return (
              <Field key={f.key} label={f.label} required={f.required} className={f.type === 'area' || f.type === 'multi' ? 'sm:col-span-2' : ''}>
                {f.type === 'select' ? <Select aria-label={f.label} value={value} placeholder="Select" options={f.options!(db, rec)} onChange={set} />
                  : f.type === 'number' ? <NumberInput aria-label={f.label} value={value === '' ? 0 : value} onChange={set} />
                  : f.type === 'area' ? <textarea aria-label={f.label} className={inputCls} rows={2} value={value} onChange={(e) => set(e.target.value)} />
                  : f.type === 'multi' ? (
                    <div className="flex flex-wrap gap-2">
                      {f.options!(db, rec).map((o) => (
                        <label key={o.value} className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-stone-200 px-2.5 py-1.5 text-sm"><input type="checkbox" className="accent-[#602127]" checked={value.includes(o.value)} onChange={(e) => set(e.target.checked ? [...value, o.value] : value.filter((x: string) => x !== o.value))} />{o.label}</label>
                      ))}
                    </div>
                  ) : <Input aria-label={f.label} value={value} onChange={(e) => set(e.target.value)} />}
              </Field>
            );
          })}
        </div>
        <div className="mt-4 flex justify-end gap-2"><Button variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit">Save</Button></div>
      </form>
    </Modal>
  );
}

/** Saved rates and previous purchase rates for a vendor. */
function Rates({ vendorId, onClose }: { vendorId: string; onClose: () => void }) {
  const { db, user } = useApp();
  const { material, vendorName } = lookups(db);
  const act = useAction();
  const [materialId, setMaterial] = useState('');
  const [rate, setValue] = useState(0);
  const history = db.rates.filter((r) => r.vendorId === vendorId).reverse();
  const supplies = db.materials.filter((m) => db.vendors.find((v) => v.id === vendorId)!.categories.includes(m.category));
  return (
    <Modal title={`Rates — ${vendorName(vendorId)}`} wide onClose={onClose}>
      {can(db, user, 'master.vendors') && (
        <div className="mb-3 grid items-end gap-3 sm:grid-cols-[2fr_1fr_auto]">
          <Field label="Material"><Combo value={materialId} options={supplies.map((m) => ({ value: m.id, label: m.name, hint: m.unit }))} onChange={(v) => { setMaterial(v); setValue(C.savedRate(db, vendorId, v) ?? 0); }} /></Field>
          <Field label="New rate (₹)"><NumberInput value={rate} onChange={setValue} /></Field>
          <Button onClick={() => { if (act((d) => setRate(d, user, vendorId, materialId, rate), 'Rate saved.')) { setMaterial(''); setValue(0); } }}>Update rate</Button>
        </div>
      )}
      <Table cards={false} filters={false} size={8} rows={history} empty="No rates recorded yet." columns={[
        { head: 'Material', cell: (r) => material(r.materialId)!.name },
        { head: 'Rate', right: true, cell: (r) => money(r.rate) },
        { head: 'Last PO rate', right: true, cell: (r) => { const p = C.previousRate(db, r.materialId, undefined, vendorId); return p ? money(p) : '—'; } },
        { head: 'Date', cell: (r) => date(r.date) },
        { head: 'Source', cell: (r) => r.source },
      ]} />
    </Modal>
  );
}
