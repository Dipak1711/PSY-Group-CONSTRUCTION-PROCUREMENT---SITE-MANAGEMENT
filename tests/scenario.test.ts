import { describe, expect, it } from 'vitest';
import { seed } from '../src/data/seed';
import * as C from '../src/services/calculations';
import * as P from '../src/services/actions/purchase';
import * as S from '../src/services/actions/site';
import * as A from '../src/services/actions/accounts';
import { addDays, today } from '../src/services/clock';
import type { DB } from '../src/types';

const users = (db: DB) => Object.fromEntries(db.users.map((u) => [u.username, u]));
const last = <T,>(a: T[]) => a[a.length - 1];
const quoteInput = (db: DB, rid: string, rates: number[], gst = 18) => ({
  lines: db.requests.find((r) => r.id === rid)!.items.map((i, n) => ({ itemId: i.id, rate: rates[n], gst })),
  discountPct: 0, transport: 0, deliveryDays: 3, remarks: '', validUntil: addDays(5),
});

describe('seed data', () => {
  const db = seed();
  it('is populated and consistent', () => {
    expect(db.sites).toHaveLength(3);
    expect(db.materials).toHaveLength(20);
    expect(db.orders.length).toBeGreaterThan(8);
    expect(C.stockRows(db, ['s1', 's2', 's3']).every((r) => r.available >= 0)).toBe(true);
    expect(C.outstanding(db, 'vendor')).toBeGreaterThan(0);
    for (const status of ['Pending Verification', 'Clarification', 'Approved']) expect(db.bills.some((b) => b.status === status)).toBe(true);
  });
});

describe('end-to-end purchase to payment', () => {
  const db = seed();
  const u = users(db);
  let rid = '', poId = '', billId = '';
  const startStock = C.available(db, 's1', 'm1');

  it('request → four quotations → comparison', () => {
    const input = { siteId: 's1', requiredDate: addDays(7), priority: 'Normal' as const, remarks: '', items: [{ materialId: 'm1', qty: 200 }] };
    rid = P.saveRequest(db, u.engineer, input, true);
    expect(() => P.saveRequest(db, u.engineer, { ...input, id: rid }, true)).toThrow(/already submitted/);
    expect(() => P.saveRequest(db, u.engineer, { ...input, siteId: 's2' }, true)).toThrow(/not assigned/);
    const item = db.requests.find((r) => r.id === rid)!.items[0];
    P.startSourcing(db, u.purchase, rid, [{ itemId: item.id, method: 'quote', vendorIds: ['v1', 'v2', 'v3', 'v4'] }], addDays(5));
    const quotes = C.quotesFor(db, rid);
    [250, 280, 270].forEach((rate, i) => P.submitQuoteByToken(db, quotes[i].token, quoteInput(db, rid, [rate])));
    expect(() => P.submitQuoteByToken(db, quotes[0].token, quoteInput(db, rid, [1]))).toThrow(/already been submitted/);
    const cmp = C.compare(db, db.requests.find((r) => r.id === rid)!);
    expect(cmp.lowest!.quote.vendorId).toBe('v1');
    expect(cmp.lowest!.total).toBe(59000);
    expect(cmp.vendors.filter((v) => !v.complete)).toHaveLength(1); // missing quotation is visible
  });

  it('partner approval is required before the PO', () => {
    expect(() => P.generatePOs(db, u.purchase, rid)).toThrow(/Partner approval/);
    P.sendToPartner(db, u.purchase, rid);
    const item = db.requests.find((r) => r.id === rid)!.items[0];
    expect(() => P.decideSelection(db, u.purchase, rid, 'approve', { [item.id]: 'v1' }, '')).toThrow(/permission/);
    expect(() => P.decideSelection(db, u.partner, rid, 'approve', { [item.id]: 'v4' }, '')).toThrow(/who has quoted/);
    P.decideSelection(db, u.partner, rid, 'approve', { [item.id]: 'v1' }, 'OK');
    [poId] = P.generatePOs(db, u.purchase, rid);
    expect(() => P.generatePOs(db, u.purchase, rid)).toThrow(/already generated/);
  });

  it('partial receipt, stock and issue', () => {
    const po = db.orders.find((o) => o.id === poId)!;
    const base = { poId, date: today(), vehicle: 'GJ18X1', remarks: '' };
    expect(() => S.receiveMaterial(db, u.store, { ...base, challanNo: 'T1', qty: { [po.lines[0].id]: 201 } })).toThrow(/pending/);
    S.receiveMaterial(db, u.store, { ...base, challanNo: 'T1', qty: { [po.lines[0].id]: 180 } });
    expect(() => S.receiveMaterial(db, u.store, { ...base, challanNo: 't1', qty: { [po.lines[0].id]: 5 } })).toThrow(/already recorded/);
    expect(C.poProgress(db, po).lines[0].pending).toBe(20);
    expect(C.poProgress(db, po).status).toBe('Partially Received');
    expect(C.available(db, 's1', 'm1')).toBe(startStock + 180);
    const issue = { siteId: 's1', contractorId: 'c1', materialId: 'm1', qty: 100, rate: 0, date: today(), purpose: 'Wiring', remarks: '', authorizedBy: 'HP' };
    expect(() => S.issueMaterial(db, u.store, { ...issue, qty: 500 })).toThrow(/negative/);
    S.issueMaterial(db, u.store, issue);
    expect(C.available(db, 's1', 'm1')).toBe(startStock + 80);
  });

  it('invoice at ₹300 is reconciled against ₹250 and held', () => {
    const po = db.orders.find((o) => o.id === poId)!;
    const input = { poId, invoiceNo: 'X-1', invoiceDate: today(), otherCharges: 0, invoiceTotal: 63720, lines: [{ poLineId: po.lines[0].id, qty: 180, rate: 300, gst: 18 }] };
    billId = A.createBill(db, u.accounts, input);
    expect(() => A.createBill(db, u.accounts, input)).toThrow();
    const r = C.reconcile(last(db.bills));
    expect([r.basic.po, r.basic.invoice, r.basicDiff]).toEqual([45000, 54000, 9000]);
    expect([r.internal.total, r.invoice.total, r.totalDiff]).toEqual([53100, 63720, 10620]);
    expect(() => A.actOnBill(db, u.accounts, billId, 'verify')).toThrow(/does not match/);
    const pay = { partyType: 'vendor' as const, partyId: 'v1', siteId: 's1', billId, date: today(), amount: 100, mode: 'Cash', ref: '', remarks: '', advance: false };
    expect(() => A.createPayment(db, u.accounts, pay)).toThrow(/approved/);
  });

  it('clarification → partner → owner → payment → ledger', () => {
    const before = C.partyBalance(db, 'vendor', 'v1');
    A.actOnBill(db, u.accounts, billId, 'clarification', 'Rate differs');
    A.actOnBill(db, u.purchase, billId, 'clarify', 'Pay at PO rate');
    A.actOnBill(db, u.accounts, billId, 'forward', 'Vendor agreed to PO rate');
    A.actOnBill(db, u.partner, billId, 'approve');
    expect(last(db.bills).status).toBe('Owner Approval');
    A.actOnBill(db, u.owner, billId, 'approve');
    expect(C.partyBalance(db, 'vendor', 'v1')).toBe(before + 53100);
    const pay = { partyType: 'vendor' as const, partyId: 'v1', siteId: 's1', billId, date: today(), amount: 60000, mode: 'Bank Transfer', ref: 'UTR1', remarks: '', advance: false };
    expect(() => A.createPayment(db, u.accounts, pay)).toThrow(/outstanding/);
    A.createPayment(db, u.accounts, { ...pay, amount: 20000 });
    A.createPayment(db, u.accounts, { ...pay, amount: 33100, ref: 'UTR2' });
    expect(C.partyBalance(db, 'vendor', 'v1')).toBe(before);
    expect(C.billDue(db, last(db.bills))).toBe(0);
  });

  it('second GRN completes the PO, different vendors make separate POs, rejection blocks PO', () => {
    const po = db.orders.find((o) => o.id === poId)!;
    S.receiveMaterial(db, u.store, { poId, date: today(), challanNo: 'T2', vehicle: 'GJ18X2', remarks: '', qty: { [po.lines[0].id]: 20 } });
    expect(C.poProgress(db, po).status).toBe('Fully Received');

    const make = () => {
      const id = P.saveRequest(db, u.engineer, { siteId: 's1', requiredDate: addDays(5), priority: 'Normal', remarks: '', items: [{ materialId: 'm2', qty: 10 }, { materialId: 'm3', qty: 10 }] }, true);
      const items = db.requests.find((r) => r.id === id)!.items;
      P.startSourcing(db, u.purchase, id, items.map((i) => ({ itemId: i.id, method: 'fixed' as const, vendorIds: [i.materialId === 'm2' ? 'v1' : 'v2'] })), addDays(5));
      P.sendToPartner(db, u.purchase, id);
      return { id, awards: { [items[0].id]: 'v1', [items[1].id]: 'v2' } };
    };
    const a = make();
    P.decideSelection(db, u.partner, a.id, 'approve', a.awards, '');
    expect(P.generatePOs(db, u.purchase, a.id)).toHaveLength(2);
    const b = make();
    P.decideSelection(db, u.partner, b.id, 'reject', {}, 'Too costly');
    expect(() => P.generatePOs(db, u.purchase, b.id)).toThrow();
  });
});
