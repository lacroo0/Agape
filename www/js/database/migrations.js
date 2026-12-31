/** Versioned SQLite schema migrations. */
window.Agape = window.Agape || {};

(() => {
  const { SCHEMA_STATEMENTS } = Agape.schema;

  const MIGRATIONS = [
    {
      version: 1,
      description: 'Initial Agape schema (schedule, progress, reflections, settings)',
      statements: SCHEMA_STATEMENTS,
    },
    {
      version: 2,
      description: 'Add title column to reflections',
      statements: [
        "ALTER TABLE reflections ADD COLUMN title TEXT NOT NULL DEFAULT '';",
      ],
    },
  ];

  /**
   * Runs pending migrations inside transactions.
   * @param {{ execute: (sql: string) => Promise<void>, query: (sql: string, params?: any[]) => Promise<any[]>, run: (sql: string, params?: any[]) => Promise<any>, transaction: (fn: () => Promise<void>) => Promise<void> }} driver
   */
  async function runMigrations(driver) {
    await driver.execute(SCHEMA_STATEMENTS[0]);
    const rows = await driver.query('SELECT COALESCE(MAX(version), 0) AS current_version FROM schema_migrations;');
    const currentVersion = Number(rows?.[0]?.current_version || 0);

    for (const migration of MIGRATIONS) {
      if (migration.version <= currentVersion) continue;
      await driver.transaction(async () => {
        for (const sql of migration.statements) {
          await driver.execute(sql);
        }
        await driver.run(
          'INSERT OR REPLACE INTO schema_migrations (version, applied_at) VALUES (?, ?);',
          [migration.version, new Date().toISOString()],
        );
      });
    }
  }

  Agape.migrations = { MIGRATIONS, runMigrations };
})();
