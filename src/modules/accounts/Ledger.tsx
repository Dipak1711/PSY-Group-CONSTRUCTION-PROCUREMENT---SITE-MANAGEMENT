import { DeleteButton } from '../../components/common/DeleteButton';
import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useApp } from '../../app/session';
import { can } from '../../app/permissions';
import * as C from '../../services/calculations';
import { addWork } from '../../services/actions/accounts';
import { today } from '../../services/clock';
import { date, money, num } from '../../services/format';
import { Button, Card, Field, Input, Modal, NumberInput, PageHeader, Select, Stat, Table, useAction } from '../../components/common/ui';

export function Ledger({ type }: { type: 'vendor' | 'contractor' }) {
  const { db, user, siteName, vendorName, contractorName } = useApp();
  const own = user.role === 'contractor' ? user.contractorId! : '';
  const [f, setF] = useState({ party: own, site: '', from: '', to: '', kind: '' });
  const [adding, setAdding] = useState(false);
  const vendor = type === 'vendor';
  const name = vendor ? vendorName : contractorName;
  const parties = vendor ? db.vendors : db.contractors;
  // Running balance is per party; the "from" date keeps the brought-forward balance.
  const rows = parties.filter((p) => !f.party || p.id === f.party).flatMap((p) => C.withBalance(C.ledger(db, type).filter((r) => r.partyId === p.id && (!f.site || r.siteId === f.site))))
    .filter((r) => (!f.from || r.date >= f.from) && (!f.to || r.date <= f.to) && (!f.kind || r.type === f.kind));
  const credit = C.sum(rows, (r) => r.credit), debit = C.sum(rows, (r) => r.debit);
  return (
    <>
      <PageHeader title={vendor ? 'Vendor Ledger' : own ? 'My Account Statement' : 'Contractor Ledger'} hint="Built automatically from approved bills, payments and material issues. Balance = Credit − Debit.">
        {!vendor && can(db, user, 'work.create') && <Button onClick={() => setAdding(true)}><Plus size={16} />Add work bill</Button>}
      </PageHeader>
      <div className="mb-4 grid grid-cols-3 gap-3">
        <Stat label="Total credit" value={money(credit)} /><Stat label="Total debit" value={money(debit)} /><Stat label={vendor ? 'Balance payable' : 'Balance'} value={money(credit - debit)} />
      </div>
      <Card flush>
        <Table size={15} cards={false} filters={false} rows={rows} empty="No entries for this selection." toolbar={<>
          {!own && <Select aria-label="Party" className="!w-56" value={f.party} placeholder={vendor ? 'All vendors' : 'All contractors'} options={parties.map((p) => ({ value: p.id, label: p.name }))} onChange={(party) => setF({ ...f, party })} />}
          <Select aria-label="Site" className="!w-52" value={f.site} placeholder="All sites" options={db.sites.map((s) => ({ value: s.id, label: s.name }))} onChange={(site) => setF({ ...f, site })} />
          <Select aria-label="Transaction type" className="!w-44" value={f.kind} placeholder="All transactions" options={vendor ? ['Bill', 'Payment', 'Advance'] : ['Opening', 'Work', 'Material Issue', 'Payment', 'Advance']} onChange={(kind) => setF({ ...f, kind })} />
          <Input aria-label="From date" type="date" className="!w-40" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} />
          <Input aria-label="To date" type="date" className="!w-40" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} />
        </>} columns={[
          { head: 'Date', cell: (r) => (r.date ? date(r.date) : 'Opening') },
          { head: 'Transaction', cell: (r) => <span><b className="block">{r.txn}</b><span className="text-xs text-stone-400">{r.type}</span></span>, text: (r) => `${r.txn} ${r.type}` },
          { head: vendor ? 'Vendor' : 'Contractor', cell: (r) => name(r.partyId) },
          { head: 'Site', cell: (r) => siteName(r.siteId) },
          ...(vendor ? [{ head: 'PO', cell: (r: C.LedgerRow) => r.po || '—' }, { head: 'Bill', cell: (r: C.LedgerRow) => r.bill || '—' }] : [{ head: 'Particulars', cell: (r: C.LedgerRow) => r.particulars }, { head: 'Quantity', right: true, cell: (r: C.LedgerRow) => (r.qty ? num(r.qty) : '—') }]),
          { head: 'Debit', right: true, cell: (r) => (r.debit ? money(r.debit) : '—') },
          { head: 'Credit', right: true, cell: (r) => (r.credit ? money(r.credit) : '—') },
          { head: 'Balance', right: true, cell: (r) => <b>{money(r.balance)}</b> },
          ...(user.role === 'owner' && !vendor ? [{ head: 'Actions', cell: (r: C.LedgerRow) => { const w = db.works.find((x) => x.no === r.txn); return w ? <DeleteButton kind="works" id={w.id} name={w.no} /> : null; } }] : []),
        ]} />
      </Card>
      {adding && <WorkForm onClose={() => setAdding(false)} />}
    </>
  );
}

function WorkForm({ onClose }: { onClose: () => void }) {
  const { db, user } = useApp();
  const act = useAction();
  const [f, setF] = useState({ contractorId: '', date: today(), amount: 0, description: '' });
  return (
    <Modal title="Contractor work bill" onClose={onClose}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (act((d) => addWork(d, user, f), 'Work bill added to contractor ledger.')) onClose(); }}>
        <Field label="Contractor" required><Select value={f.contractorId} placeholder="Select contractor" options={db.contractors.map((c) => ({ value: c.id, label: c.name }))} onChange={(contractorId) => setF({ ...f, contractorId })} /></Field>
        <Field label="Date" required><Input type="date" max={today()} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
        <Field label="Amount payable (₹)" required><NumberInput value={f.amount} onChange={(amount) => setF({ ...f, amount })} /></Field>
        <Field label="Description" required><Input value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="e.g. Plaster work running bill" /></Field>
        <div className="flex justify-end"><Button type="submit">Save</Button></div>
      </form>
    </Modal>
  );
}
