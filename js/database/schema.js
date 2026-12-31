/** SQLite database schema definitions for Agape. */
window.Agape = window.Agape || {};

(() => {
  const SCHEMA_STATEMENTS = [
    `CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      applied_at TEXT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS reading_schedule (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reading_date TEXT NOT NULL UNIQUE,
      old_testament TEXT NOT NULL DEFAULT '',
      new_testament TEXT NOT NULL DEFAULT ''
    );`,
    `CREATE TABLE IF NOT EXISTS reading_progress (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      schedule_id INTEGER NOT NULL,
      testament TEXT NOT NULL CHECK(testament IN ('oldTestament', 'newTestament')),
      is_completed INTEGER NOT NULL DEFAULT 0 CHECK(is_completed IN (0, 1)),
      completed_at TEXT NOT NULL DEFAULT '',
      UNIQUE(schedule_id, testament),
      FOREIGN KEY(schedule_id) REFERENCES reading_schedule(id) ON DELETE CASCADE
    );`,
    `CREATE TABLE IF NOT EXISTS reflections (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      schedule_id INTEGER NOT NULL,
      testament TEXT NOT NULL CHECK(testament IN ('oldTestament', 'newTestament')),
      content TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(schedule_id, testament),
      FOREIGN KEY(schedule_id) REFERENCES reading_schedule(id) ON DELETE CASCADE
    );`,
    `CREATE TABLE IF NOT EXISTS app_settings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      setting_key TEXT NOT NULL UNIQUE,
      setting_value TEXT NOT NULL DEFAULT ''
    );`,
    `CREATE INDEX IF NOT EXISTS idx_schedule_date ON reading_schedule(reading_date);`,
    `CREATE INDEX IF NOT EXISTS idx_progress_schedule ON reading_progress(schedule_id);`,
    `CREATE INDEX IF NOT EXISTS idx_reflections_schedule ON reflections(schedule_id);`,
  ];

  Agape.schema = {
    DB_NAME: 'agape',
    DB_VERSION: 2,
    SCHEMA_STATEMENTS,
  };
})();
