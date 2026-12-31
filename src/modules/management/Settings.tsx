import { Download, RotateCcw, Upload } from 'lucide-react';
import { useRef } from 'react';
import { useApp } from '../../app/session';
import { exportBackup, importBackup, resetDemo } from '../../services/storage';
import { today } from '../../services/clock';
import { dateTime } from '../../services/format';
import { COMPANY } from '../../services/company';
import { Button, Card, Details, PageHeader, Table, useFeedback } from '../../components/common/ui';

export function Settings() {
  const { db } = useApp();
  const { toast, confirm } = useFeedback();
  const input = useRef<HTMLInputElement>(null);
  const backup = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([exportBackup()], { type: 'application/json' }));
    a.download = `psy-erp-backup-${today()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    toast('Backup downloaded.');
  };
  const restore = async (file?: File) => {
    if (!file || !(await confirm('Restore this backup?', 'All current data in this browser will be replaced.', 'Restore'))) return;
    try { importBackup(await file.text()); toast('Backup restored.'); } catch (e) { toast((e as Error).message, true); }
  };
  const reset = async () => {
    if (await confirm('Reset demo data?', 'Everything you entered will be removed and the sample data restored.', 'Reset')) { resetDemo(); toast('Demo data restored.'); }
  };
  return (
    <>
      <PageHeader title="Settings" />
      <Card title="Company" className="mb-4"><Details items={[['Name', COMPANY.name], ['Business', 'Real Estate & Construction'], ['Location', COMPANY.address], ['Website', COMPANY.website]]} /></Card>
      <Card title="Data" className="mb-4">
        <p className="mb-3 text-sm text-stone-500">This demo keeps all records and attachments in this browser. Export a backup to move it to another computer. Storage schema version {db.version}.</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={backup}><Download size={15} />Export backup</Button>
          <Button variant="outline" onClick={() => input.current?.click()}><Upload size={15} />Import backup</Button>
          <input ref={input} type="file" accept="application/json" hidden onChange={(e) => { restore(e.target.files?.[0]); e.target.value = ''; }} />
          <Button variant="danger" onClick={reset}><RotateCcw size={15} />Reset Demo Data</Button>
        </div>
      </Card>
    </>
  );
}

export function ActivityLog() {
  const { db, userName } = useApp();
  return (
    <>
      <PageHeader title="Activity History" hint="Who did what, and when." />
      <Card flush>
        <Table size={15} rows={[...db.activity].reverse()} columns={[
          { head: 'Date & time', cell: (a) => dateTime(a.at) },
          { head: 'User', cell: (a) => userName(a.userId) },
          { head: 'Action', cell: (a) => <b>{a.action}</b>, text: (a) => a.action },
          { head: 'Record', cell: (a) => a.record },
          { head: 'Description', cell: (a) => a.description },
        ]} />
      </Card>
    </>
  );
}
