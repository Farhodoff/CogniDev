import type {
  DevLinkItem,
  NoteDoc,
  ProjectIdea,
  Task,
  TaskStatus,
} from './types';

/** Safe, non-secret collections accepted by the legacy backup normalizer. */
export interface LegacyVaultDumpInput {
  [key: string]: unknown;
  version?: unknown;
  exportedAt?: unknown;
  workspaces?: unknown;
  tasks?: unknown;
  resolutions?: unknown;
  prompts?: unknown;
  retrospectives?: unknown;
  meetings?: unknown;
  notesDocs?: unknown;
  notes?: unknown;
  scheduleBlocks?: unknown;
  goals?: unknown;
  habits?: unknown;
  roadmaps?: unknown;
  learningLogs?: unknown;
  projectIdeas?: unknown;
  ideas?: unknown;
  scheduledReminders?: unknown;
  teamGroups?: unknown;
  devLinks?: unknown;
  links?: unknown;
  linkItems?: unknown;
  data?: unknown;
  payload?: unknown;
}

export interface NormalizedVaultArrays {
  workspaces: unknown[];
  tasks: unknown[];
  resolutions: unknown[];
  prompts: unknown[];
  retrospectives: unknown[];
  meetings: unknown[];
  notesDocs: unknown[];
  scheduleBlocks: unknown[];
  goals: unknown[];
  habits: unknown[];
  roadmaps: unknown[];
  learningLogs: unknown[];
  projectIdeas: unknown[];
  scheduledReminders: unknown[];
  teamGroups: unknown[];
  devLinks: unknown[];
}

export interface MigrationOptions {
  /** Existing records are retained; generated records are added only once. */
  existingTasks?: Task[];
  existingNotes?: NoteDoc[];
}

/** Task shape produced by an idea migration; description carries the legacy fields. */
export type MigratedTask = Task & { description: string };

const IDEA_TAG = '#idea';
const LINK_TAG = '#link';
const MIGRATION_PREFIX = 'cognidev-migration';
const SECRET_KEY = /(password|passwd|secret|token|api[-_]?key|private[-_]?key|bot[-_]?token|credential)/i;

const stableId = (kind: string, sourceId: string): string =>
  `${MIGRATION_PREFIX}:${kind}:${encodeURIComponent(sourceId)}`;

const isoOrFallback = (value: string | undefined): string =>
  (typeof value === 'string' && value.length > 0 ? value : '1970-01-01T00:00:00.000Z');

const ideaStatusToTaskStatus = (status: ProjectIdea['status']): TaskStatus => {
  if (status === 'completed') return 'completed';
  if (status === 'in_progress') return 'active';
  return 'backlog';
};

const ideaDescription = (idea: ProjectIdea): string =>
  [
    idea.description || '',
    '',
    '---',
    `Migration metadata: source=project-idea; source_id=${idea.id}`,
    `stack: ${idea.stack}`,
    `status: ${idea.status}`,
    `tasks_json: ${JSON.stringify(idea.tasks ?? [])}`,
  ].join('\n');

const linkContent = (link: DevLinkItem): string =>
  [
    `URL: ${link.url}`,
    `Category: ${link.category}`,
    `Tags: ${(link.tags ?? []).join(', ')}`,
    '',
    link.description ?? '',
    '',
    `Migration metadata: source=dev-link; source_id=${link.id}`,
  ].join('\n');

const hasMarker = (record: { id?: string; tags?: string[]; content?: string }, marker: string, kind: string, sourceId: string): boolean =>
  record.id === stableId(kind, sourceId) ||
  record.tags?.includes(marker) === true && record.content?.includes(`source_id=${sourceId}`) === true;

/** Converts project ideas into stable, repeatable task records. */
export function migrateProjectIdeasToTasks(
  ideas: readonly ProjectIdea[] = [],
  existingTasks: readonly Task[] = [],
): MigratedTask[] {
  const result = [...existingTasks] as MigratedTask[];
  const known = new Set(result.map((task) => task.id));

  for (const idea of ideas) {
    const id = stableId('idea', idea.id);
    if (known.has(id) || result.some((task) => hasMarker(task, IDEA_TAG, 'idea', idea.id))) continue;
    const createdAt = isoOrFallback(idea.created_at);
    result.push({
      id,
      workspace_id: idea.workspace_id,
      title: idea.title,
      status: ideaStatusToTaskStatus(idea.status),
      priority: 'Normal',
      git_branch: null,
      pr_url: null,
      ai_source: null,
      assignee_name: null,
      assignee_avatar: null,
      assignee_name2: null,
      assignee_avatar2: null,
      tags: [IDEA_TAG],
      created_at: createdAt,
      updated_at: isoOrFallback(idea.updated_at),
      // Task has no description column; the complete source payload is retained here.
      description: ideaDescription(idea),
    });
    known.add(id);
  }
  return result;
}

/** Converts development links into stable note documents. */
export function migrateDevLinksToNotes(
  links: readonly DevLinkItem[] = [],
  existingNotes: readonly NoteDoc[] = [],
): NoteDoc[] {
  const result = [...existingNotes];
  const known = new Set(result.map((note) => note.id));

  for (const link of links) {
    const id = stableId('link', link.id);
    if (known.has(id) || result.some((note) => hasMarker(note, LINK_TAG, 'link', link.id))) continue;
    const createdAt = isoOrFallback(link.created_at);
    result.push({
      id,
      workspace_id: link.space_id ?? 'ws-personal',
      title: link.title,
      content: linkContent(link),
      icon: link.icon ?? '🔗',
      tags: [LINK_TAG, ...(link.tags ?? [])],
      created_at: createdAt,
      updated_at: createdAt,
    });
    known.add(id);
  }
  return result;
}

const arrayFrom = (source: Record<string, unknown>, names: string[]): unknown[] => {
  for (const name of names) {
    if (Array.isArray(source[name])) return source[name];
  }
  return [];
};

const withoutSecrets = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(withoutSecrets);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value).filter(([key]) => !SECRET_KEY.test(key)).map(([key, child]) => [key, withoutSecrets(child)]),
  );
};

const safeArray = (value: unknown[]): unknown[] => withoutSecrets(value) as unknown[];

/**
 * Normalizes v1/v2 and older backup aliases into safe arrays.
 * Unknown top-level fields are intentionally ignored so credentials cannot leak into migrations.
 */
export function normalizeLegacyVaultDump(input: LegacyVaultDumpInput | null | undefined): NormalizedVaultArrays {
  const root = input && typeof input === 'object' ? input : {};
  const nested = [root.data, root.payload].find((value): value is Record<string, unknown> =>
    !!value && typeof value === 'object' && !Array.isArray(value),
  ) ?? {};
  const source = { ...nested, ...root };
  const get = (...names: string[]) => safeArray(arrayFrom(source, names));

  return {
    workspaces: get('workspaces', 'workspace'),
    tasks: get('tasks', 'taskItems'),
    resolutions: get('resolutions', 'taskResolutions'),
    prompts: get('prompts', 'promptEntries'),
    retrospectives: get('retrospectives', 'retros'),
    meetings: get('meetings', 'meetingItems'),
    notesDocs: get('notesDocs', 'notes', 'noteDocs'),
    scheduleBlocks: get('scheduleBlocks', 'schedule'),
    goals: get('goals', 'goalItems'),
    habits: get('habits', 'habitItems'),
    roadmaps: get('roadmaps', 'roadmapItems'),
    learningLogs: get('learningLogs', 'learning'),
    projectIdeas: get('projectIdeas', 'ideas', 'project_ideas'),
    scheduledReminders: get('scheduledReminders', 'reminders'),
    teamGroups: get('teamGroups', 'groups'),
    devLinks: get('devLinks', 'links', 'linkItems'),
  };
}

export { IDEA_TAG, LINK_TAG };
