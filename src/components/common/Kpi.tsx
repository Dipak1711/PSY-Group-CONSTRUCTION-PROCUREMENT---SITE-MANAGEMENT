/** Overview card, styled like the cards in the Vardhman workspace. */
import type { ReactNode } from 'react';

export type Tone = 'brand' | 'blue' | 'green' | 'amber' | 'red';
const TONES: Record<Tone, string> = { brand: '#602127', blue: '#3b6fb6', green: '#168a5f', amber: '#c77d0a', red: '#d64a42' };

export function Kpi({ label, value, sub, icon, tone = 'brand', onClick, on }: { label: string; value: ReactNode; sub?: ReactNode; icon?: ReactNode; tone?: Tone; onClick?: () => void; on?: boolean }) {
  const c = TONES[tone];
  const Box = onClick ? 'button' : 'div';
  return (
    <Box type={onClick ? 'button' : undefined} onClick={onClick} aria-pressed={onClick ? !!on : undefined}
      className="relative block h-full w-full min-w-0 overflow-hidden rounded-2xl border px-3.5 py-3 text-left shadow-sm"
      style={{ borderColor: on ? c : `color-mix(in srgb, ${c} 26%, white)`, boxShadow: on ? `0 0 0 2px ${c}` : undefined, background: `linear-gradient(135deg, #fff 15%, color-mix(in srgb, ${c} 12%, white))` }}>
      <span aria-hidden className="pointer-events-none absolute -top-10 -right-8 h-28 w-28 rounded-full" style={{ background: `color-mix(in srgb, ${c} 9%, transparent)` }} />
      <span className="relative flex items-center justify-between gap-2 text-[12.5px] font-medium text-stone-500"><span className="truncate">{label}</span>{icon && <i className="grid h-7 w-7 flex-none place-items-center rounded-lg text-white" style={{ background: c }}>{icon}</i>}</span>
      <b className="block text-[21px] leading-snug font-bold text-ink">{value}</b>
      {sub && <small className="block truncate text-[11.5px] text-stone-500">{sub}</small>}
    </Box>
  );
}
