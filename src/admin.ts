import '@fontsource/alegreya-sans/500.css';
import '@fontsource/alegreya-sans/700.css';
import '@fontsource/cherry-swash/700.css';
import '@fontsource/kalam/400.css';
import './style.css';
import { ApiError, api, copyFrom, el, personalLink } from './dom';

interface AdminState {
  phase: 'open' | 'drawn';
  eventLabel: string;
  people: { id: string; name: string; token: string; opened: boolean }[];
}

const KEY = 'secret-santa-admin';
const app = document.getElementById('app')!;
let password = sessionStorage.getItem(KEY);
let last = '';
let armed = 0; // a confirm button is showing until this time

function login(note = '') {
  last = '';
  const input = el('input', { id: 'pw', type: 'password', autocomplete: 'current-password' });
  const error = el('p', { class: 'error', role: 'alert' }, note);
  app.replaceChildren(
    el('form', { class: 'card', onsubmit: async (e: Event) => {
      e.preventDefault();
      password = input.value;
      try {
        await api('GET', '/admin', password);
        sessionStorage.setItem(KEY, password);
        await load();
      } catch (err) {
        password = null;
        error.textContent = (err as Error).message;
      }
    } }, el('label', { htmlFor: 'pw' }, 'Organiser password'), input, error, el('button', { class: 'wide' }, 'Sign in')),
  );
  input.focus();
}

/** A button that asks once more, in place, before it acts. */
function careful(label: string, sure: string, cls: string, run: () => Promise<unknown>, error: HTMLElement) {
  let ready = false;
  const b: HTMLButtonElement = el('button', { class: cls, type: 'button', onclick: async () => {
    if (!ready) {
      ready = true;
      b.textContent = sure;
      armed = Date.now() + 5000;
      setTimeout(() => {
        ready = false;
        b.textContent = label;
      }, 5000);
      return;
    }
    b.disabled = true;
    error.textContent = '';
    try {
      await run();
    } catch (e) {
      error.textContent = (e as Error).message;
    }
    b.disabled = false;
    armed = 0;
    await load().catch(() => {});
  } }, label);
  return b;
}

function draw(s: AdminState) {
  const open = s.phase === 'open';
  const n = s.people.length;
  const openedCount = s.people.filter((p) => p.opened).length;
  const error = el('p', { class: 'error', role: 'alert' });
  const share: HTMLButtonElement = el('button', { class: 'quiet', type: 'button', onclick: () => copyFrom(share, location.origin) }, 'Copy the link for students');

  const pairs = el('ul');
  const peek: HTMLButtonElement = el('button', { class: 'quiet', type: 'button', onclick: async () => {
    if (pairs.childElementCount) {
      pairs.replaceChildren();
      peek.textContent = 'Show who has whom';
      return;
    }
    try {
      const list = await api<{ from: string; to: string }[]>('GET', '/admin/pairs', password);
      pairs.replaceChildren(...list.map((p) => el('li', {}, el('span', { class: 'who' }, `${p.from} gives to ${p.to}`))));
      peek.textContent = 'Hide the pairs';
    } catch (e) {
      error.textContent = (e as Error).message;
    }
  } }, 'Show who has whom');

  const people = s.people.map((p) => {
    const copy: HTMLButtonElement = el('button', { class: 'link', type: 'button', onclick: () => copyFrom(copy, personalLink(p.token)) }, 'Copy their link');
    return el('li', {}, el('span', { class: 'who' }, p.name), !open && el('span', { class: 'soft' }, p.opened ? 'Opened' : 'Not opened yet'), copy, open && careful('Remove', 'Tap again to remove', 'link', () => api('DELETE', `/admin/people/${p.id}`, password), error));
  });

  app.replaceChildren(
    el(
      'section',
      { class: 'card' },
      el('h2', {}, open ? `${n} ${n === 1 ? 'name' : 'names'} on the tree` : `Names are drawn. ${openedCount} of ${n} opened`),
      el('p', {}, open ? 'Check the list below. When everyone is in, start the draw. No more names can join after that.' : `Everyone can now open their gift on the site. Gifts are handed out on ${s.eventLabel}.`),
      error,
      open
        ? el('div', { class: 'row' }, n >= 3 && careful('Approve the list and start', `Tap again to draw all ${n} names`, '', () => api('POST', '/admin/start', password, { count: n }), error), share)
        : el('div', { class: 'row' }, peek, careful('Cancel this draw', 'Tap again: everyone loses their person', 'quiet', () => api('POST', '/admin/reopen', password), error)),
      open && n < 3 && el('p', { class: 'soft' }, 'The draw needs at least 3 names.'),
      pairs,
    ),
    el('section', { class: 'card' }, el('h2', {}, 'Names'), n ? el('p', { class: 'soft' }, 'If someone switches phone or loses their page, send them their own link.') : el('p', {}, 'Nobody has joined yet. Send students the link to get started.'), el('ul', {}, ...people)),
  );
}

async function load() {
  if (!password) return;
  try {
    const s = await api<AdminState>('GET', '/admin', password);
    const key = JSON.stringify(s);
    // Do not redraw under someone's finger while a confirm button is showing.
    if (key === last || Date.now() < armed) return;
    last = key;
    draw(s);
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) {
      password = null;
      sessionStorage.removeItem(KEY);
      login('Please sign in again.');
    }
    throw e;
  }
}

if (password) load().catch(() => password && login('Could not load. Sign in to try again.'));
else login();
setInterval(() => !document.hidden && load().catch(() => {}), 4000);
