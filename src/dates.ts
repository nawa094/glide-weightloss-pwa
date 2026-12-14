import type { ISODate } from './types';

const pad = (n: number) => String(n).padStart(2, '0');
export const ymd = (d: Date): ISODate => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = (): ISODate => ymd(new Date());
export const parseD = (s: ISODate): Date => { const [y = 0, m = 1, d = 1] = s.split('-').map(Number); return new Date(y, m - 1, d); };
/** Whole days from a to b. */
export const days = (a: ISODate, b: ISODate) => Math.round((parseD(b).getTime() - parseD(a).getTime()) / 864e5);
export const dayNum = (s: ISODate) => days('2000-01-01', s);
export const addDays = (s: ISODate, n: number): ISODate => { const d = parseD(s); d.setDate(d.getDate() + n); return ymd(d); };
export const fmtD = (s: ISODate) => parseD(s).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
export const isISODate = (s: string): s is ISODate => /^\d{4}-\d{2}-\d{2}$/.test(s);
export { pad };
