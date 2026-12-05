import { describe, expect, it } from 'vitest';
import { buildDeterministicStandupDraft, calculateLearningGoalProgress, calculateNextStandup, DEFAULT_STANDUP_SETTINGS } from '../lib/standup';
import type { LearningGoal, Task } from '../lib/types';

const task = (id: string, status: Task['status'], goal?: string): Task => ({ id, workspace_id: 'ws', title: `Task ${id}`, status, priority: 'Normal', learning_goal_id: goal, git_branch: null, pr_url: null, ai_source: null, assignee_name: null, assignee_avatar: null, assignee_name2: null, assignee_avatar2: null, tags: [], created_at: '2026-01-01T00:00:00.000Z', updated_at: '2026-01-01T00:00:00.000Z' });
const goal = (mode: 'auto' | 'manual', progress = 42): LearningGoal => ({ id: 'goal-1', title: 'Backend', purpose: '', status: 'active', progress, progress_mode: mode, created_at: '2026-01-01T00:00:00.000Z', updated_at: '2026-01-01T00:00:00.000Z' });

describe('standup scheduling, drafts, and goal progress', () => {
  it('calculates auto progress for zero, complete, and mixed task sets', () => {
    expect(calculateLearningGoalProgress(goal('auto', 42), [])).toBe(42);
    expect(calculateLearningGoalProgress(goal('auto'), [task('1', 'completed', 'goal-1'), task('2', 'completed', 'goal-1')])).toBe(100);
    expect(calculateLearningGoalProgress(goal('auto'), [task('1', 'completed', 'goal-1'), task('2', 'active', 'goal-1')])).toBe(50);
    expect(calculateLearningGoalProgress(goal('manual', 42), [task('1', 'completed', 'goal-1')])).toBe(42);
  });

  it('calculates next enabled weekday and skips snoozed entries', () => {
    const now = new Date('2026-01-05T09:00:00');
    expect(calculateNextStandup(now, DEFAULT_STANDUP_SETTINGS)?.getHours()).toBe(10);
    const snoozed = { ...DEFAULT_STANDUP_SETTINGS, morning: { ...DEFAULT_STANDUP_SETTINGS.morning, snooze_until: '2026-01-05T11:00:00' } };
    expect(calculateNextStandup(now, snoozed)?.getHours()).toBe(14);
    const disabled = { ...DEFAULT_STANDUP_SETTINGS, morning: { ...DEFAULT_STANDUP_SETTINGS.morning, enabled: false }, midday: { ...DEFAULT_STANDUP_SETTINGS.midday, enabled: false }, evening: { ...DEFAULT_STANDUP_SETTINGS.evening, enabled: false } };
    expect(calculateNextStandup(now, disabled)).toBeNull();
  });

  it('builds deterministic draft and excludes other authors when email is known', () => {
    const draft = buildDeterministicStandupDraft(
      [task('done', 'completed'), task('planned', 'active'), task('blocked', 'blocker')],
      [goal('auto')],
      [{ message: 'own commit', authorEmail: 'me@example.com' }, { message: 'other commit', authorEmail: 'other@example.com' }],
      'me@example.com',
    );
    expect(draft).toContain('own commit');
    expect(draft).not.toContain('other commit');
    expect(draft).toContain('Kecha:');
    expect(draft).toContain('Bugun:');
    expect(draft).toContain('To‘siqlar:');
  });
});
