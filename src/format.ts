const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
/** Escape user text before it goes into an HTML template. */
export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ESC[c] ?? c);
export const r1 = (n: number) => Math.round(n * 10) / 10;
export const num = (n: number) => Math.round(n).toLocaleString();
export const uid = () => Math.random().toString(36).slice(2, 10);
export const parseNum = (s: string) => { const v = parseFloat(s.replace(',', '.')); return Number.isFinite(v) ? v : null; };
