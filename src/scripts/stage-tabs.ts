/** On phones the board shows one stage at a time: this keeps the stage bar and the visible stage in step. */
import { STAGES, type Stage } from '../lib/stages';
import { find } from './dom';

const phone = matchMedia('(max-width: 47.99rem)');
const nav = find('[data-stage-nav]');
const stages = find('[data-stages]');
const tabs = [...nav.querySelectorAll('a')];

const visibleIndex = () => Math.min(STAGES.length - 1, Math.round(stages.scrollLeft / stages.clientWidth));

/** The stage a new job should start in: the one on screen, or undefined when all are. */
export const visibleStage = (): Stage | undefined => (phone.matches ? STAGES[visibleIndex()]?.id : undefined);

function markCurrent() {
  const current = phone.matches ? visibleIndex() : -1;
  tabs.forEach((tab, i) => (i === current ? tab.setAttribute('aria-current', 'true') : tab.removeAttribute('aria-current')));
}

nav.addEventListener('click', (event) => {
  const index = tabs.findIndex((tab) => tab.contains(event.target as Node));
  if (!phone.matches || index < 0) return;
  event.preventDefault();
  stages.scrollTo({ left: index * stages.clientWidth });
  // after scrolling down a long stage, start the next one at its top
  const top = stages.getBoundingClientRect().top + scrollY - nav.offsetHeight;
  if (scrollY > top) scrollTo({ top });
});

stages.addEventListener('scroll', markCurrent, { passive: true });
phone.addEventListener('change', markCurrent);
markCurrent();
