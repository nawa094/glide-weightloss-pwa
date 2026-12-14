// Glide — 50kg in 2027. Vanilla JS PWA, all data stays on the device (localStorage).
const KEY = 'glide:v1';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => ymd(new Date());
const parseD = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const days = (a, b) => Math.round((parseD(b) - parseD(a)) / 864e5);
const fmtD = s => parseD(s).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
const r1 = n => Math.round(n * 10) / 10;
const uid = () => Math.random().toString(36).slice(2, 10);

// ---------- state ----------
const defaults = () => ({
  profile: { name: '', sex: 'male', birthYear: '', heightCm: '', startWeight: '', goalLossKg: 50,
    startDate: '2027-01-01', goalDate: '2027-12-31', activity: 1.375, stepGoal: 8000 },
  profileHistory: [], weights: [], foods: [], steps: {},
  reminders: { weigh: { on: false, time: '07:30' }, water: { on: false, every: 90, from: '08:00', to: '20:00' },
    fast: { on: false, start: '20:00', end: '12:00' } },
  fired: {}
});
let S;
try { S = Object.assign(defaults(), JSON.parse(localStorage.getItem(KEY))); } catch { S = defaults(); }
const save = () => localStorage.setItem(KEY, JSON.stringify(S));

// ---------- maths ----------
const sortedWeights = () => [...S.weights].sort((a, b) => a.date.localeCompare(b.date));
function trendSeries() { // exponentially smoothed weight (filters water-weight noise)
  let t = null;
  return sortedWeights().map((w, i) => {
    const a = Math.max(0.1, 1 / (i + 1));
    t = t == null ? w.kg : t + a * (w.kg - t);
    return { date: w.date, kg: w.kg, trend: t };
  });
}
const bmi = kg => S.profile.heightCm ? kg / (S.profile.heightCm / 100) ** 2 : null;
const bmiLabel = b => b == null ? '' : b < 18.5 ? 'under' : b < 25 ? 'healthy' : b < 30 ? 'overweight' : b < 35 ? 'obese I' : b < 40 ? 'obese II' : 'obese III';
function startWeight() {
  const p = S.profile;
  if (p.startWeight) return +p.startWeight;
  const ws = sortedWeights();
  return ws.length ? ws[0].kg : null;
}
const goalWeight = () => { const s = startWeight(); return s == null ? null : s - (+S.profile.goalLossKg || 50); };
function glideTarget(dateStr) { // the planned line from start → goal
  const s = startWeight(), g = goalWeight(), p = S.profile;
  if (s == null) return null;
  const total = days(p.startDate, p.goalDate), d = Math.min(Math.max(days(p.startDate, dateStr), 0), total);
  return s + (g - s) * d / total;
}
function pace() { // kg/week from trend over last ~4 weeks (negative = losing)
  const tr = trendSeries();
  if (tr.length < 2) return null;
  const last = tr[tr.length - 1], cut = tr.filter(x => days(x.date, last.date) <= 28);
  const first = cut[0], span = days(first.date, last.date);
  if (span < 6) return null;
  const n = cut.length, xs = cut.map(x => days(first.date, x.date)), ys = cut.map(x => x.trend);
  const mx = xs.reduce((a, b) => a + b) / n, my = ys.reduce((a, b) => a + b) / n;
  let num = 0, den = 0; xs.forEach((x, i) => { num += (x - mx) * (ys[i] - my); den += (x - mx) ** 2; });
  return den ? num / den * 7 : null;
}
function tdee() {
  const p = S.profile, w = trendSeries().at(-1)?.trend ?? startWeight();
  if (!w || !p.heightCm || !p.birthYear) return null;
  const age = new Date().getFullYear() - p.birthYear;
  const bmr = 10 * w + 6.25 * p.heightCm - 5 * age + (p.sex === 'female' ? -161 : 5);
  return Math.round(bmr * p.activity);
}

// ---------- ui helpers ----------
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => t.hidden = true, 2200); }
function modal(html, mount) {
  const m = $('#modal'); $('#modal-body').innerHTML = html; m.showModal();
  m.querySelectorAll('[data-close]').forEach(b => b.onclick = () => m.close());
  mount?.(m);
}
$('#modal').addEventListener('close', () => stopScan());

const ICON = {
  scan: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><path d="M8 8v8M11 8v8M14 8v8M17 8v8"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  x: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  prev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 6l-6 6 6 6"/></svg>',
  next: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>',
  paste: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="4" width="12" height="17" rx="2"/><path d="M9 4V3h6v1M9 11h6M9 15h4"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/></svg>'
};
const delBtn = (attr, id) => `<button class="icon" ${attr}="${esc(id)}" aria-label="Delete">${ICON.x}</button>`;

// The Glide Path: a landing approach. Amber dashed slope = the plan, white line = your trend, the runway = goal.
function glideHero({ s, g, tr, t, p, lost }) {
  const W = 360, H = 190, L = 8, R = 10, T = 22, Bt = 30;
  const pts = tr.filter(x => x.date >= p.startDate || days(x.date, t) < 60);
  const xa = Math.min(dayNum(p.startDate), dayNum(t), ...pts.map(x => dayNum(x.date))), xb = dayNum(p.goalDate);
  const ya = g - 3, yb = Math.max(s, ...pts.map(x => x.kg)) + 2;
  const X = x => L + (x - xa) / (xb - xa || 1) * (W - L - R), Y = y => T + (yb - y) / (yb - ya) * (H - T - Bt);
  const sx = X(dayNum(p.startDate)), gx = X(xb), sy = Y(s), gy = Y(g);
  let o = '';
  // runway at goal
  o += `<line x1="${gx - 46}" x2="${gx}" y1="${gy + 6}" y2="${gy + 6}" stroke="rgba(255,255,255,.22)" stroke-width="8" stroke-linecap="round"/>`;
  o += `<line x1="${gx - 42}" x2="${gx - 4}" y1="${gy + 6}" y2="${gy + 6}" stroke="rgba(255,255,255,.7)" stroke-width="1.2" stroke-dasharray="4 4"/>`;
  o += `<text x="${gx}" y="${gy + 24}" text-anchor="end">goal ${r1(g)}</text>`;
  // the plan slope
  o += `<line x1="${sx}" y1="${sy}" x2="${gx}" y2="${gy}" stroke="#ffb627" stroke-width="2" stroke-dasharray="7 6" stroke-linecap="round"/>`;
  // milestones along the slope
  const step = (+p.goalLossKg || 50) > 25 ? 10 : 5;
  for (let k = step; k < (+p.goalLossKg || 50); k += step) {
    const f = k / (s - g), mx = sx + (gx - sx) * f, my = sy + (gy - sy) * f, got = lost >= k;
    o += `<circle cx="${mx}" cy="${my}" r="${got ? 4.5 : 3.5}" fill="${got ? '#ffb627' : '#14213d'}" stroke="#ffb627" stroke-width="1.5"/>`;
    o += `<text x="${mx + 6}" y="${my + 16}" text-anchor="middle">−${k}</text>`;
  }
  // today
  const tx = X(dayNum(t));
  o += `<line x1="${tx}" x2="${tx}" y1="${T - 8}" y2="${H - Bt + 8}" stroke="rgba(255,255,255,.18)"/>`;
  o += `<text x="${tx}" y="${H - 6}" text-anchor="middle">today</text>`;
  // raw weigh-ins + trend
  pts.forEach(x => o += `<circle cx="${X(dayNum(x.date))}" cy="${Y(x.kg)}" r="1.8" fill="rgba(255,255,255,.35)"/>`);
  if (pts.length > 1) o += `<polyline fill="none" stroke="#fff" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" points="${pts.map(x => X(dayNum(x.date)) + ',' + Y(x.trend)).join(' ')}"/>`;
  const last = pts.at(-1);
  if (last) { const lx = X(dayNum(last.date)), ly = Y(last.trend); o += `<circle cx="${lx}" cy="${ly}" r="9" fill="rgba(255,255,255,.15)"/><circle cx="${lx}" cy="${ly}" r="5" fill="#fff"/>`; }
  o += `<text x="${sx}" y="${H - 6}">${parseD(p.startDate).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}</text>`;
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Your trend weight against the planned glide path">${o}</svg>`;
}
const dayNum = s => days('2000-01-01', s);
function dailyBudget() { // calories to eat per day to land on goal (null if profile incomplete)
  const s = startWeight(), td = tdee(); if (s == null || !td) return null;
  const cur = trendSeries().at(-1)?.trend ?? s, wk = Math.max(days(today(), S.profile.goalDate) / 7, 1);
  return Math.max(td - Math.round((cur - goalWeight()) / wk * 7700 / 7), 1200);
}

// ---------- views ----------
const views = {};

views.home = () => {
  const p = S.profile, s = startWeight();
  if (s == null) return `
  <section class="hero"><div class="when">Your approach</div>
    <div class="readout">−${p.goalLossKg}<small>kg</small></div>
    <p style="color:var(--on-ink-dim);max-width:34ch">From ${fmtD(p.startDate)} to ${fmtD(p.goalDate)}. Add your height and a first weigh-in, and this turns into your live glide path.</p>
    <div class="row" style="margin:16px 0 18px"><a class="btn" href="#me">Set up profile</a><a class="btn" href="#weight" style="background:rgba(255,255,255,.12)">Log a weigh-in</a></div>
  </section>`;
  const tr = trendSeries(), cur = tr.at(-1)?.trend ?? s, g = goalWeight(), t = today();
  const target = glideTarget(t), diff = cur - target, pc = pace();
  const lost = s - cur, pct = Math.max(0, Math.min(100, lost / (s - g) * 100));
  const daysLeft = days(t, p.goalDate), weeksLeft = Math.max(daysLeft / 7, 1);
  const needWk = (cur - g) / weeksLeft, needKcal = Math.round(needWk * 7700 / 7);
  const before = t < p.startDate;
  let projTxt = 'Log a couple of weeks of weigh-ins and your projection shows up here.';
  if (pc != null) {
    const projEnd = cur + pc * Math.max(daysLeft, 0) / 7;
    if (pc < -0.05) {
      const eta = new Date(); eta.setDate(eta.getDate() + Math.round((cur - g) / -pc * 7));
      projTxt = `You're losing <b>${r1(-pc)} kg a week</b>. Keep that up and you'll be <b>${r1(projEnd)} kg</b> on ${fmtD(p.goalDate)}, landing on goal around <b>${eta.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</b>.`;
    } else projTxt = `Your trend is flat right now (${r1(pc)} kg a week). One steady week turns it around.`;
  }
  const status = before ? `<span class="status pre">Starts in ${days(t, p.startDate)} days</span>`
    : Math.abs(diff) < 0.5 ? '<span class="status on">On the line</span>'
    : diff < 0 ? `<span class="status ahead">${r1(-diff)} kg ahead of the line</span>` : `<span class="status behind">${r1(diff)} kg above the line</span>`;
  const step = 5, nextK = Math.min(Math.floor(lost / step + 1) * step, +p.goalLossKg);
  const budget = dailyBudget();
  return `
  <section class="hero">
    <div class="when">${before ? 'Pre-season' : `Day ${days(p.startDate, t) + 1} of ${days(p.startDate, p.goalDate) + 1}`}</div>
    <div class="readout">${r1(cur)}<small>kg</small></div>
    ${status}
    ${glideHero({ s, g, tr, t, p, lost })}
    <div class="strip">
      <div><span>Lost</span><b>${r1(lost)}</b></div>
      <div><span>Line today</span><b>${r1(target)}</b></div>
      <div><span>To go</span><b>${r1(cur - g)}</b></div>
      <div><span>BMI</span><b>${bmi(cur) ? r1(bmi(cur)) : '–'}</b></div>
    </div>
  </section>
  <div class="panel"><h2>Where this is heading</h2><p>${projTxt}</p>
    <div class="figures">
      <div><span>Needed pace</span><b>${r1(needWk)}</b><em>kg/wk</em></div>
      <div><span>Eat about</span><b>${budget ? budget.toLocaleString() : '–'}</b><em>kcal/day</em></div>
    </div>
    ${!budget ? '<p class="muted">Add your birth year and height in Me to get a daily calorie number.</p>' : `<p class="muted">That's a ${needKcal.toLocaleString()} kcal daily deficit from the ~${tdee().toLocaleString()} you burn.</p>`}
    ${needWk > 1 ? '<p class="note">That pace is over 1 kg a week. Worth checking in with a doctor so it stays safe.</p>' : ''}</div>
  <div class="panel"><h2>Milestones <small>${Math.round(pct)}% of the way</small></h2>
    <div class="bar done"><i style="width:${pct}%"></i></div>
    <p class="muted">${lost >= +p.goalLossKg ? 'Goal reached. Unreal.' : `Next up: −${nextK} kg, ${r1(nextK - lost)} kg away.`}</p>
    <p>${(() => { const ms = []; for (let k = 5; k <= +p.goalLossKg; k += 5) ms.push(`<span class="pill ${lost >= k ? 'got' : ''}">−${k}</span>`); return ms.join(''); })()}</p></div>`;
};

// ---- food diary ----
let foodDay = today(), calMonth = today().slice(0, 7);
views.food = () => {
  const [y, m] = calMonth.split('-').map(Number), first = new Date(y, m - 1, 1), n = new Date(y, m, 0).getDate();
  const has = new Set(S.foods.map(f => f.date));
  let cells = ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(d => `<div class="h">${d}</div>`).join('');
  for (let i = 0; i < (first.getDay() + 6) % 7; i++) cells += '<div class="blank"></div>';
  for (let d = 1; d <= n; d++) {
    const ds = `${calMonth}-${pad(d)}`;
    cells += `<button data-day="${ds}" class="${has.has(ds) ? 'has' : ''} ${ds === foodDay ? 'sel' : ''} ${ds === today() ? 'today' : ''}">${d}</button>`;
  }
  const items = S.foods.filter(f => f.date === foodDay).sort((a, b) => (a.time || '').localeCompare(b.time || ''));
  const kcal = items.reduce((a, f) => a + (+f.kcal || 0), 0), budget = dailyBudget();
  const meals = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];
  const left = budget ? budget - kcal : null;
  return `
  <div class="panel">
    <h2>${foodDay === today() ? 'Today' : fmtD(foodDay)} <small>${foodDay === today() ? fmtD(foodDay) : ''}</small></h2>
    <div class="big">${Math.round(kcal).toLocaleString()}<small>${budget ? `of ${budget.toLocaleString()} kcal` : 'kcal'}</small></div>
    ${budget ? `<div class="bar ${left < 0 ? 'over' : ''}"><i style="width:${Math.min(100, kcal / budget * 100)}%"></i></div>
      <p class="muted">${left >= 0 ? `${Math.round(left).toLocaleString()} kcal left for the day` : `${Math.round(-left).toLocaleString()} kcal over. Tomorrow's a fresh line.`}</p>` : ''}
    <div class="row" style="margin-top:14px"><button id="scan">${ICON.scan}Scan barcode</button><button class="soft" id="addfood">${ICON.plus}Add food</button></div>
    ${meals.map(ml => { const li = items.filter(f => f.meal === ml); if (!li.length) return ''; const mk = li.reduce((a, f) => a + (+f.kcal || 0), 0);
      return `<h3 class="meal"><span>${ml}</span><span>${mk ? Math.round(mk) + ' kcal' : ''}</span></h3><ul class="list">${li.map(f => `<li><span class="what">${esc(f.name)}<small>${[f.brand, f.qty, f.time].filter(Boolean).map(esc).join(', ')}</small></span><span class="num">${f.kcal ? Math.round(f.kcal) : '–'} ${delBtn('data-del', f.id)}</span></li>`).join('')}</ul>`; }).join('')}
    ${items.length ? '<p class="muted" style="margin-top:12px">Items without calories still count as logged, they just don\'t add to the total.</p>' : '<p class="empty">Nothing logged yet. Scan a barcode or type what you ate.</p>'}
  </div>
  <div class="panel">
    <div class="monthnav"><button class="icon" data-mon="-1" aria-label="Previous month">${ICON.prev}</button>
      <h2>${first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h2>
      <button class="icon" data-mon="1" aria-label="Next month">${ICON.next}</button></div>
    <div class="cal">${cells}</div></div>`;
};
views.food.mount = () => {
  document.querySelectorAll('[data-day]').forEach(b => b.onclick = () => { foodDay = b.dataset.day; render(); });
  document.querySelectorAll('[data-mon]').forEach(b => b.onclick = () => {
    const [y, m] = calMonth.split('-').map(Number), d = new Date(y, m - 1 + +b.dataset.mon, 1); calMonth = ymd(d).slice(0, 7); render();
  });
  document.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { S.foods = S.foods.filter(f => f.id !== b.dataset.del); save(); render(); });
  $('#addfood').onclick = () => foodForm();
  $('#scan').onclick = scanFlow;
};
const guessMeal = () => { const h = new Date().getHours(); return h < 11 ? 'Breakfast' : h < 15 ? 'Lunch' : h < 18 ? 'Snack' : 'Dinner'; };
function foodForm(pre = {}) {
  const per100 = pre.kcal100;
  modal(`<h2>Add food</h2>
    <label>What did you eat?</label><input id="fn" value="${esc(pre.name)}" placeholder="e.g. Chicken wrap">
    ${pre.brand ? `<p class="muted">${esc(pre.brand)}, barcode ${esc(pre.barcode)}</p>` : ''}
    <div class="grid2"><div><label>Meal</label><select id="fm">${['Breakfast', 'Lunch', 'Dinner', 'Snack'].map(m => `<option ${m === guessMeal() ? 'selected' : ''}>${m}</option>`).join('')}</select></div>
    <div><label>Time</label><input id="ft" type="time" value="${new Date().toTimeString().slice(0, 5)}"></div></div>
    <div class="grid2"><div><label>${per100 != null ? 'Amount (g/ml)' : 'Portion (optional)'}</label><input id="fq" value="${per100 != null ? (pre.serving || 100) : ''}" ${per100 != null ? 'inputmode="decimal"' : 'placeholder="1 bowl"'}></div>
    <div><label>Calories (optional)</label><input id="fk" inputmode="decimal" value="${per100 != null ? Math.round(per100 * (pre.serving || 100) / 100) : ''}"></div></div>
    ${per100 != null ? `<p class="muted">${Math.round(per100)} kcal per 100 g, from Open Food Facts</p>` : `<button class="soft small" id="fsearch" type="button" style="margin-top:12px">${ICON.search}Look up calories</button><div id="fres"></div>`}
    <div class="row" style="margin-top:14px"><button class="ghost" data-close>Cancel</button><button id="fsave">Log food</button></div>`, m => {
    if (per100 != null) m.querySelector('#fq').oninput = e => m.querySelector('#fk').value = Math.round(per100 * (+e.target.value || 0) / 100);
    const fs = m.querySelector('#fsearch');
    if (fs) fs.onclick = async () => {
      const q = m.querySelector('#fn').value.trim(); if (!q) return;
      const box = m.querySelector('#fres'); box.innerHTML = '<p class="muted">Searching…</p>';
      try {
        const r = await fetch(`https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&json=1&page_size=8&fields=code,product_name,brands,nutriments,serving_quantity`).then(r => r.json());
        const hits = (r.products || []).filter(p => p.product_name && p.nutriments?.['energy-kcal_100g'] != null);
        box.innerHTML = hits.length ? `<ul class="list">${hits.map((p, i) => `<li><span>${esc(p.product_name)} <span class="muted">${esc(p.brands || '')}</span></span><button class="soft small" data-pick="${i}" style="flex:0 0 auto">${Math.round(p.nutriments['energy-kcal_100g'])} /100g</button></li>`).join('')}</ul>` : '<p class="muted">No matches. Just save it without calories.</p>';
        box.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => foodForm(fromOFF(hits[b.dataset.pick])));
      } catch { box.innerHTML = '<p class="bad">Lookup failed (offline?). Save without calories.</p>'; }
    };
    m.querySelector('#fsave').onclick = () => {
      const name = m.querySelector('#fn').value.trim(); if (!name) return m.querySelector('#fn').focus();
      const q = m.querySelector('#fq').value.trim();
      S.foods.push({ id: uid(), date: foodDay, time: m.querySelector('#ft').value, meal: m.querySelector('#fm').value, name,
        brand: pre.brand || '', barcode: pre.barcode || '', qty: per100 != null && q ? q + 'g' : q, kcal: +m.querySelector('#fk').value || null });
      save(); m.close(); render(); toast('Food logged');
    };
  });
}
const fromOFF = p => ({ name: p.product_name || '', brand: p.brands || '', barcode: p.code || '', kcal100: p.nutriments?.['energy-kcal_100g'] ?? null, serving: p.serving_quantity ? +p.serving_quantity : null });
async function lookupBarcode(code) {
  try {
    const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=code,product_name,brands,nutriments,serving_quantity`).then(r => r.json());
    if (r.status === 1 && r.product) return fromOFF({ ...r.product, code });
  } catch { }
  return null;
}

// ---- barcode scanning: native BarcodeDetector, else a WASM polyfill (needed on iPhone) ----
let scanStream = null, scanning = false;
function stopScan() { scanning = false; scanStream?.getTracks().forEach(t => t.stop()); scanStream = null; }
async function getDetector() {
  const formats = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];
  if ('BarcodeDetector' in window) {
    try { const ok = await BarcodeDetector.getSupportedFormats(); if (ok.includes('ean_13')) return new BarcodeDetector({ formats }); } catch { }
  }
  const { BarcodeDetector: P } = await import('https://cdn.jsdelivr.net/npm/barcode-detector@3/ponyfill/+esm');
  return new P({ formats });
}
function scanFlow() {
  modal(`<h2>Scan a barcode</h2><video id="cam" playsinline muted></video>
    <p class="muted" id="scanmsg">Hold the barcode inside the frame</p>
    <label>Or type the number under it</label><div class="row" style="flex-wrap:nowrap"><input id="code" inputmode="numeric"><button class="small" id="go" style="flex:0 0 auto">Look up</button></div>
    <div class="row" style="margin-top:12px"><button class="ghost" data-close>Cancel</button></div>`, async m => {
    const found = async code => {
      stopScan(); m.querySelector('#scanmsg').textContent = `Found ${code}, looking up…`;
      const p = await lookupBarcode(code);
      if (p) foodForm(p); else { toast('Not in Open Food Facts, add it manually'); foodForm({ barcode: code }); }
    };
    m.querySelector('#go').onclick = () => { const c = m.querySelector('#code').value.trim(); if (c) found(c); };
    try {
      const det = await getDetector();
      scanStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      const v = m.querySelector('#cam'); v.srcObject = scanStream; await v.play(); scanning = true;
      const tick = async () => {
        if (!scanning) return;
        try { const r = await det.detect(v); if (r.length) return found(r[0].rawValue); } catch { }
        setTimeout(tick, 250);
      };
      tick();
    } catch (e) { m.querySelector('#scanmsg').textContent = 'Camera not available here. Type the number instead.'; }
  });
}

// ---- weight ----
views.weight = () => {
  const tr = trendSeries().reverse(), r = S.reminders.weigh;
  return `
  <div class="panel"><h2>Weigh in <small>${fmtD(today())}</small></h2>
    <div class="scale-in"><input id="wkg" inputmode="decimal" aria-label="Weight in kg" placeholder="${tr[0] ? r1(tr[0].kg) : '120.0'}"><span>kg</span></div>
    <div class="grid2"><div><label>Date</label><input id="wdate" type="date" value="${today()}"></div>
    <div><label>Waist, optional (cm)</label><input id="wwaist" inputmode="decimal"></div></div>
    <button id="wsave" class="wide">Save weigh-in</button>
    <p class="note">Same time each day, after the loo, before food. The trend line smooths out water-weight swings, so one heavy day means nothing.</p></div>
  <div class="panel"><h2>Daily reminder</h2>
    <div class="row" style="flex-wrap:nowrap"><label class="check" style="flex:2"><input type="checkbox" id="wron" ${r.on ? 'checked' : ''}>Remind me to weigh in at</label><input type="time" id="wrt" value="${r.time}" style="flex:0 0 120px"></div>
    <p class="muted">${notifNote()}</p></div>
  <div class="panel"><h2>History <small>${tr.length} weigh-ins</small></h2>${tr.length ? `<ul class="list">${tr.map((w, i) => {
    const e = S.weights.find(x => x.date === w.date), prev = tr[i + 1], d = prev ? w.kg - prev.kg : null;
    return `<li><span class="what">${fmtD(w.date)}<small>trend ${r1(w.trend)}${bmi(w.kg) ? `, BMI ${r1(bmi(w.kg))}` : ''}${e?.waist ? `, waist ${e.waist} cm` : ''}</small></span><span class="num">${d != null ? `<span class="delta ${d <= 0 ? 'ahead-t' : 'behind-t'}">${d > 0 ? '+' : ''}${r1(d)}</span>` : ''}${r1(w.kg)} ${delBtn('data-wdel', w.date)}</span></li>`;
  }).join('')}</ul>` : '<p class="empty">Your weigh-ins will show up here.</p>'}</div>`;
};
views.weight.mount = () => {
  $('#wsave').onclick = () => {
    const kg = parseFloat($('#wkg').value.replace(',', '.')); if (!(kg > 30 && kg < 400)) return toast('Enter a weight in kg');
    addWeight($('#wdate').value, kg, parseFloat($('#wwaist').value) || null); render(); toast('Weigh-in saved');
  };
  document.querySelectorAll('[data-wdel]').forEach(b => b.onclick = () => { S.weights = S.weights.filter(w => w.date !== b.dataset.wdel); save(); render(); });
  $('#wron').onchange = async e => { S.reminders.weigh.on = e.target.checked; save(); if (e.target.checked) await askNotif(); };
  $('#wrt').onchange = e => { S.reminders.weigh.time = e.target.value; save(); };
};
function addWeight(date, kg, waist) {
  S.weights = S.weights.filter(w => w.date !== date); S.weights.push({ date, kg, waist }); save();
}

// ---- movement ----
views.move = () => {
  const last = [...Array(14)].map((_, i) => { const d = new Date(); d.setDate(d.getDate() - 13 + i); return ymd(d); });
  const goal = +S.profile.stepGoal || 8000, max = Math.max(goal, ...last.map(d => S.steps[d] || 0)) * 1.08;
  const bars = last.map((d, i) => { const v = S.steps[d] || 0, h = v / max * 104, isT = d === today();
    return `<rect x="${i * 43 + 5}" y="${110 - Math.max(h, 2)}" width="33" height="${Math.max(h, 2)}" rx="6" fill="${v >= goal ? 'var(--ahead)' : 'var(--cobalt)'}" opacity="${v ? 1 : .25}"/><text x="${i * 43 + 21.5}" y="132" text-anchor="middle" ${isT ? 'style="font-weight:700;fill:var(--ink)"' : ''}>${parseD(d).getDate()}</text>`; }).join('');
  const gy = 110 - goal / max * 104, st = S.steps[today()] || 0;
  return `
  <div class="panel"><h2>Steps today <small>goal ${goal.toLocaleString()}</small></h2>
    <div class="big">${st.toLocaleString()}</div>
    <div class="bar ${st >= goal ? 'done' : ''}"><i style="width:${Math.min(100, st / goal * 100)}%"></i></div>
    <p class="muted">${st >= goal ? 'Goal hit. Nice.' : `${(goal - st).toLocaleString()} to go, roughly ${Math.ceil((goal - st) / 110)} minutes of walking.`}</p>
    <svg class="steps" viewBox="0 0 606 134" width="100%" style="margin-top:10px" role="img" aria-label="Steps over the last 14 days">${bars}<line x1="0" x2="606" y1="${gy}" y2="${gy}" stroke="var(--approach)" stroke-width="2" stroke-dasharray="6 6"/></svg>
    <div class="grid2" style="margin-top:6px"><div><label>Steps</label><input id="st" inputmode="numeric"></div><div><label>Date</label><input id="sd" type="date" value="${today()}"></div></div>
    <button id="ssave" class="wide">Save steps</button></div>
  <div class="panel"><h2>Bring in steps from your phone</h2>
    <p><b>iPhone.</b> Apple doesn't let web apps read Health, so a tiny Shortcut copies today's steps and you paste them here.</p>
    <button class="soft" id="paste" style="width:100%">${ICON.paste}Paste from Health shortcut</button>
    <details><summary class="muted">Set up the shortcut (2 minutes)</summary><ol class="muted">
      <li>Open Shortcuts and make a new shortcut.</li><li>Add <i>Find Health Samples</i>: Type = Steps, Start Date = Today.</li>
      <li>Add <i>Calculate Statistics</i>: Sum.</li><li>Add <i>Copy to Clipboard</i>.</li>
      <li>Optional: put it on your Home Screen, run it, then tap Paste above.</li></ol>
      <p class="muted">A weight works too: copy text like <code>weight=112.4</code>. On Android or desktop you can open the app with <code>?steps=8123</code> in the address.</p></details>
    <p class="muted"><b>Android.</b> Health Connect has no web access either, so it's manual or paste for now. Real auto-sync needs Google's Health API or a native wrapper, which is on the v2 list.</p></div>`;
};
views.move.mount = () => {
  $('#ssave').onclick = () => { const v = parseInt($('#st').value.replace(/\D/g, '')); if (!v) return; S.steps[$('#sd').value] = v; save(); render(); toast('Steps saved'); };
  $('#paste').onclick = async () => {
    try { const txt = await navigator.clipboard.readText(); if (!importText(txt)) toast('Clipboard had no steps/weight'); }
    catch { toast('Clipboard blocked. Type it in instead'); }
  };
};
function importText(txt) { // accepts "8123", "steps=8123", "weight=112.4", "steps=8123&date=2026-12-13"
  txt = String(txt || '').trim(); if (!txt) return false;
  const p = new URLSearchParams(/^\d+([.,]\d+)?$/.test(txt) ? `steps=${txt}` : txt.replace(/[;\n]/g, '&'));
  const date = /^\d{4}-\d{2}-\d{2}$/.test(p.get('date') || '') ? p.get('date') : today();
  let did = false;
  const st = parseInt(p.get('steps')); if (st >= 0 && st < 200000) { S.steps[date] = st; did = true; toast(`Imported ${st.toLocaleString()} steps`); }
  const kg = parseFloat((p.get('weight') || '').replace(',', '.')); if (kg > 30 && kg < 400) { addWeight(date, kg); did = true; toast(`Imported ${kg} kg`); }
  if (did) { save(); render(); }
  return did;
}

// ---- profile, reminders, nudges ----
views.me = () => {
  const p = S.profile, w = trendSeries().at(-1)?.trend ?? startWeight(), b = w ? bmi(w) : null, R = S.reminders;
  const acts = [[1.2, 'Desk job, little exercise'], [1.375, 'Light (1–3 workouts a week)'], [1.55, 'Moderate (3–5 a week)'], [1.725, 'Very active']];
  const gw = goalWeight();
  return `
  ${w ? `<div class="panel"><h2>${p.name ? esc(p.name) : 'You'} right now</h2><div class="figures">
      <div><span>Trend weight</span><b>${r1(w)}</b><em>kg</em></div>
      <div><span>BMI</span><b>${b ? r1(b) : '–'}</b><em>${bmiLabel(b)}</em></div>
      <div><span>You burn about</span><b>${tdee() ? tdee().toLocaleString() : '–'}</b><em>kcal/day</em></div>
      <div><span>Goal weight</span><b>${gw ? r1(gw) : '–'}</b><em>${gw && bmi(gw) ? `BMI ${r1(bmi(gw))}` : 'kg'}</em></div></div></div>` : ''}
  <div class="panel"><h2>Profile</h2>
    <label>Name</label><input id="p_name" value="${esc(p.name)}">
    <div class="grid2"><div><label>Sex (for calorie maths)</label><select id="p_sex"><option value="male" ${p.sex === 'male' ? 'selected' : ''}>Male</option><option value="female" ${p.sex === 'female' ? 'selected' : ''}>Female</option></select></div>
    <div><label>Birth year</label><input id="p_birthYear" inputmode="numeric" value="${esc(p.birthYear)}"></div>
    <div><label>Height (cm)</label><input id="p_heightCm" inputmode="decimal" value="${esc(p.heightCm)}"></div>
    <div><label>Start weight (kg)</label><input id="p_startWeight" inputmode="decimal" value="${esc(p.startWeight)}" placeholder="first weigh-in"></div>
    <div><label>Goal: lose (kg)</label><input id="p_goalLossKg" inputmode="decimal" value="${esc(p.goalLossKg)}"></div>
    <div><label>Daily step goal</label><input id="p_stepGoal" inputmode="numeric" value="${esc(p.stepGoal)}"></div>
    <div><label>Plan starts</label><input id="p_startDate" type="date" value="${p.startDate}"></div>
    <div><label>Goal date</label><input id="p_goalDate" type="date" value="${p.goalDate}"></div></div>
    <label>Activity</label><select id="p_activity">${acts.map(([v, l]) => `<option value="${v}" ${+p.activity === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
    <button id="psave" class="wide">Save profile</button>
    ${S.profileHistory.length ? `<details><summary class="muted">Profile changes (${S.profileHistory.length})</summary><ul class="list">${S.profileHistory.slice().reverse().map(h => `<li><span>${fmtD(h.date)}</span><span class="muted">${esc(h.change)}</span></li>`).join('')}</ul></details>` : ''}</div>
  <div class="panel"><h2>Reminders</h2>
    <div class="row" style="flex-wrap:nowrap"><label class="check" style="flex:2"><input type="checkbox" id="r_water" ${R.water.on ? 'checked' : ''}>Drink water every</label><select id="r_every" style="flex:0 0 120px">${[60, 90, 120].map(v => `<option value="${v}" ${R.water.every == v ? 'selected' : ''}>${v} min</option>`).join('')}</select></div>
    <div class="grid2"><div><label>From</label><input type="time" id="r_from" value="${R.water.from}"></div><div><label>Until</label><input type="time" id="r_to" value="${R.water.to}"></div></div>
    <div style="margin-top:18px"><label class="check"><input type="checkbox" id="r_fast" ${R.fast.on ? 'checked' : ''}>Fasting window</label></div>
    <div class="grid2"><div><label>Fast starts</label><input type="time" id="r_fs" value="${R.fast.start}"></div><div><label>Eating opens</label><input type="time" id="r_fe" value="${R.fast.end}"></div></div>
    <p class="muted">${notifNote()}</p><button class="soft small" id="rtest">Send a test notification</button></div>
  <div class="panel"><h2>Nudge someone</h2><p class="muted">Send a friend a reminder or a bit of motivation. Opens WhatsApp, Messages or whatever you pick.</p>
    <div class="row">${Object.keys(NUDGES).map(k => `<button class="soft small" data-nudge="${k}" style="flex:0 0 auto">${NUDGES[k].label}</button>`).join('')}</div></div>
  <div class="panel"><h2>Your data</h2><p class="muted">Everything stays on this device. Export a backup every so often.</p>
    <div class="row"><button class="soft small" id="exp">Export backup</button><button class="soft small" id="imp">Import backup</button><button class="soft small" id="demo">Load demo data</button><button class="ghost small" id="wipe" style="color:var(--behind)">Delete everything</button></div>
    <input type="file" id="impf" accept="application/json" hidden></div>`;
};
const NUDGES = {
  water: { label: 'Drink water', msgs: ['Water check 💧 Have a big glass now!', 'Hydration time! 💧 Your future self says thanks.'] },
  fast: { label: 'Fasting boost', msgs: ['You\'re crushing this fast ⏳ Hunger comes in waves, it passes. Have some water or black coffee.', 'Every hour of this fast counts 💪 Hang in there!'] },
  walk: { label: 'Go for a walk', msgs: ['10 minute walk? Right now? 👟 Let\'s go!'] },
  weigh: { label: 'Weigh in', msgs: ['Morning weigh-in time ⚖️ Just data, no judgement.'] },
  progress: { label: 'Share my progress', msgs: [] }
};
function nudgeText(k) {
  if (k === 'progress') { const s = startWeight(), c = trendSeries().at(-1)?.trend; return s && c ? `I'm ${r1(s - c)} kg down on my way to −${S.profile.goalLossKg} kg in 2027! 🎯` : 'Starting my −50 kg in 2027 journey 🎯'; }
  const m = NUDGES[k].msgs; return m[Math.floor(Math.random() * m.length)];
}
views.me.mount = () => {
  $('#psave').onclick = () => {
    const p = S.profile, fields = ['name', 'sex', 'birthYear', 'heightCm', 'startWeight', 'goalLossKg', 'stepGoal', 'startDate', 'goalDate', 'activity'];
    const changes = [];
    fields.forEach(f => { let v = $('#p_' + f).value.trim(); if (['heightCm', 'startWeight', 'goalLossKg', 'stepGoal', 'activity', 'birthYear'].includes(f)) v = v === '' ? '' : +v.replace(',', '.'); if (String(v) !== String(p[f])) { if (p[f] !== '' && f !== 'name') changes.push(`${f}: ${p[f]} → ${v}`); p[f] = v; } });
    if (changes.length) S.profileHistory.push({ date: today(), change: changes.join(', ') });
    save(); render(); toast('Profile saved');
  };
  const R = S.reminders, on = async () => { save(); await askNotif(); };
  $('#r_water').onchange = e => { R.water.on = e.target.checked; on(); };
  $('#r_every').onchange = e => { R.water.every = +e.target.value; save(); };
  $('#r_from').onchange = e => { R.water.from = e.target.value; save(); };
  $('#r_to').onchange = e => { R.water.to = e.target.value; save(); };
  $('#r_fast').onchange = e => { R.fast.on = e.target.checked; on(); };
  $('#r_fs').onchange = e => { R.fast.start = e.target.value; save(); };
  $('#r_fe').onchange = e => { R.fast.end = e.target.value; save(); };
  $('#rtest').onclick = async () => { if (await askNotif()) notify('Test 🎉', 'Notifications work!'); };
  document.querySelectorAll('[data-nudge]').forEach(b => b.onclick = async () => {
    const text = nudgeText(b.dataset.nudge);
    if (navigator.share) { try { await navigator.share({ text }); } catch { } }
    else window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank');
  });
  $('#exp').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' })); a.download = `glide-backup-${today()}.json`; a.click(); };
  $('#imp').onclick = () => $('#impf').click();
  $('#impf').onchange = async e => { try { const d = JSON.parse(await e.target.files[0].text()); if (!d.profile) throw 0; S = Object.assign(defaults(), d); save(); render(); toast('Backup restored'); } catch { toast('That file isn\'t a Glide backup'); } };
  $('#demo').onclick = () => { if (S.weights.length && !confirm('Replace your data with demo data?')) return; S = demoData(); save(); render(); toast('Demo loaded'); };
  $('#wipe').onclick = () => { if (confirm('Delete ALL your data on this device?')) { S = defaults(); save(); render(); } };
};

// ---------- notifications (local; fire while the app is open or recently backgrounded) ----------
function notifNote() {
  if (!('Notification' in window)) return 'This browser can\'t do notifications. On iPhone, add the app to your Home Screen first (Share → Add to Home Screen).';
  return `Notifications are <b>${Notification.permission}</b>. They fire while the app is open or running in the background. Rock-solid reminders when it's fully closed need a tiny push server (planned for v2).`;
}
async function askNotif() {
  if (!('Notification' in window)) { toast('Notifications not supported here'); return false; }
  if (Notification.permission === 'default') await Notification.requestPermission();
  if (Notification.permission !== 'granted') { toast('Notifications are blocked'); return false; }
  return true;
}
async function notify(title, body, tab = 'home') {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const reg = await navigator.serviceWorker?.getRegistration();
  if (reg) reg.showNotification(title, { body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: { tab } });
  else new Notification(title, { body });
}
function checkReminders() {
  const now = new Date(), hm = now.toTimeString().slice(0, 5), t = today(), R = S.reminders, F = S.fired;
  const once = (key, fn) => { if (F[key] !== t) { F[key] = t; save(); fn(); } };
  if (R.weigh.on && hm >= R.weigh.time && !S.weights.some(w => w.date === t)) once('weigh', () => notify('⚖️ Weigh-in time', 'Step on the scale and log it. 10 seconds.', 'weight'));
  if (R.water.on && hm >= R.water.from && hm <= R.water.to) {
    const slot = Math.floor((now.getHours() * 60 + now.getMinutes()) / R.water.every);
    if (F.water !== `${t}#${slot}`) { F.water = `${t}#${slot}`; save(); notify('💧 Water time', 'Have a glass of water.'); }
  }
  if (R.fast.on) {
    if (hm >= R.fast.start) once('fastStart', () => notify('⏳ Fast starts now', 'Kitchen\'s closed. You\'ve got this.'));
    if (hm >= R.fast.end && hm < R.fast.start) once('fastEnd', () => notify('🍽️ Eating window open', 'Nice fast! Break it with protein + veg.', 'food'));
  }
}

// ---------- demo data ----------
function demoData() {
  const d = defaults(); Object.assign(d.profile, { name: 'Demo', birthYear: 1990, heightCm: 180, startWeight: 150, startDate: '2027-01-01' });
  const base = new Date(); base.setDate(base.getDate() - 60);
  let kg = 152;
  for (let i = 0; i <= 60; i++) { const dt = new Date(base); dt.setDate(base.getDate() + i); kg -= 0.13; if (i % 2 === 0 || i > 50) d.weights.push({ date: ymd(dt), kg: r1(kg + (Math.random() - 0.5) * 1.4) }); d.steps[ymd(dt)] = 4000 + Math.round(Math.random() * 7000); }
  const t = today(); [['Breakfast', 'Greek yoghurt + berries', 210], ['Lunch', 'Chicken salad wrap', 480], ['Dinner', 'Salmon, rice, broccoli', 620]].forEach(([meal, name, kcal], i) => d.foods.push({ id: uid(), date: t, time: ['08:00', '13:00', '19:00'][i], meal, name, kcal }));
  d.foods.push({ id: uid(), date: ymd(base), time: '12:00', meal: 'Lunch', name: 'Burger & chips' });
  return d;
}

// ---------- router ----------
function render() {
  const tab = (location.hash.slice(1) || 'home').split('?')[0], v = views[tab] || views.home;
  document.querySelectorAll('.tabs a').forEach(a => a.classList.toggle('on', a.dataset.tab === tab));
  $('#sub').textContent = S.profile.name ? `Hey ${S.profile.name}` : `−${S.profile.goalLossKg} kg in 2027`;
  $('#view').innerHTML = v(); v.mount?.();
}
window.addEventListener('hashchange', render);
render();

// URL import (e.g. from an Android/desktop automation): ?steps=8123&weight=112.4&date=2026-12-13
if (location.search) { importText(location.search.slice(1)); history.replaceState(null, '', location.pathname + location.hash); }

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
setInterval(checkReminders, 30000); checkReminders();
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && checkReminders());
