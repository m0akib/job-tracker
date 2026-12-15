import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { readJson, respond } from '../../../../../lib/api';
import { addAttachment, parseAttachmentInput } from '../../../../../lib/board';
import { updateBoard } from '../../../../../lib/store';

export const POST: APIRoute = ({ params, request }) =>
  respond(async () => {
    const now = new Date().toISOString();
    const attachment = { ...parseAttachmentInput(await readJson(request)), id: crypto.randomUUID(), createdAt: now };
    return updateBoard(env.BUCKET, (board) => addAttachment(board, params.id!, attachment, now));
  });
