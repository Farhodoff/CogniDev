CREATE TABLE workspaces (id TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT, created_at DATETIME);
CREATE TABLE tasks (id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, title TEXT NOT NULL, status TEXT, priority TEXT, created_at DATETIME, updated_at DATETIME);
CREATE TABLE project_ideas (id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, title TEXT NOT NULL, stack TEXT NOT NULL, status TEXT, description TEXT, tasks_json TEXT, created_at DATETIME, updated_at DATETIME);
CREATE TABLE notes (id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, title TEXT NOT NULL, content TEXT, icon TEXT, tags TEXT, created_at DATETIME, updated_at DATETIME);
CREATE TABLE roadmaps (id TEXT PRIMARY KEY, title TEXT NOT NULL, stack TEXT NOT NULL, description TEXT, stages_json TEXT, created_at DATETIME, updated_at DATETIME);
CREATE TABLE learning_logs (id TEXT PRIMARY KEY, roadmap_id TEXT NOT NULL, date TEXT NOT NULL, learned TEXT, solved_problem TEXT, next_goal TEXT, ai_feedback TEXT, created_at DATETIME);
