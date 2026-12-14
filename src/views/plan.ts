import { days, fmtD, today } from '../dates';
import { num, r1 } from '../format';
import { bmi, plan, trendSeries } from '../maths';
import { store } from '../store';
import { glideChart } from './glide-chart';
import type { View } from './view';

function welcome() {
  const p = store.state.profile;
  return `
  <section class="hero"><div class="when">Your approach</div>
    <div class="readout">−${p.goalLossKg}<small>kg</small></div>
    <p style="color:var(--on-ink-dim);max-width:34ch">From ${fmtD(p.startDate)} to ${fmtD(p.goalDate)}. Add your height and a first weigh-in, and this turns into your live glide path.</p>
    <div class="row" style="margin:16px 0 18px"><a class="btn" href="#me">Set up profile</a><a class="btn" href="#weight" style="background:rgba(255,255,255,.12)">Log a weigh-in</a></div>
  </section>`;
}

function projection(pc: number | null, current: number, goal: number, daysLeft: number, goalDate: string) {
  if (pc == null) return 'Log a couple of weeks of weigh-ins and your projection shows up here.';
  if (pc >= -0.05) return `Your trend is flat right now (${r1(pc)} kg a week). One steady week turns it around.`;
  const projEnd = current + pc * Math.max(daysLeft, 0) / 7;
  const eta = new Date(); eta.setDate(eta.getDate() + Math.round((current - goal) / -pc * 7));
  return `You're losing <b>${r1(-pc)} kg a week</b>. Keep that up and you'll be <b>${r1(projEnd)} kg</b> on ${fmtD(goalDate)}, landing on goal around <b>${eta.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</b>.`;
}

export const planView: View = {
  render() {
    const s = store.state, p = s.profile, t = today(), P = plan(s, t);
    if (!P) return welcome();
    const before = t < p.startDate, diff = P.current - P.target, b = bmi(P.current, p.heightCm);
    const status = before ? `<span class="status pre">Starts in ${days(t, p.startDate)} days</span>`
      : Math.abs(diff) < 0.5 ? '<span class="status on">On the line</span>'
      : diff < 0 ? `<span class="status ahead">${r1(-diff)} kg ahead of the line</span>`
      : `<span class="status behind">${r1(diff)} kg above the line</span>`;
    const nextK = Math.min(Math.floor(P.lost / 5 + 1) * 5, p.goalLossKg);
    const pills: string[] = [];
    for (let k = 5; k <= p.goalLossKg; k += 5) pills.push(`<span class="pill ${P.lost >= k ? 'got' : ''}">−${k}</span>`);

    return `
    <section class="hero">
      <div class="when">${before ? 'Pre-season' : `Day ${days(p.startDate, t) + 1} of ${days(p.startDate, p.goalDate) + 1}`}</div>
      <div class="readout">${r1(P.current)}<small>kg</small></div>
      ${status}
      ${glideChart({ start: P.start, goal: P.goal, lost: P.lost, trend: trendSeries(s.weights), on: t, profile: p })}
      <div class="strip">
        <div><span>Lost</span><b>${r1(P.lost)}</b></div>
        <div><span>Line today</span><b>${r1(P.target)}</b></div>
        <div><span>To go</span><b>${r1(P.toGo)}</b></div>
        <div><span>BMI</span><b>${b ? r1(b) : '–'}</b></div>
      </div>
    </section>
    <div class="panel"><h2>Where this is heading</h2>
      <p>${projection(P.pace, P.current, P.goal, P.daysLeft, p.goalDate)}</p>
      <div class="figures">
        <div><span>Needed pace</span><b>${r1(P.neededKgPerWeek)}</b><em>kg/wk</em></div>
        <div><span>Eat about</span><b>${P.budget ? num(P.budget) : '–'}</b><em>kcal/day</em></div>
      </div>
      ${P.burn ? `<p class="muted">That's a ${num(P.neededDeficit)} kcal daily deficit from the ~${num(P.burn)} you burn.</p>` : '<p class="muted">Add your birth year and height in Me to get a daily calorie number.</p>'}
      ${P.neededKgPerWeek > 1 ? '<p class="note">That pace is over 1 kg a week. Worth checking in with a doctor so it stays safe.</p>' : ''}
    </div>
    <div class="panel"><h2>Milestones <small>${Math.round(P.pctDone)}% of the way</small></h2>
      <div class="bar done"><i style="width:${P.pctDone}%"></i></div>
      <p class="muted">${P.lost >= p.goalLossKg ? 'Goal reached. Unreal.' : `Next up: −${nextK} kg, ${r1(nextK - P.lost)} kg away.`}</p>
      <p>${pills.join('')}</p>
    </div>`;
  }
};
