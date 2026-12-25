import '@fontsource/alegreya-sans/500.css';
import '@fontsource/alegreya-sans/700.css';
import '@fontsource/cherry-swash/700.css';
import '@fontsource/kalam/400.css';
import '@fontsource/kalam/700.css';
import './style.css';
import { ApiError, api, copyFrom, el, personalLink } from './dom';
import type { SantaScene } from './scene';

interface State {
  phase: 'open' | 'drawn';
  eventLabel: string;
  people: { id: string; name: string }[];
  me: { id: string; name: string } | null;
}

const KEY = 'secret-santa-token';
const panel = document.getElementById('panel')!;
const canvas = document.getElementById('scene') as HTMLCanvasElement;

// Private windows can refuse storage; the page still works until it is closed.
let token: string | null = null;
try {
  token = localStorage.getItem(KEY);
} catch {}
function remember(t: string) {
  token = t;
  try {
    localStorage.setItem(KEY, t);
  } catch {}
}
function readLink() {
  const t = new URLSearchParams(location.hash.slice(1)).get('me');
  if (!t) return false;
  remember(t);
  history.replaceState(null, '', location.pathname);
  return true;
}
readLink();

let scene: SantaScene | null = null;
let state: State | null = null;
let revealed: string | null = null;
let editing = false;
let shown = ''; // which screen is up, so polling never wipes what someone is typing
let peopleKey = '';

const message = (e: unknown) => (e instanceof ApiError ? e.message : 'Something went wrong. Try again.');

function show(...nodes: (Node | false | null)[]) {
  panel.replaceChildren(...nodes.filter((n): n is Node => !!n));
}

function nameForm(opts: { label: string; value: string; button: string; submit: (name: string) => Promise<void> }) {
  const error = el('p', { class: 'error', role: 'alert' });
  const input = el('input', { id: 'name', value: opts.value, maxLength: 24, autocomplete: 'name', autocapitalize: 'words', placeholder: 'e.g. Priya S', required: true, enterkeyhint: 'done' });
  const button = el('button', { class: 'wide' }, opts.button);
  return el(
    'form',
    {
      noValidate: true,
      onsubmit: async (e: Event) => {
        e.preventDefault();
        error.textContent = '';
        button.disabled = true;
        try {
          await opts.submit(input.value);
        } catch (err) {
          error.textContent = message(err);
          input.focus();
        }
        button.disabled = false;
      },
    },
    el('label', { htmlFor: 'name' }, opts.label),
    input,
    error,
    el('div', { style: 'height:.8rem' }),
    button,
  );
}

function nameList(s: State) {
  const n = s.people.length;
  if (!n) return null;
  return el(
    'details',
    { open: !!panel.querySelector('details')?.open },
    el('summary', {}, `${n} ${n === 1 ? 'name' : 'names'} on the tree`),
    el('ul', { class: 'names' }, ...s.people.map((p) => el('li', { class: p.id === s.me?.id ? 'me' : '' }, p.name))),
  );
}

function saveLinkButton() {
  const b: HTMLButtonElement = el('button', { class: 'quiet', type: 'button', onclick: async () => {
    const url = personalLink(token!);
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      try {
        await navigator.share({ title: 'My Secret Santa link', url });
        return;
      } catch (e) {
        if ((e as Error).name === 'AbortError') return;
      }
    }
    await copyFrom(b, url);
  } }, 'Save my link');
  return b;
}

function render() {
  const s = state;
  if (!s) return;
  const screen = !s.me ? (s.phase === 'open' ? 'join' : 'late') : s.phase === 'open' ? (editing ? 'edit' : 'wait') : revealed ? 'revealed' : 'gift';
  const key = [screen, s.me?.name].join();
  if (key === shown) {
    // Same screen: refresh only the name list.
    const old = panel.querySelector('details');
    const fresh = nameList(s);
    if (old && fresh) old.replaceWith(fresh);
    else if (old) old.remove();
    else if (fresh && (screen === 'join' || screen === 'wait')) panel.append(fresh);
    return;
  }
  const changedScreen = shown !== '';
  shown = key;

  if (screen === 'join')
    show(
      el('h2', {}, 'Hang your name on the tree'),
      el('p', {}, "Once everyone's up there, you'll each get one secret person to buy a gift for."),
      nameForm({
        label: 'Your name',
        value: '',
        button: 'Hang my name',
        submit: async (name) => {
          const r = await api<{ token: string }>('POST', '/join', null, { name });
          remember(r.token);
          (document.activeElement as HTMLElement | null)?.blur();
          await refresh(true);
        },
      }),
      nameList(s),
    );
  else if (screen === 'late')
    show(
      el('h2', {}, 'The names have been drawn'),
      el('p', {}, 'Already on the tree? Open the link you saved, on this phone. If you lost it, ask the organiser to send it again.'),
    );
  else if (screen === 'wait')
    show(
      el('h2', {}, `You're on the tree, ${s.me!.name}`),
      el('p', {}, "When the organiser starts the draw, a wrapped box lands here with your secret person's name inside. Save your link to open it from any phone."),
      el('div', { class: 'row' }, saveLinkButton(), el('button', { class: 'link', type: 'button', onclick: () => ((editing = true), render()) }, 'Fix my name')),
      nameList(s),
    );
  else if (screen === 'edit')
    show(
      el('h2', {}, 'Fix your name'),
      nameForm({
        label: 'Your name',
        value: s.me!.name,
        button: 'Save',
        submit: async (name) => {
          await api('PATCH', '/me', token, { name });
          editing = false;
          await refresh();
        },
      }),
      el('button', { class: 'link', type: 'button', onclick: () => ((editing = false), render()) }, 'Cancel'),
    );
  else if (screen === 'gift') {
    const error = el('p', { class: 'error', role: 'alert' });
    const open: HTMLButtonElement = el('button', { class: 'wide', type: 'button', onclick: async () => {
      open.disabled = true;
      error.textContent = '';
      try {
        const { givesTo } = await api<{ givesTo: string }>('POST', '/open', token);
        await scene?.openGift(givesTo);
        revealed = givesTo;
        render();
      } catch (e) {
        error.textContent = message(e);
        open.disabled = false;
      }
    } }, 'Open my gift');
    show(el('h2', {}, `${s.me!.name}, your secret person is inside`), el('p', {}, 'Make sure nobody is looking over your shoulder.'), error, open);
  } else
    show(
      el('p', {}, "You're the Secret Santa for"),
      el('p', { class: 'big' }, revealed!),
      el('p', {}, `Don't tell anyone. Bring their gift on ${s.eventLabel.replace(/(\d+) /, '$1\u00a0')}, and we'll hand them all out in person.`),
      el('div', { class: 'row' }, el('button', { class: 'quiet', type: 'button', onclick: () => {
        revealed = null;
        scene?.closeGift();
        render();
      } }, 'Hide the name'), saveLinkButton()),
    );

  // Move screen-reader and keyboard users along, without popping up a phone keyboard.
  const h = panel.querySelector('h2');
  if (changedScreen && h) {
    h.tabIndex = -1;
    h.focus({ preventScroll: true });
  }
}

function syncScene(joined = false) {
  if (!scene || !state) return;
  const key = JSON.stringify(state.people);
  if (key !== peopleKey) {
    const first = peopleKey === '';
    peopleKey = key;
    const fresh = scene.setPeople(state.people);
    if (joined && state.me) scene.showBauble(state.me.id, true);
    else if (first && state.me) scene.showBauble(state.me.id, false);
    else if (!first && fresh.length) scene.showBauble(fresh[fresh.length - 1], true);
  }
  document.body.classList.toggle('gifting', !!state.me && state.phase === 'drawn');
  scene.setView(state.me && state.phase === 'drawn' ? 'gift' : 'tree');
}

let latest = 0;
async function refresh(joined = false) {
  const turn = ++latest;
  const next = await api<State>('GET', '/state', token);
  if (turn !== latest) return; // a newer answer is on its way
  if (next.phase === 'open') revealed = null;
  else editing = false;
  state = next;
  syncScene(joined);
  render();
}

async function poll() {
  if (!document.hidden) {
    try {
      await refresh();
    } catch (e) {
      if (!state) show(el('h2', {}, "Can't reach the North Pole"), el('p', {}, message(e) + ' Trying again on its own.'));
    }
  }
  setTimeout(poll, 4000);
}

addEventListener('hashchange', () => {
  if (!readLink()) return;
  revealed = null;
  shown = '';
  void refresh().catch(() => {});
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) void refresh().catch(() => {});
});

show(el('p', { class: 'soft' }, 'Shaking the snow off…'));
void poll();

// The form works right away; the 3D scene arrives behind it.
void (async () => {
  try {
    const [{ createScene }] = await Promise.all([
      import('./scene'),
      document.fonts.load('700 40px Kalam').catch(() => {}),
      document.fonts.load('500 40px "Alegreya Sans"').catch(() => {}),
    ]);
    scene = createScene(canvas);
    syncScene();
  } catch (e) {
    console.warn('3D is not available on this device', e);
    canvas.remove();
  }
})();
