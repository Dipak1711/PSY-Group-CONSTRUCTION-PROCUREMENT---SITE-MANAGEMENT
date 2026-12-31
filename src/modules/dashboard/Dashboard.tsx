import { Link } from 'react-router-dom';
import { AlertTriangle, Boxes, Building2, ClipboardList, FileText, HardHat, MessageSquareQuote, PackageCheck, Receipt, Scale, Truck, Wallet, CheckSquare, PackageMinus } from 'lucide-react';
import { useApp } from '../../app/session';
import { canOpen, ROLE_LABEL } from '../../app/permissions';
import * as C from '../../services/calculations';
import { pendingApprovals } from '../../services/tasks';
import { date, dateTime, money, num } from '../../services/format';
import { addDays, today } from '../../services/clock';
import { Badge, Card, Empty, NextStep, PageHeader, Stat, Table } from '../../components/common/ui';

export function Dashboard() {
  const app = useApp();
  const { db, user } = app;
  const View = { owner: Owner, partner: Partner, purchase: Purchase, engineer: Site, storekeeper: Site, accountant: Accounts, contractor: ContractorView }[user.role];
  const tasks = pendingApprovals(app.db, user);
  return (
    <>
      <PageHeader title={`Welcome, ${user.name.split(' ')[0]}`} hint={`${ROLE_LABEL[user.role]} dashboard · ${date(today())}`} />
      {tasks.length > 0 && canOpen(db, user, '/approvals') && (
        <NextStep action={<Link to="/approvals" className="rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-white">Open approvals</Link>}>
          <b>{tasks.length} item(s) need your action.</b> Latest: {tasks[0].type} – {tasks[0].no}
        </NextStep>
      )}
      <View />
    </>
  );
}
const grid = 'mb-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5';

function useNumbers() {
  const app = useApp();
  const { db, siteIds } = app;
  const mine = <T extends { siteId: string }>(a: T[]) => a.filter((x) => siteIds.includes(x.siteId));
  const orders = mine(db.orders).map((o) => ({ ...o, ...C.poProgress(db, o), source: o }));
  const stock = C.stockRows(db, siteIds);
  const stockValue = C.sum(stock, (r) => r.available * (C.previousRate(db, r.materialId) ?? app.material(r.materialId)!.rate));
  return { ...app, requests: mine(db.requests), bills: mine(db.bills), orders, open: orders.filter((o) => o.status !== 'Fully Received'), stock, stockValue };
}

function Owner() {
  const n = useNumbers();
  const { db } = n;
  const months = [...Array(6)].map((_, i) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - (5 - i)); return { key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, label: d.toLocaleString('en-GB', { month: 'short' }) }; });
  const spend = months.map((m) => ({ ...m, value: C.sum(n.orders.filter((o) => o.date.startsWith(m.key)), (o) => C.poTotals(o.source).total) }));
  const max = Math.max(1, ...spend.map((s) => s.value));
  const byCategory = Object.entries(n.orders.flatMap((o) => o.source.lines).reduce<Record<string, number>>((a, l) => { const c = n.material(l.materialId)!.category; a[c] = (a[c] ?? 0) + l.qty * l.rate; return a; }, {})).sort((a, b) => b[1] - a[1]).slice(0, 6);
  return (
    <>
      <div className={grid}>
        <Stat label="Active sites" value={db.sites.filter((s) => s.status === 'Active').length} to="/sites" icon={<Building2 size={16} />} />
        <Stat label="Purchase requests" value={n.requests.length} to="/requests" icon={<ClipboardList size={16} />} />
        <Stat label="Pending approvals" value={pendingApprovals(db, n.user).length} to="/approvals" icon={<CheckSquare size={16} />} alert />
        <Stat label="Active purchase orders" value={n.open.length} to="/orders" icon={<FileText size={16} />} />
        <Stat label="Pending deliveries (lines)" value={n.open.flatMap((o) => o.lines).filter((l) => l.pending > 0).length} to="/orders" icon={<Truck size={16} />} />
        <Stat label="Inventory value (approx.)" value={money(Math.round(n.stockValue))} to="/inventory" icon={<Boxes size={16} />} />
        <Stat label="Vendor outstanding" value={money(C.outstanding(db, 'vendor'))} to="/ledger/vendor" icon={<Wallet size={16} />} />
        <Stat label="Contractor outstanding" value={money(C.outstanding(db, 'contractor'))} to="/ledger/contractor" icon={<HardHat size={16} />} />
        <Stat label="Pending bills" value={n.bills.filter((b) => !['Approved', 'Rejected'].includes(b.status)).length} to="/bills" icon={<Receipt size={16} />} />
        <Stat label="Stock items in hand" value={n.stock.filter((r) => r.available > 0).length} to="/inventory" icon={<PackageCheck size={16} />} />
      </div>
      <div className="mb-4 grid gap-4 lg:grid-cols-3">
        <Card title="Monthly purchase spending (PO value)" className="lg:col-span-2">
          <div className="flex h-48 items-end gap-3">
            {spend.map((s) => (
              <div key={s.key} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                <span className="text-[11px] text-stone-500">{s.value ? `₹${(s.value / 100000).toFixed(1)}L` : '–'}</span>
                <div className="w-full max-w-14 rounded-t-md bg-brand" style={{ height: `${(s.value / max) * 80}%` }} title={money(s.value)} />
                <span className="text-xs font-medium text-stone-500">{s.label}</span>
              </div>
            ))}
          </div>
        </Card>
        <Card title="Purchases by category">
          {byCategory.map(([c, v]) => (
            <div key={c} className="mb-2.5 text-xs"><div className="mb-1 flex justify-between"><span>{c}</span><b>{money(v)}</b></div><div className="h-1.5 rounded bg-stone-100"><div className="h-1.5 rounded bg-gold" style={{ width: `${(v / byCategory[0][1]) * 100}%` }} /></div></div>
          ))}
        </Card>
      </div>
      <Card title="Site-wise overview" flush className="mb-4">
        <Table search={false} rows={db.sites} columns={[
          { head: 'Site', cell: (s) => <b>{s.name}</b> },
          { head: 'Open requests', right: true, cell: (s) => n.requests.filter((r) => r.siteId === s.id && !['PO Issued', 'Rejected', 'Draft'].includes(r.status)).length },
          { head: 'Open POs', right: true, cell: (s) => n.open.filter((o) => o.siteId === s.id).length },
          { head: 'Purchase value', right: true, cell: (s) => money(C.sum(n.orders.filter((o) => o.siteId === s.id), (o) => C.poTotals(o.source).total)) },
          { head: 'Materials in stock', right: true, cell: (s) => n.stock.filter((r) => r.siteId === s.id && r.available > 0).length },
          { head: 'Status', cell: (s) => <Badge>{s.status}</Badge> },
        ]} />
      </Card>
      <div className="grid gap-4 lg:grid-cols-2"><PendingList /><Recent /></div>
    </>
  );
}

function PendingList() {
  const { db, user, userName } = useApp();
  const tasks = pendingApprovals(db, user).slice(0, 7);
  return (
    <Card title="Pending approvals" flush>
      {tasks.map((t) => (
        <Link key={t.type + t.id} to={t.link} className="flex items-center justify-between gap-3 border-b border-stone-100 px-5 py-2.5 text-sm last:border-0 hover:bg-stone-50">
          <span><b className="block">{t.type}</b><span className="text-xs text-stone-400">{t.no} · {userName(t.by)}</span></span>
          <span className="text-right">{t.amount ? money(t.amount) : ''}<span className="block"><Badge>{t.status}</Badge></span></span>
        </Link>
      ))}
      {!tasks.length && <Empty text="Nothing is waiting for approval." />}
    </Card>
  );
}
function Recent() {
  const { db, userName } = useApp();
  return (
    <Card title="Recent activities & transactions" flush>
      {db.activity.slice(-7).reverse().map((a) => (
        <div key={a.id} className="border-b border-stone-100 px-5 py-2.5 text-sm last:border-0"><b>{a.action}</b> · {a.record}<span className="block text-xs text-stone-400">{a.description} — {userName(a.userId)}, {dateTime(a.at)}</span></div>
      ))}
    </Card>
  );
}

function Partner() {
  const n = useNumbers();
  return (
    <>
      <div className={grid}>
        <Stat label="Purchase approvals" value={n.requests.filter((r) => r.status === 'Partner Approval').length} to="/approvals" icon={<CheckSquare size={16} />} alert />
        <Stat label="Bill approvals" value={n.bills.filter((b) => b.status === 'Partner Approval').length} to="/bills" icon={<Receipt size={16} />} alert />
        <Stat label="Active purchase orders" value={n.open.length} to="/orders" icon={<FileText size={16} />} />
        <Stat label="Total PO value" value={money(C.sum(n.orders, (o) => C.poTotals(o.source).total))} to="/reports" icon={<Scale size={16} />} />
        <Stat label="Vendor outstanding" value={money(C.outstanding(n.db, 'vendor'))} to="/ledger/vendor" icon={<Wallet size={16} />} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2"><PendingList /><Recent /></div>
    </>
  );
}

function Purchase() {
  const n = useNumbers();
  const invited = n.db.quotations.filter((q) => ['Sourcing', 'Returned to Purchase'].includes(n.request(q.requestId)!.status));
  const sourcing = n.requests.filter((r) => ['Sourcing', 'Returned to Purchase'].includes(r.status));
  return (
    <>
      <div className={grid}>
        <Stat label="New requests" value={n.requests.filter((r) => r.status === 'Pending Review').length} to="/requests" icon={<ClipboardList size={16} />} alert />
        <Stat label="Pending quotations" value={invited.filter((q) => q.status === 'Invited').length} to="/quotations" icon={<MessageSquareQuote size={16} />} />
        <Stat label="Quotations received" value={invited.filter((q) => q.status === 'Submitted').length} to="/quotations" icon={<MessageSquareQuote size={16} />} />
        <Stat label="Comparison pending" value={sourcing.length} to="/comparison" icon={<Scale size={16} />} />
        <Stat label="Partner approvals" value={n.requests.filter((r) => r.status === 'Partner Approval').length} to="/comparison" icon={<CheckSquare size={16} />} />
        <Stat label="PO pending" value={n.requests.filter((r) => r.status === 'Approved').length} to="/comparison" icon={<FileText size={16} />} alert />
        <Stat label="Partially received POs" value={n.open.filter((o) => o.status === 'Partially Received').length} to="/orders" icon={<Truck size={16} />} />
        <Stat label="Awaiting first delivery" value={n.open.filter((o) => o.status === 'Issued').length} to="/orders" icon={<Truck size={16} />} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2"><PendingList /><Recent /></div>
    </>
  );
}

function Site() {
  const n = useNumbers();
  const { db, user } = n;
  const keeper = user.role === 'storekeeper';
  const due = n.open.map((o) => ({ ...o, expected: addDays(o.deliveryDays, new Date(o.date + 'T00:00:00')) })).sort((a, b) => a.expected.localeCompare(b.expected));
  const issues = db.issues.filter((i) => n.siteIds.includes(i.siteId));
  return (
    <>
      <div className={grid}>
        <Stat label="Required today or overdue" value={n.requests.filter((r) => r.requiredDate <= today() && !['Rejected', 'Draft'].includes(r.status) && n.orders.filter((o) => o.requestId === r.id).every((o) => o.status !== 'Fully Received')).length} to={keeper ? '/inventory' : '/requests'} icon={<AlertTriangle size={16} />} />
        <Stat label="Expected deliveries" value={due.length} to={keeper ? '/receiving' : undefined} icon={<Truck size={16} />} />
        <Stat label="Pending receiving (lines)" value={due.flatMap((o) => o.lines).filter((l) => l.pending > 0).length} to={keeper ? '/receiving' : undefined} icon={<PackageCheck size={16} />} alert />
        <Stat label="Materials available" value={n.stock.filter((r) => r.available > 0).length} to="/inventory" icon={<Boxes size={16} />} />
        <Stat label="Contractor transactions" value={issues.length} to="/issues" icon={<PackageMinus size={16} />} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Expected deliveries" flush>
          <Table search={false} size={6} rows={due} empty="No deliveries pending." columns={[
            { head: 'PO', cell: (o) => <span><b className="block">{o.no}</b><span className="text-xs text-stone-400">{n.vendorName(o.vendorId)}</span></span> },
            { head: 'Expected', cell: (o) => <span className={o.expected < today() ? 'font-semibold text-red-600' : ''}>{date(o.expected)}</span> },
            { head: 'Status', cell: (o) => <Badge>{o.status}</Badge> },
          ]} />
        </Card>
        <Card title="Available inventory" flush>
          <Table search={false} size={6} rows={n.stock.filter((r) => r.available > 0)} columns={[
            { head: 'Material', cell: (r) => <span><b className="block">{n.materialName(r.materialId)}</b><span className="text-xs text-stone-400">{n.siteName(r.siteId)}</span></span> },
            { head: 'Available', right: true, cell: (r) => `${num(r.available)} ${n.unit(r.materialId)}` },
          ]} />
        </Card>
        <Card title="Recent material issues" flush>
          <Table search={false} size={6} rows={[...issues].reverse()} empty="No material issued yet." columns={[
            { head: 'Contractor', cell: (i) => <span><b className="block">{n.contractorName(i.contractorId)}</b><span className="text-xs text-stone-400">{date(i.date)}</span></span> },
            { head: 'Material', right: true, cell: (i) => `${num(i.qty)} ${n.unit(i.materialId)} ${n.materialName(i.materialId)}` },
          ]} />
        </Card>
        {!keeper ? (
          <Card title="My site requests" flush>
            <Table search={false} size={6} rows={[...n.requests].reverse()} columns={[
              { head: 'Request', cell: (r) => <Link className="font-semibold text-brand" to={`/requests/${r.id}`}>{r.no}</Link> },
              { head: 'Required', cell: (r) => date(r.requiredDate) },
              { head: 'Status', cell: (r) => <Badge>{r.status}</Badge> },
            ]} />
          </Card>
        ) : <PendingList />}
      </div>
    </>
  );
}

function Accounts() {
  const n = useNumbers();
  const due = n.bills.filter((b) => C.billDue(n.db, b) > 0);
  return (
    <>
      <div className={grid}>
        <Stat label="Bills pending verification" value={n.bills.filter((b) => b.status === 'Pending Verification').length} to="/bills" icon={<Receipt size={16} />} alert />
        <Stat label="Bills with discrepancies" value={n.bills.filter((b) => b.status !== 'Rejected' && b.status !== 'Approved' && C.reconcile(b).issues.length).length} to="/reconciliation" icon={<AlertTriangle size={16} />} />
        <Stat label="Approved bills" value={n.bills.filter((b) => b.status === 'Approved').length} to="/bills" icon={<CheckSquare size={16} />} />
        <Stat label="Pending payments" value={money(C.sum(due, (b) => C.billDue(n.db, b)))} to="/payments" icon={<Wallet size={16} />} />
        <Stat label="Vendor outstanding" value={money(C.outstanding(n.db, 'vendor'))} to="/ledger/vendor" icon={<Wallet size={16} />} />
        <Stat label="Contractor outstanding" value={money(C.outstanding(n.db, 'contractor'))} to="/ledger/contractor" icon={<HardHat size={16} />} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <PendingList />
        <Card title="Approved bills awaiting payment" flush>
          <Table search={false} size={7} rows={due} empty="No payments are pending." columns={[
            { head: 'Bill', cell: (b) => <Link to={`/bills/${b.id}`}><b className="block text-brand">{b.no}</b><span className="text-xs text-stone-400">{n.vendorName(b.vendorId)}</span></Link> },
            { head: 'Due', right: true, cell: (b) => money(C.billDue(n.db, b)) },
          ]} />
        </Card>
      </div>
    </>
  );
}

function ContractorView() {
  const { db, user, materialName, unit, siteName } = useApp();
  const id = user.contractorId!;
  const issues = db.issues.filter((i) => i.contractorId === id).reverse();
  return (
    <>
      <div className={grid}>
        <Stat label="Material issue vouchers" value={issues.length} to="/issues" icon={<PackageMinus size={16} />} />
        <Stat label="Chargeable material value" value={money(C.sum(issues, (i) => i.qty * i.rate))} to="/ledger/contractor" icon={<Boxes size={16} />} />
        <Stat label="Balance payable to you" value={money(C.partyBalance(db, 'contractor', id))} to="/ledger/contractor" icon={<Wallet size={16} />} />
      </div>
      <Card title="Recent material received by you" flush>
        <Table search={false} rows={issues} empty="No material issued yet." columns={[
          { head: 'Date', cell: (i) => date(i.date) }, { head: 'Voucher', cell: (i) => i.no }, { head: 'Site', cell: (i) => siteName(i.siteId) },
          { head: 'Material', cell: (i) => materialName(i.materialId) }, { head: 'Quantity', right: true, cell: (i) => `${num(i.qty)} ${unit(i.materialId)}` },
        ]} />
      </Card>
    </>
  );
}
