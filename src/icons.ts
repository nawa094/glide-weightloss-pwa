import { esc } from './format';

const svg = (body: string, sw = 2) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const ICON = {
  scan: svg('<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><path d="M8 8v8M11 8v8M14 8v8M17 8v8"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>', 2.2),
  x: svg('<path d="M6 6l12 12M18 6L6 18"/>', 2.2),
  prev: svg('<path d="M15 6l-6 6 6 6"/>', 2.2),
  next: svg('<path d="M9 6l6 6-6 6"/>', 2.2),
  paste: svg('<rect x="6" y="4" width="12" height="17" rx="2"/><path d="M9 4V3h6v1M9 11h6M9 15h4"/>'),
  search: svg('<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>')
} as const;

export const delBtn = (attr: string, id: string) =>
  `<button class="icon" ${attr}="${esc(id)}" aria-label="Delete">${ICON.x}</button>`;
