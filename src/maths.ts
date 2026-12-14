// Pure weight-loss maths. No DOM, no storage: everything takes state in and returns numbers.
import { days } from './dates';
import type { ISODate, Profile, State, TrendPoint, WeighIn } from './types';

export const KCAL_PER_KG = 7700;
export const MIN_KCAL = 1200;

export const sortWeights = (ws: WeighIn[]) => [...ws].sort((a, b) => a.date.localeCompare(b.date));

/** Exponentially smoothed weight, which filters out daily water-weight noise. */
export function trendSeries(ws: WeighIn[]): TrendPoint[] {
  let t: number | null = null;
  return sortWeights(ws).map((w, i) => {
    const a = Math.max(0.1, 1 / (i + 1));
    t = t == null ? w.kg : t + a * (w.kg - t);
    return { date: w.date, kg: w.kg, trend: t };
  });
}

export const bmi = (kg: number, heightCm: number | '') => (heightCm ? kg / (heightCm / 100) ** 2 : null);

export function bmiLabel(b: number | null) {
  if (b == null) return '';
  if (b < 18.5) return 'under';
  if (b < 25) return 'healthy';
  if (b < 30) return 'overweight';
  if (b < 35) return 'obese I';
  if (b < 40) return 'obese II';
  return 'obese III';
}

export function startWeight(s: State): number | null {
  if (s.profile.startWeight !== '') return s.profile.startWeight;
  return sortWeights(s.weights)[0]?.kg ?? null;
}

export function goalWeight(s: State): number | null {
  const sw = startWeight(s);
  return sw == null ? null : sw - (s.profile.goalLossKg || 50);
}

export const currentWeight = (s: State) => trendSeries(s.weights).at(-1)?.trend ?? startWeight(s);

/** Where the plan line says you should be on a given date. */
export function glideTarget(s: State, date: ISODate): number | null {
  const sw = startWeight(s), g = goalWeight(s), p = s.profile;
  if (sw == null || g == null) return null;
  const total = days(p.startDate, p.goalDate);
  if (total <= 0) return g;
  const d = Math.min(Math.max(days(p.startDate, date), 0), total);
  return sw + (g - sw) * d / total;
}

/** kg/week from a linear fit of the last ~4 weeks of trend (negative = losing). */
export function pace(tr: TrendPoint[]): number | null {
  const last = tr.at(-1);
  if (!last || tr.length < 2) return null;
  const cut = tr.filter(x => days(x.date, last.date) <= 28);
  const first = cut[0]!;
  if (days(first.date, last.date) < 6) return null;
  const xs = cut.map(x => days(first.date, x.date)), ys = cut.map(x => x.trend), n = cut.length;
  const mx = xs.reduce((a, b) => a + b) / n, my = ys.reduce((a, b) => a + b) / n;
  let numr = 0, den = 0;
  xs.forEach((x, i) => { numr += (x - mx) * (ys[i]! - my); den += (x - mx) ** 2; });
  return den ? numr / den * 7 : null;
}

/** Total daily energy expenditure (Mifflin-St Jeor × activity). */
export function tdee(p: Profile, kg: number | null, year = new Date().getFullYear()): number | null {
  if (!kg || !p.heightCm || !p.birthYear) return null;
  const age = year - p.birthYear;
  const bmr = 10 * kg + 6.25 * p.heightCm - 5 * age + (p.sex === 'female' ? -161 : 5);
  return Math.round(bmr * p.activity);
}

export interface Plan {
  start: number; goal: number; current: number; target: number;
  lost: number; toGo: number; pctDone: number;
  daysLeft: number; neededKgPerWeek: number; neededDeficit: number;
  burn: number | null; budget: number | null; pace: number | null;
}

/** Everything the Plan screen needs, in one place. */
export function plan(s: State, on: ISODate): Plan | null {
  const start = startWeight(s), goal = goalWeight(s);
  if (start == null || goal == null) return null;
  const tr = trendSeries(s.weights);
  const current = tr.at(-1)?.trend ?? start;
  const daysLeft = days(on, s.profile.goalDate);
  const neededKgPerWeek = (current - goal) / Math.max(daysLeft / 7, 1);
  const neededDeficit = Math.round(neededKgPerWeek * KCAL_PER_KG / 7);
  const burn = tdee(s.profile, current);
  const lost = start - current;
  return {
    start, goal, current, target: glideTarget(s, on) ?? start, lost, toGo: current - goal,
    pctDone: Math.max(0, Math.min(100, lost / (start - goal) * 100)),
    daysLeft, neededKgPerWeek, neededDeficit, burn,
    budget: burn ? Math.max(burn - neededDeficit, MIN_KCAL) : null,
    pace: pace(tr)
  };
}
