import type { DB, Quotation } from '../types';
import { date } from './format';
import { COMPANY } from './company';

/** Indian numbers: add country code when only 10 digits are stored. */
export const waLink = (phone: string, text: string) => {
  const d = phone.replace(/\D/g, '');
  return `https://wa.me/${d.length === 10 ? '91' + d : d}?text=${encodeURIComponent(text)}`;
};
export const quoteLink = (q: Quotation) => `${window.location.origin}${window.location.pathname}#/quote/${q.token}`;

export function quoteMessage(db: DB, q: Quotation) {
  const r = db.requests.find((x) => x.id === q.requestId)!;
  const vendor = db.vendors.find((v) => v.id === q.vendorId)!;
  const items = q.lines.filter((l) => !l.fixed).map((l) => {
    const item = r.items.find((i) => i.id === l.itemId)!;
    const m = db.materials.find((x) => x.id === item.materialId)!;
    return `• ${m.name}: ${item.qty} ${m.unit}`;
  });
  return `Hello ${vendor.name},

PSY Group requires the following material:

Request: ${r.no}
Site: ${db.sites.find((s) => s.id === r.siteId)!.name}
${items.join('\n')}
Required Date: ${date(r.requiredDate)}
Quotation valid till: ${date(q.validUntil)}${r.remarks ? `\nRemarks: ${r.remarks}` : ''}

Please submit your quotation using the following link:
${quoteLink(q)}

Regards,
${COMPANY.name.toUpperCase()}`;
}
