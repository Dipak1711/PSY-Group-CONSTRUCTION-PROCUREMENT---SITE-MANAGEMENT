import { LayoutDashboard, ClipboardList, Store, MessageSquareQuote, Scale, FileText, PackageCheck, Truck, Boxes, PackageMinus, HardHat, Receipt, FileCheck2, BookOpen, Wallet, CheckSquare, Building2, Layers, BarChart3, Users, Settings, History, ShieldCheck, ListOrdered, type LucideIcon } from 'lucide-react';

/** Sidebar groups and pages, also listed in Access Control. */
export const NAV: [string, [string, string, LucideIcon][]][] = [
  ['Dashboard', [['/', 'Overview', LayoutDashboard]]],
  ['Purchase Management', [['/requests', 'Material Requests', ClipboardList], ['/vendors', 'Vendors', Store], ['/quotations', 'Quotations', MessageSquareQuote], ['/comparison', 'Rate Comparison', Scale], ['/orders', 'Purchase Orders', FileText]]],
  ['Site Management', [['/receiving', 'Material Receiving', PackageCheck], ['/challans', 'Delivery Challans', Truck], ['/inventory', 'Site Inventory', Boxes], ['/issues', 'Material Issue', PackageMinus], ['/contractors', 'Contractors', HardHat]]],
  ['Accounts', [['/bills', 'Vendor Bills', Receipt], ['/reconciliation', 'Bill Reconciliation', FileCheck2], ['/ledger/vendor', 'Vendor Ledger', BookOpen], ['/ledger/contractor', 'Contractor Ledger', BookOpen], ['/payments', 'Payments', Wallet]]],
  ['Management', [['/approvals', 'Approvals', CheckSquare], ['/sites', 'Sites', Building2], ['/materials', 'Materials', Layers], ['/reports', 'Reports', BarChart3], ['/activity', 'Activity History', History]]],
  ['Settings', [['/users', 'User Management', Users], ['/access', 'Access Control', ShieldCheck], ['/lists', 'Drop-down Lists', ListOrdered], ['/settings', 'Company & Backup', Settings]]],
];
