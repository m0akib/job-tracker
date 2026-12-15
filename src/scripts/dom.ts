export function find<T extends HTMLElement = HTMLElement>(selector: string, root: ParentNode = document): T {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error(`Missing element: ${selector}`);
  return element;
}

export const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** For problems outside an open dialog. */
export function showToast(message: string) {
  find('[data-error-text]').textContent = message;
  find('[data-error]').hidden = false;
}

export function formatDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}
