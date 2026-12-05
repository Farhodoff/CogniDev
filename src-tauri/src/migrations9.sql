-- Task/commit links and local-only time accounting. No legacy rows are deleted.
CREATE TABLE IF NOT EXISTS task_commits (
    id TEXT PRIMARY KEY,
    task_id TEXT NOT NULL,
    repo_path TEXT NOT NULL,
    commit_hash TEXT NOT NULL,
    message TEXT NOT NULL,
    author_email TEXT NOT NULL,
    committed_at TEXT NOT NULL,
    link_source TEXT NOT NULL DEFAULT 'auto' CHECK(link_source IN ('auto', 'manual')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(task_id, commit_hash),
    FOREIGN KEY(task_id) REFERENCES tasks(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS time_entries (
    id TEXT PRIMARY KEY,
    task_id TEXT,
    project_id TEXT,
    started_at TEXT NOT NULL,
    ended_at TEXT,
    duration_seconds INTEGER NOT NULL DEFAULT 0,
    source TEXT NOT NULL CHECK(source IN ('pomodoro', 'manual')),
    note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(task_id) REFERENCES tasks(id) ON DELETE SET NULL
);

ALTER TABLE tasks ADD COLUMN task_number INTEGER;

-- Stable human numbers; task IDs themselves are never changed.
UPDATE tasks
SET task_number = (
    SELECT COUNT(*)
    FROM tasks AS prior
    WHERE prior.created_at < tasks.created_at
       OR (prior.created_at = tasks.created_at AND prior.id <= tasks.id)
);

CREATE INDEX IF NOT EXISTS idx_task_commits_task_id ON task_commits(task_id);
CREATE INDEX IF NOT EXISTS idx_time_entries_task_id ON time_entries(task_id);
CREATE INDEX IF NOT EXISTS idx_time_entries_started_at ON time_entries(started_at);
