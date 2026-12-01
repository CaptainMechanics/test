import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { backup } from 'node:sqlite';

export async function upgradeOpeningSchema(database, dataDirectory) {
  const changes = [];
  for (const [table, columns] of Object.entries({
    stocks: { opening_weight_mg: 'INTEGER CHECK(opening_weight_mg >= 0)' },
    inventory_changes: {
      record_kind: "TEXT NOT NULL DEFAULT 'movement' CHECK(record_kind IN ('movement', 'opening'))",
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
  const backupPath = path.join(backupDirectory, `before-opening-upgrade-${randomUUID()}.sqlite`);
  await backup(database, backupPath);
  database.exec('BEGIN IMMEDIATE');
  try {
    for (const change of changes) database.exec(change);
    // Retain old system-created opening rows for recovery, but exclude them from movements.
    database.exec(`UPDATE inventory_changes SET record_kind = 'opening'
      WHERE type = 'increase' AND operator = '库存管理员' AND note = '添加品牌时登记的初始入库'
      AND EXISTS (SELECT 1 FROM brands b WHERE b.id = inventory_changes.brand_id AND b.created_at = inventory_changes.created_at)
      AND rowid = (SELECT MIN(c.rowid) FROM inventory_changes c WHERE c.brand_id = inventory_changes.brand_id)`);
    const brands = database.prepare('SELECT brand_id, weight_mg FROM stocks').all();
    const readRecords = database.prepare(
      "SELECT type, weight_mg FROM inventory_changes WHERE brand_id = ? AND record_kind = 'movement'",
    );
    const update = database.prepare('UPDATE stocks SET opening_weight_mg = ? WHERE brand_id = ?');
    for (const brand of brands) {
      if (brand.weight_mg === null) continue;
      const records = readRecords.all(brand.brand_id);
      if (records.some((record) => record.weight_mg === null)) continue;
      const net = records.reduce(
        (sum, record) => sum + BigInt(record.weight_mg) * (record.type === 'increase' ? 1n : -1n),
        0n,
      );
      const opening = BigInt(brand.weight_mg) - net;
      if (opening >= 0n && opening <= BigInt(Number.MAX_SAFE_INTEGER))
        update.run(Number(opening), brand.brand_id);
    }
    database.exec('COMMIT');
  } catch (error) {
    database.exec('ROLLBACK');
    throw error;
  }
  console.log(`期初总库存功能升级前的数据库已备份：${backupPath}`);
}
