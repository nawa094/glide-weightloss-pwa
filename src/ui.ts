// Small DOM helpers shared by every view.
export function $<T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document): T {
  const el = root.querySelector<T>(sel);
  if (!el) throw new Error(`Missing element ${sel}`);
  return el;
}
export const $$ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document) => [...root.querySelectorAll<T>(sel)];
export const val = (sel: string, root: ParentNode = document) => $<HTMLInputElement>(sel, root).value.trim();

let toastTimer: number | undefined;
export function toast(msg: string) {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { t.hidden = true; }, 2200);
}

const dialog = () => $<HTMLDialogElement>('#modal');

/** Open the shared dialog with some HTML; `mount` wires up its controls. */
export function modal(html: string, mount?: (m: HTMLDialogElement) => void) {
  const m = dialog();
  $('#modal-body').innerHTML = html;
  if (!m.open) m.showModal();
  $$('[data-close]', m).forEach(b => { b.onclick = () => m.close(); });
  mount?.(m);
}
export const closeModal = () => dialog().close();
export const onModalClose = (fn: () => void) => dialog().addEventListener('close', fn);
