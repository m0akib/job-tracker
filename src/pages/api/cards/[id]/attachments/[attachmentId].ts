import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { respond } from '../../../../../lib/api';
import { removeAttachment } from '../../../../../lib/board';
import { fileKey } from '../../../../../lib/files';
import { deleteFiles, updateBoard } from '../../../../../lib/store';

export const DELETE: APIRoute = ({ params }) =>
  respond(async () => {
    const { id, attachmentId } = params as { id: string; attachmentId: string };
    const board = await updateBoard(env.BUCKET, (b) => removeAttachment(b, id, attachmentId, new Date().toISOString()));
    // for a note or link there is no such file, and deleting a missing key is fine
    await deleteFiles(env.BUCKET, [fileKey(id, attachmentId)]);
    return board;
  });
