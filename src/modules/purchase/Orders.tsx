import { DeleteButton } from '../../components/common/DeleteButton';
import { useNavigate, useParams } from 'react-router-dom';
import { Download, Eye, MessageCircle, PackageCheck, Printer } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../../app/session';
import { can, canOpen } from '../../app/permissions';
import * as C from '../../services/calculations';
import { download, poPdf, printPdf } from '../../services/pdf';
import { waLink } from '../../services/whatsapp';
import { date, money, num } from '../../services/format';
import { Attachment, Badge, Button, Card, Details, Empty, Modal, PageHeader, Table } from '../../components/common/ui';

export function Orders() {
  const { db, user, siteIds, siteName, vendorName, materialName } = useApp();
  const go = useNavigate();
  const rows = db.orders.filter((o) => siteIds.includes(o.siteId)).reverse();
  return (
    <>
      <PageHeader title="Purchase Orders" hint="Created automatically from approved quotations." />
      <Card flush>
        <Table rows={rows} onRow={(o) => go(`/orders/${o.id}`)} columns={[
          { head: 'PO Number', cell: (o) => <b>{o.no}</b>, text: (o) => o.no },
          { head: 'Date', cell: (o) => date(o.date) },
          { head: 'Vendor', cell: (o) => vendorName(o.vendorId) },
          { head: 'Site', cell: (o) => siteName(o.siteId) },
          { head: 'Materials', cell: (o) => o.lines.map((l) => materialName(l.materialId)).join(', ') },
          { head: 'Value', right: true, cell: (o) => money(C.poTotals(o).total) },
          { head: 'Delivery', cell: (o) => <Badge>{C.poProgress(db, o).status}</Badge>, text: (o) => C.poProgress(db, o).status },
          ...(user.role === 'owner' ? [{ head: 'Actions', cell: (o: (typeof rows)[number]) => <DeleteButton kind="orders" id={o.id} name={o.no} /> }] : []),
        ]} />
      </Card>
    </>
  );
}

export function OrderDetail() {
  const { db, user, siteIds, site, vendor, materialName, unit, userName, request } = useApp();
  const { id } = useParams();
  const go = useNavigate();
  const [preview, setPreview] = useState<string>();
  const po = db.orders.find((o) => o.id === id);
  if (!po || !siteIds.includes(po.siteId)) return <Empty text="Purchase Order not found." />;
  const v = vendor(po.vendorId)!, s = site(po.siteId)!, t = C.poTotals(po), progress = C.poProgress(db, po);
  const receipts = db.receipts.filter((g) => g.poId === po.id);
  const message = `Hello ${v.name},\n\nPSY Group Purchase Order ${po.no} dated ${date(po.date)}\nSite: ${s.name}, ${s.address}\n\n${po.lines.map((l) => `• ${materialName(l.materialId)}: ${l.qty} ${unit(l.materialId)} @ Rs. ${l.rate}`).join('\n')}\n\nTotal (incl. GST & transport): Rs. ${t.total.toLocaleString('en-IN')}\nDelivery within ${po.deliveryDays} day(s). The PO PDF follows.\n\nPSY GROUP`;
  return (
    <>
      <PageHeader title={po.no} hint={`Issued ${date(po.date)} against ${request(po.requestId)!.no}`} back="/orders">
        <DeleteButton kind="orders" id={po.id} name={po.no} label="Delete" onDone={() => go('/orders')} />
        <Button variant="outline" onClick={() => setPreview(poPdf(db, po).output('datauristring'))}><Eye size={15} />Preview PO</Button>
        <Button variant="outline" onClick={() => download(poPdf(db, po), po.no)}><Download size={15} />Download PDF</Button>
        <Button variant="outline" onClick={() => printPdf(poPdf(db, po))}><Printer size={15} />Print</Button>
        <a href={waLink(v.whatsapp, message)} target="_blank" rel="noreferrer"><Button variant="success"><MessageCircle size={15} />Share on WhatsApp</Button></a>
        {progress.status !== 'Fully Received' && can(db, user, 'grn.create') && canOpen(db, user, '/receiving') && <Button onClick={() => go(`/receiving?po=${po.id}`)}><PackageCheck size={15} />Receive material</Button>}
      </PageHeader>
      <Card className="mb-4">
        <Details items={[['Vendor', v.name], ['Contact', `${v.contact} · ${v.phone}`], ['GSTIN', v.gstin], ['Delivery status', <Badge>{progress.status}</Badge>], ['Deliver to', `${s.name}, ${s.address}`], ['Delivery terms', `Within ${po.deliveryDays} day(s)`], ['Payment terms', po.terms], ['Approved by', userName(po.approvedBy)]]} />
      </Card>
      <Card title="Materials" flush className="mb-4">
        <Table search={false} rows={progress.lines} columns={[
          { head: 'Material', cell: (l) => <b>{materialName(l.materialId)}</b> },
          { head: 'Ordered', right: true, cell: (l) => `${num(l.qty)} ${unit(l.materialId)}` },
          { head: 'Received', right: true, cell: (l) => num(l.received) },
          { head: 'Pending', right: true, cell: (l) => <span className={l.pending ? 'font-bold text-amber-700' : ''}>{num(l.pending)}</span> },
          { head: 'Approved rate', right: true, cell: (l) => money(l.rate) },
          { head: 'GST', right: true, cell: (l) => `${l.gst}%` },
          { head: 'Amount', right: true, cell: (l) => money(l.qty * l.rate) },
        ]} />
        <div className="ml-auto w-full max-w-xs space-y-1 p-4 text-sm">
          {([['Subtotal', t.subtotal], [`Discount (${po.discountPct}%)`, -t.discount], ['GST', t.gst], ['Transport', t.transport]] as const).map(([k, n]) => <p key={k} className="flex justify-between text-stone-500"><span>{k}</span><span>{money(n)}</span></p>)}
          <p className="flex justify-between border-t border-stone-200 pt-1 text-base font-bold"><span>Total</span><span>{money(t.total)}</span></p>
        </div>
      </Card>
      <Card title="Goods received (GRN)" flush>
        <Table search={false} rows={receipts} empty="No material received against this PO yet." columns={[
          { head: 'GRN', cell: (g) => <b>{g.no}</b> }, { head: 'Date', cell: (g) => date(g.date) }, { head: 'Challan', cell: (g) => g.challanNo },
          { head: 'Quantity', cell: (g) => g.lines.map((l) => `${num(l.qty)} ${unit(l.materialId)} ${materialName(l.materialId)}`).join(', ') },
          { head: 'Challan file', cell: (g) => <Attachment id={g.fileId} name={g.fileName} /> },
        ]} />
      </Card>
      {preview && <Modal title={`Preview ${po.no}`} wide onClose={() => setPreview(undefined)}><iframe title="PO preview" src={preview} className="h-[70vh] w-full" /></Modal>}
    </>
  );
}
