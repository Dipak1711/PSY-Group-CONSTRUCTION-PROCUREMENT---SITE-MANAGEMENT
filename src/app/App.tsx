import { useState, type ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useDB } from '../services/storage';
import { can, canOpen, type Action } from './permissions';
import { UserContext, useApp } from './session';
import { Layout } from './Layout';
import { Login } from '../modules/auth/Login';
import { VendorQuote } from '../modules/purchase/VendorQuote';
import { Dashboard } from '../modules/dashboard/Dashboard';
import { Requests, RequestForm, RequestDetail } from '../modules/purchase/Requests';
import { Quotations, ComparisonList, Comparison } from '../modules/purchase/Quotations';
import { Orders, OrderDetail } from '../modules/purchase/Orders';
import { Receiving, Challans } from '../modules/site/Receiving';
import { Inventory } from '../modules/site/Inventory';
import { Issues } from '../modules/site/Issues';
import { Bills, BillDetail, Reconciliation } from '../modules/accounts/Bills';
import { Ledger } from '../modules/accounts/Ledger';
import { Payments } from '../modules/accounts/Payments';
import { Masters } from '../modules/management/Masters';
import { Approvals } from '../modules/management/Approvals';
import { Reports } from '../modules/management/Reports';
import { Settings, ActivityLog } from '../modules/management/Settings';
import { AccessControl } from '../modules/management/AccessControl';
import { DropdownLists } from '../modules/management/DropdownLists';

const SESSION = 'psy-erp.user'; // per tab, so different roles can be shown side by side

/** Route-level permission check. */
function Guard({ page, action, children }: { page: string; action?: Action; children: ReactNode }) {
  const { db, user } = useApp();
  if (canOpen(db, user, page) && (!action || can(db, user, action))) return children;
  return <div className="mx-auto mt-20 max-w-md text-center"><ShieldAlert className="mx-auto mb-3 text-brand" size={40} /><h1 className="text-lg font-bold">Access restricted</h1><p className="mt-1 text-sm text-stone-500">Your role does not have permission to open this page.</p></div>;
}

export default function App() {
  const db = useDB();
  const [userId, setUserId] = useState(() => sessionStorage.getItem(SESSION));
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const user = db.users.find((u) => u.id === userId && u.status === 'Active');
  const login = (id: string | null) => { id ? sessionStorage.setItem(SESSION, id) : sessionStorage.removeItem(SESSION); setUserId(id); };

  if (pathname.startsWith('/quote/')) return <Routes key={pathname}><Route path="/quote/:token" element={<VendorQuote />} /></Routes>;
  if (!user) return <Login onLogin={(id) => { navigate('/', { replace: true }); login(id); }} />;

  const page = (path: string, el: ReactNode, key = path, action?: Action) => <Route key={key} path={key} element={<Guard page={path} action={action}>{el}</Guard>} />;
  return (
    <UserContext.Provider value={user}>
      <Layout onLogout={() => login(null)}>
        {/* keyed so form state never carries over from one record to another */}
        <Routes key={pathname}>
          {page('/', <Dashboard />)}
          {page('/requests', <Requests />)}
          {page('/requests', <RequestForm />, '/requests/new', 'request.create')}
          {page('/requests', <RequestForm />, '/requests/:id/edit', 'request.create')}
          {page('/requests', <RequestDetail />, '/requests/:id')}
          {page('/quotations', <Quotations />)}
          {page('/comparison', <ComparisonList />)}
          {page('/comparison', <Comparison />, '/comparison/:id')}
          {page('/orders', <Orders />)}
          {page('/orders', <OrderDetail />, '/orders/:id')}
          {page('/receiving', <Receiving />)}
          {page('/challans', <Challans />)}
          {page('/inventory', <Inventory />)}
          {page('/issues', <Issues />)}
          {page('/bills', <Bills />)}
          {page('/bills', <BillDetail />, '/bills/:id')}
          {page('/reconciliation', <Reconciliation />)}
          {page('/ledger/vendor', <Ledger key="v" type="vendor" />)}
          {page('/ledger/contractor', <Ledger key="c" type="contractor" />)}
          {page('/payments', <Payments />)}
          {page('/approvals', <Approvals />)}
          {page('/vendors', <Masters key="vendors" kind="vendors" />)}
          {page('/contractors', <Masters key="contractors" kind="contractors" />)}
          {page('/sites', <Masters key="sites" kind="sites" />)}
          {page('/materials', <Masters key="materials" kind="materials" />)}
          {page('/users', <Masters key="users" kind="users" />)}
          {page('/reports', <Reports />)}
          {page('/access', <AccessControl />)}
          {page('/lists', <DropdownLists />)}
          {page('/settings', <Settings />)}
          {page('/activity', <ActivityLog />)}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Layout>
    </UserContext.Provider>
  );
}
