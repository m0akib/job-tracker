import { expect, test } from 'bun:test';
import { createCard, deleteCard, emptyBoard, InputError, NotFoundError, parseCardInput, updateCard, type Board } from './board';

const now = '2026-12-15T00:00:00.000Z';
const boardOf = (...ids: string[]): Board =>
  ids.reduceRight((board, id) => createCard(board, { name: id }, id, now), emptyBoard());
const ids = (board: Board, stage = 'circular') => board.cards.filter((c) => c.stage === stage).map((c) => c.id);

test('new cards go on top, in Circular by default', () => {
  expect(ids(boardOf('a', 'b'))).toEqual(['a', 'b']);
  expect(() => createCard(emptyBoard(), {}, 'x', now)).toThrow(InputError);
});

test('reorders within a column', () => {
  const board = boardOf('a', 'b', 'c');
  expect(ids(updateCard(board, 'c', { beforeId: 'a' }, now))).toEqual(['c', 'a', 'b']);
  expect(ids(updateCard(board, 'a', { beforeId: 'c' }, now))).toEqual(['b', 'a', 'c']);
  expect(ids(updateCard(board, 'a', { beforeId: null }, now))).toEqual(['b', 'c', 'a']);
  expect(ids(updateCard(board, 'b', { beforeId: 'b' }, now))).toEqual(['a', 'b', 'c']);
  expect(ids(updateCard(board, 'a', { beforeId: 'deleted' }, now))).toEqual(['b', 'c', 'a']);
});

test('changes stage: on top by default, or where asked', () => {
  let board = updateCard(boardOf('a', 'b', 'c'), 'c', { stage: 'exam' }, now);
  board = updateCard(board, 'a', { stage: 'exam' }, now);
  expect(ids(board, 'exam')).toEqual(['a', 'c']);
  expect(ids(updateCard(board, 'b', { stage: 'exam', beforeId: 'c' }, now), 'exam')).toEqual(['a', 'b', 'c']);
});

test('an outcome is required when closed and dropped when reopened', () => {
  const board = boardOf('a');
  expect(() => updateCard(board, 'a', { stage: 'closed' }, now)).toThrow(InputError);
  const closed = updateCard(board, 'a', { stage: 'closed', outcome: 'selected' }, now);
  expect(closed.cards[0]?.outcome).toBe('selected');
  expect(updateCard(closed, 'a', { stage: 'viva' }, now).cards[0]?.outcome).toBeUndefined();
});

test('editing keeps position and other fields, and an empty date clears it', () => {
  const board = updateCard(boardOf('a', 'b'), 'b', { date: '2026-12-31', description: 'x' }, now);
  const edited = updateCard(board, 'b', { name: 'B', date: '' }, now);
  expect(ids(edited)).toEqual(['a', 'b']);
  expect(edited.cards[1]).toMatchObject({ name: 'B', description: 'x' });
  expect(edited.cards[1]?.date).toBeUndefined();
});

test('missing cards are reported', () => {
  expect(() => updateCard(emptyBoard(), 'x', {}, now)).toThrow(NotFoundError);
  expect(() => deleteCard(emptyBoard(), 'x')).toThrow(NotFoundError);
  expect(ids(deleteCard(boardOf('a', 'b'), 'a'))).toEqual(['b']);
});

test('parseCardInput trims, drops unknown fields and rejects bad values', () => {
  expect(parseCardInput({ name: ' Bank ', id: 'evil', attachments: [] })).toEqual({ name: 'Bank' });
  for (const bad of [null, [], 'x', { name: ' ' }, { name: 5 }, { name: 'x'.repeat(201) }, { date: '2026-02-31' },
    { date: 'soon' }, { stage: 'toString' }, { outcome: 'won' }, { beforeId: 3 }]) {
    expect(() => parseCardInput(bad)).toThrow(InputError);
  }
});
