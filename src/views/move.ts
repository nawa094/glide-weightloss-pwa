import { addDays, parseD, today } from '../dates';
import { num } from '../format';
import { ICON } from '../icons';
import { applyImport, parseImport } from '../importer';
import { store } from '../store';
import { $, toast, val } from '../ui';
import type { View } from './view';

function stepsChart(goal: number) {
  const t = today(), last = Array.from({ length: 14 }, (_, i) => addDays(t, i - 13));
  const steps = store.state.steps;
  const max = Math.max(goal, ...last.map(d => steps[d] ?? 0)) * 1.08;
  const bars = last.map((d, i) => {
    const v = steps[d] ?? 0, h = Math.max(v / max * 104, 2);
    return `<rect x="${i * 43 + 5}" y="${110 - h}" width="33" height="${h}" rx="6" fill="${v >= goal ? 'var(--ahead)' : 'var(--cobalt)'}" opacity="${v ? 1 : 0.25}"/>
      <text x="${i * 43 + 21.5}" y="132" text-anchor="middle" ${d === t ? 'style="font-weight:700;fill:var(--ink)"' : ''}>${parseD(d).getDate()}</text>`;
  }).join('');
  const gy = 110 - goal / max * 104;
  return `<svg class="steps" viewBox="0 0 606 134" width="100%" style="margin-top:10px" role="img" aria-label="Steps over the last 14 days">${bars}
    <line x1="0" x2="606" y1="${gy}" y2="${gy}" stroke="var(--approach)" stroke-width="2" stroke-dasharray="6 6"/></svg>`;
}

export const moveView: View = {
  render() {
    const goal = store.state.profile.stepGoal || 8000, st = store.state.steps[today()] ?? 0;
    return `
    <div class="panel"><h2>Steps today <small>goal ${num(goal)}</small></h2>
      <div class="big">${num(st)}</div>
      <div class="bar ${st >= goal ? 'done' : ''}"><i style="width:${Math.min(100, st / goal * 100)}%"></i></div>
      <p class="muted">${st >= goal ? 'Goal hit. Nice.' : `${num(goal - st)} to go, roughly ${Math.ceil((goal - st) / 110)} minutes of walking.`}</p>
      ${stepsChart(goal)}
      <div class="grid2" style="margin-top:6px"><div><label for="st">Steps</label><input id="st" inputmode="numeric"></div><div><label for="sd">Date</label><input id="sd" type="date" value="${today()}"></div></div>
      <button id="ssave" class="wide">Save steps</button></div>
    <div class="panel"><h2>Bring in steps from your phone</h2>
      <p><b>iPhone.</b> Apple doesn't let web apps read Health, so a tiny Shortcut copies today's steps and you paste them here.</p>
      <button class="soft" id="paste" style="width:100%">${ICON.paste}Paste from Health shortcut</button>
      <details><summary class="muted">Set up the shortcut (2 minutes)</summary><ol class="muted">
        <li>Open Shortcuts and make a new shortcut.</li><li>Add <i>Find Health Samples</i>: Type = Steps, Start Date = Today.</li>
        <li>Add <i>Calculate Statistics</i>: Sum.</li><li>Add <i>Copy to Clipboard</i>.</li>
        <li>Optional: put it on your Home Screen, run it, then tap Paste above.</li></ol>
        <p class="muted">A weight works too: copy text like <code>weight=112.4</code>. On Android or desktop you can open the app with <code>?steps=8123</code> in the address.</p></details>
      <p class="muted"><b>Android.</b> Health Connect has no web access either, so it's manual or paste for now. Real auto-sync needs Google's Health API or a native wrapper.</p></div>`;
  },
  mount(root) {
    $('#ssave', root).onclick = () => {
      const v = parseInt(val('#st', root).replace(/\D/g, ''), 10);
      if (!v) return;
      store.update(s => { s.steps[val('#sd', root)] = v; });
      toast('Steps saved');
    };
    $('#paste', root).onclick = async () => {
      try {
        const got = parseImport(await navigator.clipboard.readText());
        if (got) applyImport(got);
        else toast('Clipboard had no steps or weight');
      } catch { toast('Clipboard blocked. Type it in instead'); }
    };
  }
};
