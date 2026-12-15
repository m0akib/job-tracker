import { expect, test } from 'bun:test';
import { addAttachment, createCard, emptyBoard, InputError, LIMITS, NotFoundError, parseAttachmentInput, removeAttachment } from './board';
import { cleanFileName, cleanMime, fileHeaders } from './files';

test('links must be http or https', () => {
  expect(parseAttachmentInput({ type: 'link', url: 'example.com/a' })).toEqual({ type: 'link', url: 'https://example.com/a' });
  expect(parseAttachmentInput({ type: 'link', url: 'http://x.org', title: ' Circular ' })).toEqual({
    type: 'link', url: 'http://x.org/', title: 'Circular',
  });
  for (const url of ['', 'javascript:alert(1)', ' JavaScript:alert(1)', 'data:text/html,x', 'file:///etc/passwd', 'not a url', 5]) {
    expect(() => parseAttachmentInput({ type: 'link', url })).toThrow(InputError);
  }
});

test('notes need text, and other types are refused', () => {
  expect(parseAttachmentInput({ type: 'note', text: ' hi ' })).toEqual({ type: 'note', text: 'hi' });
  expect(() => parseAttachmentInput({ type: 'note', text: ' ' })).toThrow(InputError);
  expect(() => parseAttachmentInput({ type: 'file', name: 'x' })).toThrow(InputError);
});

test('adds and removes attachments, up to the limit', () => {
  const note = (id: string) => ({ id, type: 'note' as const, text: id, createdAt: 'now' });
  let board = createCard(emptyBoard(), { name: 'a' }, 'a', 'now');
  for (let i = 0; i < LIMITS.attachments; i++) board = addAttachment(board, 'a', note(String(i)), 'now');
  expect(() => addAttachment(board, 'a', note('x'), 'now')).toThrow(InputError);
  board = removeAttachment(board, 'a', '0', 'now');
  expect(board.cards[0]?.attachments[0]?.id).toBe('1');
  expect(() => removeAttachment(board, 'a', '0', 'now')).toThrow(NotFoundError);
});

test('only safe types open in the browser', () => {
  expect(fileHeaders('application/pdf', 'a.pdf')['Content-Disposition']).toStartWith('inline');
  expect(fileHeaders('image/png', 'a.png')['Content-Type']).toBe('image/png');
  for (const mime of ['text/html', 'image/svg+xml', 'application/xhtml+xml', 'text/plain']) {
    const headers = fileHeaders(mime, 'a');
    expect(headers['Content-Disposition']).toStartWith('attachment');
    expect(headers['Content-Type']).toBe('application/octet-stream');
  }
});

test('file names and types are cleaned', () => {
  expect(cleanFileName(encodeURIComponent('নিয়োগ বিজ্ঞপ্তি.pdf'))).toBe('নিয়োগ বিজ্ঞপ্তি.pdf');
  expect(cleanFileName(encodeURIComponent('../a\r\nb.pdf'))).toBe('.._a__b.pdf');
  expect(cleanFileName('%E0%A4%A')).toBe('file');
  expect(cleanFileName(null)).toBe('file');
  const long = cleanFileName('x'.repeat(400) + '.pdf');
  expect(long).toHaveLength(LIMITS.fileName);
  expect(long).toEndWith('.pdf');
  expect(cleanMime('Image/PNG; charset=x')).toBe('image/png');
  expect(cleanMime('evil\nheader')).toBe('application/octet-stream');
  expect(fileHeaders('image/png', `a"b'(1).png`)['Content-Disposition']).toBe("inline; filename*=UTF-8''a%22b%27%281%29.png");
});
