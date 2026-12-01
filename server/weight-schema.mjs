import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { backup } from 'node:sqlite';

export async function upgradeWeightSchema(database, dataDirectory) {
  const changes = [];
  for (const [table, columns] of Object.entries({
    stocks: { weight_mg: 'INTEGER CHECK(weight_mg >= 0)' },
    inventory_changes: {
      weight_mg: 'INTEGER CHECK(weight_mg > 0)',
      entered_amount: 'TEXT',
      entered_unit: 'TEXT',
    },
  })) {
    const present = new Set(
      database
        .prepare(`PRAGMA table_info(${table})`)
        .all()
        .map((row) => row.name),
    );
    for (const [column, definition] of Object.entries(columns)) {
      if (!present.has(column))
        changes.push(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
  }
  if (!changes.length) return;
  const backupDirectory = path.join(dataDirectory, 'backups');
  mkdirSync(backupDirectory, { recursive: true });
  const backupPath = path.join(backupDirectory, `before-weight-upgrade-${randomUUID()}.sqlite`);
  await backup(database, backupPath);
  database.exec('BEGIN IMMEDIATE');
  try {
    for (const change of changes) database.exec(change);
    database.exec(`UPDATE stocks SET weight_mg = 0 WHERE quantity = 0 AND NOT EXISTS (
      SELECT 1 FROM inventory_changes c WHERE c.brand_id = stocks.brand_id
    )`);
    database.exec('COMMIT');
  } catch (error) {
    database.exec('ROLLBACK');
    throw error;
  }
  console.log(`重量功能升级前的数据库已备份：${backupPath}`);
}
