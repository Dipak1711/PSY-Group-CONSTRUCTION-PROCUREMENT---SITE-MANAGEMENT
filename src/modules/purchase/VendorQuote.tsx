import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { CheckCircle2, Link2Off } from 'lucide-react';
import { useDB } from '../../services/storage';
import { lookups } from '../../app/session';
import { submitQuoteByToken } from '../../services/actions/purchase';
import { quoteTotals } from '../../services/calculations';
import { date, money } from '../../services/format';
import { today } from '../../services/clock';
import { Card, Details, useAction } from '../../components/common/ui';
import { COMPANY } from '../../services/company';
import { QuoteForm } from './QuoteForm';

/** Public page for vendors. No login; shows only what concerns this vendor. */
export function VendorQuote() {
  const { token } = useParams();
  const db = useDB();
  const act = useAction();
  const [done, setDone] = useState(false);
  const q = db.quotations.find((x) => x.token === token);
  const wrap = (children: React.ReactNode) => (
    <div className="mx-auto max-w-3xl p-4 sm:p-8">
      <header className="mb-5 flex items-center justify-between"><img src="/logo.svg" alt="PSY Group" className="h-11" /><span className="text-xs font-semibold text-gold uppercase">Vendor Quotation</span></header>
      {children}
      <p className="mt-6 text-center text-xs text-stone-400">{COMPANY.name} · {COMPANY.address} · {COMPANY.website}</p>
    </div>
  );
  const message = (icon: React.ReactNode, title: string, text: string) => wrap(<Card><div className="py-8 text-center">{icon}<h1 className="mt-3 text-lg font-bold">{title}</h1><p className="mt-1 text-sm text-stone-500">{text}</p></div></Card>);
  if (!q) return message(<Link2Off className="mx-auto text-red-600" size={40} />, 'Link not valid', 'This demo stores data in the browser, so the link opens only in the same browser where the request was created.');
  const { request, vendor, siteName } = lookups(db);
  const r = request(q.requestId)!;
  const open = ['Sourcing', 'Returned to Purchase'].includes(r.status);
  if (done || (q.status === 'Submitted' && !q.allowRevision))
    return message(<CheckCircle2 className="mx-auto text-emerald-600" size={44} />, 'Quotation received', `Thank you, ${vendor(q.vendorId)!.name}. Your quotation of ${money(quoteTotals(r, q).total)} for ${r.no} is with PSY Group.`);
  if (!open || (q.status === 'Invited' && q.validUntil < today()))
    return message(<Link2Off className="mx-auto text-stone-400" size={40} />, 'Quotation closed', 'PSY Group is no longer accepting quotations for this request.');
  return wrap(
    <>
      <Card className="mb-4">
        <p className="mb-3 text-sm">Hello <b>{vendor(q.vendorId)!.name}</b>, please submit your rates for the material below.</p>
        <Details items={[['Request number', r.no], ['Site', siteName(r.siteId)], ['Required by', date(r.requiredDate)], ['Submit before', date(q.validUntil)], ['Remarks', r.remarks]]} />
      </Card>
      <Card title={q.revision ? 'Revise your quotation' : 'Your quotation'}>
        <QuoteForm quote={q} submitLabel="Submit Quotation" onSubmit={(input) => { if (act((d) => submitQuoteByToken(d, q.token, input))) setDone(true); }} />
      </Card>
    </>,
  );
}
