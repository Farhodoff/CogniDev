import type { TimeEntry } from './types';

export function calculateDurationSeconds(startedAt: string, endedAt: string | null, now = new Date()): number {
  const start = new Date(startedAt).getTime();
  const end = endedAt ? new Date(endedAt).getTime() : now.getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 0;
  return Math.max(0, Math.round((end - start) / 1000));
}

export function totalTimeSeconds(entries: readonly TimeEntry[], taskId?: string): number {
  return entries
    .filter((entry) => taskId === undefined || entry.task_id === taskId)
    .reduce((total, entry) => total + (entry.ended_at ? entry.duration_seconds : calculateDurationSeconds(entry.started_at, null)), 0);
}

export function recoverOpenEntries(entries: readonly TimeEntry[], now = new Date()): TimeEntry[] {
  return entries.map((entry) => entry.ended_at ? entry : { ...entry, duration_seconds: calculateDurationSeconds(entry.started_at, null, now) });
}
