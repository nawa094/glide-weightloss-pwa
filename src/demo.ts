import { addDays, today } from './dates';
import { r1, uid } from './format';
import { defaults } from './store';
import type { State } from './types';

export function demoData(): State {
  const d = defaults();
  Object.assign(d.profile, { name: 'Demo', birthYear: 1990, heightCm: 180, startWeight: 150, startDate: '2027-01-01' });
  const base = addDays(today(), -60);
  let kg = 152;
  for (let i = 0; i <= 60; i++) {
    const date = addDays(base, i);
    kg -= 0.13;
    if (i % 2 === 0 || i > 50) d.weights.push({ date, kg: r1(kg + (Math.random() - 0.5) * 1.4) });
    d.steps[date] = 4000 + Math.round(Math.random() * 7000);
  }
  const t = today();
  ([['Breakfast', 'Greek yoghurt + berries', 210, '08:00'], ['Lunch', 'Chicken salad wrap', 480, '13:00'], ['Dinner', 'Salmon, rice, broccoli', 620, '19:00']] as const)
    .forEach(([meal, name, kcal, time]) => d.foods.push({ id: uid(), date: t, time, meal, name, kcal, brand: '', barcode: '', qty: '' }));
  d.foods.push({ id: uid(), date: base, time: '12:00', meal: 'Lunch', name: 'Burger & chips', kcal: null, brand: '', barcode: '', qty: '' });
  return d;
}
