import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Calculator, Crown, Eye, EyeOff, Handshake, HardHat, LoaderCircle, Lock, ShoppingCart, User, Warehouse, Wrench } from 'lucide-react';
import { useDB } from '../../services/storage';
import { useFeedback } from '../../components/common/ui';
import { DEMO_PASSWORD } from '../../data/seed';
import { LoginBackground } from './LoginBackground';
import { STAGES } from '../../services/guide';
import './login-motion.css';

const DEMO = [
  { username: 'owner', label: 'Owner', Icon: Crown },
  { username: 'partner', label: 'Partner', Icon: Handshake },
  { username: 'purchase', label: 'Purchase', Icon: ShoppingCart },
  { username: 'accounts', label: 'Accounts', Icon: Calculator },
  { username: 'engineer', label: 'Site Engineer', Icon: HardHat },
  { username: 'store', label: 'Store', Icon: Warehouse },
  { username: 'contractor', label: 'Contractor', Icon: Wrench },
];

// Written out in full so Tailwind finds the class names: the last tile fills the rest of its row.
const LAST_SPAN = ['col-span-1', 'col-span-4', 'col-span-3', 'col-span-2'];

// Entrance delay for one element.
const after = (seconds: number) => ({ '--d': `${seconds}s` }) as React.CSSProperties;

const inputClass = 'h-12 w-full rounded-xl border border-stone-300 bg-white pr-11 pl-11 text-[15px] text-ink transition focus:border-brand focus:ring-4 focus:ring-brand/10 focus:outline-none';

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
  const [busy, setBusy] = useState(false);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const pick = (name: string) => { setPicked(name); setUsername(name); setPassword(demoPassword(name)); };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const u = find(username);
    if (!u || u.password !== password) return toast('Wrong username or password.', true);
    if (u.status !== 'Active') return toast('This account is inactive.', true);
    // A short pause so the loader is seen before the dashboard opens.
    setBusy(true);
    timer.current = window.setTimeout(() => onLogin(u.id), 700);
  };

  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      {/* The video background is near white (246-254), so a small brightness lift hides its box edges. */}
      <div className="relative hidden flex-col border-r border-stone-200 bg-white lg:flex">
        <div className="relative min-h-0 flex-1 overflow-hidden">
          <video src="/login.mp4" autoPlay muted loop playsInline aria-label="PSY Group construction site animation"
            className="absolute top-1/2 left-1/2 h-[122%] max-w-none -translate-x-1/2 -translate-y-1/2 brightness-[1.045] contrast-[1.04] [mask-image:linear-gradient(90deg,transparent,#000_6%,#000_94%,transparent)]" />
        </div>
        {/* How a purchase moves through the system. */}
        <ol aria-label="Purchase flow" className="lm-in relative mx-auto mb-6 grid w-full max-w-2xl flex-none grid-cols-7 px-4" style={after(0.5)}>
          <span aria-hidden className="absolute top-3.5 right-[calc((100%-2rem)/14+1rem)] left-[calc((100%-2rem)/14+1rem)] h-0.5 bg-stone-200"><span className="lm-track block h-full bg-gold" /></span>
          {STAGES.map((stage, i) => (
            <li key={stage} className="relative flex flex-col items-center gap-2 text-center">
              <span className="lm-dot grid size-7 place-items-center rounded-full border border-[#d9c7ab] bg-white text-[11px] font-bold text-gold" style={after(i * 1.2)}>{i + 1}</span>
              <span className="lm-name text-[11px] leading-tight font-semibold text-stone-500" style={after(i * 1.2)}>{stage}</span>
            </li>
          ))}
        </ol>
      </div>
      <div className="relative flex items-center justify-center bg-[#faf6f0] px-5 py-6 sm:px-10">
        <LoginBackground />
        <div className="relative w-full max-w-md">
          <img src="/logo.svg" alt="PSY Group" className="mb-6 h-12 lg:hidden" />
          <form onSubmit={submit} className="min-w-0">
            <div className="lm-in">
              <h2 className="text-3xl font-bold tracking-tight text-ink">Sign in</h2>
              <span aria-hidden className="lm-title-line mt-2 block h-1 w-14 rounded-full bg-linear-to-r from-brand to-gold" />
              <p className="mt-2.5 mb-6 text-sm text-stone-500">Select your role to continue</p>
            </div>

            <div role="tablist" aria-label="Role" className="mb-6 grid grid-cols-4 gap-2">
              {tabs.map((d, i) => (
                <button type="button" role="tab" aria-selected={d.username === picked} key={d.username} onClick={() => pick(d.username)} style={after(0.15 + i * 0.06)}
                  className={`lm-pop group flex flex-col items-center gap-2 rounded-2xl border px-1 py-3 text-xs font-semibold transition duration-200 hover:-translate-y-1 hover:shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand! ${i === tabs.length - 1 ? LAST_SPAN[tabs.length % 4] : ''} ${d.username === picked ? 'border-brand bg-linear-to-b from-brand to-brand-dark text-white shadow-lg shadow-brand/25' : 'border-[#ead7bb] bg-white text-ink shadow-sm hover:border-gold hover:bg-[#fcf1e0]'}`}>
                  <span className={`grid size-9 place-items-center rounded-full transition ${d.username === picked ? 'lm-picked-icon bg-white/15 text-[#f1dcc0]' : 'bg-[#f1dcc0] text-brand group-hover:bg-brand group-hover:text-white'}`}><d.Icon size={18} strokeWidth={1.9} /></span>
                  {d.label}
                </button>
              ))}
            </div>

            <div className="lm-in" style={after(0.45)}>
            <label htmlFor="login-username" className="mb-1.5 block text-sm font-semibold text-ink">Username</label>
            <div className="relative mb-4">
              <User size={18} className="absolute top-[15px] left-3.5 text-stone-400" />
              <input id="login-username" className={inputClass} value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required />
            </div>

            </div>

            <div className="lm-in" style={after(0.53)}>
            <label htmlFor="login-password" className="mb-1.5 block text-sm font-semibold text-ink">Password</label>
            <div className="relative mb-6">
              <Lock size={18} className="absolute top-[15px] left-3.5 text-stone-400" />
              <input id="login-password" type={show ? 'text' : 'password'} className={inputClass} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
              <button type="button" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)} className="absolute top-2.5 right-2.5 rounded-md p-1.5 text-stone-400 hover:text-brand">{show ? <EyeOff size={18} /> : <Eye size={18} />}</button>
            </div>

            </div>

            <div className="lm-in" style={after(0.61)}>
              <button type="submit" disabled={busy} className="lm-shine group relative flex h-12 w-full items-center justify-center gap-2 overflow-hidden rounded-xl bg-linear-to-r from-brand via-[#7a2c33] to-brand text-[15px] font-bold text-white shadow-lg shadow-brand/25 transition hover:-translate-y-0.5 hover:shadow-xl hover:shadow-brand/30 disabled:cursor-wait">
                {busy ? <><LoaderCircle size={18} className="animate-spin" />Signing in</> : <>Sign In<ArrowRight size={18} className="transition group-hover:translate-x-1" /></>}
              </button>
            </div>

            {demo && demoPassword(demo.username) && (
              <p className="mt-5 text-center text-xs text-stone-500">Demo login: <strong className="text-ink">{demo.username}</strong> / <strong className="text-ink">{DEMO_PASSWORD}</strong></p>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
