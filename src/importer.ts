// Import steps/weight from text: "8123", "steps=8123", "weight=112.4", "steps=8123&date=2026-12-13".
// Used by the iOS Shortcut clipboard paste and ?steps= / ?weight= URL params.
import { isISODate, today } from './dates';
import { num } from './format';
import { setWeight, store } from './store';
import type { ISODate } from './types';
import { toast } from './ui';

export interface Imported { date: ISODate; steps?: number; kg?: number }

export function parseImport(raw: string): Imported | null {
  const txt = String(raw || '').trim();
  if (!txt) return null;
  const p = new URLSearchParams(/^\d+([.,]\d+)?$/.test(txt) ? `steps=${txt}` : txt.replace(/[;\n]/g, '&'));
  const d = p.get('date') ?? '';
  const out: Imported = { date: isISODate(d) ? d : today() };
  const st = parseInt(p.get('steps') ?? '', 10);
  if (st >= 0 && st < 200_000) out.steps = st;
  const kg = parseFloat((p.get('weight') ?? '').replace(',', '.'));
  if (kg > 30 && kg < 400) out.kg = kg;
  return out.steps != null || out.kg != null ? out : null;
}

/** Save an import and say what came in. */
export function applyImport(got: Imported) {
  store.update(s => {
    if (got.steps != null) s.steps[got.date] = got.steps;
    if (got.kg != null) setWeight(s, got.date, got.kg);
  });
  toast([got.steps != null && `Imported ${num(got.steps)} steps`, got.kg != null && `${got.kg} kg`].filter(Boolean).join(', '));
}
