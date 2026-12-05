-- Read-only external issue links and token-free account metadata.
CREATE TABLE IF NOT EXISTS external_links (
    id TEXT PRIMARY KEY,
    task_id TEXT NOT NULL,
    provider TEXT NOT NULL CHECK(provider IN ('github', 'linear', 'jira')),
    external_id TEXT NOT NULL,
    external_key TEXT NOT NULL,
    url TEXT NOT NULL,
    title_snapshot TEXT NOT NULL,
    status_snapshot TEXT NOT NULL,
    direction TEXT NOT NULL DEFAULT 'pull' CHECK(direction IN ('pull', 'push')),
    last_synced_at TEXT,
    remote_updated_at TEXT,
    conflict_state TEXT NOT NULL DEFAULT 'none' CHECK(conflict_state IN ('none', 'conflict')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(provider, external_id),
    FOREIGN KEY(task_id) REFERENCES tasks(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS external_accounts (
    provider TEXT PRIMARY KEY CHECK(provider IN ('github', 'linear', 'jira')),
    base_url TEXT NOT NULL,
    display_name TEXT NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_external_links_task_id ON external_links(task_id);
