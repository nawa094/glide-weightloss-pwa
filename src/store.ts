import type { ISODate, State } from './types';

const KEY = 'glide:v1'; // keep the v1 key so existing data carries over

export const defaults = (): State => ({
  profile: {
    name: '', sex: 'male', birthYear: '', heightCm: '', startWeight: '', goalLossKg: 50,
    startDate: '2027-01-01', goalDate: '2027-12-31', activity: 1.375, stepGoal: 8000
  },
  profileHistory: [], weights: [], foods: [], steps: {},
  reminders: {
    weigh: { on: false, time: '07:30' },
    water: { on: false, every: 90, from: '08:00', to: '20:00' },
    fast: { on: false, start: '20:00', end: '12:00' }
  },
  fired: {}
});

/** Merge saved/imported data over defaults so older backups gain new fields. */
export function hydrate(raw: unknown): State {
  const d = defaults();
  if (!raw || typeof raw !== 'object') return d;
  const r = raw as Partial<State>;
  return {
    ...d, ...r,
    profile: { ...d.profile, ...r.profile },
    reminders: {
      weigh: { ...d.reminders.weigh, ...r.reminders?.weigh },
      water: { ...d.reminders.water, ...r.reminders?.water },
      fast: { ...d.reminders.fast, ...r.reminders?.fast }
    }
  };
}

function load(): State {
  try { return hydrate(JSON.parse(localStorage.getItem(KEY) ?? 'null')); } catch { return defaults(); }
}

let state = load();
const listeners = new Set<() => void>();

export const store = {
  get state() { return state; },
  /** Persist without re-rendering (e.g. reminder bookkeeping). */
  persist() { localStorage.setItem(KEY, JSON.stringify(state)); },
  /** Apply a change, persist it, and re-render. */
  update(fn: (s: State) => void) { fn(state); this.persist(); listeners.forEach(l => l()); },
  /** Re-render without changing data (e.g. view-only state like the selected day). */
  refresh() { listeners.forEach(l => l()); },
  replace(next: State) { state = next; this.persist(); listeners.forEach(l => l()); },
  subscribe(l: () => void) { listeners.add(l); }
};

export function setWeight(s: State, date: ISODate, kg: number, waist: number | null = null) {
  s.weights = s.weights.filter(w => w.date !== date);
  s.weights.push({ date, kg, waist });
}
