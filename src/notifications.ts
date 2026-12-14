// Local reminders. They fire while the app is open or recently backgrounded (no push server yet).
import { today } from './dates';
import { store } from './store';
import { toast } from './ui';

export function notifNote() {
  if (!('Notification' in window)) return "This browser can't do notifications. On iPhone, add the app to your Home Screen first (Share, then Add to Home Screen).";
  return `Notifications are <b>${Notification.permission}</b>. They fire while the app is open or running in the background. Reliable reminders when it's fully closed need a tiny push server (planned).`;
}

export async function askNotif(): Promise<boolean> {
  if (!('Notification' in window)) { toast('Notifications not supported here'); return false; }
  if (Notification.permission === 'default') await Notification.requestPermission();
  if (Notification.permission !== 'granted') { toast('Notifications are blocked'); return false; }
  return true;
}

export async function notify(title: string, body: string, tab = 'home') {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const reg = await navigator.serviceWorker?.getRegistration();
  if (reg) await reg.showNotification(title, { body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: { tab } });
  else new Notification(title, { body });
}

export function checkReminders() {
  const s = store.state, now = new Date(), hm = now.toTimeString().slice(0, 5), t = today(), R = s.reminders, F = s.fired;
  const once = (key: string, fn: () => void) => { if (F[key] !== t) { F[key] = t; store.persist(); fn(); } };

  if (R.weigh.on && hm >= R.weigh.time && !s.weights.some(w => w.date === t))
    once('weigh', () => void notify('⚖️ Weigh-in time', 'Step on the scale and log it. 10 seconds.', 'weight'));

  if (R.water.on && hm >= R.water.from && hm <= R.water.to) {
    const slot = `${t}#${Math.floor((now.getHours() * 60 + now.getMinutes()) / R.water.every)}`;
    if (F.water !== slot) { F.water = slot; store.persist(); void notify('💧 Water time', 'Have a glass of water.'); }
  }

  if (R.fast.on) {
    if (hm >= R.fast.start) once('fastStart', () => void notify('⏳ Fast starts now', "Kitchen's closed. You've got this."));
    if (hm >= R.fast.end && hm < R.fast.start) once('fastEnd', () => void notify('🍽️ Eating window open', 'Nice fast! Break it with protein and veg.', 'food'));
  }
}

export function startReminderLoop() {
  setInterval(checkReminders, 30_000);
  checkReminders();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkReminders(); });
}
