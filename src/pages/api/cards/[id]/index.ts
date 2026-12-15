import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { readJson, respond } from '../../../../lib/api';
import { deleteCard, parseCardInput, updateCard } from '../../../../lib/board';
import { updateBoard } from '../../../../lib/store';

export const PATCH: APIRoute = ({ params, request }) =>
  respond(async () => {
    const input = parseCardInput(await readJson(request));
    const now = new Date().toISOString();
    return updateBoard(env.BUCKET, (board) => updateCard(board, params.id!, input, now));
  });

export const DELETE: APIRoute = ({ params }) =>
  respond(() => updateBoard(env.BUCKET, (board) => deleteCard(board, params.id!)));
