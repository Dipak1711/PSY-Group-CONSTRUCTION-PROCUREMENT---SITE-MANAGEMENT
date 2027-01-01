import { useEffect, useState } from 'react';
import { Banknote, IndianRupee } from 'lucide-react';
import { STAGES } from '../../services/guide';

const LAST = STAGES.length - 1;

// Coins and notes that fly out of the Payment step: where each ends up (px), its tilt and its start delay (s).
const MONEY = [
  { note: false, x: -58, y: -52, r: -30, d: 0.1 },
  { note: true, x: -30, y: -96, r: -16, d: 0.25 },
  { note: false, x: 2, y: -124, r: 12, d: 0.15 },
  { note: true, x: 32, y: -84, r: 18, d: 0.4 },
  { note: false, x: 48, y: -44, r: 35, d: 0.3 },
  { note: false, x: -18, y: -62, r: -10, d: 0.6 },
];

/** How a purchase moves through the system. One counter drives the line, the steps and the money, so they stay together. */
export function PurchaseFlow() {
  const [step, setStep] = useState(0);
  useEffect(() => {
    // Payment stays longer so the money can be seen.
    const timer = window.setTimeout(() => setStep((s) => (s + 1) % STAGES.length), step === LAST ? 2800 : 1200);
    return () => window.clearTimeout(timer);
  }, [step]);
  const paid = step === LAST;

  return (
    <ol aria-label="Purchase flow" className="lm-in relative mx-auto mb-6 grid w-full max-w-2xl flex-none grid-cols-7 px-4" style={{ '--d': '.5s' } as React.CSSProperties}>
      <span aria-hidden className="absolute top-3.5 right-[calc((100%-2rem)/14+1rem)] left-[calc((100%-2rem)/14+1rem)] h-0.5 bg-stone-200">
        {/* No transition on the way back to the start. */}
        <span className={`block h-full origin-left ${paid ? 'bg-green-600' : 'bg-gold'} ${step ? 'transition-transform duration-500' : ''}`} style={{ transform: `scaleX(${step / LAST})` }} />
      </span>
      {STAGES.map((stage, i) => {
        const on = i === step;
        const green = on && i === LAST;
        return (
          <li key={stage} aria-current={on ? 'step' : undefined} className="relative flex flex-col items-center gap-2 text-center">
            <span className={`grid size-7 place-items-center rounded-full border text-[11px] font-bold transition duration-300 ${green ? 'scale-125 border-green-600 bg-green-600 text-white ring-8 ring-green-600/15' : on ? 'scale-115 border-brand bg-brand text-white ring-6 ring-brand/12' : 'border-[#d9c7ab] bg-white text-gold'}`}>
              {i === LAST ? <IndianRupee size={14} strokeWidth={2.75} /> : i + 1}
            </span>
            <span className={`text-[11px] leading-tight font-semibold ${green ? 'text-green-700' : on ? 'text-brand' : 'text-stone-500'}`}>{stage}</span>
            {green && MONEY.map((m) => (
              <span key={m.x} aria-hidden className="lm-money" style={{ '--x': `${m.x}px`, '--y': `${m.y}px`, '--r': `${m.r}deg`, animationDelay: `${m.d}s` } as React.CSSProperties}>
                {m.note
                  ? <Banknote size={26} className="fill-green-100 text-green-700" />
                  : <span className="grid size-6 place-items-center rounded-full border-2 border-amber-500 bg-amber-300 text-amber-900 shadow"><IndianRupee size={12} strokeWidth={3} /></span>}
              </span>
            ))}
          </li>
        );
      })}
    </ol>
  );
}
