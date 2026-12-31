import { useState } from 'react';
import { ClipboardList, Scale, PackageCheck, ReceiptText, ChevronRight } from 'lucide-react';
import { useDB } from '../../services/storage';
import { ROLE_LABEL } from '../../app/permissions';
import { Button, Field, Input, useFeedback } from '../../components/common/ui';
import { DEMO_PASSWORD } from '../../data/seed';
import { COMPANY } from '../../services/company';

const DEMO = ['owner', 'partner', 'purchase', 'engineer', 'store', 'accounts', 'contractor'];

export function Login({ onLogin }: { onLogin: (id: string) => void }) {
  const db = useDB();
  const { toast } = useFeedback();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const u = db.users.find((x) => x.username.toLowerCase() === username.trim().toLowerCase() && x.password === password);
    if (!u) return toast('Wrong username or password.', true);
    if (u.status !== 'Active') return toast('This account is inactive.', true);
    onLogin(u.id);
  };
  const accounts = db.users.filter((u) => DEMO.includes(u.username) && u.status === 'Active').sort((a, b) => DEMO.indexOf(a.username) - DEMO.indexOf(b.username));
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="hidden flex-col justify-between border-r border-stone-200 bg-white p-12 lg:flex">
        <img src="/logo.svg" alt="PSY Group" className="h-16 self-start" />
        <div>
          <p className="text-xs font-bold tracking-widest text-gold uppercase">{COMPANY.tagline}</p>
          <h1 className="mt-2 max-w-md text-3xl font-bold tracking-tight text-ink">Construction purchase, billing and site inventory, in one place.</h1>
          <ul className="mt-8 space-y-4 text-sm text-stone-600">
            {([[ClipboardList, 'Raise material requests from site'], [Scale, 'Compare vendor rates automatically'], [PackageCheck, 'Track deliveries, stock and issues'], [ReceiptText, 'Match invoices with PO before paying']] as const).map(([Icon, t]) => (
              <li key={t} className="flex items-center gap-3"><span className="rounded-lg bg-brand/5 p-2 text-brand"><Icon size={18} /></span>{t}</li>
            ))}
          </ul>
        </div>
        <p className="text-xs text-stone-400">{COMPANY.address} · {COMPANY.website}</p>
      </div>
      <div className="flex items-center justify-center p-5">
        <div className="w-full max-w-md">
          <img src="/logo.svg" alt="PSY Group" className="mb-6 h-12 lg:hidden" />
          <h2 className="text-2xl font-bold text-ink">Sign in</h2>
          <form onSubmit={submit} className="mt-4 space-y-3">
            <Field label="Username"><Input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required /></Field>
            <Field label="Password"><Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required /></Field>
            <Button type="submit" className="w-full">Sign in</Button>
          </form>
          <p className="mt-7 mb-2 text-xs font-semibold text-stone-500">DEMO ACCOUNTS — click a role to enter (password: {DEMO_PASSWORD})</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {accounts.map((u) => (
              <button key={u.id} onClick={() => onLogin(u.id)} className="group flex items-center justify-between rounded-lg border border-stone-200 bg-white px-3 py-2 text-left hover:border-brand">
                <span><span className="block text-sm font-semibold text-ink">{ROLE_LABEL[u.role]}</span><span className="text-xs text-stone-400">{u.username} · {u.name}</span></span>
                <ChevronRight size={15} className="text-stone-300 group-hover:text-brand" />
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
