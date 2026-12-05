use tauri_plugin_sql::{Migration, MigrationKind};

pub fn get_migrations() -> Vec<Migration> {
    vec![
        Migration {
            version: 1,
            description: "create synapselog schema",
            sql: include_str!("./migrations.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 2,
            description: "add second assignee columns for avatar stacks",
            sql: include_str!("./migrations2.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 3,
            description: "create team_groups table and link tasks to groups",
            sql: include_str!("./migrations3.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 4,
            description: "add tags column for real tag system",
            sql: include_str!("./migrations4.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 5,
            description: "create notes, roadmaps, learning_logs and project_ideas tables",
            sql: include_str!("./migrations5.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 6,
            description: "add fts5 global search virtual table and triggers",
            sql: include_str!("./migrations6.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 7,
            description: "add learning goals without removing legacy roadmaps",
            sql: include_str!("./migrations7.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 8,
            description: "add unified standup sessions and configurable schedule",
            sql: include_str!("./migrations8.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 9,
            description: "link tasks to commits and record local time entries",
            sql: include_str!("./migrations9.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 10,
            description: "enforce unique stable task numbers",
            sql: include_str!("./migrations10.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 11,
            description: "add read-only external issue links and accounts",
            sql: include_str!("./migrations11.sql"),
            kind: MigrationKind::Up,
        },
    ]
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_migrations_count_and_order() {
        let migrations = get_migrations();
        assert_eq!(migrations.len(), 11);
        for (idx, m) in migrations.iter().enumerate() {
            assert_eq!(m.version as usize, idx + 1);
            assert!(!m.sql.trim().is_empty());
        }
    }

    #[test]
    fn upgrades_v0214_fixture_without_losing_rows_and_is_repeatable() {
        use rusqlite::Connection;

        let conn = Connection::open_in_memory().expect("open fixture database");
        // This is the v0.2.14 shape: tables exist, but migrations 2, 3, 4 and 7
        // have not added their columns yet. Each legacy table gets one sample row.
        conn.execute_batch(
            r#"
            PRAGMA foreign_keys = ON;
            CREATE TABLE workspaces (id TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT, created_at TEXT);
            CREATE TABLE tasks (id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, title TEXT NOT NULL, status TEXT, priority TEXT, git_branch TEXT, pr_url TEXT, ai_source TEXT, assignee_name TEXT, assignee_avatar TEXT, created_at TEXT, updated_at TEXT);
            CREATE TABLE task_resolutions (task_id TEXT PRIMARY KEY, markdown_note TEXT, checklist_json TEXT);
            CREATE TABLE prompt_vault (id TEXT PRIMARY KEY, task_id TEXT NOT NULL, prompt_hash TEXT, raw_prompt TEXT NOT NULL, ai_response TEXT, model_name TEXT, created_at TEXT);
            CREATE TABLE retrospectives (id TEXT PRIMARY KEY, date TEXT NOT NULL, type TEXT, content TEXT NOT NULL, blockers_summary TEXT, created_at TEXT);
            CREATE TABLE notes (id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, title TEXT NOT NULL, content TEXT, icon TEXT, tags TEXT, created_at TEXT, updated_at TEXT);
            CREATE TABLE roadmaps (id TEXT PRIMARY KEY, title TEXT NOT NULL, stack TEXT NOT NULL, description TEXT, stages_json TEXT, created_at TEXT, updated_at TEXT);
            CREATE TABLE learning_logs (id TEXT PRIMARY KEY, roadmap_id TEXT NOT NULL, date TEXT NOT NULL, learned TEXT, solved_problem TEXT, next_goal TEXT, ai_feedback TEXT, created_at TEXT);
            CREATE TABLE project_ideas (id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, title TEXT NOT NULL, stack TEXT NOT NULL, status TEXT, description TEXT, tasks_json TEXT, created_at TEXT, updated_at TEXT);
            CREATE TABLE scheduled_reminders (id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT, source_type TEXT, source_id TEXT, target_time TEXT, time_string TEXT, cron_expression TEXT, status TEXT, sound_enabled INTEGER, created_at TEXT, triggered_at TEXT);
            CREATE TABLE meetings (id TEXT PRIMARY KEY, title TEXT NOT NULL, date TEXT NOT NULL, duration INTEGER, audio_url TEXT, audio_path TEXT, transcript TEXT, language TEXT, mode TEXT, summary TEXT, decisions_json TEXT, action_items_json TEXT, key_takeaways_json TEXT, tags TEXT, space_id TEXT, project_id TEXT, note_id TEXT, calendar_block_id TEXT, ai_provider TEXT, ai_model TEXT, created_at TEXT, updated_at TEXT);
            CREATE TABLE schedule_blocks (id TEXT PRIMARY KEY, title TEXT NOT NULL, time_range TEXT NOT NULL, category TEXT, tag TEXT, color TEXT, done INTEGER, meeting_id TEXT, date TEXT, created_at TEXT);
            INSERT INTO workspaces VALUES ('ws-1','Fixture','personal','2025-01-01');
            INSERT INTO tasks (id,workspace_id,title,status,priority,created_at,updated_at) VALUES ('task-1','ws-1','Keep task','active','Normal','2025-01-01','2025-01-01');
            INSERT INTO task_resolutions VALUES ('task-1','legacy resolution','[]');
            INSERT INTO prompt_vault VALUES ('prompt-1','task-1','hash','legacy prompt','legacy answer','model','2025-01-01');
            INSERT INTO retrospectives VALUES ('retro-1','2025-01-01','weekly_retro','legacy retro','','2025-01-01');
            INSERT INTO retrospectives VALUES ('retro-standup-1','2025-01-01','standup','legacy standup','legacy blocker','2025-01-01');
            INSERT INTO retrospectives VALUES ('retro-standup-2','2025-01-02','standup','second standup','','2025-01-02');
            INSERT INTO notes VALUES ('note-1','ws-1','Keep note','legacy note','📝','[]','2025-01-01','2025-01-01');
            INSERT INTO roadmaps VALUES ('roadmap-1','Keep roadmap','Rust','','[]','2025-01-01','2025-01-01');
            INSERT INTO learning_logs VALUES ('log-1','roadmap-1','2025-01-01','legacy learning','','','', '2025-01-01');
            INSERT INTO project_ideas VALUES ('idea-1','ws-1','Keep idea','Rust','idea','legacy idea','[]','2025-01-01','2025-01-01');
            INSERT INTO scheduled_reminders VALUES ('reminder-1','Keep reminder','','voice','','2025-01-01','10:00','', 'pending',1,'2025-01-01','');
            INSERT INTO meetings (id,title,date,duration,audio_url,audio_path,transcript,language,mode,summary,decisions_json,action_items_json,key_takeaways_json,tags,space_id,project_id,note_id,calendar_block_id,ai_provider,ai_model,created_at,updated_at)
            VALUES ('meeting-1','Keep meeting','2025-01-01',0,'','','','uz','audio_only','','[]','[]','[]','[]','','','','','','','2025-01-01','2025-01-01');
            INSERT INTO schedule_blocks VALUES ('block-1','Keep block','10:00 - 11:00','work','#Focus','#3b82f6',0,'','2025-01-01','2025-01-01');
            "#,
        ).expect("create and seed v0.2.14 fixture");

        let tables = [
            "workspaces",
            "tasks",
            "task_resolutions",
            "prompt_vault",
            "retrospectives",
            "notes",
            "roadmaps",
            "learning_logs",
            "project_ideas",
            "scheduled_reminders",
            "meetings",
            "schedule_blocks",
        ];
        let before: Vec<(String, i64)> = tables
            .iter()
            .map(|table| {
                let count = conn
                    .query_row(&format!("SELECT COUNT(*) FROM {table}"), [], |row| {
                        row.get(0)
                    })
                    .unwrap();
                ((*table).to_string(), count)
            })
            .collect();

        conn.execute_batch(
            "CREATE TABLE IF NOT EXISTS __cognidev_test_migrations (version INTEGER PRIMARY KEY);",
        )
        .unwrap();
        for migration in get_migrations() {
            let applied: bool = conn
                .query_row(
                    "SELECT EXISTS(SELECT 1 FROM __cognidev_test_migrations WHERE version = ?1)",
                    [migration.version],
                    |row| row.get(0),
                )
                .unwrap();
            if !applied {
                conn.execute_batch(migration.sql)
                    .expect("apply migration to fixture");
                conn.execute(
                    "INSERT INTO __cognidev_test_migrations(version) VALUES (?1)",
                    [migration.version],
                )
                .unwrap();
            }
        }
        // Re-running the versioned migration runner is a no-op, matching Tauri SQL's version tracking.
        for migration in get_migrations() {
            let applied: bool = conn
                .query_row(
                    "SELECT EXISTS(SELECT 1 FROM __cognidev_test_migrations WHERE version = ?1)",
                    [migration.version],
                    |row| row.get(0),
                )
                .unwrap();
            assert!(applied, "migration version remains recorded");
        }

        for (table, count_before) in before {
            let count_after: i64 = conn
                .query_row(&format!("SELECT COUNT(*) FROM {table}"), [], |row| {
                    row.get(0)
                })
                .unwrap();
            assert!(
                count_after >= count_before,
                "row count decreased for {table}"
            );
            assert_eq!(
                count_after, count_before,
                "fixture migration duplicated rows in {table}"
            );
        }
        let has_learning_goal_column: bool = conn.query_row(
            "SELECT EXISTS(SELECT 1 FROM pragma_table_info('tasks') WHERE name = 'learning_goal_id')", [], |row| row.get(0),
        ).unwrap();
        assert!(has_learning_goal_column);
        let learning_goals_exists: bool = conn.query_row(
            "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'learning_goals')", [], |row| row.get(0),
        ).unwrap();
        assert!(learning_goals_exists);
        let session_count: i64 = conn
            .query_row("SELECT COUNT(*) FROM standup_sessions", [], |row| {
                row.get(0)
            })
            .unwrap();
        assert_eq!(session_count, 2);
        let legacy_note: String = conn
            .query_row(
                "SELECT notes FROM standup_sessions WHERE id = 'legacy-retro:retro-standup-1'",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(legacy_note, "legacy standup");
        let schedule_count: i64 = conn
            .query_row("SELECT COUNT(*) FROM standup_settings", [], |row| {
                row.get(0)
            })
            .unwrap();
        assert_eq!(schedule_count, 1);
        let progress_mode_exists: bool = conn.query_row(
            "SELECT EXISTS(SELECT 1 FROM pragma_table_info('learning_goals') WHERE name = 'progress_mode')", [], |row| row.get(0),
        ).unwrap();
        assert!(progress_mode_exists);
        let task_number: i64 = conn
            .query_row(
                "SELECT task_number FROM tasks WHERE id = 'task-1'",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(task_number, 1);
        let task_commits_exists: bool = conn.query_row(
            "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'task_commits')",
            [],
            |row| row.get(0),
        ).unwrap();
        let time_entries_exists: bool = conn.query_row(
            "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'time_entries')",
            [],
            |row| row.get(0),
        ).unwrap();
        assert!(task_commits_exists && time_entries_exists);
        let unique_task_number_index: bool = conn.query_row(
            "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type = 'index' AND name = 'idx_tasks_task_number')",
            [],
            |row| row.get(0),
        ).unwrap();
        assert!(unique_task_number_index);
        let external_links_exists: bool = conn.query_row(
            "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'external_links')",
            [], |row| row.get(0),
        ).unwrap();
        let external_accounts_exists: bool = conn.query_row(
            "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'external_accounts')",
            [], |row| row.get(0),
        ).unwrap();
        assert!(external_links_exists && external_accounts_exists);
    }
}
