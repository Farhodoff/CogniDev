-- Unified standup sessions and editable schedule. Existing retrospectives remain intact.
CREATE TABLE IF NOT EXISTS standup_sessions (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL CHECK(kind IN ('morning', 'midday', 'evening', 'custom')),
    date TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'saved' CHECK(status IN ('draft', 'saved')),
    tasks_done TEXT NOT NULL DEFAULT '[]',
    tasks_planned TEXT NOT NULL DEFAULT '[]',
    blockers TEXT NOT NULL DEFAULT '[]',
    notes TEXT NOT NULL DEFAULT '',
    transcript TEXT,
    source TEXT NOT NULL DEFAULT 'auto' CHECK(source IN ('voice', 'text', 'auto')),
    checklist_done INTEGER,
    checklist_total INTEGER,
    checklist_streak INTEGER,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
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

ALTER TABLE learning_goals ADD COLUMN progress_mode TEXT NOT NULL DEFAULT 'manual';

-- Idempotent legacy projection: old rows remain in retrospectives and are copied once by primary key.
INSERT OR IGNORE INTO standup_sessions
    (id, kind, date, status, tasks_done, tasks_planned, blockers, notes, source, created_at)
SELECT
    'legacy-retro:' || id,
    'custom',
    date,
    'saved',
    '[]',
    '[]',
    CASE WHEN blockers_summary IS NULL OR blockers_summary = '' THEN '[]' ELSE json_array(blockers_summary) END,
    content,
    'auto',
    created_at
FROM retrospectives
WHERE type = 'standup';

INSERT OR IGNORE INTO standup_settings (id) VALUES (1);
