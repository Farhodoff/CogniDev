import { BaseDirectory, mkdir, readDir, remove, writeTextFile } from '@tauri-apps/plugin-fs';
import { dumpDatabase } from './db';
import { isTauri, serializeVault } from './vault';

const BACKUP_DIR = 'backups';
const STATUS_KEY = 'cognidev.auto_backup.status.v1';
const MAX_BACKUPS = 7;

export interface AutoBackupStatus {
  enabled: boolean;
  lastAttemptAt: string | null;
  lastSuccessAt: string | null;
  lastFileName: string | null;
  lastError: string | null;
}

const DEFAULT_STATUS: AutoBackupStatus = {
  enabled: true,
  lastAttemptAt: null,
  lastSuccessAt: null,
  lastFileName: null,
  lastError: null,
};

export function getAutoBackupStatus(): AutoBackupStatus {
  try {
    const parsed = JSON.parse(localStorage.getItem(STATUS_KEY) ?? '{}') as Partial<AutoBackupStatus>;
    return { ...DEFAULT_STATUS, ...parsed };
  } catch {
    return DEFAULT_STATUS;
  }
}

export function setAutoBackupEnabled(enabled: boolean): AutoBackupStatus {
  const next = { ...getAutoBackupStatus(), enabled };
  localStorage.setItem(STATUS_KEY, JSON.stringify(next));
  return next;
}

function saveStatus(status: AutoBackupStatus): AutoBackupStatus {
  try { localStorage.setItem(STATUS_KEY, JSON.stringify(status)); } catch { /* status is best-effort */ }
  return status;
}

function localDateKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

async function pruneOldBackups(): Promise<void> {
  const entries = await readDir(BACKUP_DIR, { baseDir: BaseDirectory.AppData });
  const files = entries
    .filter((entry) => entry.isFile && /^cognidev-auto-\d{4}-\d{2}-\d{2}\.json$/.test(entry.name))
    .map((entry) => entry.name)
    .sort()
    .reverse();

  await Promise.all(files.slice(MAX_BACKUPS).map((name) =>
    remove(`${BACKUP_DIR}/${name}`, { baseDir: BaseDirectory.AppData })
  ));
}

/** Creates one sanitized AppData backup per local day. */
export async function runAutoBackup(force = false): Promise<AutoBackupStatus> {
  const previous = getAutoBackupStatus();
  if (!previous.enabled && !force) return previous;
  if (!isTauri) return previous;

  const now = new Date();
  const dateKey = localDateKey(now);
  if (!force && previous.lastSuccessAt && localDateKey(new Date(previous.lastSuccessAt)) === dateKey) {
    return previous;
  }

  const attempting: AutoBackupStatus = {
    ...previous,
    lastAttemptAt: now.toISOString(),
    lastError: null,
  };
  saveStatus(attempting);

  try {
    const dump = await dumpDatabase();
    const fileName = `cognidev-auto-${dateKey}.json`;
    await mkdir(BACKUP_DIR, { baseDir: BaseDirectory.AppData, recursive: true });
    await writeTextFile(`${BACKUP_DIR}/${fileName}`, serializeVault(dump), { baseDir: BaseDirectory.AppData });
    await pruneOldBackups();
    return saveStatus({
      ...attempting,
      lastSuccessAt: new Date().toISOString(),
      lastFileName: fileName,
      lastError: null,
    });
  } catch (error) {
    return saveStatus({
      ...attempting,
      lastError: error instanceof Error ? error.message : 'Avtomatik zaxira yaratilmadi',
    });
  }
}
