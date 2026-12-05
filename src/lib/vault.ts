import { open, save } from '@tauri-apps/plugin-dialog';
import { readTextFile, writeTextFile } from '@tauri-apps/plugin-fs';
import type { VaultDump } from './db';
import { normalizeLegacyVaultDump } from './simplificationMigrations';

export const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

const KEYCHAIN_NAMESPACE = 'cognidev';
const browserSecrets = new Map<string, string>();
let migrationPromise: Promise<void> | null = null;

async function tauriInvoke<T>(command: string, args: Record<string, unknown>): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<T>(command, args);
}

/** Secret storage boundary. Browser values intentionally live only for this page session. */
export async function keychainGet(service: string): Promise<string | null> {
  if (!isTauri) return browserSecrets.get(service) ?? null;
  const value = await tauriInvoke<unknown>('keychain_get', { namespace: KEYCHAIN_NAMESPACE, service });
  return typeof value === 'string' && value ? value : null;
}

export async function keychainSet(service: string, value: string): Promise<void> {
  if (!isTauri) {
    if (value) browserSecrets.set(service, value);
    else browserSecrets.delete(service);
    return;
  }
  await tauriInvoke('keychain_set', { namespace: KEYCHAIN_NAMESPACE, service, value });
}

export async function keychainDelete(service: string): Promise<void> {
  if (!isTauri) {
    browserSecrets.delete(service);
    return;
  }
  await tauriInvoke('keychain_delete', { namespace: KEYCHAIN_NAMESPACE, service });
}

/** Migrate legacy localStorage secrets exactly once; delete each only after the command succeeds. */
export function migrateLegacySecrets(): Promise<void> {
  if (!migrationPromise) migrationPromise = (async () => {
    const jobs: Array<{ service: string; legacyKey: string; value: string }> = [];
    try {
      const providers = localStorage.getItem('cognidev.ai.providers.v1');
      if (providers) {
        const parsed = JSON.parse(providers) as Record<string, { apiKey?: unknown }>;
        for (const [id, state] of Object.entries(parsed)) {
          if (typeof state?.apiKey === 'string' && state.apiKey.trim()) {
            jobs.push({ service: `provider:${id}`, legacyKey: 'cognidev.ai.providers.v1', value: state.apiKey.trim() });
          }
        }
      }
      const jev = localStorage.getItem('cognidev.ai.jev.v1');
      if (jev?.trim()) jobs.push({ service: 'jev', legacyKey: 'cognidev.ai.jev.v1', value: jev.trim() });
      const github = localStorage.getItem('cognidev_gh_token');
      if (github?.trim()) jobs.push({ service: 'github', legacyKey: 'cognidev_gh_token', value: github.trim() });
    } catch {
      return;
    }
    const migrated = new Set<string>();
    for (const job of jobs) {
      try {
        if (isTauri) {
          await tauriInvoke('keychain_migrate', {
            namespace: KEYCHAIN_NAMESPACE,
            service: job.service,
            value: job.value,
            legacy_key: job.legacyKey,
          });
        } else {
          await keychainSet(job.service, job.value);
        }
        migrated.add(job.service);
        if (job.legacyKey !== 'cognidev.ai.providers.v1') localStorage.removeItem(job.legacyKey);
      } catch {
        // Keep the legacy value for a retry if the native migration failed.
      }
    }
    try {
      const raw = localStorage.getItem('cognidev.ai.providers.v1');
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, Record<string, unknown>>;
        let changed = false;
        for (const state of Object.values(parsed)) {
          if (typeof state?.apiKey === 'string' && state.apiKey.trim()) {
            const service = `provider:${Object.entries(parsed).find(([, v]) => v === state)?.[0] ?? ''}`;
            // Do not remove an entry unless its individual migration succeeded.
            if (migrated.has(service)) { delete state.apiKey; state.hasKey = true; changed = true; }
          }
        }
        if (changed) localStorage.setItem('cognidev.ai.providers.v1', JSON.stringify(parsed));
      }
    } catch { /* legacy data remains available for a later retry */ }
  })();
  return migrationPromise;
}

/** Save the vault JSON — native save dialog in Tauri, blob download in browser. Returns true when written. */
export async function exportVaultFile(json: string, defaultName: string = 'cognidev-vault.json'): Promise<boolean> {
  // Re-serialize at the file boundary so callers cannot accidentally export credentials.
  let safeJson = json;
  try { safeJson = serializeVault(JSON.parse(json) as VaultDump); } catch { /* preserve normal error handling for invalid JSON */ }
  if (isTauri) {
    const path = await save({ defaultPath: defaultName, filters: [{ name: 'JSON', extensions: ['json'] }] });
    if (!path) return false;
    await writeTextFile(path, safeJson);
    return true;
  }
  const blob = new Blob([safeJson], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = defaultName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return true;
}

/** Pick a vault JSON file — native dialog in Tauri; caller handles browser <input> itself. */
export async function pickVaultFileContents(): Promise<string | null> {
  if (!isTauri) return null;
  const path = await open({ multiple: false, filters: [{ name: 'JSON', extensions: ['json'] }] });
  if (!path || Array.isArray(path)) return null;
  return readTextFile(path);
}

const VAULT_FIELDS = [
  'version', 'appName', 'exportedAt', 'workspaces', 'tasks', 'resolutions', 'prompts',
  'retrospectives', 'meetings', 'notesDocs', 'scheduleBlocks', 'goals', 'habits',
  'roadmaps', 'learningLogs', 'projectIdeas', 'scheduledReminders', 'standupSessions', 'standupSettings', 'learningGoals', 'taskCommits', 'timeEntries', 'externalLinks', 'externalAccounts', 'teamGroups', 'userProfile',
] as const;
const SECRET_FIELD = /(?:api.?key|token|secret|password|authorization|credential)/i;

function stripSecrets(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripSecrets);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value)
    .filter(([key]) => !SECRET_FIELD.test(key))
    .map(([key, child]) => [key, stripSecrets(child)]));
}

/** Serialize only the documented vault fields and recursively omit credential-shaped fields. */
export function serializeVault(dump: VaultDump): string {
  const source = dump as unknown as Record<string, unknown>;
  const allowed = Object.fromEntries(VAULT_FIELDS
    .filter((field) => field in source)
    .map((field) => [field, source[field]]));
  return JSON.stringify(stripSecrets(allowed), null, 2);
}

export function parseVault(text: string): VaultDump {
  const raw = JSON.parse(text) as Record<string, unknown>;
  const arrays = normalizeLegacyVaultDump(raw);
  if (!raw || (!arrays.tasks.length && !arrays.workspaces.length)) {
    throw new Error('Not a valid CogniDev backup file (missing workspaces/tasks).');
  }
  return {
    version: typeof raw.version === 'number' ? (raw.version as 1 | 2) : 2,
    appName: typeof raw.appName === 'string' ? raw.appName : 'CogniDev',
    exportedAt: typeof raw.exportedAt === 'string' ? raw.exportedAt : new Date().toISOString(),
    workspaces: arrays.workspaces as VaultDump['workspaces'],
    tasks: arrays.tasks as VaultDump['tasks'],
    resolutions: arrays.resolutions as VaultDump['resolutions'],
    prompts: arrays.prompts as VaultDump['prompts'],
    retrospectives: arrays.retrospectives as VaultDump['retrospectives'],
    meetings: arrays.meetings as NonNullable<VaultDump['meetings']>,
    notesDocs: arrays.notesDocs as NonNullable<VaultDump['notesDocs']>,
    scheduleBlocks: arrays.scheduleBlocks as NonNullable<VaultDump['scheduleBlocks']>,
    goals: arrays.goals as NonNullable<VaultDump['goals']>,
    habits: arrays.habits as NonNullable<VaultDump['habits']>,
    roadmaps: arrays.roadmaps as NonNullable<VaultDump['roadmaps']>,
    learningLogs: arrays.learningLogs as NonNullable<VaultDump['learningLogs']>,
    projectIdeas: arrays.projectIdeas as NonNullable<VaultDump['projectIdeas']>,
    scheduledReminders: arrays.scheduledReminders as NonNullable<VaultDump['scheduledReminders']>,
    teamGroups: arrays.teamGroups as NonNullable<VaultDump['teamGroups']>,
    standupSessions: Array.isArray(raw.standupSessions) ? raw.standupSessions as VaultDump['standupSessions'] : [],
    standupSettings: raw.standupSettings as VaultDump['standupSettings'],
    learningGoals: Array.isArray(raw.learningGoals) ? raw.learningGoals as VaultDump['learningGoals'] : [],
    taskCommits: Array.isArray(raw.taskCommits) ? raw.taskCommits as VaultDump['taskCommits'] : [],
    timeEntries: Array.isArray(raw.timeEntries) ? raw.timeEntries as VaultDump['timeEntries'] : [],
    externalLinks: Array.isArray(raw.externalLinks) ? raw.externalLinks as VaultDump['externalLinks'] : [],
    externalAccounts: Array.isArray(raw.externalAccounts) ? raw.externalAccounts as VaultDump['externalAccounts'] : [],
    userProfile: raw.userProfile as VaultDump['userProfile'],
  };
}
