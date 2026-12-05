import type { Task, TaskCommit } from './types';
import type { GitCommitItem } from './git';

export function assignStableTaskNumbers(tasks: readonly Task[]): Task[] {
  const sorted = [...tasks].sort((a, b) => (a.created_at || '').localeCompare(b.created_at || '') || a.id.localeCompare(b.id));
  const byId = new Map(sorted.map((task, index) => [task.id, task.task_number ?? index + 1]));
  return tasks.map((task) => ({ ...task, task_number: byId.get(task.id) }));
}

export function extractTaskNumbers(message: string, branch = ''): number[] {
  const values = new Set<number>();
  for (const match of message.matchAll(/(?:#|\b(?:closes|close|fixes|fix|refs|ref)\s+#)(\d+)\b/gi)) values.add(Number(match[1]));
  for (const match of branch.matchAll(/(?:^|[-/])task[-_]?([0-9]+)\b|(?:^|[-/])([0-9]+)-/gi)) values.add(Number(match[1] || match[2]));
  return [...values].filter(Number.isFinite);
}

export function findTasksForCommit(message: string, branch: string, tasks: readonly Task[]): Task[] {
  const numbers = extractTaskNumbers(message, branch);
  return tasks.filter((task) => task.task_number != null && numbers.includes(task.task_number));
}

export function buildAutoTaskCommitLinks(
  commits: readonly GitCommitItem[],
  tasks: readonly Task[],
  repoPath: string,
  userEmail: string,
  branch = '',
): TaskCommit[] {
  const now = new Date().toISOString();
  return commits
    .filter((commit) => Boolean(userEmail) && commit.author_email === userEmail)
    .flatMap((commit) => findTasksForCommit(commit.message, branch, tasks).map((task) => ({
      id: `task-commit:${task.id}:${commit.hash}`,
      task_id: task.id,
      repo_path: repoPath,
      commit_hash: commit.hash,
      message: commit.message,
      author_email: commit.author_email || userEmail,
      committed_at: new Date().toISOString(),
      link_source: 'auto' as const,
      created_at: now,
    })));
}

export function shouldOfferClose(message: string): boolean {
  return /\b(?:closes|close|fixes|fix)\s+#\d+\b/i.test(message);
}
