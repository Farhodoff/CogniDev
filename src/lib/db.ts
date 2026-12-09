import Database from '@tauri-apps/plugin-sql';
import type {
  PromptEntry,
  Retrospective,
  Task,
  TaskResolution,
  Workspace,
  TeamGroup,
  UserProfile,
  NoteDoc,
  RoadmapItem,
  LearningLog,
  LearningGoal,
  StandupSession,
  StandupSettings,
  TaskCommit,
  TimeEntry,
  ExternalLink,
  ExternalAccount,
  ProjectIdea,
  ScheduledReminder,
  MeetingItem,
  ScheduleBlock,
  GoalItem,
  HabitItem,
  AiMemoryItem,
  AiDrawerMessage,
  TelegramBotConfig,
} from './types';
import { isTauri } from './vault';
import {
  DEFAULT_PERSONAL_WORKSPACE,
} from './seed';

const DB_URL = 'sqlite:synapse.db';

export const DEFAULT_USER_PROFILE: UserProfile = {
  id: 'current',
  full_name: 'Dasturchi',
  username: 'developer',
  title: 'Software Engineer',
  email: 'developer@cognidev.local',
  github: '',
  avatar_color: '#0284c7',
  avatar_initials: 'D',
  bio: 'Building local-first engineering command center and AI workflows.',
  role: 'Muhandis (Admin)',
  updated_at: new Date().toISOString(),
};

let dbPromise: Promise<Database> | null = null;

/** Lazily open (or reuse) the SQLite connection with timeout guard. */
export async function getDb(): Promise<Database> {
  if (!isTauri) {
    throw new Error('Not running in Tauri desktop environment');
  }
  if (!dbPromise) {
    dbPromise = Promise.race([
      Database.load(DB_URL),
      new Promise<Database>((_, reject) =>
        setTimeout(() => reject(new Error('SQLite Database.load timed out')), 4000),
      ),
    ]).catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS workspaces (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    type TEXT CHECK(type IN ('personal', 'team')) DEFAULT 'personal',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS team_groups (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL,
    name TEXT NOT NULL,
    color TEXT DEFAULT '#38bdf8',
    icon TEXT DEFAULT 'folder',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS user_profile (
    id TEXT PRIMARY KEY DEFAULT 'current',
    full_name TEXT NOT NULL DEFAULT 'Dasturchi',
    username TEXT NOT NULL DEFAULT 'developer',
    title TEXT NOT NULL DEFAULT 'Software Engineer',
    email TEXT DEFAULT 'developer@cognidev.local',
    github TEXT DEFAULT '',
    avatar_color TEXT DEFAULT '#0284c7',
    avatar_initials TEXT DEFAULT 'D',
    bio TEXT DEFAULT 'Building local-first engineering command center and AI workflows.',
    role TEXT DEFAULT 'Muhandis (Admin)',
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL,
    group_id TEXT,
    title TEXT NOT NULL,
    status TEXT CHECK(status IN ('backlog', 'active', 'in_review', 'completed', 'blocker')) DEFAULT 'active',
    priority TEXT CHECK(priority IN ('P0 Blocker', 'Critical', 'High Priority', 'Normal')) DEFAULT 'Normal',
    git_branch TEXT,
    pr_url TEXT,
    ai_source TEXT,
    assignee_name TEXT,
    assignee_avatar TEXT,
    assignee_name2 TEXT,
    assignee_avatar2 TEXT,
    tags TEXT DEFAULT '[]',
    learning_goal_id TEXT,
    task_number INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS task_resolutions (
    task_id TEXT PRIMARY KEY,
    markdown_note TEXT,
    checklist_json TEXT,
    FOREIGN KEY(task_id) REFERENCES tasks(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS prompt_vault (
    id TEXT PRIMARY KEY,
    task_id TEXT NOT NULL,
    prompt_hash TEXT,
    raw_prompt TEXT NOT NULL,
    ai_response TEXT,
    model_name TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(task_id) REFERENCES tasks(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS retrospectives (
    id TEXT PRIMARY KEY,
    date TEXT NOT NULL,
    type TEXT CHECK(type IN ('standup', 'weekly_retro')),
    content TEXT NOT NULL,
    blockers_summary TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS notes (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL DEFAULT 'ws-personal',
    title TEXT NOT NULL,
    content TEXT NOT NULL DEFAULT '',
    icon TEXT DEFAULT '📝',
    tags TEXT DEFAULT '[]',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS roadmaps (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    stack TEXT NOT NULL,
    description TEXT DEFAULT '',
    stages_json TEXT NOT NULL DEFAULT '[]',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS learning_logs (
    id TEXT PRIMARY KEY,
    roadmap_id TEXT NOT NULL,
    date TEXT NOT NULL,
    learned TEXT NOT NULL,
    solved_problem TEXT DEFAULT '',
    next_goal TEXT DEFAULT '',
    ai_feedback TEXT DEFAULT '',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(roadmap_id) REFERENCES roadmaps(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS learning_goals (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    purpose TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'active',
    progress INTEGER NOT NULL DEFAULT 0,
    progress_mode TEXT NOT NULL DEFAULT 'manual',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS standup_sessions (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL,
    date TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'saved',
    tasks_done TEXT NOT NULL DEFAULT '[]',
    tasks_planned TEXT NOT NULL DEFAULT '[]',
    blockers TEXT NOT NULL DEFAULT '[]',
    notes TEXT NOT NULL DEFAULT '',
    transcript TEXT,
    source TEXT NOT NULL DEFAULT 'auto',
    checklist_done INTEGER,
    checklist_total INTEGER,
    checklist_streak INTEGER,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS task_commits (
    id TEXT PRIMARY KEY,
    task_id TEXT NOT NULL,
    repo_path TEXT NOT NULL,
    commit_hash TEXT NOT NULL,
    message TEXT NOT NULL,
    author_email TEXT NOT NULL,
    committed_at TEXT NOT NULL,
    link_source TEXT NOT NULL DEFAULT 'auto',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(task_id, commit_hash)
);
CREATE TABLE IF NOT EXISTS external_links (
    id TEXT PRIMARY KEY,
    task_id TEXT NOT NULL,
    provider TEXT NOT NULL,
    external_id TEXT NOT NULL,
    external_key TEXT NOT NULL,
    url TEXT NOT NULL,
    title_snapshot TEXT NOT NULL,
    status_snapshot TEXT NOT NULL,
    direction TEXT NOT NULL DEFAULT 'pull',
    last_synced_at TEXT,
    remote_updated_at TEXT,
    conflict_state TEXT NOT NULL DEFAULT 'none',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(provider, external_id)
);
CREATE TABLE IF NOT EXISTS external_accounts (
    provider TEXT PRIMARY KEY,
    base_url TEXT NOT NULL,
    display_name TEXT NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS time_entries (
    id TEXT PRIMARY KEY,
    task_id TEXT,
    project_id TEXT,
    started_at TEXT NOT NULL,
    ended_at TEXT,
    duration_seconds INTEGER NOT NULL DEFAULT 0,
    source TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS standup_settings (
    id INTEGER PRIMARY KEY CHECK(id = 1),
    morning_enabled INTEGER NOT NULL DEFAULT 1,
    morning_time TEXT NOT NULL DEFAULT '10:00',
    morning_weekdays TEXT NOT NULL DEFAULT '[1,2,3,4,5,6,7]',
    morning_snooze_until TEXT,
    midday_enabled INTEGER NOT NULL DEFAULT 1,
    midday_time TEXT NOT NULL DEFAULT '14:00',
    midday_weekdays TEXT NOT NULL DEFAULT '[1,2,3,4,5,6,7]',
    midday_snooze_until TEXT,
    evening_enabled INTEGER NOT NULL DEFAULT 1,
    evening_time TEXT NOT NULL DEFAULT '22:00',
    evening_weekdays TEXT NOT NULL DEFAULT '[1,2,3,4,5,6,7]',
    evening_snooze_until TEXT,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS project_ideas (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL DEFAULT 'ws-personal',
    title TEXT NOT NULL,
    stack TEXT NOT NULL,
    status TEXT CHECK(status IN ('idea', 'planning', 'in_progress', 'completed')) DEFAULT 'idea',
    description TEXT DEFAULT '',
    tasks_json TEXT DEFAULT '[]',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS scheduled_reminders (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT DEFAULT '',
    source_type TEXT DEFAULT 'voice',
    source_id TEXT,
    target_time TEXT NOT NULL,
    time_string TEXT NOT NULL,
    cron_expression TEXT,
    status TEXT DEFAULT 'pending',
    sound_enabled INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    triggered_at DATETIME
);
CREATE TABLE IF NOT EXISTS meetings (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    date TEXT NOT NULL,
    duration INTEGER NOT NULL DEFAULT 0,
    audio_url TEXT,
    audio_path TEXT,
    transcript TEXT NOT NULL DEFAULT '',
    language TEXT DEFAULT 'uz',
    mode TEXT DEFAULT 'audio_only',
    summary TEXT,
    decisions_json TEXT DEFAULT '[]',
    action_items_json TEXT DEFAULT '[]',
    key_takeaways_json TEXT DEFAULT '[]',
    tags TEXT DEFAULT '[]',
    space_id TEXT,
    project_id TEXT,
    note_id TEXT,
    calendar_block_id TEXT,
    ai_provider TEXT,
    ai_model TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS schedule_blocks (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    time_range TEXT NOT NULL,
    category TEXT DEFAULT 'work',
    tag TEXT DEFAULT '#Focus',
    color TEXT DEFAULT '#3b82f6',
    done INTEGER DEFAULT 0,
    meeting_id TEXT,
    date TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS ai_memories (
    id TEXT PRIMARY KEY,
    category TEXT DEFAULT 'general',
    content TEXT NOT NULL,
    source TEXT DEFAULT 'hermes_import',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS ai_chat_messages (
    id TEXT PRIMARY KEY,
    session_id TEXT DEFAULT 'default',
    role TEXT CHECK(role IN ('user', 'assistant', 'system')) NOT NULL,
    content TEXT NOT NULL,
    source TEXT DEFAULT 'ui',
    timestamp TEXT NOT NULL,
    model TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS telegram_settings (
    id TEXT PRIMARY KEY DEFAULT 'current',
    bot_token TEXT DEFAULT '',
    allowed_user_ids TEXT DEFAULT '',
    is_active INTEGER DEFAULT 0,
    last_update_id INTEGER DEFAULT 0,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
`;

/** Mirrors the Rust-side migrations:
 *  creates schema and ensures v2, v3 and v4 columns exist. */
export async function migrate(): Promise<void> {
  const db = await getDb();
  for (const stmt of SCHEMA.split(';').map((s) => s.trim()).filter(Boolean)) {
    await db.execute(stmt);
  }
  for (const col of [
    'assignee_name2 TEXT',
    'assignee_avatar2 TEXT',
    'group_id TEXT',
    "tags TEXT DEFAULT '[]'",
    'due_time TEXT',
    'reminder_enabled INTEGER DEFAULT 0',
    'learning_goal_id TEXT',
  ]) {
    try {
      await db.execute(`ALTER TABLE tasks ADD COLUMN ${col}`);
    } catch {
      /* column already exists on upgraded DBs */
    }
  }
}

/** Parse the tags JSON column; tolerant to missing/legacy values. */
export function parseTagJson(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.filter((t): t is string => typeof t === 'string');
  if (typeof raw !== 'string' || !raw.trim()) return [];
  try {
    const v: unknown = JSON.parse(raw);
    if (Array.isArray(v)) return v.filter((t): t is string => typeof t === 'string');
  } catch {
    /* fall through */
  }
  return [];
}

export function uid(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36)}`;
}

/** Ensure the personal workspace row exists. No demo/mock data is ever seeded —
 *  from here on only the user's own saved data is shown. */
export async function ensureDefaultWorkspace(): Promise<void> {
  const db = await getDb();
  await db.execute(
    'INSERT OR IGNORE INTO workspaces (id, name, type) VALUES ($1,$2,$3)',
    [DEFAULT_PERSONAL_WORKSPACE.id, DEFAULT_PERSONAL_WORKSPACE.name, DEFAULT_PERSONAL_WORKSPACE.type],
  ).catch(() => {});
  // Also register 'default' to ensure legacy or external tool references never fail foreign keys
  await db.execute(
    'INSERT OR IGNORE INTO workspaces (id, name, type) VALUES ($1,$2,$3)',
    ['default', 'Personal Dev Hub', 'personal'],
  ).catch(() => {});
}

/** One-time cleanup of legacy mock/seed records from previous dev runs.
 *  Only touches known seed IDs — user-created tasks are never affected. */
export async function purgeMockDataIfPresent(): Promise<void> {
  try {
    if (typeof localStorage !== 'undefined' && localStorage.getItem('cognidev_mock_purged_v2')) {
      return;
    }
  } catch {}
  const db = await getDb();
  const legacyTasks = [
    'DEV-104', 'DEV-108', 'DEV-112', 'DEV-99', 'DEV-121', 'DEV-117', 'DEV-122', 'DEV-115',
    'TSK-101', 'TSK-102', 'TSK-103', 'task-1', 'task-2', 'task-3', 'task-4', 'task-5', 'task-6',
  ];
  const legacyNotes = ['n-1', 'n-2', 'n-3', 'n-4', 'n-5'];
  const legacyPrompts = ['pv-101', 'pv-102', 'pv-103'];
  const inList = (ids: string[]) => ids.map((id) => `'${id}'`).join(',');

  await db.execute(`DELETE FROM tasks WHERE id IN (${inList(legacyTasks)})`).catch(() => {});
  await db.execute(`DELETE FROM prompt_vault WHERE id IN (${inList(legacyPrompts)}) OR task_id IN (${inList(legacyTasks)})`).catch(() => {});
  await db.execute(`DELETE FROM task_resolutions WHERE task_id IN (${inList(legacyTasks)})`).catch(() => {});
  await db.execute(`DELETE FROM notion_notes WHERE id IN (${inList(legacyNotes)})`).catch(() => {});
  await db.execute("DELETE FROM workspaces WHERE id = 'ws-team'").catch(() => {});
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('cognidev_mock_purged_v2', 'true');
    }
  } catch {}
}

/** Complete reset to pristine state. */
export async function resetDatabase(): Promise<void> {
  const db = await getDb();
  await db.execute('DELETE FROM prompt_vault');
  await db.execute('DELETE FROM task_resolutions');
  await db.execute('DELETE FROM retrospectives');
  await db.execute('DELETE FROM tasks');
  await db.execute('DELETE FROM workspaces');
  await ensureDefaultWorkspace();
}

// ── Queries ──────────────────────────────────────────────

export async function fetchWorkspaces(): Promise<Workspace[]> {
  const db = await getDb();
  return db.select<Workspace[]>('SELECT * FROM workspaces ORDER BY created_at ASC');
}

export async function insertWorkspace(w: Workspace): Promise<void> {
  const db = await getDb();
  await db.execute('INSERT INTO workspaces (id, name, type, created_at) VALUES ($1,$2,$3,$4)', [w.id, w.name, w.type, w.created_at]);
}

export async function deleteWorkspaceFromDb(id: string): Promise<void> {
  const db = await getDb();
  await db.execute('DELETE FROM tasks WHERE workspace_id = $1', [id]);
  await db.execute('DELETE FROM workspaces WHERE id = $1', [id]);
}

export async function fetchTasks(workspaceId?: string): Promise<Task[]> {
  const db = await getDb();
  type Row = Omit<Task, 'tags'> & { tags: unknown };
  const rows = workspaceId
    ? await db.select<Row[]>('SELECT * FROM tasks WHERE workspace_id = $1 ORDER BY updated_at DESC', [workspaceId])
    : await db.select<Row[]>('SELECT * FROM tasks ORDER BY updated_at DESC');
  return rows.map((r) => ({ ...r, tags: parseTagJson(r.tags) }));
}

export async function fetchResolution(taskId: string): Promise<TaskResolution | null> {
  const db = await getDb();
  const rows = await db.select<TaskResolution[]>('SELECT * FROM task_resolutions WHERE task_id = $1', [taskId]);
  return rows[0] ?? null;
}

export async function fetchPrompts(taskId: string): Promise<PromptEntry[]> {
  const db = await getDb();
  return db.select<PromptEntry[]>('SELECT * FROM prompt_vault WHERE task_id = $1 ORDER BY created_at ASC', [taskId]);
}

export async function insertTask(t: Omit<Task, 'created_at' | 'updated_at'>): Promise<void> {
  const db = await getDb();
  await db.execute('BEGIN IMMEDIATE');
  try {
    await db.execute(
      `INSERT INTO tasks (id, workspace_id, group_id, learning_goal_id, title, status, priority, git_branch, pr_url, ai_source, assignee_name, assignee_avatar, assignee_name2, assignee_avatar2, tags, task_number)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,COALESCE($16,(SELECT COALESCE(MAX(task_number),0)+1 FROM tasks)))
       ON CONFLICT(id) DO UPDATE SET title=excluded.title, status=excluded.status, priority=excluded.priority, tags=excluded.tags, task_number=COALESCE(tasks.task_number, excluded.task_number), updated_at=CURRENT_TIMESTAMP`,
      [t.id, t.workspace_id, t.group_id ?? null, t.learning_goal_id ?? null, t.title, t.status, t.priority, t.git_branch, t.pr_url, t.ai_source, t.assignee_name, t.assignee_avatar, t.assignee_name2 ?? null, t.assignee_avatar2 ?? null, JSON.stringify(t.tags ?? []), t.task_number ?? null],
    );
    await db.execute('COMMIT');
  } catch (error) {
    await db.execute('ROLLBACK').catch(() => {});
    throw error;
  }
}

export async function updateTaskTags(id: string, tags: string[]): Promise<void> {
  const db = await getDb();
  await db.execute('UPDATE tasks SET tags = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2', [JSON.stringify(tags), id]);
}

export async function updateTaskMeta(id: string, status: Task['status'], priority: Task['priority']): Promise<void> {
  const db = await getDb();
  await db.execute('UPDATE tasks SET status = $1, priority = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $3', [status, priority, id]);
}

export async function updateTaskLearningGoal(id: string, goalId: string | null): Promise<void> {
  const db = await getDb();
  await db.execute('UPDATE tasks SET learning_goal_id = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2', [goalId, id]);
}

export async function updateTaskGroup(id: string, groupId: string | null): Promise<void> {
  const db = await getDb();
  await db.execute('UPDATE tasks SET group_id = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2', [groupId, id]);
}

export async function fetchGroups(workspaceId?: string): Promise<TeamGroup[]> {
  const db = await getDb();
  if (workspaceId) {
    return db.select<TeamGroup[]>('SELECT * FROM team_groups WHERE workspace_id = $1 ORDER BY created_at ASC', [workspaceId]);
  }
  return db.select<TeamGroup[]>('SELECT * FROM team_groups ORDER BY created_at ASC');
}

export async function insertGroup(g: TeamGroup): Promise<void> {
  const db = await getDb();
  await db.execute('INSERT INTO team_groups (id, workspace_id, name, color, icon, created_at) VALUES ($1,$2,$3,$4,$5,$6)', [
    g.id,
    g.workspace_id,
    g.name,
    g.color,
    g.icon ?? 'folder',
    g.created_at,
  ]);
}

export async function deleteGroupFromDb(id: string): Promise<void> {
  const db = await getDb();
  await db.execute('UPDATE tasks SET group_id = NULL WHERE group_id = $1', [id]);
  await db.execute('DELETE FROM team_groups WHERE id = $1', [id]);
}

export async function deleteTaskFromDb(id: string): Promise<void> {
  const db = await getDb();
  await db.execute('DELETE FROM prompt_vault WHERE task_id = $1', [id]);
  await db.execute('DELETE FROM task_resolutions WHERE task_id = $1', [id]);
  await db.execute('DELETE FROM tasks WHERE id = $1', [id]);
}

export async function fetchAllPrompts(): Promise<PromptEntry[]> {
  const db = await getDb();
  return db.select<PromptEntry[]>('SELECT * FROM prompt_vault ORDER BY created_at ASC');
}

export interface TagCounts {
  promptLibrary: number;
  bugFix: number;
  blocker: number;
  architecture: number;
}

export async function fetchTagCounts(): Promise<TagCounts> {
  const db = await getDb();
  const [promptsRes, bugRes, blockerRes, archRes] = await Promise.all([
    db.select<{ c: number }[]>('SELECT COUNT(*) as c FROM prompt_vault'),
    db.select<{ c: number }[]>(
      "SELECT COUNT(*) as c FROM tasks WHERE LOWER(title) LIKE '%bug%' OR LOWER(title) LIKE '%fix%'",
    ),
    db.select<{ c: number }[]>(
      "SELECT COUNT(*) as c FROM tasks WHERE status = 'blocker' OR priority IN ('P0 Blocker', 'Critical')",
    ),
    db.select<{ c: number }[]>(
      "SELECT COUNT(*) as c FROM tasks WHERE LOWER(title) LIKE '%arch%' OR LOWER(title) LIKE '%refactor%' OR LOWER(title) LIKE '%design%'",
    ),
  ]);
  return {
    promptLibrary: promptsRes[0]?.c ?? 0,
    bugFix: bugRes[0]?.c ?? 0,
    blocker: blockerRes[0]?.c ?? 0,
    architecture: archRes[0]?.c ?? 0,
  };
}

// ── Vault export / import ────────────────────────────────

export interface VaultDump {
  version: 1 | 2;
  exportedAt: string;
  appName?: string;
  workspaces: Workspace[];
  tasks: Task[];
  resolutions: TaskResolution[];
  prompts: PromptEntry[];
  retrospectives: Retrospective[];
  meetings?: MeetingItem[];
  notesDocs?: NoteDoc[];
  scheduleBlocks?: ScheduleBlock[];
  goals?: GoalItem[];
  habits?: HabitItem[];
  roadmaps?: RoadmapItem[];
  learningLogs?: LearningLog[];
  projectIdeas?: ProjectIdea[];
  scheduledReminders?: ScheduledReminder[];
  standupSessions?: StandupSession[];
  standupSettings?: StandupSettings;
  learningGoals?: LearningGoal[];
  taskCommits?: TaskCommit[];
  timeEntries?: TimeEntry[];
  externalLinks?: ExternalLink[];
  externalAccounts?: ExternalAccount[];
  teamGroups?: TeamGroup[];
  userProfile?: UserProfile;
}

export async function dumpDatabase(): Promise<VaultDump> {
  const db = await getDb();
  const [
    workspaces,
    tasks,
    resolutions,
    prompts,
    retrospectives,
    notesDocs,
    roadmaps,
    learningLogs,
    projectIdeas,
    scheduledReminders,
    meetings,
    scheduleBlocks,
    standupSessions,
    learningGoals,
    taskCommits,
    timeEntries,
    externalLinks,
    externalAccounts,
  ] = await Promise.all([
    db.select<Workspace[]>('SELECT * FROM workspaces').catch(() => []),
    db.select<Task[]>('SELECT * FROM tasks').catch(() => []),
    db.select<TaskResolution[]>('SELECT * FROM task_resolutions').catch(() => []),
    db.select<PromptEntry[]>('SELECT * FROM prompt_vault').catch(() => []),
    db.select<Retrospective[]>('SELECT * FROM retrospectives').catch(() => []),
    fetchNotes().catch(() => []),
    fetchRoadmaps().catch(() => []),
    db.select<LearningLog[]>('SELECT * FROM learning_logs').catch(() => []),
    fetchProjectIdeas().catch(() => []),
    fetchReminders().catch(() => []),
    fetchMeetings().catch(() => []),
    fetchScheduleBlocks().catch(() => []),
    fetchStandupSessions().catch(() => []),
    fetchLearningGoals().catch(() => []),
    fetchTaskCommits().catch(() => []),
    fetchTimeEntries().catch(() => []),
    fetchExternalLinks().catch(() => []),
    fetchExternalAccounts().catch(() => []),
  ]);

  return {
    version: 2,
    appName: 'CogniDev',
    exportedAt: new Date().toISOString(),
    workspaces,
    tasks,
    resolutions,
    prompts,
    retrospectives,
    meetings,
    notesDocs,
    scheduleBlocks,
    roadmaps,
    learningLogs,
    projectIdeas,
    scheduledReminders,
    standupSessions,
    learningGoals,
    taskCommits,
    timeEntries,
    externalLinks,
    externalAccounts,
  };
}

export async function restoreDatabase(d: VaultDump): Promise<void> {
  const db = await getDb();
  await db.execute('DELETE FROM prompt_vault');
  await db.execute('DELETE FROM task_resolutions');
  await db.execute('DELETE FROM retrospectives');
  await db.execute('DELETE FROM tasks');
  await db.execute('DELETE FROM workspaces');
  for (const w of d.workspaces || []) {
    await db.execute('INSERT INTO workspaces (id, name, type, created_at) VALUES ($1,$2,$3,$4)', [w.id, w.name, w.type, w.created_at]);
  }
  for (const t of d.tasks || []) {
    await insertTask(t);
  }
  for (const r of d.resolutions || []) {
    await db.execute('INSERT INTO task_resolutions (task_id, markdown_note, checklist_json) VALUES ($1,$2,$3)', [r.task_id, r.markdown_note, r.checklist_json]);
  }
  for (const p of d.prompts || []) {
    await insertPrompt(p);
  }
  for (const r of d.retrospectives ?? []) {
    await db.execute('INSERT INTO retrospectives (id, date, type, content, blockers_summary, created_at) VALUES ($1,$2,$3,$4,$5,$6)', [
      r.id, r.date, r.type, r.content, r.blockers_summary, r.created_at,
    ]);
  }
  if (Array.isArray(d.notesDocs)) {
    await db.execute('DELETE FROM notes');
    for (const n of d.notesDocs) {
      await upsertNote(n);
    }
  }
  if (Array.isArray(d.meetings)) {
    await db.execute('DELETE FROM meetings');
    for (const m of d.meetings) {
      await upsertMeeting(m);
    }
  }
  if (Array.isArray(d.scheduleBlocks)) {
    await db.execute('DELETE FROM schedule_blocks');
    for (const b of d.scheduleBlocks) {
      await upsertScheduleBlock(b);
    }
  }
  if (Array.isArray(d.learningGoals)) {
    for (const goal of d.learningGoals) await upsertLearningGoal(goal);
  }
  if (Array.isArray(d.standupSessions)) {
    for (const session of d.standupSessions) await upsertStandupSession(session);
  }
  if (d.standupSettings) await upsertStandupSettings(d.standupSettings);
  for (const link of d.externalLinks ?? []) await upsertExternalLink(link);
  for (const account of d.externalAccounts ?? []) await upsertExternalAccount(account);
  for (const link of d.taskCommits ?? []) await upsertTaskCommit(link);
  for (const entry of d.timeEntries ?? []) await upsertTimeEntry(entry);
}

export async function upsertResolution(taskId: string, markdown: string, checklistJson: string): Promise<void> {
  const db = await getDb();
  await db.execute(
    `INSERT INTO task_resolutions (task_id, markdown_note, checklist_json) VALUES ($1,$2,$3)
     ON CONFLICT(task_id) DO UPDATE SET markdown_note=excluded.markdown_note, checklist_json=excluded.checklist_json`,
    [taskId, markdown, checklistJson],
  );
}

export async function insertPrompt(p: Omit<PromptEntry, 'created_at'>): Promise<void> {
  const db = await getDb();
  await db.execute(
    'INSERT INTO prompt_vault (id, task_id, prompt_hash, raw_prompt, ai_response, model_name) VALUES ($1,$2,$3,$4,$5,$6)',
    [p.id, p.task_id, p.prompt_hash, p.raw_prompt, p.ai_response, p.model_name],
  );
}

export async function fetchRetrospectives(): Promise<Retrospective[]> {
  try {
    const db = await getDb();
    const rows = await db.select<Retrospective[]>('SELECT * FROM retrospectives ORDER BY created_at DESC');
    return rows || [];
  } catch {
    return [];
  }
}

export async function insertRetrospectiveRecord(r: Retrospective): Promise<void> {
  const db = await getDb();
  await db.execute(
    'INSERT OR REPLACE INTO retrospectives (id, date, type, content, blockers_summary, created_at) VALUES ($1,$2,$3,$4,$5,$6)',
    [r.id, r.date, r.type, r.content, r.blockers_summary || null, r.created_at || new Date().toISOString()]
  );
}

export async function deleteRetrospectiveRecord(id: string): Promise<void> {
  const db = await getDb();
  await db.execute('DELETE FROM retrospectives WHERE id = $1', [id]);
}

export async function saveRetrospective(date: string, type: 'standup' | 'weekly_retro', content: string, blockers: string): Promise<void> {
  const db = await getDb();
  await db.execute('INSERT INTO retrospectives (id, date, type, content, blockers_summary) VALUES ($1,$2,$3,$4,$5)', [
    uid('retro'),
    date,
    type,
    content,
    blockers,
  ]);
}

export async function fetchUserProfile(): Promise<UserProfile> {
  try {
    const db = await getDb();
    const rows = await db.select<UserProfile[]>('SELECT * FROM user_profile WHERE id = $1', ['current']);
    if (rows && rows[0]) return rows[0];
    await upsertUserProfile(DEFAULT_USER_PROFILE);
    return DEFAULT_USER_PROFILE;
  } catch {
    return DEFAULT_USER_PROFILE;
  }
}

export async function upsertUserProfile(p: UserProfile): Promise<void> {
  const db = await getDb();
  await db.execute(
    `INSERT INTO user_profile (id, full_name, username, title, email, github, avatar_color, avatar_initials, bio, role, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
     ON CONFLICT(id) DO UPDATE SET
       full_name=excluded.full_name,
       username=excluded.username,
       title=excluded.title,
       email=excluded.email,
       github=excluded.github,
       avatar_color=excluded.avatar_color,
       avatar_initials=excluded.avatar_initials,
       bio=excluded.bio,
       role=excluded.role,
       updated_at=excluded.updated_at`,
    [
      'current',
      p.full_name,
      p.username,
      p.title,
      p.email,
      p.github,
      p.avatar_color,
      p.avatar_initials,
      p.bio,
      p.role,
      new Date().toISOString(),
    ],
  );
}

// ── Notion-style Engineering Notes ──────────────────────────────────────────

export async function fetchNotes(workspaceId?: string): Promise<NoteDoc[]> {
  try {
    const db = await getDb();
    const rows = workspaceId
      ? await db.select<Array<any>>(
          'SELECT * FROM notes WHERE workspace_id = $1 ORDER BY updated_at DESC',
          [workspaceId],
        )
      : await db.select<Array<any>>('SELECT * FROM notes ORDER BY updated_at DESC');
    return (rows ?? []).map((r) => ({
      id: r.id,
      workspace_id: r.workspace_id,
      title: r.title,
      content: r.content,
      icon: r.icon || '📝',
      tags: parseTagJson(r.tags),
      created_at: r.created_at,
      updated_at: r.updated_at,
    }));
  } catch {
    return [];
  }
}

export async function upsertNote(note: NoteDoc): Promise<void> {
  const db = await getDb();
  await db.execute(
    `INSERT INTO notes (id, workspace_id, title, content, icon, tags, created_at, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
     ON CONFLICT(id) DO UPDATE SET
       title=excluded.title,
       content=excluded.content,
       icon=excluded.icon,
       tags=excluded.tags,
       updated_at=excluded.updated_at`,
    [
      note.id,
      note.workspace_id,
      note.title,
      note.content,
      note.icon,
      JSON.stringify(note.tags ?? []),
      note.created_at || new Date().toISOString(),
      new Date().toISOString(),
    ],
  );
}

export async function deleteNoteFromDb(id: string): Promise<void> {
  const db = await getDb();
  await db.execute('DELETE FROM notes WHERE id = $1', [id]);
}

// ── Tech Roadmaps & Milestones ──────────────────────────────────────────────

export async function fetchRoadmaps(): Promise<RoadmapItem[]> {
  try {
    const db = await getDb();
    const rows = await db.select<Array<any>>('SELECT * FROM roadmaps ORDER BY created_at ASC');
    return (rows ?? []).map((r) => {
      let milestones = [];
      try {
        milestones = JSON.parse(r.stages_json);
      } catch {
        milestones = [];
      }
      return {
        id: r.id,
        title: r.title,
        stack: r.stack,
        description: r.description || '',
        milestones,
        created_at: r.created_at,
        updated_at: r.updated_at,
      };
    });
  } catch {
    return [];
  }
}

export async function upsertRoadmap(item: RoadmapItem): Promise<void> {
  const db = await getDb();
  await db.execute(
    `INSERT INTO roadmaps (id, title, stack, description, stages_json, created_at, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7)
     ON CONFLICT(id) DO UPDATE SET
       title=excluded.title,
       stack=excluded.stack,
       description=excluded.description,
       stages_json=excluded.stages_json,
       updated_at=excluded.updated_at`,
    [
      item.id,
      item.title,
      item.stack,
      item.description,
      JSON.stringify(item.milestones ?? []),
      item.created_at || new Date().toISOString(),
      new Date().toISOString(),
    ],
  );
}

export async function deleteRoadmapFromDb(id: string): Promise<void> {
  const db = await getDb();
  await db.execute('DELETE FROM roadmaps WHERE id = $1', [id]);
}

export async function deleteLearningGoalFromDb(id: string): Promise<void> {
  const db = await getDb();
  await db.execute('DELETE FROM learning_goals WHERE id = $1', [id]);
}

// ── Daily Learning Logs ─────────────────────────────────────────────────────

export async function fetchLearningLogs(roadmapId?: string): Promise<LearningLog[]> {
  try {
    const db = await getDb();
    const query = roadmapId
      ? 'SELECT * FROM learning_logs WHERE roadmap_id = $1 ORDER BY created_at DESC LIMIT 50'
      : 'SELECT * FROM learning_logs ORDER BY created_at DESC LIMIT 50';
    const params = roadmapId ? [roadmapId] : [];
    const rows = await db.select<Array<any>>(query, params);
    return (rows ?? []).map((r) => ({
      id: r.id,
      roadmap_id: r.roadmap_id,
      date: r.date,
      learned: r.learned,
      solved_problem: r.solved_problem || '',
      next_goal: r.next_goal || '',
      ai_feedback: r.ai_feedback || '',
      created_at: r.created_at,
    }));
  } catch {
    return [];
  }
}

export async function insertLearningLog(log: LearningLog): Promise<void> {
  const db = await getDb();
  await db.execute(
    `INSERT INTO learning_logs (id, roadmap_id, date, learned, solved_problem, next_goal, ai_feedback, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [
      log.id,
      log.roadmap_id,
      log.date,
      log.learned,
      log.solved_problem || '',
      log.next_goal || '',
      log.ai_feedback || '',
      log.created_at || new Date().toISOString(),
    ],
  );
}

// ── Project Ideas Incubator ─────────────────────────────────────────────────

export async function fetchLearningGoals(): Promise<LearningGoal[]> {
  const db = await getDb();
  return db.select<LearningGoal[]>('SELECT * FROM learning_goals ORDER BY created_at ASC').catch(() => []);
}

export async function upsertLearningGoal(goal: LearningGoal): Promise<void> {
  const db = await getDb();
  await db.execute(`INSERT INTO learning_goals (id,title,purpose,status,progress,progress_mode,created_at,updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
    ON CONFLICT(id) DO UPDATE SET title=excluded.title,purpose=excluded.purpose,status=excluded.status,progress=excluded.progress,progress_mode=excluded.progress_mode,updated_at=excluded.updated_at`,
    [goal.id, goal.title, goal.purpose, goal.status, goal.progress, goal.progress_mode ?? 'manual', goal.created_at, goal.updated_at]);
}

export async function fetchExternalLinks(): Promise<ExternalLink[]> {
  const db = await getDb();
  return db.select<ExternalLink[]>('SELECT * FROM external_links ORDER BY created_at DESC').catch(() => []);
}

export async function fetchExternalAccounts(): Promise<ExternalAccount[]> {
  const db = await getDb();
  const rows = await db.select<Array<Record<string, unknown>>>('SELECT * FROM external_accounts ORDER BY provider').catch(() => []);
  return rows.map((row) => ({ ...row, enabled: Boolean(row.enabled) })) as ExternalAccount[];
}

export async function upsertExternalLink(link: ExternalLink): Promise<void> {
  const db = await getDb();
  await db.execute(`INSERT INTO external_links (id,task_id,provider,external_id,external_key,url,title_snapshot,status_snapshot,direction,last_synced_at,remote_updated_at,conflict_state,created_at)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
    ON CONFLICT(provider,external_id) DO UPDATE SET task_id=excluded.task_id, external_key=excluded.external_key, url=excluded.url, title_snapshot=excluded.title_snapshot, status_snapshot=excluded.status_snapshot, last_synced_at=excluded.last_synced_at, remote_updated_at=excluded.remote_updated_at, conflict_state=excluded.conflict_state`,
    [link.id, link.task_id, link.provider, link.external_id, link.external_key, link.url, link.title_snapshot, link.status_snapshot, link.direction, link.last_synced_at ?? null, link.remote_updated_at ?? null, link.conflict_state, link.created_at]);
}

export async function upsertExternalAccount(account: ExternalAccount): Promise<void> {
  const db = await getDb();
  await db.execute(`INSERT INTO external_accounts (provider,base_url,display_name,enabled) VALUES ($1,$2,$3,$4)
    ON CONFLICT(provider) DO UPDATE SET base_url=excluded.base_url, display_name=excluded.display_name, enabled=excluded.enabled`,
    [account.provider, account.base_url, account.display_name, account.enabled ? 1 : 0]);
}

export async function fetchTaskCommits(): Promise<TaskCommit[]> {
  const db = await getDb();
  return db.select<TaskCommit[]>('SELECT * FROM task_commits ORDER BY committed_at DESC').catch(() => []);
}

export async function upsertTaskCommit(link: TaskCommit): Promise<void> {
  const db = await getDb();
  await db.execute(`INSERT INTO task_commits (id,task_id,repo_path,commit_hash,message,author_email,committed_at,link_source,created_at)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
    ON CONFLICT(task_id,commit_hash) DO UPDATE SET message=excluded.message, author_email=excluded.author_email, committed_at=excluded.committed_at`,
    [link.id, link.task_id, link.repo_path, link.commit_hash, link.message, link.author_email, link.committed_at, link.link_source, link.created_at]);
}

export async function deleteTaskCommit(taskId: string, commitHash: string): Promise<void> {
  const db = await getDb();
  await db.execute('DELETE FROM task_commits WHERE task_id = $1 AND commit_hash = $2', [taskId, commitHash]);
}

export async function fetchTimeEntries(): Promise<TimeEntry[]> {
  const db = await getDb();
  return db.select<TimeEntry[]>('SELECT * FROM time_entries ORDER BY started_at DESC').catch(() => []);
}

export async function upsertTimeEntry(entry: TimeEntry): Promise<void> {
  const db = await getDb();
  await db.execute(`INSERT INTO time_entries (id,task_id,project_id,started_at,ended_at,duration_seconds,source,note,created_at)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
    ON CONFLICT(id) DO UPDATE SET task_id=excluded.task_id, project_id=excluded.project_id, started_at=excluded.started_at, ended_at=excluded.ended_at, duration_seconds=excluded.duration_seconds, source=excluded.source, note=excluded.note`,
    [entry.id, entry.task_id ?? null, entry.project_id ?? null, entry.started_at, entry.ended_at ?? null, entry.duration_seconds, entry.source, entry.note, entry.created_at]);
}

export async function fetchStandupSessions(): Promise<StandupSession[]> {
  const db = await getDb();
  const rows = await db.select<Array<Record<string, unknown>>>('SELECT * FROM standup_sessions ORDER BY created_at DESC').catch(() => []);
  return rows.map((row) => ({
    id: String(row.id), kind: row.kind as StandupSession['kind'], date: String(row.date), status: row.status as StandupSession['status'],
    tasks_done: JSON.parse(String(row.tasks_done || '[]')), tasks_planned: JSON.parse(String(row.tasks_planned || '[]')),
    blockers: JSON.parse(String(row.blockers || '[]')), notes: String(row.notes || ''), transcript: row.transcript ? String(row.transcript) : undefined,
    source: row.source as StandupSession['source'], checklist_done: row.checklist_done as number | undefined,
    checklist_total: row.checklist_total as number | undefined, checklist_streak: row.checklist_streak as number | undefined, created_at: String(row.created_at),
  }));
}

export async function upsertStandupSession(session: StandupSession): Promise<void> {
  const db = await getDb();
  await db.execute(`INSERT INTO standup_sessions (id,kind,date,status,tasks_done,tasks_planned,blockers,notes,transcript,source,checklist_done,checklist_total,checklist_streak,created_at)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
    ON CONFLICT(id) DO UPDATE SET kind=excluded.kind,date=excluded.date,status=excluded.status,tasks_done=excluded.tasks_done,tasks_planned=excluded.tasks_planned,blockers=excluded.blockers,notes=excluded.notes,transcript=excluded.transcript,source=excluded.source,checklist_done=excluded.checklist_done,checklist_total=excluded.checklist_total,checklist_streak=excluded.checklist_streak`,
    [session.id, session.kind, session.date, session.status, JSON.stringify(session.tasks_done), JSON.stringify(session.tasks_planned), JSON.stringify(session.blockers), session.notes, session.transcript ?? null, session.source, session.checklist_done ?? null, session.checklist_total ?? null, session.checklist_streak ?? null, session.created_at]);
}

export async function fetchStandupSettings(): Promise<StandupSettings | null> {
  const db = await getDb();
  const rows = await db.select<Array<Record<string, unknown>>>('SELECT * FROM standup_settings WHERE id = 1').catch(() => []);
  const row = rows[0];
  if (!row) return null;
  const entry = (prefix: 'morning' | 'midday' | 'evening') => ({ enabled: Boolean(row[`${prefix}_enabled`]), time: String(row[`${prefix}_time`]), weekdays: JSON.parse(String(row[`${prefix}_weekdays`] || '[]')), snooze_until: row[`${prefix}_snooze_until`] ? String(row[`${prefix}_snooze_until`]) : null });
  return { morning: entry('morning'), midday: entry('midday'), evening: entry('evening') };
}

export async function upsertStandupSettings(settings: StandupSettings): Promise<void> {
  const db = await getDb();
  await db.execute(`INSERT INTO standup_settings (id,morning_enabled,morning_time,morning_weekdays,morning_snooze_until,midday_enabled,midday_time,midday_weekdays,midday_snooze_until,evening_enabled,evening_time,evening_weekdays,evening_snooze_until,updated_at)
    VALUES (1,$1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,CURRENT_TIMESTAMP)
    ON CONFLICT(id) DO UPDATE SET morning_enabled=excluded.morning_enabled,morning_time=excluded.morning_time,morning_weekdays=excluded.morning_weekdays,morning_snooze_until=excluded.morning_snooze_until,midday_enabled=excluded.midday_enabled,midday_time=excluded.midday_time,midday_weekdays=excluded.midday_weekdays,midday_snooze_until=excluded.midday_snooze_until,evening_enabled=excluded.evening_enabled,evening_time=excluded.evening_time,evening_weekdays=excluded.evening_weekdays,evening_snooze_until=excluded.evening_snooze_until,updated_at=CURRENT_TIMESTAMP`,
    [settings.morning.enabled ? 1 : 0, settings.morning.time, JSON.stringify(settings.morning.weekdays), settings.morning.snooze_until ?? null, settings.midday.enabled ? 1 : 0, settings.midday.time, JSON.stringify(settings.midday.weekdays), settings.midday.snooze_until ?? null, settings.evening.enabled ? 1 : 0, settings.evening.time, JSON.stringify(settings.evening.weekdays), settings.evening.snooze_until ?? null]);
}

export async function fetchProjectIdeas(workspaceId?: string): Promise<ProjectIdea[]> {
  try {
    const db = await getDb();
    const rows = workspaceId
      ? await db.select<Array<any>>(
          'SELECT * FROM project_ideas WHERE workspace_id = $1 ORDER BY updated_at DESC',
          [workspaceId],
        )
      : await db.select<Array<any>>('SELECT * FROM project_ideas ORDER BY updated_at DESC');
    return (rows ?? []).map((r) => {
      let tasks = [];
      try {
        tasks = JSON.parse(r.tasks_json);
      } catch {
        tasks = [];
      }
      return {
        id: r.id,
        workspace_id: r.workspace_id,
        title: r.title,
        stack: r.stack,
        status: r.status,
        description: r.description || '',
        tasks,
        created_at: r.created_at,
        updated_at: r.updated_at,
      };
    });
  } catch {
    return [];
  }
}

export async function upsertProjectIdea(idea: ProjectIdea): Promise<void> {
  const db = await getDb();
  await db.execute(
    `INSERT INTO project_ideas (id, workspace_id, title, stack, status, description, tasks_json, created_at, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     ON CONFLICT(id) DO UPDATE SET
       title=excluded.title,
       stack=excluded.stack,
       status=excluded.status,
       description=excluded.description,
       tasks_json=excluded.tasks_json,
       updated_at=excluded.updated_at`,
    [
      idea.id,
      idea.workspace_id,
      idea.title,
      idea.stack,
      idea.status,
      idea.description,
      JSON.stringify(idea.tasks ?? []),
      idea.created_at || new Date().toISOString(),
      new Date().toISOString(),
    ],
  );
}

export async function deleteProjectIdeaFromDb(id: string): Promise<void> {
  const db = await getDb();
  await db.execute('DELETE FROM project_ideas WHERE id = $1', [id]);
}

export async function fetchReminders(): Promise<ScheduledReminder[]> {
  try {
    const db = await getDb();
    const rows = await db.select<Array<{
      id: string;
      title: string;
      description: string;
      source_type: string;
      source_id: string | null;
      target_time: string;
      time_string: string;
      cron_expression: string | null;
      status: string;
      sound_enabled: number;
      created_at: string;
      triggered_at: string | null;
    }>>('SELECT * FROM scheduled_reminders ORDER BY target_time ASC');

    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      description: r.description || '',
      source_type: (r.source_type as any) || 'custom',
      source_id: r.source_id,
      target_time: r.target_time,
      time_string: r.time_string,
      cron_expression: r.cron_expression,
      status: (r.status as any) || 'pending',
      sound_enabled: r.sound_enabled === 1,
      created_at: r.created_at,
      triggered_at: r.triggered_at,
    }));
  } catch (err) {
    console.warn('[db.ts fetchReminders] error:', err);
    return [];
  }
}

export async function upsertReminder(r: ScheduledReminder): Promise<void> {
  const db = await getDb();
  await db.execute(
    `INSERT INTO scheduled_reminders (id, title, description, source_type, source_id, target_time, time_string, cron_expression, status, sound_enabled, created_at, triggered_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
     ON CONFLICT(id) DO UPDATE SET
       title=excluded.title,
       description=excluded.description,
       target_time=excluded.target_time,
       time_string=excluded.time_string,
       cron_expression=excluded.cron_expression,
       status=excluded.status,
       sound_enabled=excluded.sound_enabled,
       triggered_at=excluded.triggered_at`,
    [
      r.id,
      r.title,
      r.description || '',
      r.source_type,
      r.source_id ?? null,
      r.target_time,
      r.time_string,
      r.cron_expression ?? null,
      r.status,
      r.sound_enabled ? 1 : 0,
      r.created_at || new Date().toISOString(),
      r.triggered_at ?? null,
    ],
  );
}

export async function deleteReminderFromDb(id: string): Promise<void> {
  const db = await getDb();
  await db.execute('DELETE FROM scheduled_reminders WHERE id = $1', [id]);
}

// ── Meetings Local SQLite Storage ──────────────────────────

export async function fetchMeetings(): Promise<MeetingItem[]> {
  try {
    const db = await getDb();
    const rows = await db.select<Array<{
      id: string;
      title: string;
      date: string;
      duration: number;
      audio_url: string | null;
      audio_path: string | null;
      transcript: string;
      language: string;
      mode: string;
      summary: string | null;
      decisions_json: string | null;
      action_items_json: string | null;
      key_takeaways_json: string | null;
      tags: string | null;
      space_id: string | null;
      project_id: string | null;
      note_id: string | null;
      calendar_block_id: string | null;
      ai_provider: string | null;
      ai_model: string | null;
      created_at: string;
      updated_at: string;
    }>>('SELECT * FROM meetings ORDER BY date DESC');

    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      date: r.date,
      duration: r.duration,
      audio_url: r.audio_url ?? undefined,
      audio_path: r.audio_path ?? undefined,
      transcript: r.transcript || '',
      language: r.language || 'uz',
      mode: (r.mode as any) || 'audio_only',
      summary: r.summary ?? undefined,
      decisions: r.decisions_json ? JSON.parse(r.decisions_json) : [],
      action_items: r.action_items_json ? JSON.parse(r.action_items_json) : [],
      key_takeaways: r.key_takeaways_json ? JSON.parse(r.key_takeaways_json) : [],
      tags: r.tags ? JSON.parse(r.tags) : [],
      space_id: r.space_id,
      project_id: r.project_id,
      note_id: r.note_id,
      calendar_block_id: r.calendar_block_id,
      ai_provider: r.ai_provider ?? undefined,
      ai_model: r.ai_model ?? undefined,
      created_at: r.created_at,
      updated_at: r.updated_at,
    }));
  } catch (err) {
    console.warn('[db.ts fetchMeetings] error:', err);
    return [];
  }
}

export async function upsertMeeting(m: MeetingItem): Promise<void> {
  const db = await getDb();
  await db.execute(
    `INSERT INTO meetings (id, title, date, duration, audio_url, audio_path, transcript, language, mode, summary, decisions_json, action_items_json, key_takeaways_json, tags, space_id, project_id, note_id, calendar_block_id, ai_provider, ai_model, created_at, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22)
     ON CONFLICT(id) DO UPDATE SET
       title=excluded.title,
       date=excluded.date,
       duration=excluded.duration,
       audio_url=excluded.audio_url,
       audio_path=excluded.audio_path,
       transcript=excluded.transcript,
       language=excluded.language,
       mode=excluded.mode,
       summary=excluded.summary,
       decisions_json=excluded.decisions_json,
       action_items_json=excluded.action_items_json,
       key_takeaways_json=excluded.key_takeaways_json,
       tags=excluded.tags,
       space_id=excluded.space_id,
       project_id=excluded.project_id,
       note_id=excluded.note_id,
       calendar_block_id=excluded.calendar_block_id,
       ai_provider=excluded.ai_provider,
       ai_model=excluded.ai_model,
       updated_at=excluded.updated_at`,
    [
      m.id,
      m.title,
      m.date,
      m.duration,
      m.audio_url ?? null,
      m.audio_path ?? null,
      m.transcript || '',
      m.language || 'uz',
      m.mode || 'audio_only',
      m.summary ?? null,
      JSON.stringify(m.decisions || []),
      JSON.stringify(m.action_items || []),
      JSON.stringify(m.key_takeaways || []),
      JSON.stringify(m.tags || []),
      m.space_id ?? null,
      m.project_id ?? null,
      m.note_id ?? null,
      m.calendar_block_id ?? null,
      m.ai_provider ?? null,
      m.ai_model ?? null,
      m.created_at || new Date().toISOString(),
      m.updated_at || new Date().toISOString(),
    ],
  );
}

export async function deleteMeetingFromDb(id: string): Promise<void> {
  const db = await getDb();
  await db.execute('DELETE FROM meetings WHERE id = $1', [id]);
}

// ── Schedule Blocks Local SQLite Storage ────────────────────

export async function fetchScheduleBlocks(): Promise<ScheduleBlock[]> {
  try {
    const db = await getDb();
    const rows = await db.select<Array<{
      id: string;
      title: string;
      time_range: string;
      category: string;
      tag: string;
      color: string;
      done: number;
      meeting_id: string | null;
      date: string | null;
      created_at: string;
    }>>('SELECT * FROM schedule_blocks ORDER BY time_range ASC');

    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      time_range: r.time_range,
      category: (r.category as any) || 'work',
      tag: r.tag || '#Focus',
      color: r.color || '#3b82f6',
      done: r.done === 1,
      meeting_id: r.meeting_id,
      date: r.date ?? undefined,
    }));
  } catch (err) {
    console.warn('[db.ts fetchScheduleBlocks] error:', err);
    return [];
  }
}

export async function upsertScheduleBlock(b: ScheduleBlock): Promise<void> {
  const db = await getDb();
  await db.execute(
    `INSERT INTO schedule_blocks (id, title, time_range, category, tag, color, done, meeting_id, date)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     ON CONFLICT(id) DO UPDATE SET
       title=excluded.title,
       time_range=excluded.time_range,
       category=excluded.category,
       tag=excluded.tag,
       color=excluded.color,
       done=excluded.done,
       meeting_id=excluded.meeting_id,
       date=excluded.date`,
    [
      b.id,
      b.title,
      b.time_range,
      b.category,
      b.tag,
      b.color,
      b.done ? 1 : 0,
      b.meeting_id ?? null,
      b.date ?? null,
    ],
  );
}

export async function deleteScheduleBlockFromDb(id: string): Promise<void> {
  const db = await getDb();
  await db.execute('DELETE FROM schedule_blocks WHERE id = $1', [id]);
}

// ---------------------------------------------------------------------------
// AI Memories & Context Persistence (Hermes Compatible)
// ---------------------------------------------------------------------------

export async function fetchMemories(): Promise<AiMemoryItem[]> {
  try {
    const db = await getDb();
    const rows = await db.select<AiMemoryItem[]>(
      'SELECT id, category, content, source, created_at, updated_at FROM ai_memories ORDER BY created_at DESC',
    );
    return rows ?? [];
  } catch (err) {
    console.warn('[db.ts fetchMemories] error:', err);
    return [];
  }
}

export async function upsertMemory(m: Omit<AiMemoryItem, 'created_at' | 'updated_at'>): Promise<void> {
  const db = await getDb();
  await db.execute(
    `INSERT INTO ai_memories (id, category, content, source, updated_at)
     VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP)
     ON CONFLICT(id) DO UPDATE SET
       category = excluded.category,
       content = excluded.content,
       source = excluded.source,
       updated_at = CURRENT_TIMESTAMP`,
    [m.id, m.category || 'general', m.content, m.source || 'conversation'],
  );
}

export async function deleteMemoryFromDb(id: string): Promise<void> {
  const db = await getDb();
  await db.execute('DELETE FROM ai_memories WHERE id = $1', [id]);
}

// ---------------------------------------------------------------------------
// AI Chat Messages Persistence
// ---------------------------------------------------------------------------

export async function fetchChatMessages(limit = 100): Promise<AiDrawerMessage[]> {
  try {
    const db = await getDb();
    const rows = await db.select<
      Array<{
        id: string;
        role: 'user' | 'assistant';
        content: string;
        source: 'ui' | 'telegram' | 'hermes';
        timestamp: string;
        model?: string;
      }>
    >(
      'SELECT id, role, content, source, timestamp, model FROM ai_chat_messages ORDER BY rowid ASC LIMIT $1',
      [limit],
    );
    return rows ?? [];
  } catch (err) {
    console.warn('[db.ts fetchChatMessages] error:', err);
    return [];
  }
}

export async function insertChatMessage(msg: AiDrawerMessage, sessionId = 'default'): Promise<void> {
  try {
    const db = await getDb();
    await db.execute(
      `INSERT INTO ai_chat_messages (id, session_id, role, content, source, timestamp, model)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        msg.id,
        sessionId,
        msg.role,
        msg.content,
        msg.source || 'ui',
        msg.timestamp,
        msg.model || null,
      ],
    );
  } catch (err) {
    console.warn('[db.ts insertChatMessage] error:', err);
  }
}

export async function clearChatMessagesInDb(sessionId = 'default'): Promise<void> {
  try {
    const db = await getDb();
    await db.execute('DELETE FROM ai_chat_messages WHERE session_id = $1', [sessionId]);
  } catch (err) {
    console.warn('[db.ts clearChatMessagesInDb] error:', err);
  }
}

// ---------------------------------------------------------------------------
// Telegram Bot Settings
// ---------------------------------------------------------------------------

export async function fetchTelegramSettings(): Promise<TelegramBotConfig> {
  const fallback: TelegramBotConfig = {
    bot_token: '',
    allowed_user_ids: '',
    is_active: false,
    last_update_id: 0,
  };
  try {
    const db = await getDb();
    const rows = await db.select<
      Array<{
        bot_token: string;
        allowed_user_ids: string;
        is_active: number;
        last_update_id: number;
      }>
    >('SELECT bot_token, allowed_user_ids, is_active, last_update_id FROM telegram_settings WHERE id = "current"');
    if (rows && rows.length > 0) {
      return {
        bot_token: rows[0].bot_token || '',
        allowed_user_ids: rows[0].allowed_user_ids || '',
        is_active: Boolean(rows[0].is_active),
        last_update_id: rows[0].last_update_id || 0,
      };
    }
  } catch (err) {
    console.warn('[db.ts fetchTelegramSettings] error:', err);
  }
  return fallback;
}

export async function upsertTelegramSettings(cfg: TelegramBotConfig): Promise<void> {
  const db = await getDb();
  await db.execute(
    `INSERT INTO telegram_settings (id, bot_token, allowed_user_ids, is_active, last_update_id, updated_at)
     VALUES ('current', $1, $2, $3, $4, CURRENT_TIMESTAMP)
     ON CONFLICT(id) DO UPDATE SET
       bot_token = excluded.bot_token,
       allowed_user_ids = excluded.allowed_user_ids,
       is_active = excluded.is_active,
       last_update_id = excluded.last_update_id,
       updated_at = CURRENT_TIMESTAMP`,
    [cfg.bot_token, cfg.allowed_user_ids, cfg.is_active ? 1 : 0, cfg.last_update_id || 0],
  );
}

export interface FtsSearchResult {
  item_id: string;
  item_type: 'task' | 'note';
  title: string;
  snippet: string;
}

/** Instant Full-Text Search via SQLite FTS5 table */
export async function globalFtsSearch(query: string): Promise<FtsSearchResult[]> {
  const clean = query.trim().replace(/['"*]/g, '');
  if (!clean) return [];
  try {
    const db = await getDb();
    const rows = await db.select<Array<{ item_id: string; item_type: string; title: string; snippet: string }>>(
      `SELECT item_id, item_type, title, snippet(global_search, -1, '<b>', '</b>', '...', 10) as snippet
       FROM global_search
       WHERE global_search MATCH $1
       ORDER BY rank
       LIMIT 20`,
      [`"${clean}"*`],
    );
    return rows.map((r) => ({
      item_id: r.item_id,
      item_type: r.item_type as 'task' | 'note',
      title: r.title,
      snippet: r.snippet || '',
    }));
  } catch (err) {
    console.warn('[db.ts globalFtsSearch] fallback or error:', err);
    return [];
  }
}




