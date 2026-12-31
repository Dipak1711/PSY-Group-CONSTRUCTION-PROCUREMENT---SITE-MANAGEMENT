/** Every list in the app: overview cards, search, related filters, date range, sorting, totals and Excel / PDF export. */
import { isValidElement, useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Download, Eye, FileSpreadsheet, Inbox, IndianRupee, Layers, Search, X } from 'lucide-react';
import { NAV } from '../../app/nav';
import { exportExcel } from '../../services/excel';
import { download, reportPdf } from '../../services/pdf';
import { money } from '../../services/format';
import { Kpi, type Tone } from './Kpi';

export interface Column<T> { head: string; cell: (row: T) => ReactNode; text?: (row: T) => string; right?: boolean }

/** The words inside a rendered cell, so badges and bold text can be searched, filtered and exported. */
export function textOf(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  if (isValidElement<{ children?: ReactNode }>(node)) return textOf(node.props.children);
  return '';
}

const FILTERABLE = /^(request|status|vendor|site|category|work category|priority|role|contractor|material|materials|material categories|check|delivery|unit|type|action|user|paid to|against|record type|decision)$/i;
const MULTI = /^(materials|material categories)$/i;
const LONG = /materials|categories|paid to|^site$|mode \/ ref|^vendor$|description|terms|remarks|particulars|purpose|address|quantity|received/i;
const AMOUNT = /amount|^total$|^value$|^payable$|^debit$|^credit$/i;
const NOT_DATA = /^(actions|admin|rates|voucher pdf|receipt pdf|file|challan file)?$/i;
const DATE = /^\d{2} [A-Za-z]{3,4} \d{4}/;
const asDate = (s: string) => (DATE.test(s) ? new Date(s.slice(0, 11)) : null);
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const asNumber = (s: string) => (/^[−-]?\s?₹?[\d,]+(\.\d+)?$/.test(s) ? Number(s.replace(/[₹,\s]/g, '').replace('−', '-')) : null);
const STATUS_TONE = (s: string): Tone => (/reject|discrepan|inactive|urgent/i.test(s) ? 'red' : /pending|clarif|return|partial|await|approval|draft/i.test(s) ? 'amber' : /active|approved|received|paid|posted|submitted|matched|issued/i.test(s) ? 'green' : 'blue');

const control = 'h-9 rounded-lg border border-stone-300 bg-white px-3 text-[13px] outline-none focus:border-brand';
const tool = 'inline-flex h-9 items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 text-[13px] font-medium text-stone-600 hover:bg-stone-50 disabled:opacity-40';

export function Table<T>({ rows, columns, search = true, filters = true, cards = search, empty = 'Nothing here yet.', toolbar, onRow, size = 10, name, viewButton = true }: {
  rows: T[]; columns: Column<T>[]; search?: boolean; filters?: boolean; cards?: boolean; empty?: string; toolbar?: ReactNode; onRow?: (row: T) => void; size?: number; name?: string; viewButton?: boolean;
}) {
  const { pathname } = useLocation();
  const title = name ?? NAV.flatMap(([, items]) => items).find(([to]) => to === pathname)?.[1] ?? 'Records';
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [range, setRange] = useState({ from: '', to: '' });
  const [sort, setSort] = useState<{ head: string; dir: 1 | -1 }>();
  const [page, setPage] = useState(0);
  // Excel / PDF sit in the page header, once it is on screen.
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useEffect(() => { setSlot(cards ? document.getElementById('page-exports') : null); }, [cards]);

  const value = (c: Column<T>, r: T) => (c.text ? c.text(r) : textOf(c.cell(r))).trim();
  const data = columns.filter((c) => !NOT_DATA.test(c.head));
  const parts = (c: Column<T>, r: T) => (MULTI.test(c.head) ? value(c, r).split(', ') : [value(c, r)]);
  const choices = search && filters ? data.filter((c) => FILTERABLE.test(c.head)).map((c) => ({ c, options: [...new Set(rows.flatMap((r) => parts(c, r)))].filter((o) => o && o !== '—').sort() })).filter((f) => f.options.length > 1 || picked[f.c.head]) : [];
  const dateColumn = search && filters ? data.find((c) => rows.some((r) => asDate(value(c, r)))) : undefined;

  let found = rows.filter((r) => {
    if (q && !data.map((c) => value(c, r)).join(' ').toLowerCase().includes(q.toLowerCase())) return false;
    if (choices.some(({ c }) => picked[c.head] && !parts(c, r).includes(picked[c.head]))) return false;
    if (dateColumn && (range.from || range.to)) {
      const d = asDate(value(dateColumn, r));
      if (!d || (range.from && iso(d) < range.from) || (range.to && iso(d) > range.to)) return false;
    }
    return true;
  });
  const by = sort && columns.find((c) => c.head === sort.head);
  if (by) {
    const key = (r: T) => { const s = value(by, r); return asNumber(s) ?? asDate(s)?.getTime() ?? s; };
    found = [...found].sort((a, b) => { const x = key(a), y = key(b); return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'en', { numeric: true })) * sort!.dir; });
  }
  const pages = Math.max(1, Math.ceil(found.length / size));
  const at = Math.min(page, pages - 1);
  const active = !!q || !!range.from || !!range.to || Object.values(picked).some(Boolean);
  const reset = () => { setQ(''); setPicked({}); setRange({ from: '', to: '' }); setPage(0); };
  const pick = (head: string, v: string) => { setPicked((p) => ({ ...p, [head]: v })); setPage(0); };

  // Overview cards: the count, money totals, then one card per status (click to filter).
  const amounts = data.filter((c) => AMOUNT.test(c.head) && rows.some((r) => value(c, r).includes('₹'))).slice(0, 2);
  const grouped = [/^(status|delivery|check)$/i, /^(priority|role|category|work category|material categories)$/i, /./].map((re) => choices.find(({ c }) => re.test(c.head))).find(Boolean);
  const groups = grouped ? grouped.options.map((o) => ({ o, n: rows.filter((r) => parts(grouped.c, r).includes(o)).length })).sort((a, b) => b.n - a.n).slice(0, Math.max(1, 3 - amounts.length)) : [];
  const exportRows = () => found.map((r) => data.map((c) => value(c, r)));
  const file = `${title} list`;
  const exportTool = cards ? 'inline-flex h-10 items-center gap-2 rounded-lg border border-stone-300 bg-white px-4 text-sm font-semibold text-stone-700 shadow-sm hover:bg-stone-50 disabled:opacity-40' : tool;
  const exportButtons = <>
    <button type="button" className={exportTool} disabled={!found.length} onClick={() => exportExcel(file, data.map((c) => c.head), exportRows())}><FileSpreadsheet size={15} />Excel</button>
    <button type="button" className={exportTool} disabled={!found.length} onClick={() => download(reportPdf(file, `${found.length} record(s)`, data.map((c) => c.head), exportRows().map((r) => r.map((v) => v.replace(/₹/g, 'Rs. ').replace(/−/g, '-')))), file)}><Download size={15} />PDF</button>
  </>;
  const hasActions = columns.some((c) => /^actions$/i.test(c.head));
  const view = (r: T) => <button type="button" title="View details" aria-label="View details" className="grid h-7 w-7 flex-none place-items-center rounded-lg bg-brand/10 text-brand hover:bg-brand/20" onClick={(e) => { e.stopPropagation(); onRow!(r); }}><Eye size={14} /></button>;

  return (
    <>
      {slot && createPortal(exportButtons, slot)}
      {cards && (
        <div className="mb-3 grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(190px,1fr))]">
          <Kpi label={`Total ${title.toLowerCase()}`} value={found.length} sub={active ? `of ${rows.length} records` : 'All records'} icon={<Layers size={15} />} />
          {amounts.map((c) => <Kpi key={c.head} tone="blue" label={/^total$/i.test(c.head) ? 'Total amount' : `Total ${c.head.toLowerCase()}`} value={money(Math.round(found.reduce((a, r) => a + (asNumber(value(c, r)) ?? 0), 0)))} sub="Rows shown" icon={<IndianRupee size={15} />} />)}
          {groups.map(({ o, n }) => <Kpi key={o} tone={STATUS_TONE(o)} label={`${grouped!.c.head}: ${o}`} value={n} sub={`${Math.round((n / (rows.length || 1)) * 100)}% of records · ${picked[grouped!.c.head] === o ? 'click to clear' : 'click to view'}`} icon={<Layers size={15} />} on={picked[grouped!.c.head] === o} onClick={() => pick(grouped!.c.head, picked[grouped!.c.head] === o ? '' : o)} />)}
        </div>
      )}
      <div className={search ? 'mb-4 overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm' : ''}>
      {(search || toolbar) && (
        <div className="flex flex-wrap items-center gap-2 border-b border-stone-100 p-3">
          {search && <div className="relative min-w-52 flex-[2_1_13rem]"><Search size={15} className="absolute top-2.5 left-3 text-stone-400" /><input className={`${control} w-full pl-9`} aria-label="Search" placeholder="Search…" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} /></div>}
          {choices.map(({ c, options }) => (
            <select key={c.head} aria-label={c.head} className={`${control} min-w-36 flex-[1_1_9rem]`} value={picked[c.head] ?? ''} onChange={(e) => pick(c.head, e.target.value)}>
              <option value="">{c.head}: All</option>
              {options.map((o) => <option key={o}>{o}</option>)}
            </select>
          ))}
          {dateColumn && (
            <div className="flex flex-[1_1_20rem] items-center gap-2">
              {(['from', 'to'] as const).map((k) => (
                <label key={k} className="flex min-w-0 flex-1 items-center gap-1.5 text-xs font-medium text-stone-500 capitalize">{k}
                  <input type="date" aria-label={`${dateColumn.head} ${k}`} title={dateColumn.head} className={`${control} w-full min-w-0`} value={range[k]} onChange={(e) => { setRange({ ...range, [k]: e.target.value }); setPage(0); }} />
                </label>
              ))}
            </div>
          )}
          {toolbar}
          {active && <button type="button" className={tool} onClick={reset}><X size={14} />Clear</button>}
          {search && !slot && <span className="ml-auto flex gap-2">{exportButtons}</span>}
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-[13px]">
          <thead>
            <tr className="border-b border-stone-200 bg-stone-50 text-left">
              {columns.map((c, i) => {
                const sortable = search && !NOT_DATA.test(c.head);
                return (
                  <th key={i} aria-sort={sort?.head === c.head ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined} className={`px-2.5 py-2.5 text-[11px] font-semibold tracking-wide whitespace-nowrap text-stone-500 uppercase first:pl-4 last:pr-4 ${c.right ? 'text-right' : ''} ${NOT_DATA.test(c.head) ? 'text-right' : ''}`}>
                    {sortable ? <button type="button" className="inline-flex items-center gap-1 uppercase hover:text-brand" onClick={() => setSort({ head: c.head, dir: sort?.head === c.head && sort.dir === 1 ? -1 : 1 })}>{c.head}{sort?.head === c.head && (sort.dir === 1 ? <ArrowUp size={11} /> : <ArrowDown size={11} />)}</button> : c.head}
                  </th>
                );
              })}
              {onRow && viewButton && !hasActions && <th />}
            </tr>
          </thead>
          <tbody>
            {found.slice(at * size, at * size + size).map((r, i) => (
              <tr key={(r as { id?: string }).id ?? i} onClick={onRow && (() => onRow(r))} className={`border-b border-stone-100 last:border-0 ${onRow ? 'cursor-pointer hover:bg-amber-50/40' : 'hover:bg-stone-50/60'}`}>
                {columns.map((c, j) => (
                  <td key={j} className={`px-2.5 py-2.5 align-middle first:pl-4 last:pr-4 ${LONG.test(c.head) ? 'min-w-28 max-w-64' : 'whitespace-nowrap'} ${c.right ? 'text-right tabular-nums' : ''} ${j === 0 && onRow ? 'text-brand' : ''} ${NOT_DATA.test(c.head) ? 'text-right [&>*]:justify-end [&_[aria-label^=Edit]]:!border-amber-200 [&_[aria-label^=Edit]]:!bg-amber-50 [&_[aria-label^=Edit]]:!text-amber-700' : ''}`}>
                    {onRow && viewButton && /^actions$/i.test(c.head) ? <span className="flex items-center justify-end gap-1.5">{view(r)}{c.cell(r)}</span> : c.cell(r)}
                  </td>
                ))}
                {onRow && viewButton && !hasActions && <td className="px-3 py-2.5"><span className="flex justify-end">{view(r)}</span></td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!found.length && <div className="flex flex-col items-center gap-2 py-10 text-sm text-stone-400"><Inbox size={28} />{active ? 'No records match your filters.' : empty}</div>}
      {(search || pages > 1) && (
        <div className="flex items-center justify-between border-t border-stone-100 px-4 py-2 text-xs text-stone-500">
          <span>{found.length} record{found.length === 1 ? '' : 's'}</span>
          {pages > 1 && <span className="flex items-center gap-2"><button type="button" className={`${tool} !h-7 !px-2`} aria-label="Previous page" disabled={at === 0} onClick={() => setPage(at - 1)}><ChevronLeft size={14} /></button>Page {at + 1} of {pages}<button type="button" className={`${tool} !h-7 !px-2`} aria-label="Next page" disabled={at === pages - 1} onClick={() => setPage(at + 1)}><ChevronRight size={14} /></button></span>}
        </div>
      )}
      </div>
    </>
  );
}
