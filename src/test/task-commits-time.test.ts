import { describe, expect, it } from 'vitest';
import { extractTaskNumbers, findTasksForCommit } from '../lib/taskCommits';
import { calculateDurationSeconds, recoverOpenEntries, totalTimeSeconds } from '../lib/timeTracking';
import type { Task, TimeEntry } from '../lib/types';

const tasks = [
  { id: 'DEV-1', task_number: 1, title: 'One' },
  { id: 'DEV-12', task_number: 12, title: 'Twelve' },
] as Task[];

const entry = (id: string, task_id: string, start: string, end: string | null, seconds: number): TimeEntry => ({
  id, task_id, project_id: null, started_at: start, ended_at: end, duration_seconds: seconds, source: 'manual', note: '', created_at: start,
});

describe('task commit matching', () => {
  it('extracts explicit and branch task references without false positives', () => {
    expect(extractTaskNumbers('feat: update #12, refs #1')).toEqual([12, 1]);
    expect(extractTaskNumbers('closes #12')).toEqual([12]);
    expect(extractTaskNumbers('unrelated 123')).toEqual([]);
    expect(extractTaskNumbers('', 'feature/task-12')).toEqual([12]);
    expect(extractTaskNumbers('', '12-fix')).toEqual([12]);
  });
  it('matches only numbered tasks and ignores other authors upstream', () => {
    expect(findTasksForCommit('fixes #12', '', tasks).map((task) => task.id)).toEqual(['DEV-12']);
    expect(findTasksForCommit('fix: #99', '', tasks)).toEqual([]);
  });
});

describe('time tracking', () => {
  it('calculates duration, recovers open entries, and aggregates entries', () => {
    const start = '2026-01-01T10:00:00.000Z';
    const now = new Date('2026-01-01T10:25:00.000Z');
    expect(calculateDurationSeconds(start, '2026-01-01T10:20:00.000Z')).toBe(1200);
    const open = entry('open', 'DEV-1', start, null, 0);
    const recovered = recoverOpenEntries([open], now);
    expect(recovered[0].duration_seconds).toBe(1500);
    expect(totalTimeSeconds([entry('a', 'DEV-1', start, '2026-01-01T10:10:00.000Z', 600), entry('b', 'DEV-1', start, '2026-01-01T10:05:00.000Z', 300)])).toBe(900);
  });
});
