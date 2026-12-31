import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Bell, LogOut, Menu, ChevronRight, LayoutDashboard, ShoppingBag, Warehouse, BookOpen, Briefcase, Settings, type LucideIcon } from 'lucide-react';
import { useApp } from './session';
import { canOpen, pageOf, ROLE_LABEL } from './permissions';
import { NAV } from './nav';
import { GlobalSearch } from './GlobalSearch';
import { commit } from '../services/storage';
import { markRead } from '../services/actions/masters';
import { dateTime } from '../services/format';
import { pendingApprovals } from '../services/tasks';

const GROUP_ICONS: Record<string, LucideIcon> = {
  Dashboard: LayoutDashboard, 'Purchase Management': ShoppingBag, 'Site Management': Warehouse, Accounts: BookOpen, Management: Briefcase, Settings,
};

export function Layout({ children, onLogout }: { children: ReactNode; onLogout: () => void }) {
  const { db, user, siteIds } = useApp();
  const [menu, setMenu] = useState(false);
  const [bell, setBell] = useState(false);
  const { pathname } = useLocation();
  const go = useNavigate();
  useEffect(() => { setMenu(false); setBell(false); window.scrollTo(0, 0); }, [pathname]);

  const mine = db.notifications.filter((n) => n.roles.includes(user.role) && (!n.siteId || siteIds.includes(n.siteId)) && canOpen(db, user, n.link)).reverse();
  const unread = mine.filter((n) => !n.readBy.includes(user.id));
  const waiting = pendingApprovals(db, user).length;
  const page = pageOf(pathname);
  const groups = NAV.map(([group, items]) => ({ group, items: items.filter(([to]) => canOpen(db, user, to)) })).filter((g) => g.items.length);
  const current = NAV.flatMap(([group, items]) => items.map(([to, label]) => ({ group, to, label }))).find((i) => i.to === page);
  // One drop-down group is open at a time: the current page's, unless another is clicked.
  const [opened, setOpened] = useState<string | null>(null);
  const openGroup = opened ?? current?.group ?? '';
  useEffect(() => setOpened(null), [pathname]);
  const read = (ids: string[]) => commit((d) => markRead(d, user, ids));

  return (
    <div className="min-h-screen lg:pl-68">
      {menu && <div className="fixed inset-0 z-30 bg-stone-900/30 lg:hidden" onClick={() => setMenu(false)} />}
      <aside className={`fixed inset-y-0 left-0 z-40 flex w-68 flex-col border-r border-stone-200 bg-white transition-transform lg:translate-x-0 ${menu ? '' : '-translate-x-full'}`}>
        <div className="flex h-16 items-center border-b border-stone-100 px-5"><img src="/logo.svg" alt="PSY Group" className="h-11" /></div>
        <nav className="flex-1 overflow-y-auto px-3 py-3">
          {groups.map(({ group, items }) => {
            const Icon = GROUP_ICONS[group] ?? LayoutDashboard;
            const tile = 'grid h-[30px] w-[30px] flex-none place-items-center rounded-lg';
            const head = 'mb-1 flex min-h-[42px] w-full items-center gap-2.5 rounded-[10px] px-2.5 py-1.5 text-left text-[13.5px] font-semibold';
            if (group === 'Dashboard') return (
              <NavLink key={group} to="/" end className={({ isActive }) => `${head} ${isActive ? 'bg-brand text-white' : 'text-ink hover:bg-stone-100'}`}>
                {({ isActive }) => <><i className={`${tile} ${isActive ? 'bg-white/20' : 'bg-brand/10 text-brand'}`}><Icon size={17} /></i>Dashboard</>}
              </NavLink>
            );
            const open = openGroup === group;
            const badge = waiting > 0 && items.some(([to]) => to === '/approvals');
            return (
              <div key={group}>
                <button type="button" aria-expanded={open} onClick={() => setOpened(open ? '' : group)} className={`${head} ${open ? 'bg-brand/10 text-brand' : 'text-ink hover:bg-stone-100'}`}>
                  <i className={`${tile} text-brand ${open ? 'bg-white' : 'bg-brand/10'}`}><Icon size={17} /></i>
                  <span className="min-w-0 flex-1 truncate">{group}</span>
                  {badge && !open && <span className="h-2 w-2 rounded-full bg-amber-400" />}
                  <ChevronRight size={16} className={`flex-none text-stone-400 transition-transform ${open ? 'rotate-90' : ''}`} />
                </button>
                {open && (
                  <div className="mb-2 ml-6 border-l-2 border-stone-200 pl-3">
                    {items.map(([to, label, ItemIcon]) => (
                      <NavLink key={to} to={to} className={({ isActive }) => `flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium ${isActive ? 'bg-brand text-white' : 'text-stone-600 hover:bg-stone-100'}`}>
                        <ItemIcon size={16} />{label}
                        {to === '/approvals' && waiting > 0 && <span className="ml-auto rounded-full bg-amber-400 px-1.5 text-[11px] font-bold text-stone-900">{waiting}</span>}
                      </NavLink>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
        <div className="border-t border-stone-100 p-3 text-center text-[11px] text-stone-400">{db.demo && 'Demo data · for presentation'}</div>
      </aside>

      <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-stone-200 bg-white/95 px-4 backdrop-blur sm:px-6">
        <button className="rounded p-1.5 text-stone-600 lg:hidden" aria-label="Open menu" onClick={() => setMenu(true)}><Menu /></button>
        <div className="min-w-0 flex-1"><GlobalSearch /></div>
        <div className="relative">
          <button aria-label="Notifications" onClick={() => setBell(!bell)} className="relative rounded-lg p-2 text-stone-600 hover:bg-stone-100">
            <Bell size={19} />
            {unread.length > 0 && <span className="absolute top-0.5 right-0.5 min-w-4 rounded-full bg-brand px-1 text-[10px] font-bold text-white">{unread.length}</span>}
          </button>
          {bell && (
            <div className="absolute right-0 mt-2 w-80 max-w-[85vw] rounded-xl border border-stone-200 bg-white shadow-xl">
              <div className="flex items-center justify-between border-b border-stone-100 px-4 py-2.5 text-sm font-semibold">Notifications{unread.length > 0 && <button className="text-xs text-brand" onClick={() => read(unread.map((n) => n.id))}>Mark all read</button>}</div>
              <ul className="max-h-96 overflow-y-auto">
                {mine.slice(0, 25).map((n) => (
                  <li key={n.id}><button onClick={() => { read([n.id]); setBell(false); go(n.link); }} className={`block w-full border-b border-stone-50 px-4 py-2.5 text-left text-sm hover:bg-stone-50 ${n.readBy.includes(user.id) ? 'text-stone-400' : 'font-medium text-ink'}`}>{n.text}<span className="block text-[11px] font-normal text-stone-400">{dateTime(n.at)}</span></button></li>
                ))}
                {!mine.length && <li className="px-4 py-6 text-center text-sm text-stone-400">No notifications</li>}
              </ul>
            </div>
          )}
        </div>
        <span className="hidden h-9 w-9 items-center justify-center rounded-full bg-brand/10 text-xs font-bold text-brand sm:flex">{user.name.split(' ').map((w) => w[0]).join('').slice(0, 2)}</span>
        <div className="hidden sm:block"><p className="text-sm font-semibold text-ink">{user.name}</p><p className="text-xs text-stone-400">{ROLE_LABEL[user.role]}</p></div>
        <button onClick={onLogout} title="Log out / switch role" aria-label="Log out" className="rounded-lg p-2 text-stone-500 hover:bg-stone-100 hover:text-brand"><LogOut size={18} /></button>
      </header>
      <main className="mx-auto max-w-[1500px] p-4 sm:p-6">
        {current && page !== '/' && (
          <nav aria-label="Breadcrumb" className="mb-3 flex flex-wrap items-center gap-1 text-xs text-stone-400">
            <Link to="/" className="font-medium text-brand hover:underline">Home</Link><ChevronRight size={12} /><span>{current.group}</span><ChevronRight size={12} />
            {pathname === page ? <span className="text-stone-600">{current.label}</span> : <Link to={page} className="hover:text-brand">{current.label}</Link>}
          </nav>
        )}
        {children}
      </main>
    </div>
  );
}
