/** The board as the page knows it, and the queue that saves changes one at a time. */
import type { Board } from '../lib/board';
import { find } from './dom';

/** what the page shows, including moves that are still being saved */
export let board = JSON.parse(find('#board-data').dataset.board!) as Board;
/** the last version the server confirmed */
let saved = board;
let pending = 0;
let queue: Promise<unknown> = Promise.resolve();

const listeners: (() => void)[] = [];
export const onChange = (listener: () => void) => void listeners.push(listener);

function show(next: Board) {
  board = next;
  for (const listener of listeners) listener();
}

export async function request(path: string, init: RequestInit = {}): Promise<Board> {
  let response: Response;
  try {
    // an expired login answers with a redirect to Cloudflare's login page
    response = await fetch(path, { ...init, redirect: 'manual' });
  } catch {
    throw new Error("Couldn't reach the server. Check your connection and try again.");
  }
  if (response.type === 'opaqueredirect' || response.status === 403) {
    throw new Error('Your login has expired. Reload the page to log in again.');
  }
  const body = (await response.json().catch(() => null)) as { board?: Board; error?: string } | null;
  if (!response.ok || !body?.board) throw new Error(body?.error ?? 'Something went wrong. Please try again.');
  return body.board;
}

export const sendJson = (method: string, path: string, body: unknown) =>
  request(path, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

/**
 * Runs a request after the ones before it. `preview` shows the result straight away;
 * if the request fails, the page goes back to what the server last confirmed.
 */
export function save(send: () => Promise<Board>, preview?: Board): Promise<Board> {
  pending++;
  if (preview) show(preview);
  const run = queue.then(async () => {
    try {
      saved = await send();
      return saved;
    } finally {
      pending--;
      // while more changes wait, keep showing their preview
      if (pending === 0) show(saved);
    }
  });
  queue = run.catch(() => {});
  return run;
}

window.addEventListener('beforeunload', (event) => {
  if (pending > 0) event.preventDefault();
});

// pick up changes made in another tab or on another device
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && pending === 0) save(() => request('/api/board')).catch(() => {});
});
