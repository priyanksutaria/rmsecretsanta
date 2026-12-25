type Child = Node | string | false | null | undefined;
type Props = Record<string, unknown>;

/** Builds an element. Text always goes in as text, so names can never inject markup. */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) node.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'class') node.className = v as string;
    else if (k in node) (node as unknown as Props)[k] = v;
    else node.setAttribute(k, String(v));
  }
  node.append(...children.filter((c): c is Node | string => !!c));
  return node;
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function api<T>(method: string, url: string, token?: string | null, body?: unknown): Promise<T> {
  let r: Response;
  try {
    r = await fetch('/api' + url, {
      method,
      headers: { ...(body !== undefined && { 'content-type': 'application/json' }), ...(token && { authorization: `Bearer ${token}` }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'No connection. Check your internet and try again.');
  }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(r.status, data.error ?? 'Something went wrong. Try again.');
  return data as T;
}

export const personalLink = (token: string) => `${location.origin}/#me=${token}`;

/** Copies text and briefly says so on the button. */
export async function copyFrom(button: HTMLButtonElement, text: string) {
  const label = button.textContent;
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = 'Copied';
  } catch {
    prompt('Copy this link', text);
  }
  setTimeout(() => (button.textContent = label), 1800);
}
