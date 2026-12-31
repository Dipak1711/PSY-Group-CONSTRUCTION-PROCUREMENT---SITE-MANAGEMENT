import { useState } from 'react';
import { lookups } from '../../app/session';
import type { Quotation } from '../../types';
import type { QuoteInput } from '../../services/actions/purchase';
import { totals } from '../../services/calculations';
import { useDB } from '../../services/storage';
import { addDays, today } from '../../services/clock';
import { money, num } from '../../services/format';
import { Button, Field, Input, NumberInput, inputCls } from '../../components/common/ui';

/** Shared by the public vendor page and the Purchase Manager's manual entry. */
export function QuoteForm({ quote, onSubmit, submitLabel, unlockFixed }: { unlockFixed?: boolean; quote: Quotation; onSubmit: (input: QuoteInput) => void; submitLabel: string }) {
  const db = useDB();
  const { material, request } = lookups(db);
  const r = request(quote.requestId)!;
  const [f, setF] = useState<QuoteInput>(() => ({
    lines: quote.lines.map((l) => ({ itemId: l.itemId, rate: l.rate, gst: l.gst })),
    discountPct: quote.discountPct, transport: quote.transport, deliveryDays: quote.deliveryDays || 5, remarks: quote.remarks,
    validUntil: quote.validUntil >= today() ? quote.validUntil : addDays(7),
  }));
  const setLine = (itemId: string, patch: object) => setF({ ...f, lines: f.lines.map((l) => (l.itemId === itemId ? { ...l, ...patch } : l)) });
  const qty = (itemId: string) => r.items.find((i) => i.id === itemId)!.qty;
  const t = totals(f.lines.filter((l) => l.rate > 0).map((l) => ({ ...l, qty: qty(l.itemId) })), f.discountPct, f.transport);
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSubmit(f); }}>
      <div className="space-y-3">
        {f.lines.map((l) => {
          const m = material(r.items.find((i) => i.id === l.itemId)!.materialId)!;
          const fixed = !unlockFixed && quote.lines.find((x) => x.itemId === l.itemId)!.fixed;
          return (
            <div key={l.itemId} className="grid grid-cols-2 gap-3 rounded-xl border border-stone-200 p-3 sm:grid-cols-[2fr_1.3fr_1fr_1.2fr]">
              <div className="col-span-2 sm:col-span-1"><p className="font-semibold text-ink">{m.name}</p><p className="text-xs text-stone-500">{num(qty(l.itemId))} {m.unit}{fixed && ' · agreed fixed rate'}</p></div>
              <Field label={`Rate per ${m.unit} (₹)`}><NumberInput aria-label={`Rate for ${m.name}`} disabled={fixed} value={l.rate} onChange={(rate) => setLine(l.itemId, { rate })} /></Field>
              <Field label="GST %"><NumberInput aria-label={`GST for ${m.name}`} disabled={fixed} max={100} value={l.gst} onChange={(gst) => setLine(l.itemId, { gst })} /></Field>
              <div className="self-end pb-2 text-right text-sm font-semibold">{money(qty(l.itemId) * l.rate)}</div>
            </div>
          );
        })}
      </div>
      <p className="mt-1 text-xs text-stone-400">Leave a rate blank if the material cannot be supplied.</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-4">
        <Field label="Discount %"><NumberInput max={100} value={f.discountPct} onChange={(discountPct) => setF({ ...f, discountPct })} /></Field>
        <Field label="Transport charges (₹)"><NumberInput value={f.transport} onChange={(transport) => setF({ ...f, transport })} /></Field>
        <Field label="Delivery within (days)"><NumberInput value={f.deliveryDays} onChange={(deliveryDays) => setF({ ...f, deliveryDays })} /></Field>
        <Field label="Quotation valid until"><Input type="date" min={today()} value={f.validUntil} onChange={(e) => setF({ ...f, validUntil: e.target.value })} /></Field>
      </div>
      <Field label="Remarks" className="mt-3"><textarea className={inputCls} rows={2} value={f.remarks} onChange={(e) => setF({ ...f, remarks: e.target.value })} /></Field>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-stone-50 p-4">
        <div className="text-sm text-stone-500">Subtotal {money(t.subtotal)} − Discount {money(t.discount)} + GST {money(t.gst)} + Transport {money(t.transport)}<p className="text-lg font-bold text-ink">Total {money(t.total)}</p></div>
        <Button type="submit">{submitLabel}</Button>
      </div>
    </form>
  );
}
