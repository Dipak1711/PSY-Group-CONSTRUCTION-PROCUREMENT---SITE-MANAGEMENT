import { useState } from 'react';
import { Eye, EyeOff, Lock, User } from 'lucide-react';
import { useDB } from '../../services/storage';
import { useFeedback } from '../../components/common/ui';
import { DEMO_PASSWORD } from '../../data/seed';

const DEMO = [
  { username: 'owner', label: 'Owner', about: 'Full access, including settings and reports' },
  { username: 'partner', label: 'Partner', about: 'Approvals and project overview' },
  { username: 'purchase', label: 'Purchase', about: 'Requests, quotations and purchase orders' },
  { username: 'engineer', label: 'Site Engineer', about: 'Material requests and site work' },
  { username: 'store', label: 'Store', about: 'Goods receipt, stock and issues' },
  { username: 'accounts', label: 'Accounts', about: 'Bills, payments and ledgers' },
  { username: 'contractor', label: 'Contractor', about: 'Own work and payments' },
];

const inputClass = 'w-full rounded-lg border border-stone-300 bg-stone-50 py-2.5 pr-11 pl-10 text-sm text-ink focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand/15 focus:outline-none';

export function Login({ onLogin }: { onLogin: (id: string) => void }) {
  const db = useDB();
  const { toast } = useFeedback();
  const find = (name: string) => db.users.find((u) => u.username.toLowerCase() === name.trim().toLowerCase());
  // A password changed by the admin is never shown or filled in.
  const demoPassword = (name: string) => (find(name)?.password === DEMO_PASSWORD ? DEMO_PASSWORD : '');
  const tabs = DEMO.filter((d) => find(d.username)?.status === 'Active');
  const [picked, setPicked] = useState('owner');
  const [username, setUsername] = useState('owner');
  const [password, setPassword] = useState(() => demoPassword('owner'));
  const [show, setShow] = useState(false);
  const demo = tabs.find((d) => d.username === picked);

  const pick = (name: string) => { setPicked(name); setUsername(name); setPassword(demoPassword(name)); };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const u = find(username);
    if (!u || u.password !== password) return toast('Wrong username or password.', true);
    if (u.status !== 'Active') return toast('This account is inactive.', true);
    onLogin(u.id);
  };

  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      {/* The video is tall: it is sized so the logo and the site stay in view, and its side edges fade into the white. */}
      <div className="relative hidden overflow-hidden border-r border-stone-200 bg-white lg:block">
        <video src="/login.mp4" autoPlay muted loop playsInline aria-label="PSY Group construction site animation"
          className="absolute top-1/2 left-1/2 h-[118%] max-w-none -translate-x-1/2 -translate-y-1/2 brightness-[1.03] [mask-image:linear-gradient(90deg,transparent,#000_7%,#000_93%,transparent)]" />
      </div>
      <div className="flex items-center justify-center bg-white px-5 py-6 sm:px-10">
        <div className="w-full max-w-md">
          <img src="/logo.svg" alt="PSY Group" className="mb-6 h-12 lg:hidden" />
          <form onSubmit={submit} className="min-w-0">
            <h2 className="text-3xl font-bold text-ink">Sign in</h2>
            <p className="mt-1 mb-5 text-sm text-stone-500">Login with demo credentials.</p>

            <div role="tablist" aria-label="Demo role" className="mb-5 flex flex-wrap gap-1 rounded-xl border border-stone-200 bg-stone-100 p-1.5">
              {tabs.map((d) => (
                <button type="button" role="tab" aria-selected={d.username === picked} key={d.username} onClick={() => pick(d.username)}
                  className={`rounded-lg border px-3 py-1.5 text-sm font-semibold ${d.username === picked ? 'border-brand bg-white text-brand shadow-sm' : 'border-transparent text-stone-600 hover:text-brand'}`}>{d.label}</button>
              ))}
            </div>

            <label htmlFor="login-username" className="mb-1 block text-sm font-semibold text-ink">Username</label>
            <div className="relative mb-3.5">
              <User size={17} className="absolute top-3 left-3 text-stone-400" />
              <input id="login-username" className={inputClass} value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required />
            </div>

            <label htmlFor="login-password" className="mb-1 block text-sm font-semibold text-ink">Password</label>
            <div className="relative mb-4">
              <Lock size={17} className="absolute top-3 left-3 text-stone-400" />
              <input id="login-password" type={show ? 'text' : 'password'} className={inputClass} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
              <button type="button" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)} className="absolute top-2 right-2 rounded-md p-1 text-stone-400 hover:text-brand">{show ? <EyeOff size={17} /> : <Eye size={17} />}</button>
            </div>

            <button type="submit" className="w-full rounded-lg bg-brand py-3 text-[15px] font-bold text-white hover:bg-brand-dark">Sign In</button>

            {demo && (
              <div className="mt-4 rounded-xl border border-stone-200 px-4 py-3 text-sm text-ink">
                <b className="block">Demo credentials ({demo.label})</b>
                <span className="block">Username: <strong>{demo.username}</strong></span>
                {demoPassword(demo.username) && <span className="block">Password: <strong>{DEMO_PASSWORD}</strong></span>}
                <small className="mt-0.5 block text-xs text-stone-500">{demo.about}. Demo only; this is not real security.</small>
              </div>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
