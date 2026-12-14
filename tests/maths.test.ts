import { describe, expect, it } from 'vitest';
import { addDays, days } from '../src/dates';
import { parseImport } from '../src/importer';
import { bmi, bmiLabel, glideTarget, goalWeight, pace, plan, startWeight, tdee, trendSeries } from '../src/maths';
import { defaults, hydrate } from '../src/store';
import type { State } from '../src/types';

const withWeights = (pairs: [string, number][], profile: Partial<State['profile']> = {}): State => {
  const s = defaults();
  Object.assign(s.profile, profile);
  s.weights = pairs.map(([date, kg]) => ({ date, kg }));
  return s;
};

describe('dates', () => {
  it('counts days across month ends and leap years', () => {
    expect(days('2027-01-01', '2027-12-31')).toBe(364);
    expect(days('2028-02-28', '2028-03-01')).toBe(2);
    expect(addDays('2027-01-31', 1)).toBe('2027-02-01');
  });
});

describe('trend', () => {
  it('starts at the first weigh-in and smooths spikes', () => {
    const tr = trendSeries([{ date: '2027-01-02', kg: 150 }, { date: '2027-01-01', kg: 150 }, { date: '2027-01-03', kg: 156 }]);
    expect(tr.map(t => t.date)).toEqual(['2027-01-01', '2027-01-02', '2027-01-03']);
    expect(tr[0]!.trend).toBe(150);
    expect(tr[2]!.trend).toBeCloseTo(152); // a +6 spike only moves the trend a third of the way
  });
});

describe('start + goal', () => {
  it('uses the profile start weight, else the first weigh-in', () => {
    expect(startWeight(withWeights([['2027-01-05', 148]]))).toBe(148);
    expect(startWeight(withWeights([['2027-01-05', 148]], { startWeight: 150 }))).toBe(150);
    expect(goalWeight(withWeights([], { startWeight: 150, goalLossKg: 50 }))).toBe(100);
    expect(startWeight(defaults())).toBeNull();
  });

  it('draws a straight plan line from start to goal', () => {
    const s = withWeights([], { startWeight: 150, startDate: '2027-01-01', goalDate: '2027-12-31' });
    expect(glideTarget(s, '2026-12-01')).toBe(150); // before the plan: clamp to start
    expect(glideTarget(s, '2027-12-31')).toBe(100);
    expect(glideTarget(s, '2028-06-01')).toBe(100); // after: clamp to goal
    expect(glideTarget(s, addDays('2027-01-01', 182))).toBeCloseTo(125, 0);
  });
});

describe('pace', () => {
  it('needs at least a week of data', () => {
    expect(pace(trendSeries([{ date: '2027-01-01', kg: 150 }, { date: '2027-01-03', kg: 149 }]))).toBeNull();
  });
  it('reads a steady 1 kg/week loss as about -1', () => {
    const ws = Array.from({ length: 29 }, (_, i) => ({ date: addDays('2027-01-01', i), kg: 150 - i / 7 }));
    expect(pace(trendSeries(ws))!).toBeCloseTo(-1, 0);
  });
});

describe('body numbers', () => {
  it('computes BMI and labels', () => {
    expect(bmi(100, 200)).toBe(25);
    expect(bmi(100, '')).toBeNull();
    expect(bmiLabel(24.9)).toBe('healthy');
    expect(bmiLabel(41)).toBe('obese III');
  });
  it('computes TDEE with Mifflin-St Jeor', () => {
    const p = { ...defaults().profile, birthYear: 1990, heightCm: 180, activity: 1.2 } as const;
    // 10*100 + 6.25*180 - 5*37 + 5 = 1945; × 1.2 = 2334
    expect(tdee(p, 100, 2027)).toBe(2334);
    expect(tdee({ ...p, heightCm: '' }, 100)).toBeNull();
  });
});

describe('plan', () => {
  it('returns null until there is a start weight', () => {
    expect(plan(defaults(), '2027-01-01')).toBeNull();
  });
  it('never suggests eating under 1200 kcal', () => {
    const s = withWeights([['2027-12-01', 150]], { startWeight: 150, birthYear: 1990, heightCm: 180 });
    const P = plan(s, '2027-12-01')!;
    expect(P.toGo).toBe(50);
    expect(P.budget).toBe(1200);
  });
});

describe('import text', () => {
  it('reads plain numbers, key=value and dates', () => {
    expect(parseImport('8123')).toMatchObject({ steps: 8123 });
    expect(parseImport('weight=112,4')).toMatchObject({ kg: 112.4 });
    expect(parseImport('steps=500;date=2027-02-03')).toEqual({ date: '2027-02-03', steps: 500 });
    expect(parseImport('hello')).toBeNull();
    expect(parseImport('weight=5')).toBeNull();
  });
});

describe('hydrate', () => {
  it('fills fields missing from old backups', () => {
    const s = hydrate({ profile: { name: 'N' }, reminders: { weigh: { on: true } } });
    expect(s.profile.name).toBe('N');
    expect(s.profile.goalLossKg).toBe(50);
    expect(s.reminders.weigh).toEqual({ on: true, time: '07:30' });
    expect(s.reminders.water.every).toBe(90);
  });
});
