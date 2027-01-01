/** Dashboard helpers. */
import { useEffect, useState } from 'react';

/** Category colours, checked for colour-blind separation. Every value is also written out. */
export const SERIES = ['#8c2f39', '#2a78d6', '#c98500', '#1f8a5f'];
export const OTHER = '#a8a29e';

/** A number that counts up from zero when it first appears. */
export function CountUp({ value, format = String }: { value: number; format?: (n: number) => string }) {
  const [shown, setShown] = useState(() => (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches ? value : 0));
  useEffect(() => {
    if (shown === value) return;
    const from = shown, start = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const t = Math.min(1, Math.max(0, now - start) / 900);
      setShown(t === 1 ? value : Math.round(from + (value - from) * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  return <>{format(shown)}</>;
}
