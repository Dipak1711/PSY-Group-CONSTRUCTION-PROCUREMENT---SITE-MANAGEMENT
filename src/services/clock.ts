/** Single source of "now" so demo data can be back-dated through the real business actions. */
let fixed: Date | null = null;
export const setClock = (d: Date | null) => { fixed = d; };
export const now = () => (fixed ? new Date(fixed) : new Date());
const pad = (n: number) => String(n).padStart(2, '0');
export const isoDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => isoDate(now());
export const addDays = (n: number, from = now()) => { const d = new Date(from); d.setDate(d.getDate() + n); return isoDate(d); };
