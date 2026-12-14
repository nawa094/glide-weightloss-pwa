// The Glide Path drawn as a landing approach: amber dashed slope = the plan,
// white line = your trend, milestone markers along the slope, a runway at the goal.
import { dayNum, days, parseD } from '../dates';
import { r1 } from '../format';
import type { ISODate, Profile, TrendPoint } from '../types';

interface Args { start: number; goal: number; lost: number; trend: TrendPoint[]; on: ISODate; profile: Profile }

const W = 360, H = 190, L = 8, R = 10, T = 22, B = 30;
const AMBER = '#ffb627', NAVY = '#14213d';

export function glideChart({ start, goal, lost, trend, on, profile: p }: Args): string {
  const pts = trend.filter(x => x.date >= p.startDate || days(x.date, on) < 60);
  const xa = Math.min(dayNum(p.startDate), dayNum(on), ...pts.map(x => dayNum(x.date)));
  const xb = dayNum(p.goalDate);
  const ya = goal - 3, yb = Math.max(start, ...pts.map(x => x.kg)) + 2;
  const X = (x: number) => L + (x - xa) / (xb - xa || 1) * (W - L - R);
  const Y = (y: number) => T + (yb - y) / (yb - ya) * (H - T - B);
  const sx = X(dayNum(p.startDate)), gx = X(xb), sy = Y(start), gy = Y(goal);
  const out: string[] = [];

  // runway at the goal
  out.push(
    `<line x1="${gx - 46}" x2="${gx}" y1="${gy + 6}" y2="${gy + 6}" stroke="rgba(255,255,255,.22)" stroke-width="8" stroke-linecap="round"/>`,
    `<line x1="${gx - 42}" x2="${gx - 4}" y1="${gy + 6}" y2="${gy + 6}" stroke="rgba(255,255,255,.7)" stroke-width="1.2" stroke-dasharray="4 4"/>`,
    `<text x="${gx}" y="${gy + 24}" text-anchor="end">goal ${r1(goal)}</text>`
  );
  // the plan slope
  out.push(`<line x1="${sx}" y1="${sy}" x2="${gx}" y2="${gy}" stroke="${AMBER}" stroke-width="2" stroke-dasharray="7 6" stroke-linecap="round"/>`);
  // milestones along it
  const total = p.goalLossKg || 50, step = total > 25 ? 10 : 5;
  for (let k = step; k < total; k += step) {
    const f = k / (start - goal), mx = sx + (gx - sx) * f, my = sy + (gy - sy) * f, got = lost >= k;
    out.push(
      `<circle cx="${mx}" cy="${my}" r="${got ? 4.5 : 3.5}" fill="${got ? AMBER : NAVY}" stroke="${AMBER}" stroke-width="1.5"/>`,
      `<text x="${mx + 6}" y="${my + 16}" text-anchor="middle">−${k}</text>`
    );
  }
  // today
  const tx = X(dayNum(on));
  out.push(
    `<line x1="${tx}" x2="${tx}" y1="${T - 8}" y2="${H - B + 8}" stroke="rgba(255,255,255,.18)"/>`,
    `<text x="${tx}" y="${H - 6}" text-anchor="middle">today</text>`
  );
  // raw weigh-ins, then the trend on top
  pts.forEach(x => out.push(`<circle cx="${X(dayNum(x.date))}" cy="${Y(x.kg)}" r="1.8" fill="rgba(255,255,255,.35)"/>`));
  if (pts.length > 1) out.push(`<polyline fill="none" stroke="#fff" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" points="${pts.map(x => `${X(dayNum(x.date))},${Y(x.trend)}`).join(' ')}"/>`);
  const last = pts.at(-1);
  if (last) {
    const lx = X(dayNum(last.date)), ly = Y(last.trend);
    out.push(`<circle cx="${lx}" cy="${ly}" r="9" fill="rgba(255,255,255,.15)"/><circle cx="${lx}" cy="${ly}" r="5" fill="#fff"/>`);
  }
  out.push(`<text x="${sx}" y="${H - 6}">${parseD(p.startDate).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}</text>`);
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Your trend weight against the planned glide path">${out.join('')}</svg>`;
}
