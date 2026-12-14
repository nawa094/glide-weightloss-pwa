import { fmtD, today } from '../dates';
import { demoData } from '../demo';
import { esc, num, r1 } from '../format';
import { bmi, bmiLabel, currentWeight, goalWeight, startWeight, tdee, trendSeries } from '../maths';
import { askNotif, notifNote, notify } from '../notifications';
import { hydrate, store } from '../store';
import type { Profile, State } from '../types';
import { $, $$, toast, val } from '../ui';
import type { View } from './view';

const ACTIVITY: [number, string][] = [
  [1.2, 'Desk job, little exercise'], [1.375, 'Light (1–3 workouts a week)'],
  [1.55, 'Moderate (3–5 a week)'], [1.725, 'Very active']
];

const NUDGES: Record<string, { label: string; msgs: string[] }> = {
  water: { label: 'Drink water', msgs: ['Water check 💧 Have a big glass now!', 'Hydration time! 💧 Your future self says thanks.'] },
  fast: { label: 'Fasting boost', msgs: ["You're crushing this fast ⏳ Hunger comes in waves, it passes. Have some water or black coffee.", 'Every hour of this fast counts 💪 Hang in there!'] },
  walk: { label: 'Go for a walk', msgs: ["10 minute walk? Right now? 👟 Let's go!"] },
  weigh: { label: 'Weigh in', msgs: ['Morning weigh-in time ⚖️ Just data, no judgement.'] },
  progress: { label: 'Share my progress', msgs: [] }
};

function nudgeText(k: string, s: State) {
  if (k === 'progress') {
    const sw = startWeight(s), c = trendSeries(s.weights).at(-1)?.trend;
    return sw && c ? `I'm ${r1(sw - c)} kg down on my way to −${s.profile.goalLossKg} kg in 2027! 🎯` : `Starting my −${s.profile.goalLossKg} kg in 2027 journey 🎯`;
  }
  const m = NUDGES[k]?.msgs ?? [];
  return m[Math.floor(Math.random() * m.length)] ?? '';
}

// Profile form fields: [key, label, input attributes]
const NUMERIC = new Set<keyof Profile>(['birthYear', 'heightCm', 'startWeight', 'goalLossKg', 'stepGoal', 'activity']);
const FIELDS: [keyof Profile, string, string][] = [
  ['birthYear', 'Birth year', 'inputmode="numeric"'],
  ['heightCm', 'Height (cm)', 'inputmode="decimal"'],
  ['startWeight', 'Start weight (kg)', 'inputmode="decimal" placeholder="first weigh-in"'],
  ['goalLossKg', 'Goal: lose (kg)', 'inputmode="decimal"'],
  ['stepGoal', 'Daily step goal', 'inputmode="numeric"'],
  ['startDate', 'Plan starts', 'type="date"'],
  ['goalDate', 'Goal date', 'type="date"']
];

function summary(s: State) {
  const w = currentWeight(s);
  if (!w) return '';
  const p = s.profile, b = bmi(w, p.heightCm), gw = goalWeight(s), gb = gw ? bmi(gw, p.heightCm) : null, burn = tdee(p, w);
  return `<div class="panel"><h2>${p.name ? esc(p.name) : 'You'} right now</h2><div class="figures">
    <div><span>Trend weight</span><b>${r1(w)}</b><em>kg</em></div>
    <div><span>BMI</span><b>${b ? r1(b) : '–'}</b><em>${bmiLabel(b)}</em></div>
    <div><span>You burn about</span><b>${burn ? num(burn) : '–'}</b><em>kcal/day</em></div>
    <div><span>Goal weight</span><b>${gw ? r1(gw) : '–'}</b><em>${gb ? `BMI ${r1(gb)}` : 'kg'}</em></div></div></div>`;
}

export const meView: View = {
  render() {
    const s = store.state, p = s.profile, R = s.reminders;
    return `
    ${summary(s)}
    <div class="panel"><h2>Profile</h2>
      <label for="p_name">Name</label><input id="p_name" value="${esc(p.name)}">
      <div class="grid2">
        <div><label for="p_sex">Sex (for calorie maths)</label><select id="p_sex">
          <option value="male" ${p.sex === 'male' ? 'selected' : ''}>Male</option><option value="female" ${p.sex === 'female' ? 'selected' : ''}>Female</option></select></div>
        ${FIELDS.map(([k, label, attrs]) => `<div><label for="p_${k}">${label}</label><input id="p_${k}" ${attrs} value="${esc(p[k])}"></div>`).join('')}
      </div>
      <label for="p_activity">Activity</label><select id="p_activity">${ACTIVITY.map(([v, l]) => `<option value="${v}" ${p.activity === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <button id="psave" class="wide">Save profile</button>
      ${s.profileHistory.length ? `<details><summary class="muted">Profile changes (${s.profileHistory.length})</summary><ul class="list">${s.profileHistory.slice().reverse().map(h => `<li><span>${fmtD(h.date)}</span><span class="muted">${esc(h.change)}</span></li>`).join('')}</ul></details>` : ''}
    </div>
    <div class="panel"><h2>Reminders</h2>
      <div class="row" style="flex-wrap:nowrap"><label class="check" style="flex:2"><input type="checkbox" id="r_water" ${R.water.on ? 'checked' : ''}>Drink water every</label>
        <select id="r_every" aria-label="Water reminder interval" style="flex:0 0 120px">${[60, 90, 120].map(v => `<option value="${v}" ${R.water.every === v ? 'selected' : ''}>${v} min</option>`).join('')}</select></div>
      <div class="grid2"><div><label for="r_from">From</label><input type="time" id="r_from" value="${R.water.from}"></div><div><label for="r_to">Until</label><input type="time" id="r_to" value="${R.water.to}"></div></div>
      <div style="margin-top:18px"><label class="check"><input type="checkbox" id="r_fast" ${R.fast.on ? 'checked' : ''}>Fasting window</label></div>
      <div class="grid2"><div><label for="r_fs">Fast starts</label><input type="time" id="r_fs" value="${R.fast.start}"></div><div><label for="r_fe">Eating opens</label><input type="time" id="r_fe" value="${R.fast.end}"></div></div>
      <p class="muted">${notifNote()}</p><button class="soft small" id="rtest">Send a test notification</button></div>
    <div class="panel"><h2>Nudge someone</h2><p class="muted">Send a friend a reminder or a bit of motivation. Opens WhatsApp, Messages or whatever you pick.</p>
      <div class="row">${Object.entries(NUDGES).map(([k, n]) => `<button class="soft small" data-nudge="${k}" style="flex:0 0 auto">${n.label}</button>`).join('')}</div></div>
    <div class="panel"><h2>Your data</h2><p class="muted">Everything stays on this device. Export a backup every so often.</p>
      <div class="row"><button class="soft small" id="exp">Export backup</button><button class="soft small" id="imp">Import backup</button>
        <button class="soft small" id="demo">Load demo data</button><button class="ghost small" id="wipe" style="color:var(--behind)">Delete everything</button></div>
      <input type="file" id="impf" accept="application/json" hidden></div>`;
  },

  mount(root) {
    const s = () => store.state;

    $('#psave', root).onclick = () => store.update(st => {
      const p = st.profile as unknown as Record<string, string | number>, changes: string[] = [];
      for (const f of ['name', 'sex', ...FIELDS.map(x => x[0]), 'activity'] as (keyof Profile)[]) {
        const raw = val(`#p_${f}`, root);
        const v: string | number = NUMERIC.has(f) && raw !== '' ? Number(raw.replace(',', '.')) : raw;
        if (String(v) === String(p[f])) continue;
        if (p[f] !== '' && f !== 'name') changes.push(`${f}: ${p[f]} → ${v}`);
        p[f] = v;
      }
      if (changes.length) st.profileHistory.push({ date: today(), change: changes.join(', ') });
      toast('Profile saved');
    });

    // reminders: plain settings, persist without re-rendering
    const bind = (id: string, set: (v: string, checked: boolean) => void, ask = false) => {
      $<HTMLInputElement>(id, root).onchange = async e => {
        const el = e.target as HTMLInputElement;
        set(el.value, el.checked);
        store.persist();
        if (ask && el.checked) await askNotif();
      };
    };
    bind('#r_water', (_, c) => { s().reminders.water.on = c; }, true);
    bind('#r_every', v => { s().reminders.water.every = Number(v); });
    bind('#r_from', v => { s().reminders.water.from = v; });
    bind('#r_to', v => { s().reminders.water.to = v; });
    bind('#r_fast', (_, c) => { s().reminders.fast.on = c; }, true);
    bind('#r_fs', v => { s().reminders.fast.start = v; });
    bind('#r_fe', v => { s().reminders.fast.end = v; });
    $('#rtest', root).onclick = async () => { if (await askNotif()) await notify('Test 🎉', 'Notifications work!'); };

    $$('[data-nudge]', root).forEach(b => {
      b.onclick = async () => {
        const text = nudgeText(b.dataset.nudge!, s());
        if (navigator.share) { try { await navigator.share({ text }); } catch { /* cancelled */ } }
        else window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
      };
    });

    $('#exp', root).onclick = () => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(s(), null, 1)], { type: 'application/json' }));
      a.download = `glide-backup-${today()}.json`;
      a.click();
    };
    $('#imp', root).onclick = () => $('#impf', root).click();
    $<HTMLInputElement>('#impf', root).onchange = async e => {
      try {
        const file = (e.target as HTMLInputElement).files?.[0];
        const d = JSON.parse(await file!.text()) as Partial<State>;
        if (!d.profile) throw new Error('not a backup');
        store.replace(hydrate(d));
        toast('Backup restored');
      } catch { toast("That file isn't a Glide backup"); }
    };
    $('#demo', root).onclick = () => {
      if (s().weights.length && !confirm('Replace your data with demo data?')) return;
      store.replace(demoData());
      toast('Demo loaded');
    };
    $('#wipe', root).onclick = () => {
      if (confirm('Delete ALL your data on this device?')) store.replace(hydrate(null));
    };
  }
};
