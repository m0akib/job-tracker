import { LIMITS } from './board';

/**
 * The only types shown in the browser. Everything else downloads: an HTML or SVG
 * file opened on this domain could run scripts with the owner's login.
 */
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/avif'];

export const isImage = (mime: string) => IMAGE_TYPES.includes(mime);
const opensInBrowser = (mime: string) => isImage(mime) || mime === 'application/pdf';

export const fileKey = (cardId: string, fileId: string) => `files/${cardId}/${fileId}`;

export function cleanMime(value: string | null): string {
  const mime = (value ?? '').split(';')[0]!.trim().toLowerCase();
  return /^[\w.+-]+\/[\w.+-]+$/.test(mime) ? mime : 'application/octet-stream';
}

/** Reads the URL-encoded name header. Long names are cut in the middle so the extension stays. */
export function cleanFileName(header: string | null): string {
  let name = '';
  try {
    name = decodeURIComponent(header ?? '');
  } catch {
    // a malformed name only loses the name, not the file
  }
  const chars = [...name.replace(/[\x00-\x1f\x7f/\\]/g, '_').trim()];
  if (chars.length > LIMITS.fileName) chars.splice(LIMITS.fileName - 20, chars.length - LIMITS.fileName);
  return chars.join('') || 'file';
}

export function fileHeaders(mime: string, name: string): Record<string, string> {
  const encoded = encodeURIComponent(name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`);
  const inline = opensInBrowser(mime);
  return {
    'Content-Type': inline ? mime : 'application/octet-stream',
    'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encoded}`,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'private, max-age=3600',
  };
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
