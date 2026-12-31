import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../../app/session';
import { pendingApprovals, type Task } from '../../services/tasks';
import { decidePayment } from '../../services/actions/accounts';
import { dateTime, money } from '../../services/format';
import { Badge, Button, Card, Field, Modal, PageHeader, Table, Tabs, inputCls, useAction } from '../../components/common/ui';
import { History } from '../../components/common/History';

export function Approvals() {
  const { db, user, userName } = useApp();
  const go = useNavigate();
  const act = useAction();
  const [tab, setTab] = useState('Pending');
  const [open, setOpen] = useState<Task>();
  const [remarks, setRemarks] = useState('');
  const pending = pendingApprovals(db, user);
  const done = [
    ...db.requests.map((r) => ({ type: 'Purchase', no: r.no, link: `/requests/${r.id}`, siteId: r.siteId, events: r.history })),
    ...db.bills.map((b) => ({ type: 'Bill', no: b.no, link: `/bills/${b.id}`, siteId: b.siteId, events: b.history })),
    ...db.payments.map((p) => ({ type: 'Payment', no: p.no, link: '/payments', siteId: p.siteId, events: p.history })),
  ].flatMap((x) => x.events.filter((e) => e.userId === user.id && /approv|reject|return|clarif|resolved|verified/i.test(e.action)).map((e) => ({ ...x, ...e }))).sort((a, b) => b.at.localeCompare(a.at));
  const payment = open?.kind === 'payment' ? db.payments.find((p) => p.id === open.id) : undefined;
  const decide = (ok: boolean) => { if (act((d) => decidePayment(d, user, payment!.id, ok, remarks), ok ? 'Advance approved.' : 'Advance rejected.')) { setOpen(undefined); setRemarks(''); } };
  return (
    <>
      <PageHeader title="Approvals Center" hint="Everything waiting for your decision. Open an item to Approve, Reject or Return it." />
      <Tabs tabs={['Pending', 'My decisions']} value={tab} onChange={setTab} />
      <Card flush>
        {tab === 'Pending' ? (
          <Table key="p" rows={pending} empty="You are all caught up." columns={[
            { head: 'Record type', cell: (t) => <b>{t.type}</b>, text: (t) => t.type },
            { head: 'Record number', cell: (t) => t.no },
            { head: 'Submitted by', cell: (t) => userName(t.by) },
            { head: 'Submitted', cell: (t) => dateTime(t.at) },
            { head: 'Assigned to', cell: (t) => t.approver },
            { head: 'Amount', right: true, cell: (t) => (t.amount ? money(t.amount) : '—') },
            { head: 'Status', cell: (t) => <Badge>{t.status}</Badge>, text: (t) => t.status },
            { head: '', cell: (t) => <Button small onClick={() => (t.kind === 'payment' ? setOpen(t) : go(t.link))}>Open</Button> },
          ]} />
        ) : (
          <Table key="d" rows={done} empty="You have not made any decisions yet." columns={[
            { head: 'Record type', cell: (d) => d.type },
            { head: 'Record', cell: (d) => <Link className="font-semibold text-brand" to={d.link}>{d.no}</Link>, text: (d) => d.no },
            { head: 'Decision', cell: (d) => d.action },
            { head: 'Remarks', cell: (d) => d.remarks || '—' },
            { head: 'Date', cell: (d) => dateTime(d.at) },
          ]} />
        )}
      </Card>
      {payment && (
        <Modal title={`Advance payment ${payment.no}`} wide onClose={() => setOpen(undefined)}>
          <p className="mb-3 text-sm"><b>{money(payment.amount)}</b> to {(payment.partyType === 'vendor' ? db.vendors : db.contractors).find((x) => x.id === payment.partyId)?.name} by {payment.mode} {payment.ref}. {payment.remarks}</p>
          <History events={payment.history} />
          <Field label="Remarks" className="mt-3"><textarea className={inputCls} rows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} /></Field>
          <div className="mt-3 flex justify-end gap-2"><Button variant="danger" onClick={() => decide(false)}>Reject</Button><Button variant="success" onClick={() => decide(true)}>Approve</Button></div>
        </Modal>
      )}
    </>
  );
}
