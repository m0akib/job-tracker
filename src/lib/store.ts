import { emptyBoard, type Board } from './board';

const BOARD_KEY = 'board.json';
const MAX_ATTEMPTS = 6;

export async function readBoard(bucket: R2Bucket): Promise<Board> {
  const object = await bucket.get(BOARD_KEY);
  return object ? object.json<Board>() : emptyBoard();
}

/** The board no longer mentions these files, so a failure only leaves unused data behind. */
export async function deleteFiles(bucket: R2Bucket, keys: string[]): Promise<void> {
  if (keys.length === 0) return;
  try {
    await bucket.delete(keys);
  } catch (error) {
    console.error('Could not delete files:', keys, error);
  }
}

/** R2 allows about one write per second to the same key and answers 429 (code 10058) above that. */
const isRateLimit = (error: unknown) => error instanceof Error && /10058|\b429\b|request rate/i.test(error.message);

/**
 * Applies a change to the latest board. The write only succeeds if nobody else
 * wrote in between; otherwise the change is applied again to the newer board.
 */
export async function updateBoard(
  bucket: R2Bucket,
  change: (board: Board) => Board,
  wait: (ms: number) => Promise<unknown> = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
): Promise<Board> {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    if (attempt > 0) await wait(250 * 2 ** (attempt - 1) * (1 + Math.random() / 2));

    const current = await bucket.get(BOARD_KEY);
    const text = current ? await current.text() : null;
    const next = change(text === null ? emptyBoard() : (JSON.parse(text) as Board));

    const today = new Date().toISOString().slice(0, 10);
    try {
      if (text !== null && current?.customMetadata?.backup !== today) {
        // conditional, so a retry can't replace the day's first copy
        await bucket.put(`backups/${today}.json`, text, { onlyIf: { etagDoesNotMatch: '*' } });
      }
      const written = await bucket.put(BOARD_KEY, JSON.stringify(next), {
        onlyIf: current ? { etagMatches: current.etag } : { etagDoesNotMatch: '*' },
        httpMetadata: { contentType: 'application/json' },
        customMetadata: { backup: today },
      });
      if (written) return next;
    } catch (error) {
      if (!isRateLimit(error)) throw error;
    }
  }
  throw new Error('The board is busy; gave up after several attempts.');
}
