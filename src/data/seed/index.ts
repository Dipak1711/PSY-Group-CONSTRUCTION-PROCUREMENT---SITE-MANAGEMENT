import type { DB, Role, User } from '../../types';
import { SCHEMA_VERSION } from '../../services/storage';
import { setClock, addDays, today } from '../../services/clock';
import { billDue, poProgress } from '../../services/calculations';
import * as P from '../../services/actions/purchase';
import * as S from '../../services/actions/site';
import * as A from '../../services/actions/accounts';

export const DEMO_PASSWORD = 'psy123';

function masters(): DB {
  const site = (id: string, code: string, name: string, address: string, manager: string, eng: string, store: string) =>
    ({ id, code, name, address, manager, engineerId: eng, storekeeperId: store, status: 'Active' as const });
  const user = (id: string, name: string, username: string, role: Role, siteIds: string[] = [], contractorId?: string): User =>
    ({ id, name, username, role, siteIds, contractorId, password: DEMO_PASSWORD, status: 'Active' });
  const mat = (i: number, name: string, category: string, unit: string, rate: number, gst: number, description = '') =>
    ({ id: `m${i}`, code: `MAT-${String(i).padStart(3, '0')}`, name, category, unit, rate, gst, description, status: 'Active' as const });
  const vendor = (i: number, name: string, contact: string, phone: string, area: string, gstin: string, categories: string[], terms: string) =>
    ({ id: `v${i}`, name, contact, phone, whatsapp: phone, email: `sales@${name.toLowerCase().replace(/[^a-z]+/g, '')}.example`, address: `${area}, Gandhinagar, Gujarat`, gstin, categories, terms, status: 'Active' as const });
  const con = (i: number, name: string, phone: string, siteId: string, category: string, opening: number) =>
    ({ id: `c${i}`, name, phone, siteId, category, opening, address: 'Gandhinagar, Gujarat', status: 'Active' as const });
  return {
    version: SCHEMA_VERSION, demo: true, counters: {},
    sites: [
      site('s1', 'PSY-A', 'Project Site A – Kudasan', 'Kudasan, Gandhinagar, Gujarat 382421', 'Hitesh Patel', 'u4', 'u5'),
      site('s2', 'PSY-B', 'Project Site B – Sargasan', 'Sargasan, Gandhinagar, Gujarat 382421', 'Nilesh Shah', 'u8', 'u9'),
      site('s3', 'PSY-C', 'Project Site C – Raysan', 'Raysan, Gandhinagar, Gujarat 382007', 'Bhavin Joshi', 'u4', 'u9'),
    ],
    users: [
      user('u1', 'Prakash Patel', 'owner', 'owner'),
      user('u2', 'Sanjay Patel', 'partner', 'partner'),
      user('u3', 'Ramesh Mehta', 'purchase', 'purchase'),
      user('u4', 'Kiran Desai', 'engineer', 'engineer', ['s1', 's3']),
      user('u5', 'Mahesh Thakor', 'store', 'storekeeper', ['s1']),
      user('u6', 'Priya Shah', 'accounts', 'accountant'),
      user('u7', 'Jayesh Prajapati', 'contractor', 'contractor', ['s1'], 'c1'),
      user('u8', 'Ankit Trivedi', 'engineer2', 'engineer', ['s2']),
      user('u9', 'Dinesh Solanki', 'store2', 'storekeeper', ['s2', 's3']),
    ],
    materials: [
      mat(1, 'Wire', 'Electrical', 'Bundles', 250, 18, 'Electrical wire bundle'),
      mat(2, 'Cement', 'Cement', 'Bags', 350, 28, 'OPC 53 grade, 50 kg bag'),
      mat(3, 'Steel', 'Steel', 'KG', 70, 18, 'TMT bar Fe 500D'),
      mat(4, 'Sand', 'Aggregates', 'Brass', 4500, 5),
      mat(5, 'Aggregate', 'Aggregates', 'Brass', 3800, 5, '20 mm'),
      mat(6, 'Bricks', 'Masonry', 'PCS', 8, 12, 'Red clay brick'),
      mat(7, 'AAC Blocks', 'Masonry', 'PCS', 55, 12),
      mat(8, 'Floor Tiles', 'Tiles', 'Boxes', 620, 18, '600×600 vitrified'),
      mat(9, 'Wall Tiles', 'Tiles', 'Boxes', 480, 18),
      mat(10, 'CPVC Pipe', 'Plumbing', 'PCS', 310, 18, '1 inch, 3 m length'),
      mat(11, 'PVC Drain Pipe', 'Plumbing', 'PCS', 540, 18, '4 inch'),
      mat(12, 'Plumbing Fittings', 'Plumbing', 'PCS', 45, 18),
      mat(13, 'Switch Boxes', 'Electrical', 'PCS', 65, 18),
      mat(14, 'Conduit Pipe', 'Electrical', 'PCS', 95, 18),
      mat(15, 'Wall Putty', 'Finishing', 'Bags', 850, 18, '40 kg'),
      mat(16, 'Primer', 'Finishing', 'Litres', 180, 18),
      mat(17, 'Exterior Paint', 'Finishing', 'Litres', 320, 18),
      mat(18, 'Plywood', 'Wood', 'Sheets', 1850, 18, '19 mm shuttering grade'),
      mat(19, 'Binding Wire', 'Steel', 'KG', 85, 18),
      mat(20, 'Waterproofing Chemical', 'Finishing', 'Litres', 260, 18),
    ],
    vendors: [
      vendor(1, 'ABC Suppliers', 'Amit Shah', '9825000001', 'Sector 11', '24ABCPS1001A1Z5', ['Electrical', 'Cement', 'Steel'], '30 days credit'),
      vendor(2, 'Shree Ganesh Traders', 'Bharat Patel', '9825000002', 'Sector 21', '24ABCPS1002A1Z4', ['Electrical', 'Cement', 'Steel'], '15 days credit'),
      vendor(3, 'Gujarat Build Mart', 'Chirag Modi', '9825000003', 'Infocity', '24ABCPS1003A1Z3', ['Electrical', 'Cement', 'Steel', 'Finishing'], '21 days credit'),
      vendor(4, 'Umiya Enterprise', 'Darshan Rana', '9825000004', 'Kudasan', '24ABCPS1004A1Z2', ['Electrical', 'Cement', 'Steel', 'Wood'], '30 days credit'),
      vendor(5, 'Narmada Aggregates', 'Hasmukh Parmar', '9825000005', 'Pethapur', '24ABCPS1005A1Z1', ['Aggregates', 'Masonry'], '7 days credit'),
      vendor(6, 'Somnath Bricks & Blocks', 'Jignesh Vora', '9825000006', 'Adalaj', '24ABCPS1006A1Z0', ['Masonry', 'Aggregates'], 'Advance 20%, balance on delivery'),
      vendor(7, 'Ambika Ceramics', 'Ketan Bhatt', '9825000007', 'Sargasan', '24ABCPS1007A1Z9', ['Tiles'], '30 days credit'),
      vendor(8, 'Jalaram Plumbing House', 'Lalit Gohil', '9825000008', 'Sector 7', '24ABCPS1008A1Z8', ['Plumbing'], '15 days credit'),
      vendor(9, 'Maruti Paints & Chemicals', 'Mitesh Dave', '9825000009', 'Raysan', '24ABCPS1009A1Z7', ['Finishing'], '30 days credit'),
      vendor(10, 'Sardar Timber Depot', 'Naresh Suthar', '9825000010', 'GIDC Sector 25', '24ABCPS1010A1Z6', ['Wood'], 'Payment on delivery'),
    ],
    contractors: [
      con(1, 'Contractor A – Jayesh Prajapati', '9898000001', 's1', 'Electrical', 25000),
      con(2, 'Vishwakarma Civil Works', '9898000002', 's1', 'Civil / RCC', 85000),
      con(3, 'Rathod Masonry Team', '9898000003', 's2', 'Masonry', 40000),
      con(4, 'Perfect Plumbing Services', '9898000004', 's2', 'Plumbing', 0),
      con(5, 'Colour Craft Painters', '9898000005', 's3', 'Painting', 18000),
    ],
    rates: [], requests: [], quotations: [], orders: [], receipts: [], stock: [], issues: [], bills: [], payments: [], works: [], notifications: [], activity: [],
  };
}

export function seed(): DB {
  const db = masters();
  const [owner, partner, pm, eng, store, acc, , eng2, store2] = db.users;
  const real = new Date();
  /** Run the next actions as if it were `days` days ago. */
  const ago = (days: number) => { const d = new Date(real); d.setDate(d.getDate() - days); setClock(d); };
  const req = (id: string) => db.requests.find((r) => r.id === id)!;
  const order = (id: string) => db.orders.find((o) => o.id === id)!;

  try {
    ago(150);
    for (const m of db.materials) {
      for (const v of db.vendors.filter((x) => x.categories.includes(m.category)))
        db.rates.push({ id: `rate-${v.id}-${m.id}`, vendorId: v.id, materialId: m.id, rate: Math.round(m.rate * (1 + ((Number(v.id.slice(1)) % 4) - 1) * 0.02)), date: today(), source: 'Rate card', userId: pm.id });
    }
    S.addStockEntry(db, owner, { siteId: 's1', materialId: 'm2', type: 'Opening', qty: 120, remarks: 'Opening stock' });
    S.addStockEntry(db, owner, { siteId: 's2', materialId: 'm6', type: 'Opening', qty: 5000, remarks: 'Opening stock' });
    S.addStockEntry(db, owner, { siteId: 's3', materialId: 'm15', type: 'Opening', qty: 40, remarks: 'Opening stock' });

    type Line = [materialId: string, qty: number];
    /** Request by engineer. `quotes` = vendor → rate per line (same order as lines). */
    const request = (by: User, siteId: string, lines: Line[], opts: { priority?: 'Urgent'; due?: number; remarks?: string; draft?: boolean } = {}) =>
      P.saveRequest(db, by, { siteId, requiredDate: addDays(opts.due ?? 7), priority: opts.priority ?? 'Normal', remarks: opts.remarks ?? '', items: lines.map(([materialId, qty]) => ({ materialId, qty })) }, !opts.draft);
    const source = (id: string, vendorIds: string[]) =>
      P.startSourcing(db, pm, id, req(id).items.map((i) => ({ itemId: i.id, method: 'quote', vendorIds })), addDays(10));
    const quote = (id: string, vendorId: string, rates: number[], extra: { transport?: number; discountPct?: number; deliveryDays?: number } = {}) => {
      const q = db.quotations.find((x) => x.requestId === id && x.vendorId === vendorId)!;
      P.enterQuoteManually(db, pm, q.id, {
        lines: req(id).items.map((i, n) => ({ itemId: i.id, rate: rates[n], gst: db.materials.find((m) => m.id === i.materialId)!.gst })),
        discountPct: extra.discountPct ?? 0, transport: extra.transport ?? 0, deliveryDays: extra.deliveryDays ?? 5, remarks: '', validUntil: addDays(15),
      });
    };
    const approve = (id: string, pick: string | string[]) => {
      P.sendToPartner(db, pm, id);
      P.decideSelection(db, partner, id, 'approve', Object.fromEntries(req(id).items.map((i, n) => [i.id, Array.isArray(pick) ? pick[n] : pick])), 'Approved');
      return P.generatePOs(db, pm, id);
    };
    const receive = (by: User, poId: string, challanNo: string, qtys?: number[]) =>
      S.receiveMaterial(db, by, { poId, date: today(), challanNo, vehicle: 'GJ18AT' + challanNo.replace(/\D/g, '').padStart(4, '0').slice(-4), remarks: '', qty: Object.fromEntries(poProgress(db, order(poId)).lines.map((l, n) => [l.id, qtys ? qtys[n] : l.pending])) });
    const invoice = (poId: string, invoiceNo: string, rates?: number[], other?: number) => {
      const po = order(poId);
      const prog = poProgress(db, po).lines;
      const lines = po.lines.map((l, n) => ({ poLineId: l.id, qty: prog[n].received, rate: rates?.[n] ?? l.rate, gst: l.gst }));
      const otherCharges = other ?? po.transport;
      const total = A.draftBill(db, { poId, lines, otherCharges, invoiceTotal: 0 }).lines.reduce((s, l) => s + l.invQty * l.invRate * (1 - po.discountPct / 100) * (1 + l.invGst / 100), otherCharges);
      return A.createBill(db, acc, { poId, invoiceNo, invoiceDate: today(), otherCharges, invoiceTotal: Math.round(total * 100) / 100, lines });
    };
    const approveBill = (id: string) => {
      A.actOnBill(db, acc, id, 'verify');
      A.actOnBill(db, partner, id, 'approve');
      if (db.bills.find((b) => b.id === id)!.status === 'Owner Approval') A.actOnBill(db, owner, id, 'approve');
    };
    const pay = (billId: string, ref: string, share = 1) => {
      const b = db.bills.find((x) => x.id === billId)!;
      const due = Math.round(billDue(db, b) * share * 100) / 100;
      A.createPayment(db, acc, { partyType: 'vendor', partyId: b.vendorId, siteId: b.siteId, billId, date: today(), amount: due, mode: 'Bank Transfer', ref, remarks: '', advance: false });
    };

    // 1. Completed cycles, one per month, to give history.
    const history: [number, string, User, User, Line[], string, number[], number][] = [
      [140, 's1', eng, store, [['m2', 400], ['m3', 1500]], 'v2', [345, 68], 1],
      [105, 's2', eng2, store2, [['m4', 12], ['m5', 10]], 'v5', [4400, 3750], 1],
      [70, 's2', eng2, store2, [['m8', 160], ['m9', 90]], 'v7', [610, 470], 0.6],
      [38, 's3', eng, store2, [['m15', 100], ['m17', 200]], 'v9', [830, 310], 1],
    ];
    history.forEach(([days, siteId, by, keeper, lines, vendorId, rates, share], n) => {
      ago(days); const id = request(by, siteId, lines); source(id, [vendorId]); quote(id, vendorId, rates, { transport: 2500 });
      ago(days - 2); const [po] = approve(id, vendorId);
      ago(days - 7); receive(keeper, po, `CH-${2100 + n}`);
      ago(days - 9); const bill = invoice(po, `INV-${vendorId.toUpperCase()}-${310 + n}`); approveBill(bill);
      ago(days - 12); pay(bill, `NEFT${880010 + n}`, share);
    });

    // 2. Four-vendor comparison, partially received, with material issued.
    ago(20);
    const r1 = request(eng, 's1', [['m3', 800], ['m2', 300], ['m19', 50]], { remarks: 'Slab work – 3rd floor' });
    source(r1, ['v1', 'v2', 'v3', 'v4']);
    quote(r1, 'v1', [70, 350, 85], { transport: 1500 });
    quote(r1, 'v2', [72, 340, 88], { transport: 1200 });
    quote(r1, 'v3', [68, 360, 84], { transport: 2000 });
    quote(r1, 'v4', [75, 355, 82], { transport: 800, discountPct: 1 });
    ago(17); const [po1] = approve(r1, 'v1');
    ago(12); receive(store, po1, 'CH-3301', [500, 200, 50]);
    ago(8);
    S.issueMaterial(db, store, { siteId: 's1', contractorId: 'c2', materialId: 'm3', qty: 350, rate: 0, date: today(), purpose: 'Slab reinforcement', remarks: '', authorizedBy: 'Hitesh Patel' });
    S.issueMaterial(db, store, { siteId: 's1', contractorId: 'c2', materialId: 'm2', qty: 180, rate: 0, date: today(), purpose: 'Column casting', remarks: '', authorizedBy: 'Hitesh Patel' });

    // 3. Fully received order whose invoice does not match the PO.
    ago(14);
    const r2 = request(eng2, 's2', [['m10', 120], ['m11', 60]], { remarks: 'Block B plumbing' });
    source(r2, ['v8']); quote(r2, 'v8', [305, 530], { transport: 900 });
    ago(12); const [po2] = approve(r2, 'v8');
    ago(9); receive(store2, po2, 'CH-4410');
    S.issueMaterial(db, store2, { siteId: 's2', contractorId: 'c4', materialId: 'm10', qty: 40, rate: 305, date: today(), purpose: 'Extra pipe on contractor account', remarks: '', authorizedBy: 'Nilesh Shah' });
    ago(6); const b2 = invoice(po2, 'JPH-7781', [330, 530]);
    A.actOnBill(db, acc, b2, 'clarification', 'CPVC pipe billed at ₹330 against PO rate ₹305.');

    // 4. Delivered, bill approved, payment pending.
    ago(11);
    const r3 = request(eng, 's3', [['m16', 150], ['m20', 80]]);
    source(r3, ['v9', 'v3']); quote(r3, 'v9', [178, 255], { transport: 600 }); quote(r3, 'v3', [182, 265], { transport: 500 });
    ago(9); const [po3] = approve(r3, 'v9');
    ago(6); receive(store2, po3, 'CH-4522');
    ago(4); approveBill(invoice(po3, 'MPC-2044'));

    // 5. Delivered, bill entered and waiting for verification.
    ago(10);
    const r4 = request(eng2, 's2', [['m6', 8000]]);
    source(r4, ['v6']); quote(r4, 'v6', [7.8], { transport: 1800 });
    ago(8); const [po4] = approve(r4, 'v6');
    ago(3); receive(store2, po4, 'CH-4610'); invoice(po4, 'SBB-559');

    // 6. PO issued, delivery awaited (split between two vendors).
    ago(5);
    const r5 = request(eng, 's1', [['m13', 300], ['m18', 60]]);
    P.startSourcing(db, pm, r5, req(r5).items.map((i, n) => ({ itemId: i.id, method: n === 0 ? 'fixed' : 'quote', vendorIds: n === 0 ? ['v1'] : ['v4', 'v10'] })), addDays(10));
    quote(r5, 'v4', [0, 1820], { transport: 700 }); quote(r5, 'v10', [0, 1790], { transport: 900 });
    ago(3); approve(r5, ['v1', 'v10']);

    // 7. Waiting for Partner approval.
    ago(4);
    const r6 = request(eng2, 's2', [['m2', 500], ['m3', 2000]], { priority: 'Urgent', due: 9 });
    source(r6, ['v1', 'v2', 'v3', 'v4']);
    quote(r6, 'v1', [352, 69], { transport: 3000 });
    quote(r6, 'v2', [342, 71], { transport: 2500 });
    quote(r6, 'v3', [358, 67], { transport: 3500 });
    quote(r6, 'v4', [348, 70], { transport: 2000 });
    ago(1); P.sendToPartner(db, pm, r6, 'Lowest complete order highlighted.');

    // 8. Quotations still coming in.
    ago(2);
    const r7 = request(eng, 's1', [['m1', 150], ['m14', 400]], { due: 12 });
    source(r7, ['v1', 'v2', 'v3', 'v4']); quote(r7, 'v1', [248, 92]); quote(r7, 'v3', [255, 90], { transport: 400 });

    // 9. New, approved-awaiting-PO and draft requests.
    ago(3);
    const r8 = request(eng, 's3', [['m7', 1200]]);
    source(r8, ['v5', 'v6']); quote(r8, 'v5', [54]); quote(r8, 'v6', [52], { transport: 1500 });
    P.sendToPartner(db, pm, r8);
    P.decideSelection(db, partner, r8, 'approve', { [req(r8).items[0].id]: 'v5' }, 'Better delivery record');
    ago(1); request(eng, 's1', [['m12', 500], ['m10', 80]], { remarks: 'Toilet block fittings' });
    ago(0);
    request(eng2, 's2', [['m4', 8]], { priority: 'Urgent', due: 2 });
    request(eng, 's1', [['m8', 100]], { draft: true, due: 15 });

    ago(5);
    A.createPayment(db, acc, { partyType: 'contractor', partyId: 'c2', siteId: 's1', date: today(), amount: 50000, mode: 'Cheque', ref: 'CHQ-004512', remarks: 'Running bill payment', advance: false });
    A.addWork(db, acc, { contractorId: 'c3', date: today(), amount: 65000, description: 'Masonry work – running bill 2' });
    ago(1);
    A.createPayment(db, acc, { partyType: 'vendor', partyId: 'v10', siteId: 's1', date: today(), amount: 20000, mode: 'UPI', ref: 'UPI77120', remarks: 'Booking advance for plywood', advance: true });
  } finally {
    setClock(null);
  }
  // Only the recent notifications stay unread.
  const cutoff = addDays(-6);
  db.notifications.forEach((n) => { if (n.at.slice(0, 10) < cutoff) n.readBy = db.users.map((u) => u.id); });
  return db;
}
