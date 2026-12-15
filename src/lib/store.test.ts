import { expect, test } from 'bun:test';
import { createCard } from './board';
import { readBoard, updateBoard } from './store';

/** Just enough of R2: conditional puts, etags and metadata. */
function fakeBucket() {
  const objects = new Map<string, { text: string; etag: string; customMetadata?: Record<string, string> }>();
  let version = 0;
  const hooks: { beforePut?: (key: string) => void } = {};
  const bucket = {
    async get(key: string) {
      const o = objects.get(key);
      return o ? { ...o, text: async () => o.text, json: async () => JSON.parse(o.text) } : null;
    },
    async put(key: string, text: string, options: R2PutOptions = {}) {
      hooks.beforePut?.(key);
      const only = options.onlyIf as R2Conditional | undefined;
      const current = objects.get(key);
      if (only?.etagMatches && current?.etag !== only.etagMatches) return null;
      if (only?.etagDoesNotMatch === '*' && current) return null;
      objects.set(key, { text, etag: String(++version), customMetadata: options.customMetadata });
      return {};
    },
  };
  return { bucket: bucket as unknown as R2Bucket, objects, hooks };
}

const add = (id: string) => (board: Parameters<typeof createCard>[0]) => createCard(board, { name: id }, id, 'now');
const noWait = async () => {};
const names = async (bucket: R2Bucket) => (await readBoard(bucket)).cards.map((c) => c.id).sort();

test('starts empty and saves', async () => {
  const { bucket } = fakeBucket();
  expect(await names(bucket)).toEqual([]);
  await updateBoard(bucket, add('a'), noWait);
  expect(await names(bucket)).toEqual(['a']);
});

test('a write that lands in between is kept', async () => {
  const { bucket } = fakeBucket();
  await updateBoard(bucket, add('a'), noWait);
  const put = bucket.put.bind(bucket);
  let raced = false;
  bucket.put = (async (key: string, ...rest: [string, R2PutOptions]) => {
    if (key === 'board.json' && !raced) {
      raced = true;
      await updateBoard(bucket, add('other'), noWait);
    }
    return put(key, ...rest);
  }) as typeof bucket.put;
  await updateBoard(bucket, add('b'), noWait);
  expect(await names(bucket)).toEqual(['a', 'b', 'other']);
});

test('retries when R2 rate-limits, but not on other errors', async () => {
  const { bucket, hooks } = fakeBucket();
  let failures = 2;
  hooks.beforePut = () => {
    if (failures-- > 0) throw new Error('put: Reduce your concurrent request rate for the same object. (10058)');
  };
  await updateBoard(bucket, add('a'), noWait);
  expect(await names(bucket)).toEqual(['a']);

  hooks.beforePut = () => {
    throw new Error('put: internal error (10001)');
  };
  await expect(updateBoard(bucket, add('b'), noWait)).rejects.toThrow('10001');
});

test('keeps the first version of the day as a backup', async () => {
  const { bucket, objects } = fakeBucket();
  objects.set('board.json', { text: JSON.stringify(createCard({ version: 1, cards: [] }, { name: 'old' }, 'old', 'now')), etag: 'x' });
  await updateBoard(bucket, add('a'), noWait);
  await updateBoard(bucket, add('b'), noWait);
  const backups = [...objects.keys()].filter((k) => k.startsWith('backups/'));
  expect(backups).toHaveLength(1);
  expect(JSON.parse(objects.get(backups[0]!)!.text).cards).toHaveLength(1);
});

test('never overwrites a board it cannot read', async () => {
  const { bucket, objects } = fakeBucket();
  objects.set('board.json', { text: '{broken', etag: 'x' });
  await expect(updateBoard(bucket, add('a'), noWait)).rejects.toThrow();
  expect(objects.get('board.json')?.text).toBe('{broken');
});
