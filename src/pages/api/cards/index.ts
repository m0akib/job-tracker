import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { readJson, respond } from '../../../lib/api';
import { createCard, parseCardInput } from '../../../lib/board';
import { updateBoard } from '../../../lib/store';

export const POST: APIRoute = ({ request }) =>
  respond(async () => {
    const input = parseCardInput(await readJson(request));
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    return updateBoard(env.BUCKET, (board) => createCard(board, input, id, now));
  });
