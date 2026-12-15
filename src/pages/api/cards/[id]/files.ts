import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { respond } from '../../../../lib/api';
import { addAttachment, findCard, InputError, LIMITS, type Attachment } from '../../../../lib/board';
import { cleanFileName, cleanMime, fileKey } from '../../../../lib/files';
import { deleteFiles, readBoard, updateBoard } from '../../../../lib/store';

/** The body is the file itself, so it streams to R2 without being held in memory. */
export const PUT: APIRoute = ({ params, request }) =>
  respond(async () => {
    const cardId = params.id!;
    const size = Number(request.headers.get('Content-Length'));
    if (!request.body || !size) throw new InputError('The file is empty.');
    if (size > LIMITS.fileBytes) throw new InputError('Files can be at most 25 MB.');
    findCard(await readBoard(env.BUCKET), cardId);

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const name = cleanFileName(request.headers.get('X-File-Name'));
    const mime = cleanMime(request.headers.get('Content-Type'));
    const key = fileKey(cardId, id);
    await env.BUCKET.put(key, request.body, {
      httpMetadata: { contentType: mime },
      customMetadata: { name: encodeURIComponent(name) },
    });

    const attachment: Attachment = { id, type: 'file', name, mime, size, createdAt: now };
    try {
      return await updateBoard(env.BUCKET, (board) => addAttachment(board, cardId, attachment, now));
    } catch (error) {
      await deleteFiles(env.BUCKET, [key]);
      throw error;
    }
  });
