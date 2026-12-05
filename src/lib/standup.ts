import type {
  LearningGoal,
  StandupKind,
  StandupScheduleEntry,
  StandupSettings,
  Task,
  TaskCommit,
  TimeEntry,
  ExternalLink,
} from './types';

export const DEFAULT_STANDUP_SETTINGS: StandupSettings = {
  morning: { enabled: true, time: '10:00', weekdays: [1, 2, 3, 4, 5, 6, 7], snooze_until: null },
  midday: { enabled: true, time: '14:00', weekdays: [1, 2, 3, 4, 5, 6, 7], snooze_until: null },
  evening: { enabled: true, time: '22:00', weekdays: [1, 2, 3, 4, 5, 6, 7], snooze_until: null },
};

export type StandupCommit = {
  hash?: string;
  message: string;
  author?: string;
  authorEmail?: string;
  timestamp?: string;
};

export function calculateLearningGoalProgress(goal: LearningGoal, tasks: readonly Task[]): number {
  if (goal.progress_mode !== 'auto') return goal.progress;
  const linked = tasks.filter((task) => task.learning_goal_id === goal.id);
  if (linked.length === 0) return goal.progress;
  return Math.round((linked.filter((task) => task.status === 'completed').length / linked.length) * 100);
}

export function calculateNextStandup(now: Date, settings: StandupSettings): Date | null {
  const entries: Array<[StandupKind, StandupScheduleEntry]> = [
    ['morning', settings.morning],
    ['midday', settings.midday],
    ['evening', settings.evening],
  ];
  let best: Date | null = null;
  for (let dayOffset = 0; dayOffset <= 8; dayOffset++) {
    const candidateDay = new Date(now);
    candidateDay.setHours(0, 0, 0, 0);
    candidateDay.setDate(candidateDay.getDate() + dayOffset);
    const weekday = candidateDay.getDay() === 0 ? 7 : candidateDay.getDay();
    for (const [, entry] of entries) {
      if (!entry.enabled || !entry.weekdays.includes(weekday)) continue;
      const [hour, minute] = entry.time.split(':').map(Number);
      if (!Number.isFinite(hour) || !Number.isFinite(minute)) continue;
      const candidate = new Date(candidateDay);
      candidate.setHours(hour, minute, 0, 0);
      if (candidate <= now) continue;
      if (entry.snooze_until && new Date(entry.snooze_until) > candidate) continue;
      if (!best || candidate < best) best = candidate;
    }
  }
  return best;
}

export function buildDeterministicStandupDraft(
  tasks: readonly Task[],
  goals: readonly LearningGoal[],
  commits: readonly StandupCommit[],
  authorEmail?: string,
  options: { taskCommits?: readonly TaskCommit[]; timeEntries?: readonly TimeEntry[]; externalLinks?: readonly ExternalLink[] } = {},
): string {
  const ownCommits = commits.filter((commit) => !authorEmail || !commit.authorEmail || commit.authorEmail === authorEmail);
  const done = tasks.filter((task) => task.status === 'completed');
  const planned = tasks.filter((task) => task.status === 'active' || task.status === 'in_review');
  const blockers = tasks.filter((task) => task.status === 'blocker' || task.priority === 'P0 Blocker' || task.priority === 'Critical');
  const activeGoals = goals.filter((goal) => goal.status === 'active');
  const commitCount = (task: Task) => (options.taskCommits ?? []).filter((link) => link.task_id === task.id).length;
  const timeMinutes = (task: Task) => Math.round((options.timeEntries ?? []).filter((entry) => entry.task_id === task.id).reduce((sum, entry) => sum + entry.duration_seconds, 0) / 60);
  const taskLine = (task: Task) => {
    const keys = (options.externalLinks ?? []).filter((link) => link.task_id === task.id).map((link) => link.external_key).join(', ');
    return `${task.id} — ${task.title} [${commitCount(task)} commit, ${timeMinutes(task)} min${keys ? `, ${keys}` : ''}]`;
  };
  const lines = (values: readonly string[], empty: string) => values.length ? values.map((value) => `- ${value}`).join('\n') : `- ${empty}`;
  return [
    '## Kunlik Standup qoralamasi',
    '',
    '**Kecha:**',
    lines(ownCommits.map((commit) => `${commit.message}${commit.hash ? ` (${commit.hash})` : ''}`), 'Sizning commitlaringiz topilmadi.'),
    '',
    '**Bugun:**',
    lines(planned.map(taskLine), 'Faol rejalashtirilgan task yo‘q.'),
    '',
    '**Bajarildi:**',
    lines(done.map(taskLine), 'Yakunlangan task yo‘q.'),
    '',
    '**To‘siqlar:**',
    lines(blockers.map(taskLine), 'Ochiq to‘siqlar yo‘q.'),
    '',
    '**Learning Goals:**',
    lines(activeGoals.map((goal) => `${goal.title} — ${calculateLearningGoalProgress(goal, tasks)}%`), 'Faol Learning Goal yo‘q.'),
  ].join('\n');
}
