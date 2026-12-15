import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { readJson, respond } from '../../../../lib/api';
import { deleteCard, findCard, parseCardInput, updateCard } from '../../../../lib/board';
import { fileKey } from '../../../../lib/files';
import { deleteFiles, updateBoard } from '../../../../lib/store';

export const PATCH: APIRoute = ({ params, request }) =>
  respond(async () => {
    const input = parseCardInput(await readJson(request));
    const now = new Date().toISOString();
    return updateBoard(env.BUCKET, (board) => updateCard(board, params.id!, input, now));
  });

export const DELETE: APIRoute = ({ params }) =>
  respond(async () => {
    const id = params.id!;
    let keys: string[] = [];
    const board = await updateBoard(env.BUCKET, (b) => {
      keys = findCard(b, id).attachments.filter((a) => a.type === 'file').map((a) => fileKey(id, a.id));
      return deleteCard(b, id);
    });
    await deleteFiles(env.BUCKET, keys);
    return board;
  });
