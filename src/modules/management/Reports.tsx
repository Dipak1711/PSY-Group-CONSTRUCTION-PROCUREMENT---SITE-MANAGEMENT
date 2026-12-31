import { useState } from 'react';
import { Download, FileSpreadsheet } from 'lucide-react';
import { useApp } from '../../app/session';
import { exportExcel } from '../../services/excel';
import { download, reportPdf } from '../../services/pdf';
import { date, num } from '../../services/format';
import { Button, Card, Input, PageHeader, Select, Table, useFeedback } from '../../components/common/ui';
import { buildReport, REPORTS } from './reportData';

export function Reports() {
  const { db, siteIds, siteName, vendorName } = useApp();
  const { toast } = useFeedback();
  const [name, setName] = useState<(typeof REPORTS)[number]>(REPORTS[0]);
  const [f, setF] = useState({ from: '', to: '', site: '', vendor: '' });
  const [q, setQ] = useState('');
  const report = buildReport(db, name, f, siteIds);
  const rows = report.rows.filter((r) => r.join(' ').toLowerCase().includes(q.toLowerCase()));
  const skip = (x: 'date' | 'vendor') => report.skip?.includes(x);
  const subtitle = [!skip('date') && (f.from || f.to) ? `Period: ${f.from ? date(f.from) : 'start'} to ${f.to ? date(f.to) : 'today'}` : 'All dates', f.site ? siteName(f.site) : 'All sites', f.vendor && !skip('vendor') ? vendorName(f.vendor) : ''].filter(Boolean).join(' · ');
  return (
    <>
      <PageHeader title="Reports" hint="Calculated live from your transactions.">
        <Button variant="outline" disabled={!rows.length} onClick={() => exportExcel(`${name} Report`, report.head, rows).then(() => toast('Excel file downloaded.'), () => toast('Excel export failed.', true))}><FileSpreadsheet size={15} />Excel</Button>
        <Button variant="outline" disabled={!rows.length} onClick={() => download(reportPdf(`${name} Report`, subtitle, report.head, rows), `${name} Report`)}><Download size={15} />PDF</Button>
      </PageHeader>
      <div className="mb-4 flex flex-wrap gap-2">
        {REPORTS.map((r) => <button key={r} onClick={() => { setName(r); setQ(''); }} className={`rounded-lg border px-3 py-1.5 text-sm font-medium ${r === name ? 'border-brand bg-brand text-white' : 'border-stone-200 bg-white text-stone-600'}`}>{r}</button>)}
      </div>
      <Card title={`${name} Report`} flush>
        <div className="flex flex-wrap gap-2 border-b border-stone-100 p-3">
          <Input aria-label="Search" className="!w-52" placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} />
          <Input aria-label="From date" type="date" className="!w-40" disabled={skip('date')} value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} />
          <Input aria-label="To date" type="date" className="!w-40" disabled={skip('date')} value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} />
          <Select aria-label="Site" className="!w-56" value={f.site} placeholder="All sites" options={db.sites.map((s) => ({ value: s.id, label: s.name }))} onChange={(site) => setF({ ...f, site })} />
          <Select aria-label="Vendor" className="!w-56" disabled={skip('vendor')} value={f.vendor} placeholder="All vendors" options={db.vendors.map((v) => ({ value: v.id, label: v.name }))} onChange={(vendor) => setF({ ...f, vendor })} />
        </div>
        <Table key={name} search={false} size={15} rows={rows} empty="No data for this selection." columns={report.head.map((h, i) => ({ head: h, right: typeof report.rows[0]?.[i] === 'number', cell: (r: (string | number)[]) => (typeof r[i] === 'number' ? num(r[i] as number) : r[i]) }))} />
      </Card>
    </>
  );
}
