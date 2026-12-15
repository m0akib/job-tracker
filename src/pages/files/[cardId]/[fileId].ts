import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { cleanFileName, cleanMime, fileHeaders, fileKey } from '../../../lib/files';

export const GET: APIRoute = async ({ params }) => {
  const object = await env.BUCKET.get(fileKey(params.cardId!, params.fileId!));
  if (!object) return new Response('File not found.', { status: 404 });
  const headers = fileHeaders(cleanMime(object.httpMetadata?.contentType ?? null), cleanFileName(object.customMetadata?.name ?? null));
  return new Response(object.body, { headers: { ...headers, 'Content-Length': String(object.size) } });
};
