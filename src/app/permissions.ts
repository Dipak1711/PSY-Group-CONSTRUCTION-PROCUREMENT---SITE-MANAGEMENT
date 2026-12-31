import type { DB, Level, Role, User } from '../types';

export const ROLE_LABEL: Record<Role, string> = {
  owner: 'Owner / Admin', partner: 'Partner', purchase: 'Purchase Manager', engineer: 'Site Engineer',
  storekeeper: 'Storekeeper', accountant: 'Accountant', contractor: 'Contractor',
};

/** Who may DO what. Every business action checks this, not only the menus. Owner can do everything. */
const ACTIONS = {
  'request.create': ['engineer', 'purchase'],
  'request.review': ['purchase'],
  'quote.manage': ['purchase'],
  'selection.approve': ['partner'],
  'po.create': ['purchase'],
  'grn.create': ['storekeeper'],
  'stock.adjust': ['storekeeper'],
  'issue.create': ['storekeeper'],
  'bill.create': ['accountant'],
  'bill.verify': ['accountant'],
  'bill.clarify': ['purchase', 'engineer', 'storekeeper'],
  'bill.partner': ['partner'],
  'bill.owner': [],
  'payment.create': ['accountant'],
  'payment.approve': [],
  'work.create': ['accountant'],
  'master.sites': [],
  'master.users': [],
  'master.materials': ['purchase'],
  'master.vendors': ['purchase'],
  'master.contractors': ['purchase'],
  'settings.manage': [],
} satisfies Record<string, Role[]>;
export type Action = keyof typeof ACTIONS;

/** Which pages each role can open (used by the route guard and the sidebar). */
export const PAGES: Record<string, Role[]> = {
  '/': ['partner', 'purchase', 'engineer', 'storekeeper', 'accountant', 'contractor'],
  '/requests': ['partner', 'purchase', 'engineer'],
  '/vendors': ['partner', 'purchase', 'accountant'],
  '/quotations': ['partner', 'purchase'],
  '/comparison': ['partner', 'purchase'],
  '/orders': ['partner', 'purchase', 'storekeeper', 'accountant'],
  '/receiving': ['purchase', 'storekeeper'],
  '/challans': ['purchase', 'storekeeper', 'accountant'],
  '/inventory': ['purchase', 'engineer', 'storekeeper'],
  '/issues': ['engineer', 'storekeeper', 'contractor'],
  '/contractors': ['purchase', 'storekeeper', 'accountant'],
  '/bills': ['partner', 'purchase', 'engineer', 'storekeeper', 'accountant'],
  '/reconciliation': ['partner', 'accountant'],
  '/ledger/vendor': ['partner', 'accountant'],
  '/ledger/contractor': ['partner', 'accountant', 'contractor'],
  '/payments': ['partner', 'accountant'],
  '/approvals': ['partner', 'purchase', 'engineer', 'storekeeper', 'accountant'],
  '/sites': [],
  '/materials': ['purchase'],
  '/reports': ['partner', 'purchase', 'accountant'],
  '/users': [],
  '/access': [],
  '/lists': [],
  '/settings': [],
  '/activity': ['partner', 'purchase', 'accountant'],
};

/** The page on which each action is performed. Actions not listed stay with the Owner. */
const ACTION_PAGE: Partial<Record<Action, string>> = {
  'request.create': '/requests', 'request.review': '/requests', 'quote.manage': '/quotations', 'selection.approve': '/comparison',
  'po.create': '/orders', 'grn.create': '/receiving', 'stock.adjust': '/inventory', 'issue.create': '/issues',
  'bill.create': '/bills', 'bill.verify': '/bills', 'bill.clarify': '/bills', 'bill.partner': '/bills',
  'payment.create': '/payments', 'work.create': '/ledger/contractor',
  'master.materials': '/materials', 'master.vendors': '/vendors', 'master.contractors': '/contractors', 'master.sites': '/sites',
};
/** Master data pages: the Owner may let any role edit these. Workflow pages keep their fixed approval chain. */
const MASTER_PAGES = ['/vendors', '/contractors', '/materials', '/sites'];
/** Never configurable, so nobody can give themselves more access. */
export const OWNER_PAGES = ['/users', '/access', '/lists', '/settings'];
export const CONFIG_ROLES: Role[] = (Object.keys(ROLE_LABEL) as Role[]).filter((r) => r !== 'owner');

const worksOn = (role: Role, page: string) =>
  (Object.keys(ACTION_PAGE) as Action[]).some((a) => ACTION_PAGE[a] === page && (ACTIONS[a] as Role[]).includes(role));
export const canWrite = (role: Role, page: string) => MASTER_PAGES.includes(page) || worksOn(role, page);
export const standardLevel = (role: Role, page: string): Level =>
  worksOn(role, page) ? 'write' : PAGES[page]?.includes(role) ? 'read' : 'hidden';

export function levelOf(db: DB, role: Role, page: string): Level {
  if (role === 'owner' || page === '/') return 'write';
  if (OWNER_PAGES.includes(page)) return 'hidden';
  return db.settings?.access?.[role]?.[page] ?? standardLevel(role, page);
}
/** The page a link belongs to, e.g. /bills/b1 → /bills. */
export const pageOf = (path: string) => Object.keys(PAGES).find((p) => p !== '/' && (path === p || path.startsWith(`${p}/`) || path.startsWith(`${p}?`))) ?? '/';
/** Used by the route guard, the sidebar and every link. */
export const canOpen = (db: DB, user: User, path: string) => levelOf(db, user.role, pageOf(path)) !== 'hidden';
/** Who may DO what: the role must do this job (or be granted a master page) and have Write access to its page. */
export function can(db: DB, user: User, action: Action) {
  if (user.role === 'owner') return true;
  const page = ACTION_PAGE[action];
  if (!page || levelOf(db, user.role, page) !== 'write') return false;
  return MASTER_PAGES.includes(page) || (ACTIONS[action] as Role[]).includes(user.role);
}

/** Site engineers, storekeepers and contractors only ever see their own site(s). */
export const siteIdsFor = (db: DB, user: User) =>
  ['engineer', 'storekeeper', 'contractor'].includes(user.role) ? user.siteIds : db.sites.map((s) => s.id);
