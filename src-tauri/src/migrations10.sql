-- Enforce stable human task numbers without changing legacy task IDs.
CREATE UNIQUE INDEX IF NOT EXISTS idx_tasks_task_number ON tasks(task_number) WHERE task_number IS NOT NULL;
