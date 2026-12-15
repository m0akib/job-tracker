/** Notes, links and files of the job that is open in the dialog. */
import { LIMITS, type Attachment } from '../lib/board';
import { formatSize, isImage } from '../lib/files';
import { board, onChange, request, save, sendJson } from './board-state';
import { find, formatDate, messageOf, showToast } from './dom';

const dialog = find<HTMLDialogElement>('#job-dialog');
const section = find('#attachments');
const list = find('[data-attachment-list]', section);
const template = find<HTMLTemplateElement>('#attachment-template');
const errorText = find('[data-attach-error]', section);
const statusText = find('[data-attach-status]', section);
const dropZone = find('[data-drop-zone]', section);
const fileInput = find<HTMLInputElement>('#attach-files');
const linkForm = find<HTMLFormElement>('#link-form');
const noteForm = find<HTMLFormElement>('#note-form');

let cardId: string | null = null;
let uploads = 0;

/** Shows a job's attachments, or only a hint while the job doesn't exist yet. */
export function showAttachments(id: string | null) {
  cardId = id;
  section.hidden = !id;
  find('[data-attach-hint]', dialog).hidden = Boolean(id);
  errorText.hidden = true;
  linkForm.reset();
  noteForm.reset();
  render();
}

/** True while something typed here hasn't been added yet. */
export const hasDraft = () =>
  [linkForm, noteForm].some((form) => [...new FormData(form).values()].some((value) => String(value).trim()));

function report(id: string, message: string) {
  if (!dialog.open || cardId !== id) return showToast(message);
  errorText.textContent = message;
  errorText.hidden = false;
}

function renderAttachment(id: string, attachment: Attachment): HTMLElement {
  const item = find('li', template.content.cloneNode(true) as DocumentFragment);
  const link = find<HTMLAnchorElement>('[data-link]', item);
  const added = formatDate(attachment.createdAt.slice(0, 10));
  let detail = added;
  let label = 'note';

  if (attachment.type === 'note') {
    const note = find('[data-note]', item);
    note.textContent = attachment.text;
    note.hidden = false;
  } else if (attachment.type === 'link') {
    label = attachment.title ?? attachment.url;
    link.href = attachment.url;
    detail = `${new URL(attachment.url).host} · ${added}`;
  } else {
    label = attachment.name;
    link.href = `/files/${id}/${attachment.id}`;
    detail = `${formatSize(attachment.size)} · ${added}`;
    if (isImage(attachment.mime)) {
      const thumb = find<HTMLImageElement>('[data-thumb]', item);
      thumb.src = link.href;
      thumb.hidden = false;
    }
  }
  if (attachment.type !== 'note') {
    link.textContent = label;
    link.hidden = false;
  }
  find('[data-detail]', item).textContent = detail;

  const remove = find<HTMLButtonElement>('[data-remove]', item);
  remove.setAttribute('aria-label', `Remove ${label}`);
  remove.addEventListener('click', async () => {
    if (!confirm(attachment.type === 'note' ? 'Remove this note?' : `Remove "${label}"?`)) return;
    errorText.hidden = true;
    remove.disabled = true;
    try {
      await save(() => request(`/api/cards/${id}/attachments/${attachment.id}`, { method: 'DELETE' }));
    } catch (error) {
      remove.disabled = false;
      report(id, messageOf(error));
    }
  });
  return item;
}

function render() {
  const id = cardId;
  const attachments = board.cards.find((c) => c.id === id)?.attachments ?? [];
  list.replaceChildren(...(id ? attachments.map((a) => renderAttachment(id, a)) : []));
}

for (const [form, type] of [[linkForm, 'link'], [noteForm, 'note']] as const) {
  const button = find<HTMLButtonElement>('button', form);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const id = cardId;
    if (!id) return;
    const body = { type, ...Object.fromEntries(new FormData(form)) };
    errorText.hidden = true;
    button.disabled = true;
    try {
      await save(() => sendJson('POST', `/api/cards/${id}/attachments`, body));
      if (cardId === id) form.reset();
    } catch (error) {
      report(id, messageOf(error));
    } finally {
      button.disabled = false;
    }
  });
}

function showUploads() {
  statusText.textContent = uploads === 0 ? '' : `Uploading ${uploads} ${uploads === 1 ? 'file' : 'files'}…`;
}

async function upload(files: File[]) {
  const id = cardId;
  if (!id || files.length === 0) return;
  errorText.hidden = true;
  uploads += files.length;
  showUploads();
  const problems: string[] = [];
  for (const file of files) {
    try {
      if (file.size > LIMITS.fileBytes) throw new Error('is larger than 25 MB.');
      if (file.size === 0) throw new Error('is empty.');
      // not through save(): a slow upload must not hold up other changes
      await request(`/api/cards/${id}/files`, {
        method: 'PUT',
        headers: { 'Content-Type': file.type || 'application/octet-stream', 'X-File-Name': encodeURIComponent(file.name) },
        body: file,
      });
      await save(() => request('/api/board'));
    } catch (error) {
      problems.push(`${file.name}: ${messageOf(error)}`);
    } finally {
      uploads--;
      showUploads();
    }
  }
  if (problems.length > 0) report(id, problems.join(' '));
}

fileInput.addEventListener('change', () => {
  const files = [...(fileInput.files ?? [])];
  fileInput.value = ''; // so the same file can be chosen again
  void upload(files);
});

dialog.addEventListener('paste', (event) => {
  const data = event.clipboardData;
  // text copied from Word or Excel also carries a picture of itself: that is a text paste
  if (!cardId || !data || data.files.length === 0 || data.getData('text/plain')) return;
  event.preventDefault();
  void upload([...data.files]);
});

// on the whole page, because a file dropped anywhere else would replace the page
document.addEventListener('dragover', (event) => {
  if (!event.dataTransfer?.types.includes('Files')) return;
  event.preventDefault();
  const accepts = dialog.open && cardId !== null;
  event.dataTransfer.dropEffect = accepts ? 'copy' : 'none';
  dropZone.classList.toggle('drop-files', accepts);
});
document.addEventListener('dragleave', (event) => {
  if (!event.relatedTarget) dropZone.classList.remove('drop-files');
});
document.addEventListener('drop', (event) => {
  if (!event.dataTransfer?.types.includes('Files')) return;
  event.preventDefault();
  dropZone.classList.remove('drop-files');
  if (dialog.open) void upload([...event.dataTransfer.files]);
});

window.addEventListener('beforeunload', (event) => {
  if (uploads > 0) event.preventDefault();
});

onChange(render);
