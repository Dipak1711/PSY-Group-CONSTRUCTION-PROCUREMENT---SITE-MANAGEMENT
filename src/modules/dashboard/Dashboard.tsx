import { Link } from 'react-router-dom';
import { CountUp, OTHER, SERIES } from './charts';
import './dashboard.css';
import { AlertTriangle, ArrowUpRight, ChevronRight, Plus, TrendingUp, Boxes, ClipboardList, FileText, HardHat, MessageSquareQuote, PackageCheck, Receipt, Scale, Truck, Wallet, CheckSquare, PackageMinus } from 'lucide-react';
import { useApp } from '../../app/session';
import { ROLE_LABEL } from '../../app/permissions';
import * as C from '../../services/calculations';
import { pendingApprovals } from '../../services/tasks';
import { date, dateTime, money, num } from '../../services/format';
import { addDays, today } from '../../services/clock';
import { Badge, Card, Empty, PageHeader, Stat, Table } from '../../components/common/ui';

export function Dashboard() {
  const app = useApp();
  const { user } = app;
  const View = { owner: Owner, partner: Partner, purchase: Purchase, engineer: Site, storekeeper: Site, accountant: Accounts, contractor: ContractorView }[user.role];
  return (
    <>
      {user.role !== 'owner' && <PageHeader title={`Welcome, ${user.name.split(' ')[0]}`} hint={`${ROLE_LABEL[user.role]} dashboard · ${date(today())}`} />}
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

const Kpi = ({ to, tone, icon, label, value, format, sub }: { to: string; tone: string; icon: React.ReactNode; label: string; value: number; format?: (n: number) => string; sub: React.ReactNode }) => (
  <Link to={to} className={`dash-kpi ${tone}`}><i>{icon}</i><div><span>{label}</span><b><CountUp value={value} format={format} /></b><small>{sub}</small></div></Link>
);
const Box = ({ title, to, link, children, flush }: { title: string; to?: string; link?: string; children: React.ReactNode; flush?: boolean }) => (
  <section className="card"><div className="card-head"><h2>{title}</h2>{to && <Link to={to}>{link}</Link>}</div>{flush ? children : <div className="card-body">{children}</div>}</section>
);

/** The business on one screen. Every figure comes from stored records and opens the matching page. */
function Owner() {
  const n = useNumbers();
  const { db, user, vendorName } = n;
  const value = (orders: typeof n.orders) => C.sum(orders, (o) => C.poTotals(o.source).total);
  /** Share of the ordered material (by value) that has arrived at site. */
  const delivered = (orders: typeof n.orders) => {
    const lines = orders.flatMap((o) => o.lines);
    const ordered = C.sum(lines, (l) => l.qty * l.rate);
    return ordered ? Math.floor((C.sum(lines, (l) => Math.min(l.received, l.qty) * l.rate) / ordered) * 100) : 0;
  };
  const rupees = (v: number) => money(Math.round(v));
  const short = (v: number) => (v >= 1e7 ? `₹${(v / 1e7).toFixed(2)} Cr` : v >= 1e5 ? `₹${(v / 1e5).toFixed(2)} L` : rupees(v));

  const posted = db.payments.filter((p) => p.status === 'Posted');
  const months = [...Array(6)].map((_, i) => {
    const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - (5 - i));
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    return { key, label: d.toLocaleString('en-GB', { month: 'short' }), purchases: value(n.orders.filter((o) => o.date.startsWith(key))), payments: C.sum(posted.filter((p) => p.date.startsWith(key)), (p) => p.amount) };
  });
  const max = Math.max(1, ...months.flatMap((m) => [m.purchases, m.payments]));

  const due = Math.max(0, C.outstanding(db, 'vendor'));
  const contractorDue = C.outstanding(db, 'contractor');
  const tasks = pendingApprovals(db, user);
  const status = (...s: string[]) => n.requests.filter((r) => s.includes(r.status)).length;
  const toPay = n.bills.filter((b) => C.billDue(db, b) > 0).length;
  const billsToCheck = n.bills.filter((b) => !['Approved', 'Rejected'].includes(b.status)).length;

  // The path a purchase takes, with what is waiting at each step right now.
  const flow: [string, number, string, React.ReactNode][] = [
    ['Requests to review', status('Pending Review'), '/requests', <ClipboardList size={19} />],
    ['In quotation', status('Sourcing', 'Returned to Purchase'), '/quotations', <MessageSquareQuote size={19} />],
    ['Partner approval', status('Partner Approval'), '/comparison', <CheckSquare size={19} />],
    ['Material to receive', n.open.length, '/orders', <Truck size={19} />],
    ['Bills to check', billsToCheck, '/bills', <Receipt size={19} />],
    ['Payments to make', toPay, '/payments', <Wallet size={19} />],
  ];

  const late = n.open.filter((o) => addDays(o.deliveryDays, new Date(o.date + 'T00:00:00')) < today()).length;
  const attention = [
    { count: late, text: 'Late deliveries', to: '/orders', tone: 'red' },
    { count: n.bills.filter((b) => b.status === 'Clarification').length, text: 'Bills held for clarification', to: '/bills', tone: 'red' },
    { count: tasks.length, text: 'Approvals waiting', to: '/approvals', tone: 'amber' },
    { count: status('Approved'), text: 'Purchase orders to generate', to: '/comparison', tone: 'amber' },
    { count: status('Pending Review'), text: 'New material requests', to: '/requests', tone: 'blue' },
    { count: toPay, text: 'Approved bills to pay', to: '/payments', tone: 'blue' },
  ].filter((a) => a.count > 0);

  const categories = Object.entries(n.orders.flatMap((o) => o.source.lines).reduce<Record<string, number>>((a, l) => { const c = n.material(l.materialId)!.category; a[c] = (a[c] ?? 0) + l.qty * l.rate; return a; }, {})).sort((a, b) => b[1] - a[1]);
  const bought = C.sum(categories, (c) => c[1]) || 1;
  const top = categories.slice(0, 4).map(([label, v], i) => ({ label, value: v, color: SERIES[i] }));
  const slices = categories.length > 4 ? [...top, { label: 'Other', value: C.sum(categories.slice(4), (c) => c[1]), color: OTHER }] : top;
  let start = 0;

  const byVendor = new Map<string, number>();
  for (const o of n.orders) byVendor.set(o.vendorId, (byVendor.get(o.vendorId) ?? 0) + C.poTotals(o.source).total);
  const vendors = [...byVendor].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const hour = new Date().getHours();

  return (
    <div className="dash">
      <div className="dash-head">
        <div><h1 className="text-xl font-bold tracking-tight text-ink">Good {hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'}, {user.name.split(' ')[0]}</h1><p className="text-sm text-stone-500">Project overview as on {date(today())}</p></div>
        <div className="flex flex-wrap gap-2">
          <Link to="/requests/new" className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-dark"><Plus size={15} />Material request</Link>
          <Link to="/payments" className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"><Plus size={15} />Payment</Link>
        </div>
      </div>

      <div className="dash-kpis">
        <Kpi to="/orders" tone="" icon={<TrendingUp size={20} />} label="Total purchases" value={Math.round(value(n.orders))} format={short} sub={`${short(months[5].purchases)} this month`} />
        <Kpi to="/ledger/vendor" tone="red" icon={<ArrowUpRight size={20} />} label="Vendor outstanding" value={Math.round(due)} format={short} sub={`${toPay} approved bill(s) to pay`} />
        <Kpi to="/ledger/contractor" tone="amber" icon={<HardHat size={20} />} label="Contractor outstanding" value={Math.round(contractorDue)} format={short} sub={`${db.contractors.filter((c) => c.status === 'Active').length} active contractors`} />
        <Kpi to="/inventory" tone="green" icon={<Boxes size={20} />} label="Stock value" value={Math.round(n.stockValue)} format={short} sub={`${n.stock.filter((r) => r.available > 0).length} items in hand`} />
      </div>

      <Box title="Where the work stands">
        <div className="dash-flow">
          {flow.map(([label, count, to, icon], i) => (
            <Link key={label} to={to} className={count ? 'busy' : ''} style={{ '--i': i } as React.CSSProperties}><i>{icon}</i><b className="text-ink">{count}</b><span>{label}</span></Link>
          ))}
        </div>
      </Box>

      <div className="dash-row wide-left">
        <Box title="Purchases and payments — last 6 months" to="/reports" link="Full report">
          <div className="mb-2 flex justify-end gap-4 text-xs text-stone-500">
            <span className="flex items-center gap-1.5"><i className="size-2 rounded-full bg-[#8c2f39]" />Purchases</span>
            <span className="flex items-center gap-1.5"><i className="size-2 rounded-full bg-[#e08a2c]" />Payments</span>
          </div>
          <div className="dash-bars" role="img" aria-label={months.map((m) => `${m.label}: purchases ${rupees(m.purchases)}, payments ${rupees(m.payments)}`).join('; ')}>
            {months.map((m, i) => (
              <div key={m.key} style={{ '--i': i } as React.CSSProperties}>
                <span className="tip"><b>{m.label}</b><br />Purchases {rupees(m.purchases)}<br />Payments {rupees(m.payments)}</span>
                <div className="pair">
                  <i style={{ height: `${(m.purchases / max) * 88}%`, background: 'linear-gradient(#b4515d, #7a2a32)' }} />
                  <i style={{ height: `${(m.payments / max) * 88}%`, background: 'linear-gradient(#ffc078, #e08a2c)' }} />
                </div>
                <span className="month">{m.label}</span>
              </div>
            ))}
          </div>
        </Box>
        <Box title="Needs your attention" flush>
          {attention.length ? <ul className="dash-todo">{attention.map((a) => <li key={a.text}><Link to={a.to}><b className={a.tone}>{a.count}</b><span>{a.text}</span><ChevronRight size={15} /></Link></li>)}</ul> : <Empty text="Nothing needs attention." />}
        </Box>
      </div>

      <div className="dash-row">
        <Box title="Project sites — material delivered" to="/sites" link="All sites">
          <ul className="dash-top">
            {db.sites.filter((s) => s.status === 'Active').map((s) => {
              const orders = n.orders.filter((o) => o.siteId === s.id), percent = delivered(orders);
              return (
                <li key={s.id}><Link to="/sites" className="!py-2.5"><i>{s.code.slice(-1)}</i><span>{s.name}<small className="block !font-normal">{rupees(value(orders))} · {n.open.filter((o) => o.siteId === s.id).length} open PO</small></span><b>{percent}%</b><div className="meter"><div style={{ width: `${percent}%` }} /></div></Link></li>
              );
            })}
          </ul>
        </Box>
        <Box title="Purchases by category" to="/reports" link="Details">
          <div className="dash-donut">
            <div className="relative">
              <svg viewBox="0 0 100 100" className="mx-auto size-[190px] -rotate-90" role="img" aria-label={slices.map((c) => `${c.label} ${rupees(c.value)}`).join(', ')}>
                {slices.map((c) => {
                  const length = (c.value / bought) * 263.9, offset = -start;
                  start += length;
                  return <circle key={c.label} className="slice" cx="50" cy="50" r="42" fill="none" stroke={c.color} strokeWidth="13" strokeDasharray={`${Math.max(0.5, length - 1.2)} 263.9`} strokeDashoffset={offset}><title>{`${c.label}: ${rupees(c.value)}`}</title></circle>;
                })}
              </svg>
              <div className="total"><b>{short(categories.length ? bought : 0)}</b><small>Before GST</small></div>
            </div>
            <ul className="dash-key">{slices.map((c) => <li key={c.label}><div><i style={{ background: c.color }} /><span>{c.label}</span><b>{short(c.value)}</b></div></li>)}</ul>
          </div>
        </Box>
      </div>

      <div className="dash-row">
        <Box title="Top vendors" to="/vendors" link="All vendors">
          {vendors.length ? <ul className="dash-top">{vendors.map(([id, v], i) => <li key={id}><Link to="/vendors"><i>{i + 1}</i><span>{vendorName(id)}</span><b>{short(v)}</b><div className="meter"><div style={{ width: `${(v / vendors[0][1]) * 100}%` }} /></div></Link></li>)}</ul> : <Empty text="No purchases yet." />}
        </Box>
        <Box title="Latest purchase orders" to="/orders" link="All orders" flush>
          <ul className="pb-2">
            {[...n.orders].reverse().slice(0, 5).map((o) => (
              <li key={o.id} className="border-b border-stone-100 last:border-0">
                <Link to={`/orders/${o.id}`} className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-stone-50">
                  <span className="min-w-0"><b className="block truncate text-[13px] text-ink">{vendorName(o.vendorId)}</b><small>{o.no} · {rupees(C.poTotals(o.source).total)}</small></span>
                  <Badge>{o.status}</Badge>
                </Link>
              </li>
            ))}
          </ul>
        </Box>
      </div>
    </div>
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
