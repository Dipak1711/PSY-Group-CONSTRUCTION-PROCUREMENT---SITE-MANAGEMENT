export const money = (n: number) => '₹' + (n || 0).toLocaleString('en-IN', { minimumFractionDigits: Number.isInteger(n || 0) ? 0 : 2, maximumFractionDigits: 2 });
export const num = (n: number) => (n || 0).toLocaleString('en-IN', { maximumFractionDigits: 3 });
export const date = (s?: string) => (s ? new Date(s.length === 10 ? s + 'T00:00:00' : s).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
export const dateTime = (s: string) => new Date(s).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
