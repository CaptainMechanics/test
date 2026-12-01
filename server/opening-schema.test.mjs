import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { upgradeOpeningSchema } from './opening-schema.mjs';

test('opening migration backs up first, preserves balances and original rows, and upgrades only once', async () => {
  const temp = await mkdtemp(path.join(tmpdir(), 'sugar-opening-migration-'));
  const db = new DatabaseSync(path.join(temp, 'inventory.sqlite'));
  try {
    db.exec(`CREATE TABLE brands(id TEXT PRIMARY KEY, name TEXT, created_at TEXT);
      CREATE TABLE stocks(brand_id TEXT PRIMARY KEY, quantity REAL, weight_mg INTEGER);
      CREATE TABLE inventory_changes(id TEXT PRIMARY KEY, brand_id TEXT, type TEXT, weight_mg INTEGER, operator TEXT, note TEXT, created_at TEXT);
      INSERT INTO brands VALUES ('opening', '有期初品牌', '2026-12-01 09:00'), ('normal', '普通品牌', '2026-12-01 09:00'), ('legacy', '待确认品牌', '2026-12-01 09:00'), ('inconsistent', '需核对品牌', '2026-12-01 09:00'), ('manual', '手工备注品牌', '2026-12-01 09:00');
      INSERT INTO stocks VALUES ('opening', 70, 70000000), ('normal', 3, 3000000), ('legacy', 9, NULL), ('inconsistent', 10, 10000000), ('manual', 4, 4000000);
      INSERT INTO inventory_changes VALUES
        ('initial', 'opening', 'increase', 100000000, '库存管理员', '添加品牌时登记的初始入库', '2026-12-01 09:00'),
        ('out', 'opening', 'decrease', 30000000, '库存管理员', '正常出库', '2026-12-01 10:00'),
        ('normal-in', 'normal', 'increase', 5000000, '历史操作人', '正常入库', '2026-12-01 09:00'),
        ('normal-out', 'normal', 'decrease', 2000000, '历史操作人', '正常出库', '2026-12-01 10:00'),
        ('legacy-in', 'legacy', 'increase', NULL, '历史操作人', '原单位待确认', '2026-12-01 09:00'),
        ('inconsistent-in', 'inconsistent', 'increase', 20000000, '历史操作人', '历史余额需核对', '2026-12-01 09:00'),
        ('manual-in', 'manual', 'increase', 4000000, '库存管理员', '添加品牌时登记的初始入库', '2026-12-01 10:00');`);
    const oldStocks = db.prepare('SELECT * FROM stocks ORDER BY brand_id').all();
    const oldRecords = db.prepare('SELECT * FROM inventory_changes ORDER BY id').all();
    await upgradeOpeningSchema(db, temp);
    const backups = await readdir(path.join(temp, 'backups'));
    assert.equal(backups.length, 1);
    const original = new DatabaseSync(path.join(temp, 'backups', backups[0]), { readOnly: true });
    try {
      assert.deepEqual(original.prepare('SELECT * FROM stocks ORDER BY brand_id').all(), oldStocks);
      assert.deepEqual(
        original.prepare('SELECT * FROM inventory_changes ORDER BY id').all(),
        oldRecords,
      );
      assert.equal(
        original
          .prepare('PRAGMA table_info(stocks)')
          .all()
          .some((column) => column.name === 'opening_weight_mg'),
        false,
      );
    } finally {
      original.close();
    }
    assert.deepEqual(
      db.prepare('SELECT brand_id, quantity, weight_mg FROM stocks ORDER BY brand_id').all(),
      oldStocks,
    );
    assert.deepEqual(
      db
        .prepare(
          'SELECT id, brand_id, type, weight_mg, operator, note, created_at FROM inventory_changes ORDER BY id',
        )
        .all(),
      oldRecords,
    );
    assert.equal(
      db.prepare("SELECT record_kind FROM inventory_changes WHERE id = 'initial'").get()
        .record_kind,
      'opening',
    );
    assert.equal(
      db.prepare("SELECT record_kind FROM inventory_changes WHERE id = 'manual-in'").get()
        .record_kind,
      'movement',
    );
    const opening = (id) =>
      db.prepare('SELECT opening_weight_mg FROM stocks WHERE brand_id = ?').get(id)
        .opening_weight_mg;
    assert.equal(opening('opening'), 100000000);
    assert.equal(opening('normal'), 0);
    assert.equal(opening('manual'), 0);
    assert.equal(opening('legacy'), null);
    assert.equal(opening('inconsistent'), null);
    await upgradeOpeningSchema(db, temp);
    assert.deepEqual(await readdir(path.join(temp, 'backups')), backups);
    assert.equal(opening('opening'), 100000000);
  } finally {
    db.close();
    await rm(temp, { recursive: true, force: true });
  }
});
