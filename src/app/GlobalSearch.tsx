/** Top-bar search across records, limited to the pages and sites the user may see. Ctrl/⌘+K focuses it. */
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';
import { useApp } from './session';
import { canOpen } from './permissions';

export function GlobalSearch() {
  const { db, user, siteIds, vendorName, siteName } = useApp();
  const go = useNavigate();
  const [q, setQ] = useState('');
  const [hi, setHi] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key === 'k') { e.preventDefault(); input.current?.focus(); } };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);

  const found = () => {
    const mine = <T extends { siteId: string }>(a: T[]) => a.filter((x) => siteIds.includes(x.siteId));
    const all = [
      ...mine(db.requests).map((x) => ({ type: 'Request', title: x.no, sub: `${siteName(x.siteId)} · ${x.status}`, to: `/requests/${x.id}` })),
      ...mine(db.orders).map((x) => ({ type: 'Purchase order', title: x.no, sub: vendorName(x.vendorId), to: `/orders/${x.id}` })),
      ...mine(db.bills).map((x) => ({ type: 'Bill', title: x.no, sub: `${vendorName(x.vendorId)} · ${x.invoiceNo}`, to: `/bills/${x.id}` })),
      ...db.vendors.map((x) => ({ type: 'Vendor', title: x.name, sub: `${x.contact} · ${x.phone}`, to: '/vendors' })),
      ...db.materials.map((x) => ({ type: 'Material', title: x.name, sub: `${x.code} · ${x.category}`, to: '/materials' })),
      ...mine(db.contractors).map((x) => ({ type: 'Contractor', title: x.name, sub: x.category, to: '/contractors' })),
    ];
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return all.filter((r) => canOpen(db, user, r.to) && words.every((w) => `${r.type} ${r.title} ${r.sub}`.toLowerCase().includes(w))).slice(0, 12);
  };
  const results = q.trim().length >= 2 ? found() : [];
  const open = (to: string) => { setQ(''); input.current?.blur(); go(to); };

  return (
    <div className="relative w-full max-w-xl">
      <Search size={16} className="absolute top-2.5 left-3 text-stone-400" />
      <input ref={input} value={q} aria-label="Search everything" placeholder="Search requests, orders, vendors, materials…  (Ctrl+K)"
        className="h-9 w-full rounded-lg border border-stone-300 bg-stone-50 pr-3 pl-9 text-sm outline-none focus:border-brand focus:bg-white"
        onChange={(e) => { setQ(e.target.value); setHi(0); }} onBlur={() => setTimeout(() => setQ(''), 200)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setHi(Math.min(hi + 1, results.length - 1)); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setHi(Math.max(hi - 1, 0)); }
          if (e.key === 'Enter' && results[hi]) open(results[hi].to);
          if (e.key === 'Escape') setQ('');
        }} />
      {q.trim().length >= 2 && (
        <ul className="absolute z-40 mt-1 max-h-96 w-full overflow-auto rounded-xl border border-stone-200 bg-white py-1 shadow-xl">
          {results.map((r, i) => (
            <li key={r.type + r.title + i}><button type="button" onMouseDown={(e) => { e.preventDefault(); open(r.to); }} className={`flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-stone-50 ${i === hi ? 'bg-stone-50' : ''}`}>
              <span className="w-28 flex-none text-[10px] font-bold tracking-wide text-gold uppercase">{r.type}</span>
              <span className="min-w-0"><b className="block truncate text-ink">{r.title}</b><span className="block truncate text-xs text-stone-400">{r.sub}</span></span>
            </button></li>
          ))}
          {!results.length && <li className="px-3 py-3 text-sm text-stone-400">Nothing found for “{q}”</li>}
        </ul>
      )}
    </div>
  );
}
