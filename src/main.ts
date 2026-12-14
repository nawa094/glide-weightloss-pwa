// Glide: lose 50 kg in 2027. Offline-first PWA; all data stays on the device.
import './styles.css';
import { applyImport, parseImport } from './importer';
import { startReminderLoop } from './notifications';
import { store } from './store';
import { $, $$ } from './ui';
import { foodView } from './views/food';
import { meView } from './views/me';
import { moveView } from './views/move';
import { planView } from './views/plan';
import type { View } from './views/view';
import { weightView } from './views/weight';

const views: Record<string, View> = { home: planView, food: foodView, weight: weightView, move: moveView, me: meView };

function render() {
  const tab = (location.hash.slice(1) || 'home').split('?')[0] ?? 'home';
  const view = views[tab] ?? planView;
  $$('.tabs a').forEach(a => a.classList.toggle('on', a.dataset.tab === tab));
  const p = store.state.profile;
  $('#sub').textContent = p.name ? `Hey ${p.name}` : `−${p.goalLossKg} kg in 2027`;
  const root = $('#view');
  root.innerHTML = view.render();
  view.mount?.(root);
}

store.subscribe(render);
window.addEventListener('hashchange', render);
render();

// URL import from an Android/desktop automation: ?steps=8123&weight=112.4&date=2026-12-13
if (location.search) {
  const got = parseImport(location.search.slice(1));
  history.replaceState(null, '', location.pathname + location.hash);
  if (got) applyImport(got);
}

if ('serviceWorker' in navigator && import.meta.env.PROD) void navigator.serviceWorker.register('sw.js');
startReminderLoop();
