export type Role = 'owner' | 'partner' | 'purchase' | 'engineer' | 'storekeeper' | 'accountant' | 'contractor';
export type ActiveStatus = 'Active' | 'Inactive';

export interface User { id: string; name: string; username: string; password: string; role: Role; siteIds: string[]; contractorId?: string; status: ActiveStatus }
export interface Site { id: string; code: string; name: string; address: string; manager: string; engineerId: string; storekeeperId: string; status: ActiveStatus }
export interface Material { id: string; code: string; name: string; category: string; unit: string; description: string; rate: number; gst: number; status: ActiveStatus }
export interface Vendor { id: string; name: string; contact: string; phone: string; whatsapp: string; email: string; address: string; gstin: string; categories: string[]; terms: string; status: ActiveStatus }
export interface Contractor { id: string; name: string; phone: string; siteId: string; category: string; address: string; opening: number; status: ActiveStatus }
export interface RateHistory { id: string; vendorId: string; materialId: string; rate: number; date: string; source: string; userId: string }
export interface Event { at: string; userId: string; action: string; remarks: string }

export type RequestStatus = 'Draft' | 'Pending Review' | 'Returned' | 'Rejected' | 'Sourcing' | 'Partner Approval' | 'Returned to Purchase' | 'Approved' | 'PO Issued';
export interface RequestItem { id: string; materialId: string; qty: number; method?: 'fixed' | 'quote' }
export interface PurchaseRequest {
  id: string; no: string; siteId: string; date: string; requiredDate: string; priority: 'Normal' | 'Urgent'; remarks: string;
  status: RequestStatus; requestedBy: string; items: RequestItem[]; awards: Record<string, string>; history: Event[];
}
export interface QuoteLine { itemId: string; rate: number; gst: number; fixed: boolean }
export interface Quotation {
  id: string; token: string; requestId: string; vendorId: string; status: 'Invited' | 'Submitted'; validUntil: string;
  lines: QuoteLine[]; discountPct: number; transport: number; deliveryDays: number; remarks: string;
  submittedAt?: string; via?: 'link' | 'manual' | 'fixed'; sharedAt?: string; allowRevision: boolean; revision: number;
}
export interface POLine { id: string; itemId: string; materialId: string; qty: number; rate: number; gst: number }
export interface PurchaseOrder {
  id: string; no: string; date: string; requestId: string; vendorId: string; siteId: string; lines: POLine[];
  discountPct: number; transport: number; deliveryDays: number; terms: string; remarks: string; approvedBy: string; createdBy: string;
}
export interface Receipt {
  id: string; no: string; poId: string; siteId: string; date: string; challanNo: string; vehicle: string; fileId?: string; fileName?: string;
  remarks: string; userId: string; exceptionReason?: string; lines: { poLineId: string; materialId: string; qty: number }[];
}
export interface StockEntry { id: string; siteId: string; materialId: string; type: 'Opening' | 'Adjustment'; qty: number; date: string; remarks: string; userId: string }
export interface Issue {
  id: string; no: string; siteId: string; contractorId: string; materialId: string; qty: number; rate: number; date: string;
  purpose: string; remarks: string; authorizedBy: string; userId: string;
}
export type BillStatus = 'Pending Verification' | 'Clarification' | 'Clarified' | 'Partner Approval' | 'Owner Approval' | 'Approved' | 'Rejected';
export interface BillLine { poLineId: string; materialId: string; invQty: number; invRate: number; invGst: number; qty: number; poRate: number; poGst: number; receivedQty: number }
export interface Bill {
  id: string; no: string; vendorId: string; poId: string; siteId: string; invoiceNo: string; invoiceDate: string; fileId?: string; fileName?: string;
  lines: BillLine[]; discountPct: number; poTransport: number; otherCharges: number; invoiceTotal: number;
  status: BillStatus; exception: boolean; approvedAt?: string; createdBy: string; history: Event[];
}
export interface Payment {
  id: string; no: string; partyType: 'vendor' | 'contractor'; partyId: string; siteId: string; billId?: string; date: string; amount: number;
  mode: string; ref: string; remarks: string; advance: boolean; status: 'Posted' | 'Pending Approval' | 'Rejected'; userId: string; history: Event[];
}
export interface WorkEntry { id: string; no: string; contractorId: string; siteId: string; date: string; amount: number; description: string; userId: string }
export interface Notification { id: string; at: string; text: string; link: string; roles: Role[]; siteId?: string; readBy: string[] }
export interface Activity { id: string; at: string; userId: string; action: string; record: string; description: string }

export type Level = 'hidden' | 'read' | 'write';
/** Owner's choices. Optional, so data saved before this existed still loads. */
export interface AppSettings { access?: Partial<Record<Role, Record<string, Level>>>; lists?: Record<string, string[]> }

export interface DB {
  settings?: AppSettings;
  version: number; demo: boolean; counters: Record<string, number>;
  users: User[]; sites: Site[]; materials: Material[]; vendors: Vendor[]; contractors: Contractor[]; rates: RateHistory[];
  requests: PurchaseRequest[]; quotations: Quotation[]; orders: PurchaseOrder[]; receipts: Receipt[]; stock: StockEntry[]; issues: Issue[];
  bills: Bill[]; payments: Payment[]; works: WorkEntry[]; notifications: Notification[]; activity: Activity[];
}
