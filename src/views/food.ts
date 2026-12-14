import { fmtD, pad, today, ymd } from '../dates';
import { esc, num, parseNum, uid } from '../format';
import { lookupBarcode, searchFoods } from '../food-api';
import { delBtn, ICON } from '../icons';
import { plan } from '../maths';
import { startScan, stopScan } from '../scanner';
import { store } from '../store';
import { MEALS, type Meal, type Product } from '../types';
import { $, $$, closeModal, modal, onModalClose, toast, val } from '../ui';
import type { View } from './view';

let foodDay = today();
let calMonth = today().slice(0, 7);

onModalClose(stopScan);

function calendar() {
  const [y = 0, m = 1] = calMonth.split('-').map(Number);
  const first = new Date(y, m - 1, 1), n = new Date(y, m, 0).getDate();
  const logged = new Set(store.state.foods.map(f => f.date));
  const cells = ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(d => `<div class="h">${d}</div>`);
  for (let i = 0; i < (first.getDay() + 6) % 7; i++) cells.push('<div class="blank"></div>');
  for (let d = 1; d <= n; d++) {
    const ds = `${calMonth}-${pad(d)}`;
    const cls = [logged.has(ds) && 'has', ds === foodDay && 'sel', ds === today() && 'today'].filter(Boolean).join(' ');
    cells.push(`<button data-day="${ds}" class="${cls}">${d}</button>`);
  }
  return `
  <div class="panel">
    <div class="monthnav"><button class="icon" data-mon="-1" aria-label="Previous month">${ICON.prev}</button>
      <h2>${first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h2>
      <button class="icon" data-mon="1" aria-label="Next month">${ICON.next}</button></div>
    <div class="cal">${cells.join('')}</div></div>`;
}

export const foodView: View = {
  render() {
    const items = store.state.foods.filter(f => f.date === foodDay).sort((a, b) => a.time.localeCompare(b.time));
    const kcal = items.reduce((a, f) => a + (f.kcal ?? 0), 0);
    const budget = plan(store.state, today())?.budget ?? null;
    const left = budget != null ? budget - kcal : null;
    const isToday = foodDay === today();
    const meals = MEALS.map(ml => {
      const li = items.filter(f => f.meal === ml);
      if (!li.length) return '';
      const mk = li.reduce((a, f) => a + (f.kcal ?? 0), 0);
      return `<h3 class="meal"><span>${ml}</span><span>${mk ? `${num(mk)} kcal` : ''}</span></h3>
        <ul class="list">${li.map(f => `<li><span class="what">${esc(f.name)}<small>${[f.brand, f.qty, f.time].filter(Boolean).map(esc).join(', ')}</small></span>
          <span class="num">${f.kcal ? num(f.kcal) : '–'} ${delBtn('data-del', f.id)}</span></li>`).join('')}</ul>`;
    }).join('');

    return `
    <div class="panel">
      <h2>${isToday ? 'Today' : fmtD(foodDay)} <small>${isToday ? fmtD(foodDay) : ''}</small></h2>
      <div class="big">${num(kcal)}<small>${budget ? `of ${num(budget)} kcal` : 'kcal'}</small></div>
      ${budget != null && left != null ? `<div class="bar ${left < 0 ? 'over' : ''}"><i style="width:${Math.min(100, kcal / budget * 100)}%"></i></div>
        <p class="muted">${left >= 0 ? `${num(left)} kcal left for the day` : `${num(-left)} kcal over. Tomorrow's a fresh line.`}</p>` : ''}
      <div class="row" style="margin-top:14px"><button id="scan">${ICON.scan}Scan barcode</button><button class="soft" id="addfood">${ICON.plus}Add food</button></div>
      ${meals}
      ${items.length ? `<p class="muted" style="margin-top:12px">Items without calories still count as logged, they just don't add to the total.</p>`
        : '<p class="empty">Nothing logged yet. Scan a barcode or type what you ate.</p>'}
    </div>
    ${calendar()}`;
  },
  mount(root) {
    $$('[data-day]', root).forEach(b => { b.onclick = () => { foodDay = b.dataset.day!; store.refresh(); }; });
    $$('[data-mon]', root).forEach(b => {
      b.onclick = () => {
        const [y = 0, m = 1] = calMonth.split('-').map(Number);
        calMonth = ymd(new Date(y, m - 1 + Number(b.dataset.mon), 1)).slice(0, 7);
        store.refresh();
      };
    });
    $$('[data-del]', root).forEach(b => { b.onclick = () => store.update(s => { s.foods = s.foods.filter(f => f.id !== b.dataset.del); }); });
    $('#addfood', root).onclick = () => foodForm();
    $('#scan', root).onclick = scanFlow;
  }
};

const guessMeal = (): Meal => { const h = new Date().getHours(); return h < 11 ? 'Breakfast' : h < 15 ? 'Lunch' : h < 18 ? 'Snack' : 'Dinner'; };

function foodForm(pre: Partial<Product> = {}) {
  const per100 = pre.kcal100 ?? null, serving = pre.serving ?? 100;
  modal(`<h2>Add food</h2>
    <label for="fn">What did you eat?</label><input id="fn" value="${esc(pre.name)}" placeholder="e.g. Chicken wrap">
    ${pre.brand ? `<p class="muted">${esc(pre.brand)}, barcode ${esc(pre.barcode)}</p>` : ''}
    <div class="grid2"><div><label for="fm">Meal</label><select id="fm">${MEALS.map(m => `<option ${m === guessMeal() ? 'selected' : ''}>${m}</option>`).join('')}</select></div>
    <div><label for="ft">Time</label><input id="ft" type="time" value="${new Date().toTimeString().slice(0, 5)}"></div></div>
    <div class="grid2"><div><label for="fq">${per100 != null ? 'Amount (g/ml)' : 'Portion (optional)'}</label><input id="fq" value="${per100 != null ? serving : ''}" ${per100 != null ? 'inputmode="decimal"' : 'placeholder="1 bowl"'}></div>
    <div><label for="fk">Calories (optional)</label><input id="fk" inputmode="decimal" value="${per100 != null ? Math.round(per100 * serving / 100) : ''}"></div></div>
    ${per100 != null ? `<p class="muted">${Math.round(per100)} kcal per 100 g, from Open Food Facts</p>`
      : `<button class="soft small" id="fsearch" type="button" style="margin-top:12px">${ICON.search}Look up calories</button><div id="fres"></div>`}
    <div class="row" style="margin-top:14px"><button class="ghost" data-close>Cancel</button><button id="fsave">Log food</button></div>`, m => {
    if (per100 != null) $<HTMLInputElement>('#fq', m).oninput = e => {
      $<HTMLInputElement>('#fk', m).value = String(Math.round(per100 * (parseNum((e.target as HTMLInputElement).value) ?? 0) / 100));
    };
    const fs = m.querySelector<HTMLButtonElement>('#fsearch');
    if (fs) fs.onclick = async () => {
      const q = val('#fn', m);
      if (!q) return;
      const box = $('#fres', m);
      box.innerHTML = '<p class="muted">Searching…</p>';
      try {
        const hits = await searchFoods(q);
        box.innerHTML = hits.length
          ? `<ul class="list">${hits.map((p, i) => `<li><span class="what">${esc(p.name)}<small>${esc(p.brand)}</small></span><button class="soft small" data-pick="${i}" style="flex:0 0 auto">${Math.round(p.kcal100 ?? 0)} /100g</button></li>`).join('')}</ul>`
          : '<p class="muted">No matches. Just save it without calories.</p>';
        $$('[data-pick]', box).forEach(b => { b.onclick = () => foodForm(hits[Number(b.dataset.pick)]); });
      } catch { box.innerHTML = '<p class="bad">Lookup failed (offline?). Save it without calories.</p>'; }
    };
    $('#fsave', m).onclick = () => {
      const name = val('#fn', m);
      if (!name) { $('#fn', m).focus(); return; }
      const q = val('#fq', m);
      store.update(s => s.foods.push({
        id: uid(), date: foodDay, time: val('#ft', m), meal: val('#fm', m) as Meal, name,
        brand: pre.brand ?? '', barcode: pre.barcode ?? '', qty: per100 != null && q ? `${q}g` : q, kcal: parseNum(val('#fk', m))
      }));
      closeModal();
      toast('Food logged');
    };
  });
}

function scanFlow() {
  modal(`<h2>Scan a barcode</h2><video id="cam" playsinline muted></video>
    <p class="muted" id="scanmsg">Hold the barcode inside the frame</p>
    <label for="code">Or type the number under it</label>
    <div class="row" style="flex-wrap:nowrap"><input id="code" inputmode="numeric"><button class="small" id="go" style="flex:0 0 auto">Look up</button></div>
    <div class="row" style="margin-top:12px"><button class="ghost" data-close>Cancel</button></div>`, m => {
    const found = async (code: string) => {
      stopScan();
      $('#scanmsg', m).textContent = `Found ${code}, looking it up…`;
      const p = await lookupBarcode(code);
      if (p) foodForm(p);
      else { toast('Not in Open Food Facts, add it by hand'); foodForm({ barcode: code }); }
    };
    $('#go', m).onclick = () => { const c = val('#code', m); if (c) void found(c); };
    startScan($<HTMLVideoElement>('#cam', m), c => void found(c))
      .catch(() => { $('#scanmsg', m).textContent = 'Camera not available here. Type the number instead.'; });
  });
}
