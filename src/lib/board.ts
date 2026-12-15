/** The board and every change to it. Pure, so the server and the browser share it. */
import { OUTCOMES, STAGES, type Outcome, type Stage } from './stages';

export type Attachment =
  | { id: string; type: 'note'; text: string; createdAt: string }
  | { id: string; type: 'link'; url: string; title?: string; createdAt: string }
  | { id: string; type: 'file'; name: string; mime: string; size: number; createdAt: string };

export interface Card {
  id: string;
  name: string;
  description: string;
  stage: Stage;
  /** set only while the stage is "closed" */
  outcome?: Outcome;
  /** YYYY-MM-DD */
  date?: string;
  attachments: Attachment[];
  createdAt: string;
  updatedAt: string;
}

export interface Board {
  version: 1;
  /** array order is the order within each column */
  cards: Card[];
}

export interface CardInput {
  name?: string;
  description?: string;
  /** "" clears the date */
  date?: string;
  stage?: Stage;
  outcome?: Outcome;
  /** put the card before this one; null puts it last */
  beforeId?: string | null;
}

export class InputError extends Error {}
export class NotFoundError extends Error {}

export const LIMITS = {
  name: 200,
  description: 2000,
  note: 20_000,
  url: 2000,
  title: 200,
  attachments: 100,
  fileName: 150,
  fileBytes: 25 * 1024 * 1024,
} as const;

export const emptyBoard = (): Board => ({ version: 1, cards: [] });

export function asRecord(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new InputError('Invalid request.');
  return value as Record<string, unknown>;
}

export function parseText(value: unknown, label: string, max: number): string {
  if (typeof value !== 'string') throw new InputError(`${label} must be text.`);
  const text = value.trim();
  if (text.length > max) throw new InputError(`${label} is too long (at most ${max} characters).`);
  return text;
}

function parseDate(value: unknown): string {
  if (value === '') return '';
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const date = new Date(`${value}T00:00:00Z`);
    // rejects dates like 2026-02-31, which Date rolls over
    if (!Number.isNaN(date.getTime()) && date.toISOString().startsWith(value)) return value;
  }
  throw new InputError('Enter a valid date.');
}

function parseOption<T extends string>(value: unknown, options: readonly { id: T }[], label: string): T {
  const option = options.find((o) => o.id === value);
  if (!option) throw new InputError(`Unknown ${label}.`);
  return option.id;
}

/** Checks untrusted input and keeps only the known fields. */
export function parseCardInput(value: unknown): CardInput {
  const raw = asRecord(value);
  const input: CardInput = {};
  if (raw.name !== undefined) {
    input.name = parseText(raw.name, 'Name', LIMITS.name);
    if (!input.name) throw new InputError('Enter a name.');
  }
  if (raw.description !== undefined) input.description = parseText(raw.description, 'Description', LIMITS.description);
  if (raw.date !== undefined) input.date = parseDate(raw.date);
  if (raw.stage !== undefined) input.stage = parseOption(raw.stage, STAGES, 'stage');
  if (raw.outcome !== undefined) input.outcome = parseOption(raw.outcome, OUTCOMES, 'outcome');
  if (raw.beforeId !== undefined) {
    if (raw.beforeId !== null && typeof raw.beforeId !== 'string') throw new InputError('Invalid position.');
    input.beforeId = raw.beforeId;
  }
  return input;
}

export function findCard(board: Board, id: string): Card {
  const card = board.cards.find((c) => c.id === id);
  if (!card) throw new NotFoundError('This job no longer exists. It may have been deleted in another tab.');
  return card;
}

function applyInput(card: Card, input: CardInput, now: string): Card {
  const next: Card = {
    ...card,
    name: input.name ?? card.name,
    description: input.description ?? card.description,
    stage: input.stage ?? card.stage,
    outcome: input.outcome ?? card.outcome,
    date: (input.date ?? card.date) || undefined,
    updatedAt: now,
  };
  if (next.stage !== 'closed') next.outcome = undefined;
  else if (!next.outcome) throw new InputError('Choose an outcome for a closed job.');
  return next;
}

/** New cards go to the top of their column. */
export function createCard(board: Board, input: CardInput, id: string, now: string): Board {
  if (!input.name) throw new InputError('Enter a name.');
  const blank: Card = { id, name: '', description: '', stage: 'circular', attachments: [], createdAt: now, updatedAt: now };
  return { ...board, cards: [applyInput(blank, input, now), ...board.cards] };
}

/** Edits a card. A new stage puts it at the top of that column unless beforeId says where. */
export function updateCard(board: Board, id: string, input: CardInput, now: string): Board {
  const card = findCard(board, id);
  const next = applyInput(card, input, now);
  const moves = input.beforeId !== id && (input.beforeId !== undefined || next.stage !== card.stage);
  if (!moves) return { ...board, cards: board.cards.map((c) => (c.id === id ? next : c)) };

  const cards = board.cards.filter((c) => c.id !== id);
  const before = typeof input.beforeId === 'string' ? cards.findIndex((c) => c.id === input.beforeId) : -1;
  // the target card may have been deleted meanwhile: then the card goes last
  const index = input.beforeId === undefined ? 0 : before < 0 ? cards.length : before;
  cards.splice(index, 0, next);
  return { ...board, cards };
}

export type AttachmentInput = { type: 'note'; text: string } | { type: 'link'; url: string; title?: string };

/** Notes and links. Files go through the upload route. */
export function parseAttachmentInput(value: unknown): AttachmentInput {
  const raw = asRecord(value);
  if (raw.type === 'note') {
    const text = parseText(raw.text, 'Note', LIMITS.note);
    if (!text) throw new InputError('Write something in the note first.');
    return { type: 'note', text };
  }
  if (raw.type === 'link') {
    const title = raw.title === undefined ? '' : parseText(raw.title, 'Title', LIMITS.title);
    return { type: 'link', url: parseUrl(raw.url), ...(title && { title }) };
  }
  throw new InputError('Unknown attachment type.');
}

/** Only http and https, so a link can never run a script. "example.com" becomes "https://example.com/". */
function parseUrl(value: unknown): string {
  const text = parseText(value, 'Link', LIMITS.url);
  const url = URL.parse(/^[a-z][a-z\d+.-]*:/i.test(text) ? text : `https://${text}`);
  if (!text || !url || !['http:', 'https:'].includes(url.protocol)) throw new InputError('Enter a valid web address.');
  return url.href;
}

export function addAttachment(board: Board, cardId: string, attachment: Attachment, now: string): Board {
  const card = findCard(board, cardId);
  if (card.attachments.length >= LIMITS.attachments) {
    throw new InputError(`A job can have at most ${LIMITS.attachments} attachments.`);
  }
  const next = { ...card, attachments: [...card.attachments, attachment], updatedAt: now };
  return { ...board, cards: board.cards.map((c) => (c.id === cardId ? next : c)) };
}

export function removeAttachment(board: Board, cardId: string, attachmentId: string, now: string): Board {
  const card = findCard(board, cardId);
  const attachments = card.attachments.filter((a) => a.id !== attachmentId);
  if (attachments.length === card.attachments.length) throw new NotFoundError('This attachment was already removed.');
  return { ...board, cards: board.cards.map((c) => (c.id === cardId ? { ...card, attachments, updatedAt: now } : c)) };
}

export function deleteCard(board: Board, id: string): Board {
  findCard(board, id);
  return { ...board, cards: board.cards.filter((c) => c.id !== id) };
}
