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

function chart(series, { h = 180, yPad = 2, marks = [] } = {}) {
  const all = series.flatMap(s => s.pts); if (all.length < 1) return '<p class="muted">No data yet.</p>';
  const W = 600, L = 34, B = 18;
  const xs = all.map(p => p[0]), ys = all.map(p => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs, x0 + 1), y0 = Math.min(...ys) - yPad, y1 = Math.max(...ys) + yPad;
  const X = x => L + (x - x0) / (x1 - x0) * (W - L - 6), Y = y => 6 + (y1 - y) / (y1 - y0) * (h - B - 6);
  let g = '';
  for (let i = 0; i <= 4; i++) { const v = y0 + (y1 - y0) * i / 4; g += `<line x1="${L}" x2="${W}" y1="${Y(v)}" y2="${Y(v)}" stroke="#334155" stroke-width=".5"/><text x="2" y="${Y(v) + 3}">${Math.round(v)}</text>`; }
  marks.forEach(m => g += `<line x1="${X(m.x)}" x2="${X(m.x)}" y1="6" y2="${h - B}" stroke="#fbbf24" stroke-dasharray="2 3"/><text x="${X(m.x) + 3}" y="${h - 4}">${esc(m.label)}</text>`);
  series.forEach(s => {
    if (s.dots) s.pts.forEach(p => g += `<circle cx="${X(p[0])}" cy="${Y(p[1])}" r="2.5" fill="${s.color}" opacity=".6"/>`);
    if (s.line && s.pts.length > 1) g += `<polyline fill="none" stroke="${s.color}" stroke-width="2.5" ${s.dash ? 'stroke-dasharray="6 5"' : ''} points="${s.pts.map(p => X(p[0]) + ',' + Y(p[1])).join(' ')}"/>`;
  });
  return `<svg viewBox="0 0 ${W} ${h}" width="100%">${g}</svg>`;
}
const dayNum = s => days('2000-01-01', s);

// ---------- views ----------
const views = {};

views.home = () => {
  const p = S.profile, s = startWeight();
  if (s == null) return `<div class="card"><h2>Welcome 👋</h2><p>Set up your profile and log a first weigh-in. Then this screen becomes your <b>Glide Path</b>: the live line from where you are to −${p.goalLossKg}kg by ${fmtD(p.goalDate)}.</p><a class="btn" href="#me">Set up profile</a></div>`;
  const tr = trendSeries(), cur = tr.at(-1)?.trend ?? s, g = goalWeight(), t = today();
  const target = glideTarget(t), diff = cur - target, pc = pace();
  const lost = s - cur, pct = Math.max(0, Math.min(100, lost / (s - g) * 100));
  const daysLeft = days(t, p.goalDate), weeksLeft = Math.max(daysLeft / 7, 1);
  const needWk = (cur - g) / weeksLeft, needKcal = Math.round(needWk * 7700 / 7);
  const before = t < p.startDate;
  let projTxt = 'Log a couple of weeks of weigh-ins to unlock your projection.';
  if (pc != null) {
    const projEnd = cur + pc * Math.max(daysLeft, 0) / 7;
    if (pc < -0.05) {
      const eta = new Date(); eta.setDate(eta.getDate() + Math.round((cur - g) / -pc * 7));
      projTxt = `At your current pace (<b>${r1(pc)} kg/wk</b>) you'd be <b>${r1(projEnd)} kg</b> on ${fmtD(p.goalDate)} and hit goal around <b>${eta.toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}</b>.`;
    } else projTxt = `Trend is flat/up (${r1(pc)} kg/wk). One good week flips this. 💪`;
  }
  const status = before ? `<span class="acc">Starts in ${days(t, p.startDate)} days</span>`
    : Math.abs(diff) < 0.5 ? '<span class="good">Right on the line ✅</span>'
    : diff < 0 ? `<span class="good">${r1(-diff)} kg ahead 🚀</span>` : `<span class="warn">${r1(diff)} kg behind</span>`;
  const ms = []; for (let k = 5; k <= +p.goalLossKg; k += 5) ms.push(k);
  const glidePts = [[dayNum(p.startDate), s], [dayNum(p.goalDate), g]];
  const recent = tr.filter(x => x.date >= p.startDate || days(x.date, t) < 60);
  return `
  <div class="card"><div class="muted">Glide Path · ${before ? 'pre-season' : `day ${days(p.startDate, t) + 1} of ${days(p.startDate, p.goalDate) + 1}`}</div>
    <div class="big">${r1(cur)} kg</div><div>${status}</div>
    <div class="grid2" style="margin-top:10px">
      <div class="stat"><span class="muted">Lost</span><b>${r1(lost)} kg</b></div>
      <div class="stat"><span class="muted">Today's line</span><b>${r1(target)} kg</b></div>
      <div class="stat"><span class="muted">To go</span><b>${r1(cur - g)} kg</b></div>
      <div class="stat"><span class="muted">BMI</span><b>${bmi(cur) ? r1(bmi(cur)) : '—'}</b></div>
    </div></div>
  <div class="card"><h2>📈 You vs the line</h2>
    ${chart([{ pts: glidePts, color: '#64748b', line: 1, dash: 1 }, { pts: recent.map(x => [dayNum(x.date), x.kg]), color: '#e2e8f0', dots: 1 }, { pts: recent.map(x => [dayNum(x.date), x.trend]), color: '#22d3ee', line: 1 }], { marks: [{ x: dayNum(t), label: 'today' }] })}
    <p class="muted">Dashed = plan. Blue = your trend (smooths out daily water-weight noise). Dots = raw weigh-ins.</p></div>
  <div class="card"><h2>🔮 Projection</h2><p>${projTxt}</p>
    <p>To land on goal from here you need <b>${r1(needWk)} kg/wk</b> ≈ <b>${needKcal} kcal/day</b> deficit${tdee() ? ` (you burn ~${tdee()} kcal/day, so eat ~${Math.max(tdee() - needKcal, 1200)})` : ''}.</p>
    ${needWk > 1 ? '<p class="warn">That\'s over 1 kg/wk. Worth a check-in with a doctor so the pace stays safe.</p>' : ''}</div>
  <div class="card"><h2>🏅 Milestones</h2><div class="bar"><i style="width:${pct}%"></i></div>
    <p>${ms.map(k => `<span class="pill" style="${lost >= k ? 'background:#365314' : ''}">${lost >= k ? '✅' : '○'} −${k}</span>`).join(' ')}</p></div>`;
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
  const kcal = items.reduce((a, f) => a + (+f.kcal || 0), 0);
  const meals = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];
  return `
  <div class="card"><div class="row" style="flex-wrap:nowrap"><button class="ghost small" style="flex:0" data-mon="-1">‹</button>
    <h2 style="text-align:center;margin:0">${first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h2>
    <button class="ghost small" style="flex:0" data-mon="1">›</button></div><div class="cal" style="margin-top:8px">${cells}</div></div>
  <div class="card"><h2>${fmtD(foodDay)}</h2>
    <div class="row"><button id="scan">📷 Scan barcode</button><button class="ghost" id="addfood">✍️ Add meal</button></div>
    ${meals.map(ml => { const li = items.filter(f => f.meal === ml); return li.length ? `<h3 class="muted" style="margin:14px 0 0">${ml}</h3><ul class="list">${li.map(f => `<li><span>${esc(f.name)}${f.brand ? ` <span class="muted">· ${esc(f.brand)}</span>` : ''}${f.qty ? ` <span class="muted">· ${esc(f.qty)}</span>` : ''}</span><span>${f.kcal ? `${Math.round(f.kcal)} kcal` : ''} <button class="ghost small" data-del="${f.id}">✕</button></span></li>`).join('')}</ul>` : ''; }).join('')}
    ${items.length ? `<p><b>${Math.round(kcal)} kcal</b> logged${tdee() ? ` <span class="muted">· burn ~${tdee()}</span>` : ''} <span class="muted">(only items with calories count)</span></p>` : '<p class="muted">Nothing logged this day.</p>'}
  </div>`;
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
  modal(`<h2>${pre.barcode ? '📦 ' : ''}Add food</h2>
    <label>What did you eat?</label><input id="fn" value="${esc(pre.name)}" placeholder="e.g. Chicken wrap">
    ${pre.brand ? `<p class="muted">${esc(pre.brand)} · barcode ${esc(pre.barcode)}</p>` : ''}
    <div class="grid2"><div><label>Meal</label><select id="fm">${['Breakfast', 'Lunch', 'Dinner', 'Snack'].map(m => `<option ${m === guessMeal() ? 'selected' : ''}>${m}</option>`).join('')}</select></div>
    <div><label>Time</label><input id="ft" type="time" value="${new Date().toTimeString().slice(0, 5)}"></div></div>
    <div class="grid2"><div><label>${per100 != null ? 'Amount (g/ml)' : 'Portion (optional)'}</label><input id="fq" value="${per100 != null ? (pre.serving || 100) : ''}" ${per100 != null ? 'inputmode="decimal"' : 'placeholder="1 bowl"'}></div>
    <div><label>Calories (optional)</label><input id="fk" inputmode="decimal" value="${per100 != null ? Math.round(per100 * (pre.serving || 100) / 100) : ''}"></div></div>
    ${per100 != null ? `<p class="muted">${Math.round(per100)} kcal per 100g · from Open Food Facts</p>` : '<button class="ghost small" id="fsearch" type="button">🔎 Look up calories (Open Food Facts)</button><div id="fres"></div>'}
    <div class="row" style="margin-top:14px"><button class="ghost" data-close>Cancel</button><button id="fsave">Save</button></div>`, m => {
    if (per100 != null) m.querySelector('#fq').oninput = e => m.querySelector('#fk').value = Math.round(per100 * (+e.target.value || 0) / 100);
    const fs = m.querySelector('#fsearch');
    if (fs) fs.onclick = async () => {
      const q = m.querySelector('#fn').value.trim(); if (!q) return;
      const box = m.querySelector('#fres'); box.innerHTML = '<p class="muted">Searching…</p>';
      try {
        const r = await fetch(`https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&json=1&page_size=8&fields=code,product_name,brands,nutriments,serving_quantity`).then(r => r.json());
        const hits = (r.products || []).filter(p => p.product_name && p.nutriments?.['energy-kcal_100g'] != null);
        box.innerHTML = hits.length ? `<ul class="list">${hits.map((p, i) => `<li><span>${esc(p.product_name)} <span class="muted">${esc(p.brands || '')}</span></span><button class="small" data-pick="${i}">${Math.round(p.nutriments['energy-kcal_100g'])}/100g</button></li>`).join('')}</ul>` : '<p class="muted">No matches. Just save it without calories.</p>';
        box.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => foodForm(fromOFF(hits[b.dataset.pick])));
      } catch { box.innerHTML = '<p class="bad">Lookup failed (offline?). Save without calories.</p>'; }
    };
    m.querySelector('#fsave').onclick = () => {
      const name = m.querySelector('#fn').value.trim(); if (!name) return m.querySelector('#fn').focus();
      const q = m.querySelector('#fq').value.trim();
      S.foods.push({ id: uid(), date: foodDay, time: m.querySelector('#ft').value, meal: m.querySelector('#fm').value, name,
        brand: pre.brand || '', barcode: pre.barcode || '', qty: per100 != null && q ? q + 'g' : q, kcal: +m.querySelector('#fk').value || null });
      save(); m.close(); render(); toast('Logged 🍽️');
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
  modal(`<h2>📷 Scan barcode</h2><video id="cam" playsinline muted></video>
    <p class="muted" id="scanmsg">Point at the barcode…</p>
    <label>…or type the number</label><div class="row"><input id="code" inputmode="numeric"><button class="small" id="go">Look up</button></div>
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
  <div class="card"><h2>⚖️ Weigh in</h2>
    <div class="grid2"><div><label>Weight (kg)</label><input id="wkg" inputmode="decimal" placeholder="${tr[0] ? r1(tr[0].kg) : '120.0'}"></div>
    <div><label>Date</label><input id="wdate" type="date" value="${today()}"></div></div>
    <label>Waist (cm, optional)</label><input id="wwaist" inputmode="decimal">
    <button id="wsave" style="margin-top:12px;width:100%">Save weigh-in</button>
    <p class="muted">Tip: weigh same time daily, after the loo, before food. The trend line handles the noise.</p></div>
  <div class="card"><h2>⏰ Weigh-in reminder</h2>
    <div class="row"><label style="flex:2"><input type="checkbox" id="wron" ${r.on ? 'checked' : ''} style="width:auto"> Remind me daily at</label><input type="time" id="wrt" value="${r.time}"></div>
    <p class="muted">${notifNote()}</p></div>
  <div class="card"><h2>History</h2>${tr.length ? `<ul class="list">${tr.map(w => {
    const e = S.weights.find(x => x.date === w.date);
    return `<li><span>${fmtD(w.date)}${e?.waist ? ` <span class="muted">· ${e.waist}cm waist</span>` : ''}</span><span><b>${r1(w.kg)}</b> <span class="muted">trend ${r1(w.trend)}${bmi(w.kg) ? ` · BMI ${r1(bmi(w.kg))}` : ''}</span> <button class="ghost small" data-wdel="${w.date}">✕</button></span></li>`;
  }).join('')}</ul>` : '<p class="muted">No weigh-ins yet.</p>'}</div>`;
};
views.weight.mount = () => {
  $('#wsave').onclick = () => {
    const kg = parseFloat($('#wkg').value.replace(',', '.')); if (!(kg > 30 && kg < 400)) return toast('Enter a weight in kg');
    addWeight($('#wdate').value, kg, parseFloat($('#wwaist').value) || null); render(); toast('Saved ⚖️');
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
  const max = Math.max(S.profile.stepGoal, ...last.map(d => S.steps[d] || 0));
  const bars = last.map((d, i) => { const v = S.steps[d] || 0, h = v / max * 100; return `<rect x="${i * 43 + 4}" y="${110 - h}" width="34" height="${h}" rx="4" fill="${v >= S.profile.stepGoal ? '#a3e635' : '#22d3ee'}"/><text x="${i * 43 + 21}" y="124" text-anchor="middle">${parseD(d).getDate()}</text>`; }).join('');
  const gy = 110 - S.profile.stepGoal / max * 100;
  return `
  <div class="card"><h2>👟 Steps</h2><div class="big">${(S.steps[today()] || 0).toLocaleString()}</div><div class="muted">today · goal ${(+S.profile.stepGoal).toLocaleString()}</div>
    <svg viewBox="0 0 606 128" width="100%" style="margin-top:8px">${bars}<line x1="0" x2="606" y1="${gy}" y2="${gy}" stroke="#fbbf24" stroke-dasharray="4 4"/></svg>
    <div class="grid2"><div><label>Steps</label><input id="st" inputmode="numeric"></div><div><label>Date</label><input id="sd" type="date" value="${today()}"></div></div>
    <button id="ssave" style="margin-top:10px;width:100%">Save steps</button></div>
  <div class="card"><h2>📲 Sync from your phone</h2>
    <p><b>iPhone (Apple Health):</b> Apple doesn't let web apps read Health directly. Workaround: an iOS Shortcut copies today's steps, then tap below.</p>
    <button class="ghost" id="paste" style="width:100%">📋 Paste from Health shortcut</button>
    <details><summary class="muted">How to make the shortcut (2 min)</summary><ol class="muted">
      <li>Shortcuts app → new shortcut.</li><li>Add <i>Find Health Samples</i>: Type = Steps, Start Date = Today.</li>
      <li>Add <i>Calculate Statistics</i>: Sum.</li><li>Add <i>Copy to Clipboard</i>.</li>
      <li>Optional: add it to your Home Screen, run it, then tap Paste above.</li></ol>
      <p class="muted">Also works with a weight: copy text like <code>weight=112.4</code>. Android/desktop: you can open the app with <code>?steps=8123</code> in the URL.</p></details>
    <p class="muted"><b>Android:</b> Health Connect has no web API either, so manual/paste for now. A real auto-sync needs Google's Health API (OAuth + a small server) or a native wrapper. That's a v2 call.</p></div>`;
};
views.move.mount = () => {
  $('#ssave').onclick = () => { const v = parseInt($('#st').value.replace(/\D/g, '')); if (!v) return; S.steps[$('#sd').value] = v; save(); render(); toast('Steps saved 👟'); };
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
  const st = parseInt(p.get('steps')); if (st >= 0 && st < 200000) { S.steps[date] = st; did = true; toast(`Imported ${st.toLocaleString()} steps 👟`); }
  const kg = parseFloat((p.get('weight') || '').replace(',', '.')); if (kg > 30 && kg < 400) { addWeight(date, kg); did = true; toast(`Imported ${kg} kg ⚖️`); }
  if (did) { save(); render(); }
  return did;
}

// ---- profile, reminders, nudges ----
views.me = () => {
  const p = S.profile, w = trendSeries().at(-1)?.trend ?? startWeight(), b = w ? bmi(w) : null, R = S.reminders;
  const acts = [[1.2, 'Desk job, little exercise'], [1.375, 'Light (1–3 workouts/wk)'], [1.55, 'Moderate (3–5/wk)'], [1.725, 'Very active']];
  return `
  <div class="card"><h2>🙂 Profile</h2>
    ${w ? `<div class="grid2"><div class="stat"><span class="muted">Weight</span><b>${r1(w)} kg</b></div><div class="stat"><span class="muted">BMI</span><b>${b ? r1(b) : '—'}</b><span class="muted">${bmiLabel(b)}</span></div>
      <div class="stat"><span class="muted">Burns ~</span><b>${tdee() ?? '—'}</b><span class="muted">kcal/day</span></div><div class="stat"><span class="muted">Goal</span><b>${goalWeight() ? r1(goalWeight()) : '—'} kg</b><span class="muted">BMI ${goalWeight() && bmi(goalWeight()) ? r1(bmi(goalWeight())) : '—'}</span></div></div>` : ''}
    <label>Name</label><input id="p_name" value="${esc(p.name)}">
    <div class="grid2"><div><label>Sex (for calorie maths)</label><select id="p_sex"><option value="male" ${p.sex === 'male' ? 'selected' : ''}>Male</option><option value="female" ${p.sex === 'female' ? 'selected' : ''}>Female</option></select></div>
    <div><label>Birth year</label><input id="p_birthYear" inputmode="numeric" value="${esc(p.birthYear)}"></div>
    <div><label>Height (cm)</label><input id="p_heightCm" inputmode="decimal" value="${esc(p.heightCm)}"></div>
    <div><label>Start weight (kg)</label><input id="p_startWeight" inputmode="decimal" value="${esc(p.startWeight)}" placeholder="from 1st weigh-in"></div>
    <div><label>Goal: lose (kg)</label><input id="p_goalLossKg" inputmode="decimal" value="${esc(p.goalLossKg)}"></div>
    <div><label>Daily step goal</label><input id="p_stepGoal" inputmode="numeric" value="${esc(p.stepGoal)}"></div>
    <div><label>Plan starts</label><input id="p_startDate" type="date" value="${p.startDate}"></div>
    <div><label>Goal date</label><input id="p_goalDate" type="date" value="${p.goalDate}"></div></div>
    <label>Activity</label><select id="p_activity">${acts.map(([v, l]) => `<option value="${v}" ${+p.activity === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
    <button id="psave" style="margin-top:12px;width:100%">Save profile</button>
    ${S.profileHistory.length ? `<details><summary class="muted">Profile changes (${S.profileHistory.length})</summary><ul class="list">${S.profileHistory.slice().reverse().map(h => `<li><span>${fmtD(h.date)}</span><span class="muted">${esc(h.change)}</span></li>`).join('')}</ul></details>` : ''}</div>
  <div class="card"><h2>🔔 My reminders</h2>
    <div class="row"><label style="flex:2"><input type="checkbox" id="r_water" ${R.water.on ? 'checked' : ''} style="width:auto"> 💧 Water every</label><select id="r_every">${[60, 90, 120].map(v => `<option value="${v}" ${R.water.every == v ? 'selected' : ''}>${v} min</option>`).join('')}</select></div>
    <div class="grid2"><div><label>from</label><input type="time" id="r_from" value="${R.water.from}"></div><div><label>to</label><input type="time" id="r_to" value="${R.water.to}"></div></div>
    <div class="row" style="margin-top:8px"><label style="flex:2"><input type="checkbox" id="r_fast" ${R.fast.on ? 'checked' : ''} style="width:auto"> ⏳ Fasting window</label></div>
    <div class="grid2"><div><label>fast starts</label><input type="time" id="r_fs" value="${R.fast.start}"></div><div><label>eating opens</label><input type="time" id="r_fe" value="${R.fast.end}"></div></div>
    <p class="muted">${notifNote()}</p><button class="ghost small" id="rtest">Send test notification</button></div>
  <div class="card"><h2>📣 Nudge someone</h2><p class="muted">Send a friend a reminder or some motivation (opens WhatsApp/Messages/etc).</p>
    <div class="row">${Object.keys(NUDGES).map(k => `<button class="ghost small" data-nudge="${k}">${NUDGES[k].label}</button>`).join('')}</div></div>
  <div class="card"><h2>💾 Your data</h2><p class="muted">Everything lives on this device only. Back it up now and then.</p>
    <div class="row"><button class="ghost small" id="exp">Export backup</button><button class="ghost small" id="imp">Import backup</button><button class="ghost small" id="demo">Load demo data</button><button class="ghost small" id="wipe">Wipe all</button></div>
    <input type="file" id="impf" accept="application/json" hidden></div>`;
};
const NUDGES = {
  water: { label: '💧 Drink water', msgs: ['Water check 💧 Have a big glass now!', 'Hydration time! 💧 Your future self says thanks.'] },
  fast: { label: '⏳ Fasting boost', msgs: ['You\'re crushing this fast ⏳ Hunger comes in waves, it passes. Have some water or black coffee.', 'Every hour of this fast counts 💪 Hang in there!'] },
  walk: { label: '👟 Go walk', msgs: ['10 minute walk? Right now? 👟 Let\'s go!'] },
  weigh: { label: '⚖️ Weigh in', msgs: ['Morning weigh-in time ⚖️ Just data, no judgement.'] },
  progress: { label: '📈 Share my progress', msgs: [] }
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
    save(); render(); toast('Profile saved 🙂');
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
  return `Status: <b>${Notification.permission}</b>. These fire while the app is open or running in the background. Rock-solid reminders when it's fully closed need a tiny push server (planned for v2).`;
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
  $('#sub').textContent = S.profile.name ? `hey ${S.profile.name}` : '−50 kg in 2027';
  $('#view').innerHTML = v(); v.mount?.();
}
window.addEventListener('hashchange', render);
render();

// URL import (e.g. from an Android/desktop automation): ?steps=8123&weight=112.4&date=2026-12-13
if (location.search) { importText(location.search.slice(1)); history.replaceState(null, '', location.pathname + location.hash); }

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
setInterval(checkReminders, 30000); checkReminders();
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && checkReminders());
