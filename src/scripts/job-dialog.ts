import type { CardInput } from '../lib/board';
import type { Outcome, Stage } from '../lib/stages';
import { hasDraft, showAttachments } from './attachments';
import { board, request, save, sendJson } from './board-state';
import { find, messageOf } from './dom';

const dialog = find<HTMLDialogElement>('#job-dialog');
const form = find<HTMLFormElement>('#job-form');
const title = find('#job-dialog-title');
const deleteButton = find<HTMLButtonElement>('[data-delete]', dialog);
const submitButton = find<HTMLButtonElement>('[type="submit"]', form);
const errorText = find('[data-form-error]', form);
const name = find<HTMLInputElement>('#job-name');
const description = find<HTMLTextAreaElement>('#job-description');
const date = find<HTMLInputElement>('#job-date');
const stage = find<HTMLSelectElement>('#job-stage');
const outcome = find<HTMLSelectElement>('#job-outcome');

/** null while adding a new job */
let openId: string | null = null;
let original = '';

const values = () => JSON.stringify([name.value, description.value, date.value, stage.value, outcome.value]);

function syncOutcome() {
  const closed = stage.value === 'closed';
  find('[data-outcome-field]', form).hidden = !closed;
  outcome.disabled = !closed; // a disabled field skips the "required" check
}

export function openJob(id: string | null, newStage: Stage = 'circular') {
  const card = board.cards.find((c) => c.id === id);
  openId = card?.id ?? null;
  title.textContent = card ? 'Edit job' : 'Add job';
  submitButton.textContent = card ? 'Save' : 'Add job';
  deleteButton.hidden = !card;
  name.value = card?.name ?? '';
  description.value = card?.description ?? '';
  date.value = card?.date ?? '';
  stage.value = card?.stage ?? newStage;
  outcome.value = card?.outcome ?? '';
  syncOutcome();
  errorText.hidden = true;
  original = values();
  showAttachments(openId);
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  if (!card) name.focus();
}

const mayClose = () => (values() === original && !hasDraft()) || confirm('Close without saving your changes?');

async function whileBusy(action: () => Promise<void>) {
  errorText.hidden = true;
  submitButton.disabled = deleteButton.disabled = true;
  try {
    await action();
  } catch (error) {
    errorText.textContent = messageOf(error);
    errorText.hidden = false;
  } finally {
    submitButton.disabled = deleteButton.disabled = false;
  }
}

stage.addEventListener('change', syncOutcome);

find('[data-close]', dialog).addEventListener('click', () => {
  if (mayClose()) dialog.close();
});
dialog.addEventListener('cancel', (event) => {
  // file pickers inside the dialog also send "cancel"
  if (event.target === dialog && !mayClose()) event.preventDefault();
});

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const id = openId;
  const input: CardInput = { name: name.value, description: description.value, date: date.value };
  // sent only when changed, so saving text doesn't undo a move made in another tab
  const card = board.cards.find((c) => c.id === id);
  if (stage.value !== card?.stage) input.stage = stage.value as Stage;
  if (stage.value === 'closed') input.outcome = outcome.value as Outcome;
  void whileBusy(async () => {
    if (id) {
      await save(() => sendJson('PATCH', `/api/cards/${id}`, input));
      original = values();
      if (mayClose()) dialog.close();
    } else {
      const saved = await save(() => sendJson('POST', '/api/cards', input));
      // stay open on the new job (the server puts it first), ready for attachments
      openJob(saved.cards[0]!.id);
      find('#attachments', dialog).scrollIntoView({ block: 'nearest' });
    }
  });
});

deleteButton.addEventListener('click', () => {
  const id = openId;
  if (!id || !confirm('Delete this job and everything attached to it?')) return;
  void whileBusy(async () => {
    await save(() => request(`/api/cards/${id}`, { method: 'DELETE' }));
    dialog.close();
  });
});
