import { updateCard, type Card, type CardInput } from '../lib/board';
import { OUTCOMES, STAGES, type Outcome, type Stage } from '../lib/stages';
import { board, onChange, save, sendJson } from './board-state';
import { find, formatDate, messageOf, showToast } from './dom';
import { openJob } from './job-dialog';
import { visibleStage } from './stage-tabs';

const template = find<HTMLTemplateElement>('#card-template');
const columns = [...document.querySelectorAll<HTMLElement>('[data-column]')];
const outcomeDialog = find<HTMLDialogElement>('#outcome-dialog');
const errorBox = find('[data-error]');
const statusText = find('[data-status]');
/** With a finger, a long press would start a drag; cards have up and down buttons instead. */
const usesFinger = matchMedia('(pointer: coarse)');
const label = (options: readonly { id: string; label: string }[], id: string) => options.find((o) => o.id === id)?.label ?? id;

find('[data-error-close]').addEventListener('click', () => (errorBox.hidden = true));

let statusTimer = 0;
function showStatus(message: string) {
  statusText.textContent = message;
  clearTimeout(statusTimer);
  statusTimer = window.setTimeout(() => (statusText.textContent = ''), 3000);
}

function renderCard(card: Card, index: number, column: Card[]): HTMLElement {
  const item = find('[data-card]', template.content.cloneNode(true) as DocumentFragment);
  item.dataset.card = card.id;
  item.draggable = !usesFinger.matches;
  find('[data-open]', item).textContent = card.name;

  const description = find('[data-description]', item);
  description.textContent = card.description;
  description.hidden = !card.description;

  const attached = card.attachments.length;
  const parts = [
    card.outcome && label(OUTCOMES, card.outcome),
    card.date && formatDate(card.date),
    attached > 0 && `${attached} ${attached === 1 ? 'attachment' : 'attachments'}`,
  ].filter(Boolean);
  const meta = find('[data-meta]', item);
  meta.textContent = parts.join(' · ');
  meta.hidden = parts.length === 0;

  const move = find<HTMLSelectElement>('[data-move]', item);
  move.value = card.stage;
  move.setAttribute('aria-label', `Move ${card.name} to`);

  const up = find<HTMLButtonElement>('[data-up]', item);
  up.disabled = index === 0;
  up.setAttribute('aria-label', `Move ${card.name} up`);
  const down = find<HTMLButtonElement>('[data-down]', item);
  down.disabled = index === column.length - 1;
  down.setAttribute('aria-label', `Move ${card.name} down`);
  return item;
}

function render() {
  // rebuilding the cards drops focus, so put it back on the same control
  const active = document.activeElement;
  const focusId = active?.closest<HTMLElement>('[data-card]')?.dataset.card;
  const focusControl = ['[data-move]', '[data-up]', '[data-down]'].find((control) => active?.matches(control)) ?? '[data-open]';

  for (const column of columns) {
    const cards = board.cards.filter((c) => c.stage === column.dataset.column);
    find('[data-list]', column).replaceChildren(...cards.map(renderCard));
    find('[data-empty]', column).hidden = cards.length > 0;
    find(`[data-count="${column.dataset.column}"]`).textContent = String(cards.length);
  }
  for (const { id } of OUTCOMES) {
    find(`[data-outcome-count="${id}"]`).textContent = String(board.cards.filter((c) => c.outcome === id).length);
  }
  // without scrolling, so phones stay on the stage the card was moved from
  if (focusId) document.querySelector<HTMLElement>(`[data-card="${focusId}"] ${focusControl}`)?.focus({ preventScroll: true });
}

function askOutcome(): Promise<Outcome | null> {
  outcomeDialog.returnValue = '';
  outcomeDialog.showModal();
  return new Promise((resolve) => {
    outcomeDialog.addEventListener('close', () => resolve((outcomeDialog.returnValue || null) as Outcome | null), { once: true });
  });
}

async function moveCard(id: string, stage: Stage, beforeId?: string | null) {
  const card = board.cards.find((c) => c.id === id);
  if (!card) return;
  const input: CardInput = { stage, beforeId };
  if (stage === 'closed' && card.stage !== 'closed') {
    const outcome = await askOutcome();
    if (!outcome) return render(); // resets the "Move to" menu
    input.outcome = outcome;
  }
  errorBox.hidden = true;
  try {
    const preview = updateCard(board, id, input, new Date().toISOString());
    await save(() => sendJson('PATCH', `/api/cards/${id}`, input), preview);
    if (stage !== card.stage) showStatus(`Moved to ${label(STAGES, stage)}: ${card.name}`);
  } catch (error) {
    showToast(messageOf(error));
  }
}

/** One place up or down within the column. */
function shiftCard(id: string, step: -1 | 1) {
  const stage = board.cards.find((c) => c.id === id)?.stage;
  const column = board.cards.filter((c) => c.stage === stage);
  const index = column.findIndex((c) => c.id === id);
  if (!stage || !column[index + step]) return;
  void moveCard(id, stage, column[step < 0 ? index - 1 : index + 2]?.id ?? null);
}

const cardId = (target: EventTarget | null) => (target as Element | null)?.closest<HTMLElement>('[data-card]')?.dataset.card;

/* Dragging, with a mouse only. */
let dragging: string | null = null;

/** The first card whose middle is below the pointer: the dragged card goes before it. */
function cardBelow(column: HTMLElement, y: number): HTMLElement | undefined {
  return [...column.querySelectorAll<HTMLElement>('[data-card]')].find((card) => {
    const box = card.getBoundingClientRect();
    return card.dataset.card !== dragging && y < box.top + box.height / 2;
  });
}

function clearDropMarks() {
  for (const element of document.querySelectorAll('.drop-before, .drop-end')) element.classList.remove('drop-before', 'drop-end');
}

function endDrag() {
  dragging = null;
  clearDropMarks();
  document.querySelector('.dragging')?.classList.remove('dragging');
}

document.addEventListener('dragstart', (event) => {
  const id = cardId(event.target);
  if (!id || !event.dataTransfer) return;
  dragging = id;
  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setData('text/plain', id); // Firefox needs data to start a drag
  (event.target as Element).closest('[data-card]')?.classList.add('dragging');
});
document.addEventListener('dragend', endDrag);

for (const column of columns) {
  column.addEventListener('click', (event) => {
    const id = cardId(event.target);
    if (!id) return;
    const control = (event.target as Element).closest<HTMLElement>('button, label');
    if (control?.matches('[data-up]')) shiftCard(id, -1);
    else if (control?.matches('[data-down]')) shiftCard(id, 1);
    else if (!control || control.matches('[data-open]')) openJob(id); // anywhere else on the card

  });
  column.addEventListener('change', (event) => {
    const select = event.target as HTMLSelectElement;
    const id = cardId(select);
    if (id && select.matches('[data-move]')) void moveCard(id, select.value as Stage);
  });
  column.addEventListener('dragover', (event) => {
    if (!dragging) return;
    event.preventDefault();
    const next = cardBelow(column, event.clientY);
    clearDropMarks();
    if (next) next.classList.add('drop-before');
    else column.classList.add('drop-end');
  });
  column.addEventListener('drop', (event) => {
    if (!dragging) return;
    event.preventDefault();
    const id = dragging;
    const beforeId = cardBelow(column, event.clientY)?.dataset.card ?? null;
    endDrag();
    void moveCard(id, column.dataset.column as Stage, beforeId);
  });
}

find('[data-new]').addEventListener('click', () => openJob(null, visibleStage()));
onChange(render);
usesFinger.addEventListener('change', render);
render();
