import { describe, expect, it } from 'vitest';
import legacyBackup from './fixtures/v0.2.14-backup.json';
import migration1 from '../../src-tauri/src/migrations.sql?raw';
import migration2 from '../../src-tauri/src/migrations2.sql?raw';
import migration3 from '../../src-tauri/src/migrations3.sql?raw';
import migration4 from '../../src-tauri/src/migrations4.sql?raw';
import migration5 from '../../src-tauri/src/migrations5.sql?raw';
import migration6 from '../../src-tauri/src/migrations6.sql?raw';
import migration7 from '../../src-tauri/src/migrations7.sql?raw';
import migration8 from '../../src-tauri/src/migrations8.sql?raw';
import migration9 from '../../src-tauri/src/migrations9.sql?raw';
import migration10 from '../../src-tauri/src/migrations10.sql?raw';
import migration11 from '../../src-tauri/src/migrations11.sql?raw';
import { parseVault } from '../lib/vault';
import { render } from '@testing-library/react';
import { filterNoteDocs, renderNoteLine } from '../components/NotionNotesWorkspace';
import {
  migrateDevLinksToNotes,
  migrateProjectIdeasToTasks,
  normalizeLegacyVaultDump,
} from '../lib/simplificationMigrations';
import type { DevLinkItem, ProjectIdea } from '../lib/types';

const idea: ProjectIdea = {
  id: 'idea-1',
  workspace_id: 'ws-1',
  title: 'Ship the migration',
  stack: 'React + TypeScript',
  status: 'in_progress',
  description: 'Move the old project records safely.',
  tasks: [{ id: 'idea-task-1', title: 'Review data', priority: 'High Priority', done: false }],
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-02T00:00:00.000Z',
};

const link: DevLinkItem = {
  id: 'link-1',
  title: 'TypeScript handbook',
  url: 'https://www.typescriptlang.org/docs/',
  category: 'learning',
  tags: ['typescript', 'reference'],
  description: 'The language reference.',
  created_at: '2026-01-03T00:00:00.000Z',
};

describe('simplification migrations', () => {
  it('round-trips standup sessions and settings in the backup allowlist', () => {
    const parsed = parseVault(JSON.stringify({
      version: 2,
      workspaces: [{ id: 'ws', name: 'Workspace', type: 'personal', created_at: '2026-01-01' }],
      tasks: [{ id: 'task', workspace_id: 'ws', title: 'Task', status: 'active', priority: 'Normal', tags: [] }],
      standupSessions: [{ id: 'session-1', kind: 'morning', date: '2026-01-01', status: 'saved', tasks_done: [], tasks_planned: ['task'], blockers: [], notes: 'draft', source: 'text', created_at: '2026-01-01' }],
      standupSettings: { morning: { enabled: true, time: '10:00', weekdays: [1] }, midday: { enabled: false, time: '14:00', weekdays: [] }, evening: { enabled: true, time: '22:00', weekdays: [1] } },
      taskCommits: [{ id: 'link-1', task_id: 'task', repo_path: '/repo', commit_hash: 'abc', message: 'fix #1', author_email: 'dev@example.com', committed_at: '2026-01-01', link_source: 'auto', created_at: '2026-01-01' }],
      timeEntries: [{ id: 'time-1', task_id: 'task', project_id: null, started_at: '2026-01-01T10:00:00Z', ended_at: '2026-01-01T10:25:00Z', duration_seconds: 1500, source: 'manual', note: 'test', created_at: '2026-01-01' }],
      externalLinks: [{ id: 'ext-1', task_id: 'task', provider: 'github', external_id: '99', external_key: '#99', url: 'https://github.com/o/r/issues/99', title_snapshot: 'Issue', status_snapshot: 'open', direction: 'pull', conflict_state: 'none', created_at: '2026-01-01' }],
      externalAccounts: [{ provider: 'github', base_url: '', display_name: 'GitHub', enabled: true }],
    }));
    expect(parsed.standupSessions).toHaveLength(1);
    expect(parsed.standupSettings?.morning.time).toBe('10:00');
    expect(parsed.taskCommits).toHaveLength(1);
    expect(parsed.timeEntries?.[0].duration_seconds).toBe(1500);
    expect(parsed.externalLinks).toHaveLength(1);
    expect(parsed.externalAccounts?.[0].provider).toBe('github');
  });

  it('imports a v0.2.14-style backup aliases without secrets', () => {
    const parsed = parseVault(JSON.stringify(legacyBackup));
    expect(parsed.tasks).toHaveLength(1);
    expect(parsed.projectIdeas).toHaveLength(1);
    expect(parsed.notesDocs).toEqual([{ id: 'note-old', title: 'Old note' }]);
    expect(parsed.habits?.[0]).toMatchObject({ streak: 4, best_streak: 9, history: { '2025-12-31': true } });
    expect(JSON.stringify(parsed)).not.toContain('must-not-copy');
  });

  // This is only a static safety net; the Rust test below executes migrations against a real SQLite fixture.
  it('keeps legacy migration SQL additive and free of DROP or destructive DELETE statements', () => {
    const migrations = [migration1, migration2, migration3, migration4, migration5, migration6, migration7, migration8, migration9, migration10, migration11].join('\\n');
    expect(migrations).not.toMatch(/\\bDROP\\s+TABLE\\b/i);
    expect(migrations).not.toMatch(/\\bDELETE\\s+FROM\\s+(?!global_search)\\w+/i);
    expect(migrations).toMatch(/CREATE TABLE IF NOT EXISTS learning_goals/i);
    expect(migrations).toMatch(/ALTER TABLE tasks ADD COLUMN learning_goal_id/i);
        expect(migrations).toMatch(/CREATE TABLE IF NOT EXISTS standup_sessions/i);
        expect(migrations).toMatch(/CREATE TABLE IF NOT EXISTS standup_settings/i);
        expect(migrations).toMatch(/CREATE TABLE IF NOT EXISTS task_commits/i);
        expect(migrations).toMatch(/CREATE TABLE IF NOT EXISTS time_entries/i);
                expect(migrations).toMatch(/CREATE UNIQUE INDEX IF NOT EXISTS idx_tasks_task_number/i);
                        expect(migrations).toMatch(/CREATE TABLE IF NOT EXISTS external_links/i);
                        expect(migrations).toMatch(/CREATE TABLE IF NOT EXISTS external_accounts/i);
  });

  it('filters Notes by the #link tag', () => {
    const notes = migrateDevLinksToNotes([link]);
    expect(filterNoteDocs(notes, '#link')).toHaveLength(1);
    expect(filterNoteDocs(notes, 'unrelated')).toHaveLength(0);
  });

  it('renders migrated note URLs as clickable external links', () => {
    const { getByRole } = render(<p>{renderNoteLine('URL: https://www.rust-lang.org/learn')}</p>);
    const link = getByRole('link', { name: 'https://www.rust-lang.org/learn' });
    expect(link.getAttribute('href')).toBe('https://www.rust-lang.org/learn');
    expect(link.getAttribute('target')).toBe('_blank');
  });
  it('migrates project ideas and links into tagged records', () => {
    const tasks = migrateProjectIdeasToTasks([idea]);
    const notes = migrateDevLinksToNotes([link]);

    expect(tasks).toHaveLength(1);
    expect(tasks[0].tags).toContain('#idea');
    expect(tasks[0].status).toBe('active');
    expect(notes).toHaveLength(1);
    expect(notes[0].tags).toEqual(['#link', 'typescript', 'reference']);
    expect(notes[0].content).toContain(link.url);
    expect(notes[0].content).toContain(link.category);
  });

  it('returns empty arrays for empty input', () => {
    expect(migrateProjectIdeasToTasks()).toEqual([]);
    expect(migrateDevLinksToNotes()).toEqual([]);
  });

  it('is idempotent when generated records are supplied again', () => {
    const firstTasks = migrateProjectIdeasToTasks([idea]);
    const firstNotes = migrateDevLinksToNotes([link]);

    expect(migrateProjectIdeasToTasks([idea], firstTasks)).toEqual(firstTasks);
    expect(migrateDevLinksToNotes([link], firstNotes)).toEqual(firstNotes);
  });

  it('preserves idea metadata, stack, status, description, and tasks_json', () => {
    const task = migrateProjectIdeasToTasks([idea])[0];

    expect(task.description).toContain(idea.description);
    expect(task.description).toContain(`stack: ${idea.stack}`);
    expect(task.description).toContain(`status: ${idea.status}`);
    expect(task.description).toContain(`tasks_json: ${JSON.stringify(idea.tasks)}`);
    expect(task.description).toContain(`source_id=${idea.id}`);
  });

  it('normalizes legacy backup aliases into sanitized arrays', () => {
    const normalized = normalizeLegacyVaultDump({
      version: 1,
      ideas: [idea],
      notes: [{ id: 'note-1', title: 'Legacy note', secret: 'do-not-copy' }],
      links: [link],
      tasks: [{ id: 'task-1', title: 'Keep this', metadata: { owner: 'dev' } }],
      bot_token: 'do-not-copy',
    });

    expect(normalized.projectIdeas).toEqual([idea]);
    expect(normalized.devLinks).toEqual([link]);
    expect(normalized.notesDocs).toEqual([{ id: 'note-1', title: 'Legacy note' }]);
    expect(normalized.tasks).toEqual([{ id: 'task-1', title: 'Keep this', metadata: { owner: 'dev' } }]);
    expect(JSON.stringify(normalized)).not.toContain('do-not-copy');
  });
});
