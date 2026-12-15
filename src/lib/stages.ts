export const STAGES = [
  { id: 'circular', label: 'Circular' },
  { id: 'applied', label: 'Applied' },
  { id: 'exam', label: 'Exam' },
  { id: 'viva', label: 'Viva' },
  { id: 'final', label: 'Final' },
  { id: 'closed', label: 'Closed' },
] as const;

export const OUTCOMES = [
  { id: 'selected', label: 'Selected' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'skipped', label: 'Skipped' },
] as const;

export type Stage = (typeof STAGES)[number]['id'];
export type Outcome = (typeof OUTCOMES)[number]['id'];
