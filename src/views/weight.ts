import { fmtD, today } from '../dates';
import { parseNum, r1 } from '../format';
import { delBtn } from '../icons';
import { bmi, trendSeries } from '../maths';
import { askNotif, notifNote } from '../notifications';
import { setWeight, store } from '../store';
import { $, $$, toast, val } from '../ui';
import type { View } from './view';

export const weightView: View = {
  render() {
    const s = store.state, tr = trendSeries(s.weights).reverse(), r = s.reminders.weigh, h = s.profile.heightCm;
    const rows = tr.map((w, i) => {
      const e = s.weights.find(x => x.date === w.date), prev = tr[i + 1], d = prev ? w.kg - prev.kg : null, b = bmi(w.kg, h);
      const meta = [`trend ${r1(w.trend)}`, b && `BMI ${r1(b)}`, e?.waist && `waist ${e.waist} cm`].filter(Boolean).join(', ');
      const delta = d != null ? `<span class="delta ${d <= 0 ? 'ahead-t' : 'behind-t'}">${d > 0 ? '+' : ''}${r1(d)}</span>` : '';
      return `<li><span class="what">${fmtD(w.date)}<small>${meta}</small></span><span class="num">${delta}${r1(w.kg)} ${delBtn('data-wdel', w.date)}</span></li>`;
    }).join('');

    return `
    <div class="panel"><h2>Weigh in <small>${fmtD(today())}</small></h2>
      <div class="scale-in"><input id="wkg" inputmode="decimal" aria-label="Weight in kg" placeholder="${tr[0] ? r1(tr[0].kg) : '120.0'}"><span>kg</span></div>
      <div class="grid2"><div><label for="wdate">Date</label><input id="wdate" type="date" value="${today()}"></div>
      <div><label for="wwaist">Waist, optional (cm)</label><input id="wwaist" inputmode="decimal"></div></div>
      <button id="wsave" class="wide">Save weigh-in</button>
      <p class="note">Same time each day, after the loo, before food. The trend line smooths out water-weight swings, so one heavy day means nothing.</p></div>
    <div class="panel"><h2>Daily reminder</h2>
      <div class="row" style="flex-wrap:nowrap"><label class="check" style="flex:2"><input type="checkbox" id="wron" ${r.on ? 'checked' : ''}>Remind me to weigh in at</label>
        <input type="time" id="wrt" value="${r.time}" aria-label="Reminder time" style="flex:0 0 120px"></div>
      <p class="muted">${notifNote()}</p></div>
    <div class="panel"><h2>History <small>${tr.length} weigh-ins</small></h2>
      ${tr.length ? `<ul class="list">${rows}</ul>` : '<p class="empty">Your weigh-ins will show up here.</p>'}</div>`;
  },
  mount(root) {
    $('#wsave', root).onclick = () => {
      const kg = parseNum(val('#wkg', root));
      if (kg == null || kg <= 30 || kg >= 400) { toast('Enter a weight in kg'); return; }
      store.update(s => setWeight(s, val('#wdate', root), kg, parseNum(val('#wwaist', root))));
      toast('Weigh-in saved');
    };
    $$('[data-wdel]', root).forEach(b => { b.onclick = () => store.update(s => { s.weights = s.weights.filter(w => w.date !== b.dataset.wdel); }); });
    $<HTMLInputElement>('#wron', root).onchange = async e => {
      const on = (e.target as HTMLInputElement).checked;
      store.state.reminders.weigh.on = on;
      store.persist();
      if (on) await askNotif();
    };
    $<HTMLInputElement>('#wrt', root).onchange = e => { store.state.reminders.weigh.time = (e.target as HTMLInputElement).value; store.persist(); };
  }
};
