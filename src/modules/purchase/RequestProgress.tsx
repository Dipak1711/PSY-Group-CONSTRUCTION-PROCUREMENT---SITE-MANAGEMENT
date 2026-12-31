import { Check, ClipboardCheck, FileText, PackageCheck, Send, ShoppingCart, UserCheck, X, RotateCcw } from 'lucide-react';
import type { PurchaseRequest } from '../../types';
import { useApp } from '../../app/session';
import * as C from '../../services/calculations';
import { date } from '../../services/format';
import { Badge, Card } from '../../components/common/ui';

const STEPS = [
  { label: 'Request sent', icon: Send, event: 'Submitted' },
  { label: 'Purchase review', icon: ClipboardCheck, event: 'Approved for quotation' },
  { label: 'Quotations', icon: FileText, event: 'Sent for Partner approval' },
  { label: 'Partner approval', icon: UserCheck, event: 'Approved' },
  { label: 'Purchase order', icon: ShoppingCart, event: 'Purchase Order generated' },
  { label: 'Delivery', icon: PackageCheck, event: '' },
];

/** Where a request is in the flow, who has to act next, and what is already finished. */
export function RequestProgress({ request: r }: { request: PurchaseRequest }) {
  const { db, userName } = useApp();
  const lines = db.orders.filter((o) => o.requestId === r.id).flatMap((o) => C.poProgress(db, o).lines);
  const ordered = lines.reduce((s, l) => s + l.qty, 0);
  const received = lines.reduce((s, l) => s + Math.min(l.received, l.qty), 0);
  const percent = ordered ? Math.floor((received / ordered) * 100) : 0;
  const quotes = db.quotations.filter((q) => q.requestId === r.id);
  const rejectedByPartner = r.history.some((h) => h.action === 'Sent for Partner approval');

  // [index of the step in progress, message, is it blocked or sent back]
  const [at, note, stopped]: [number, string, ('returned' | 'rejected')?] = {
    Draft: [0, 'Not sent yet. Submit it to the Purchase Manager.'],
    'Pending Review': [1, 'Sent. Waiting for the Purchase Manager to review.'],
    Returned: [1, 'Returned to the Site Engineer for clarification.', 'returned'],
    Rejected: [rejectedByPartner ? 3 : 1, 'This request was rejected.', 'rejected'],
    Sourcing: [2, `Collecting vendor quotations: ${quotes.filter((q) => q.status === 'Submitted').length} of ${quotes.length} received.`],
    'Returned to Purchase': [2, 'Partner sent it back to the Purchase Manager.', 'returned'],
    'Partner Approval': [3, 'Waiting for the Partner to approve the vendor.'],
    Approved: [4, 'Approved. Purchase Manager to generate the Purchase Order.'],
    'PO Issued': percent >= 100 ? [6, 'Completed. All material has been received at site.'] : [5, `Purchase Order issued. ${percent}% of material received.`],
  }[r.status] as [number, string, ('returned' | 'rejected')?];

  return (
    <Card className="mb-4">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
        <p role="status" className="text-sm font-semibold text-ink">{note}</p>
        <Badge>{r.status}</Badge>
      </div>
      <ol className="track">
        {STEPS.map((s, i) => {
          const state = i < at ? 'done' : i === at ? (stopped ?? 'current') : 'todo';
          const Icon = state === 'done' ? Check : state === 'rejected' ? X : state === 'returned' ? RotateCcw : s.icon;
          const e = state === 'done' ? [...r.history].reverse().find((h) => h.action === s.event) : undefined;
          return (
            <li key={s.label} data-state={state} aria-current={i === at ? 'step' : undefined} style={{ '--i': i } as React.CSSProperties}>
              {i < STEPS.length - 1 && <span className="track-line" data-filled={i < at}><span /></span>}
              <span className="track-dot"><Icon size={17} strokeWidth={state === 'done' ? 3 : 2} /></span>
              <span className="track-text">
                <span className="track-label">{s.label}</span>
                <span className="track-meta">
                  {e ? <>{userName(e.userId)}<br />{date(e.at.slice(0, 10))}</> : i === at ? { current: 'In progress', returned: 'Sent back', rejected: 'Rejected', done: '', todo: '' }[state] : state === 'done' ? 'Done' : 'Not started'}
                </span>
              </span>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
