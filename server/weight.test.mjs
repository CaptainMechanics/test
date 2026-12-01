import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawn } from 'node:child_process';
import { createSocket } from 'node:dgram';
import { once } from 'node:events';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import {
  toMilligrams,
  milligramsToDecimal,
  convertWeight,
  sumMilligrams,
} from '../shared/weight.mjs';
import { upgradeWeightSchema } from './weight-schema.mjs';

test('default kg and warehouse units convert exactly', () => {
  assert.equal(toMilligrams('1'), 1_000_000);
  assert.equal(toMilligrams('1', 't'), 1_000_000_000);
  assert.equal(toMilligrams('2', 'jin'), 1_000_000);
  assert.equal(toMilligrams('1000', 'g'), 1_000_000);
  assert.equal(convertWeight('0.125', 't', 'kg'), '125');
  assert.equal(convertWeight('500', 'jin', 'kg'), '250');
  assert.equal(convertWeight('250', 'g', 'kg'), '0.25');
});

test('decimal weights retain exact milligram precision', () => {
  assert.equal(toMilligrams('0.001', 'g'), 1);
  assert.equal(toMilligrams(1e-9, 't'), 1);
  assert.equal(milligramsToDecimal(1, 'kg'), '0.000001');
  assert.equal(milligramsToDecimal(1, 'jin'), '0.000002');
  assert.equal(convertWeight('1.000001', 'kg', 'g'), '1000.001');
});

test('invalid, negative, sub-milligram and excessive weights are rejected', () => {
  for (const value of ['', '-1', 'NaN', 'Infinity', 'abc'])
    assert.throws(() => toMilligrams(value));
  assert.throws(() => toMilligrams('1', 'bag'));
  assert.throws(() => toMilligrams('0.0001', 'g'));
  assert.throws(() => toMilligrams('999999999999', 't'));
  assert.equal(toMilligrams('0'), 0);
});

test('combined totals use integers without floating-point accumulation', () => {
  assert.equal(sumMilligrams([toMilligrams('0.1'), toMilligrams('0.2'), null]), 300000n);
  assert.equal(
    milligramsToDecimal(sumMilligrams([Number.MAX_SAFE_INTEGER, 1]), 'kg'),
    '9007199254.740992',
  );
});

test(
  'old data is backed up before migration, units are explicitly confirmed, and direct weight entries persist',
  { timeout: 30000 },
  async (t) => {
    const temp = await mkdtemp(path.join(tmpdir(), 'sugar-weight-regression-'));
    const databasePath = path.join(temp, 'inventory.sqlite');
    let db = new DatabaseSync(databasePath);
    db.exec(`CREATE TABLE brands(id TEXT PRIMARY KEY, name TEXT NOT NULL COLLATE NOCASE UNIQUE, status TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE stocks(brand_id TEXT PRIMARY KEY REFERENCES brands(id), quantity INTEGER NOT NULL CHECK(quantity >= 0), updated_at TEXT NOT NULL);
    CREATE TABLE inventory_changes(id TEXT PRIMARY KEY, brand_id TEXT NOT NULL REFERENCES brands(id), brand_name TEXT NOT NULL, type TEXT NOT NULL, quantity INTEGER NOT NULL CHECK(quantity > 0), created_at TEXT NOT NULL, operator TEXT NOT NULL, note TEXT NOT NULL DEFAULT '');
    INSERT INTO brands VALUES('legacy','旧品牌','active','2026-11-30 09:00');
    INSERT INTO stocks VALUES('legacy',3,'2026-11-30 10:00');
    INSERT INTO inventory_changes VALUES('old-in','legacy','旧品牌','increase',5,'2026-11-30 09:00','旧操作人','旧备注');
    INSERT INTO inventory_changes VALUES('old-out','legacy','旧品牌','decrease',2,'2026-11-30 10:00','旧操作人','旧备注');`);
    await upgradeWeightSchema(db, temp);
    assert.equal(db.prepare('SELECT quantity FROM stocks').get().quantity, 3);
    assert.equal(db.prepare('SELECT weight_mg FROM stocks').get().weight_mg, null);
    const backups = await readdir(path.join(temp, 'backups'));
    assert.equal(backups.length, 1);
    const backup = new DatabaseSync(path.join(temp, 'backups', backups[0]), { readOnly: true });
    assert.equal(backup.prepare('SELECT quantity FROM stocks').get().quantity, 3);
    assert.ok(
      !backup
        .prepare('PRAGMA table_info(stocks)')
        .all()
        .some((column) => column.name === 'weight_mg'),
    );
    backup.close();
    db.close();

    const ntp = createSocket('udp4');
    const epoch = Date.parse('2026-12-01T00:00:00Z');
    const started = performance.now();
    ntp.on('message', (request, remote) => {
      const packet = Buffer.alloc(48);
      packet[0] = 0x24;
      packet[1] = 1;
      request.copy(packet, 24, 40, 48);
      const now = epoch + performance.now() - started;
      for (const offset of [32, 40]) {
        packet.writeUInt32BE((Math.floor(now / 1000) + 2208988800) >>> 0, offset);
        packet.writeUInt32BE(Math.floor(((now % 1000) / 1000) * 2 ** 32), offset + 4);
      }
      ntp.send(packet, remote.port, remote.address);
    });
    ntp.bind(0, '127.0.0.1');
    await once(ntp, 'listening');
    const children = [];
    let base;
    async function stop(child) {
      if (child.exitCode === null && child.signalCode === null) {
        const done = once(child, 'exit');
        child.kill();
        await done;
      }
    }
    t.after(async () => {
      for (const child of children) await stop(child);
      await new Promise((resolve) => ntp.close(resolve));
      await rm(temp, { recursive: true, force: true });
    });
    async function start() {
      const child = spawn(
        process.execPath,
        [fileURLToPath(new URL('./local-server.mjs', import.meta.url))],
        {
          env: {
            ...process.env,
            INVENTORY_PORT: '0',
            INVENTORY_DATA_DIR: temp,
            INVENTORY_NTP_SERVERS: '127.0.0.1',
            INVENTORY_NTP_PORT: String(ntp.address().port),
          },
          windowsHide: true,
          stdio: ['ignore', 'pipe', 'pipe'],
        },
      );
      children.push(child);
      let output = '';
      let error;
      child.stdout.on('data', (data) => {
        output += data;
      });
      child.stderr.on('data', (data) => {
        output += data;
      });
      child.on('error', (cause) => {
        error = cause;
      });
      for (let i = 0; i < 100; i++) {
        if (error) throw error;
        if (child.exitCode !== null) throw new Error(output);
        const match = output.match(/http:\/\/127\.0\.0\.1:(\d+)/);
        if (match) {
          base = `http://127.0.0.1:${match[1]}`;
          return child;
        }
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      throw new Error(`Server startup timed out: ${output}`);
    }
    async function api(route, method = 'GET', body, status = 200) {
      const response = await fetch(`${base}${route}`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      const result = await response.json();
      assert.equal(response.status, status, JSON.stringify(result));
      return result;
    }
    let child = await start();
    let inventory = await api('/api/inventory');
    assert.equal(inventory.brands[0].stockMg, null);
    const legacyDelete = await api('/api/brands', 'DELETE', { id: 'legacy' }, 409);
    assert.match(legacyDelete.message, /单位待确认/);
    await api(
      '/api/changes',
      'POST',
      { brand: '旧品牌', type: 'increase', quantity: '1', unit: 'kg' },
      409,
    );
    await api('/api/brands/weight-unit', 'PATCH', { name: '旧品牌', unit: 't' });
    inventory = await api('/api/inventory');
    assert.equal(inventory.brands[0].stock, 3000);
    assert.equal(inventory.brands[0].stockMg, 3_000_000_000);
    assert.equal(
      inventory.records.find((record) => record.id === 'old-in').weightMg,
      5_000_000_000,
    );
    assert.equal(
      inventory.records.find((record) => record.id === 'old-in').createdAt,
      '2026-11-30 09:00',
    );
    assert.equal(inventory.records.find((record) => record.id === 'old-in').enteredUnit, 't');
    await api(
      '/api/brands',
      'POST',
      { name: '白糖重量测试', initialQuantity: '0.5', unit: 't' },
      201,
    );
    await api(
      '/api/changes',
      'POST',
      { brand: '白糖重量测试', type: 'increase', quantity: '0.25' },
      201,
    );
    await api(
      '/api/changes',
      'POST',
      { brand: '白糖重量测试', type: 'decrease', quantity: '500', unit: 'jin' },
      201,
    );
    await api(
      '/api/changes',
      'POST',
      { brand: '白糖重量测试', type: 'decrease', quantity: '250', unit: 'g' },
      201,
    );
    await api(
      '/api/changes',
      'POST',
      { brand: '白糖重量测试', type: 'decrease', quantity: '0.125', unit: 't' },
      201,
    );
    await api(
      '/api/changes',
      'POST',
      { brand: '白糖重量测试', type: 'increase', quantity: '0.001', unit: 'g' },
      201,
    );
    inventory = await api('/api/inventory');
    assert.equal(
      inventory.brands.find((brand) => brand.name === '白糖重量测试').stockMg,
      125_000_001,
    );
    assert.ok(
      inventory.records.some(
        (record) => record.note === '添加品牌时登记的初始入库' && record.weightMg === 500_000_000,
      ),
    );
    for (const [quantity, unit] of [
      ['0', 'kg'],
      ['-1', 'kg'],
      ['1', 'bag'],
      ['0.0001', 'g'],
    ]) {
      await api(
        '/api/changes',
        'POST',
        { brand: '白糖重量测试', type: 'increase', quantity, unit },
        400,
      );
    }
    await api(
      '/api/changes',
      'POST',
      { brand: '白糖重量测试', type: 'decrease', quantity: '126', unit: 'kg' },
      409,
    );
    await stop(child);
    child = await start();
    inventory = await api('/api/inventory');
    assert.equal(
      inventory.brands.find((brand) => brand.name === '白糖重量测试').stockMg,
      125_000_001,
    );
    assert.equal(
      inventory.records.find((record) => record.id === 'old-out').createdAt,
      '2026-11-30 10:00',
    );

    await t.test(
      'brand deletion requires exact zero and physically removes only its own data',
      async () => {
        const brand = inventory.brands.find((item) => item.name === '白糖重量测试');
        const keptBrand = inventory.brands.find((item) => item.id === 'legacy');
        const keptRecords = inventory.records.filter((record) => record.brand === '旧品牌');
        await api('/api/brands', 'DELETE', {}, 400);
        await api('/api/brands', 'DELETE', { id: 'not-found' }, 404);
        const rejected = await api('/api/brands', 'DELETE', { id: brand.id }, 409);
        assert.match(rejected.message, /库存未清空/);
        const afterRejectedDelete = await api('/api/inventory');
        assert.deepEqual(afterRejectedDelete.brands, inventory.brands);
        assert.deepEqual(afterRejectedDelete.records, inventory.records);

        await api(
          '/api/changes',
          'POST',
          {
            brand: brand.name,
            type: 'decrease',
            quantity: '125',
            unit: 'kg',
          },
          201,
        );
        // Even the smallest supported nonzero stock must block deletion.
        assert.equal(
          (await api('/api/inventory')).brands.find((item) => item.id === brand.id).stockMg,
          1,
        );
        await api('/api/brands', 'DELETE', { id: brand.id }, 409);
        await api(
          '/api/changes',
          'POST',
          {
            brand: brand.name,
            type: 'decrease',
            quantity: '0.001',
            unit: 'g',
          },
          201,
        );
        await api('/api/brands', 'DELETE', { id: brand.id });
        inventory = await api('/api/inventory');
        assert.equal(
          inventory.brands.some((item) => item.id === brand.id),
          false,
        );
        assert.equal(
          inventory.records.some((record) => record.brand === brand.name),
          false,
        );
        assert.deepEqual(
          inventory.brands.find((item) => item.id === 'legacy'),
          keptBrand,
        );
        assert.deepEqual(inventory.records, keptRecords);

        // Old inactive brands can also be permanently deleted after stock is cleared.
        const recreated = await api('/api/brands', 'POST', { name: brand.name }, 201);
        assert.notEqual(recreated.id, brand.id);
        await api('/api/brands', 'DELETE', { id: brand.id }, 404);
        db = new DatabaseSync(databasePath);
        db.prepare("UPDATE brands SET status = 'inactive' WHERE id = ?").run(recreated.id);
        db.close();
        await api(
          '/api/changes',
          'POST',
          {
            brand: recreated.name,
            type: 'increase',
            quantity: '0.1',
            unit: 'kg',
          },
          201,
        );
        await api('/api/brands', 'DELETE', { id: recreated.id }, 409);
        await api(
          '/api/changes',
          'POST',
          {
            brand: recreated.name,
            type: 'decrease',
            quantity: '100',
            unit: 'g',
          },
          201,
        );
        await api('/api/brands', 'DELETE', { id: recreated.id });
        const preflight = await fetch(`${base}/api/brands`, {
          method: 'OPTIONS',
          headers: { Origin: 'http://localhost:8000' },
        });
        assert.match(preflight.headers.get('access-control-allow-methods'), /DELETE/);

        await stop(child);
        db = new DatabaseSync(databasePath, { readOnly: true });
        for (const table of ['stocks', 'inventory_changes']) {
          assert.equal(
            db.prepare(`SELECT COUNT(*) AS count FROM ${table} WHERE brand_id = ?`).get(brand.id)
              .count,
            0,
          );
        }
        assert.equal(
          db.prepare('SELECT COUNT(*) AS count FROM brands WHERE id = ?').get(brand.id).count,
          0,
        );
        assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
        db.close();
        child = await start();
        const persisted = await api('/api/inventory');
        assert.equal(persisted.brands.length, 1);
        assert.deepEqual(persisted.records, keptRecords);
      },
    );

    await t.test(
      'server decimal entries reach exact zero and overflow never changes saved stock',
      async () => {
        const brand = await api('/api/brands', 'POST', { name: '小数精度回归' }, 201);
        for (let cycle = 0; cycle < 10; cycle++) {
          await api(
            '/api/changes',
            'POST',
            {
              brand: brand.name,
              type: 'increase',
              quantity: '0.1',
              unit: 'kg',
              stockMg: 999,
            },
            201,
          );
          await api(
            '/api/changes',
            'POST',
            {
              brand: brand.name,
              type: 'increase',
              quantity: '0.2',
              unit: 'kg',
              stockMg: 999,
            },
            201,
          );
          const increased = await api('/api/inventory');
          assert.equal(increased.brands.find((item) => item.id === brand.id).stockMg, 300_000);
          await api(
            '/api/changes',
            'POST',
            {
              brand: brand.name,
              type: 'decrease',
              quantity: '0.3',
              unit: 'kg',
              stockMg: 999,
            },
            201,
          );
          const decreased = await api('/api/inventory');
          assert.equal(decreased.brands.find((item) => item.id === brand.id).stockMg, 0);
        }
        await api(
          '/api/changes',
          'POST',
          {
            brand: brand.name,
            type: 'increase',
            quantity: '9007199254.740991',
            unit: 'kg',
          },
          201,
        );
        const beforeOverflow = await api('/api/inventory');
        assert.equal(
          beforeOverflow.brands.find((item) => item.id === brand.id).stockMg,
          Number.MAX_SAFE_INTEGER,
        );
        await api(
          '/api/changes',
          'POST',
          {
            brand: brand.name,
            type: 'increase',
            quantity: '0.001',
            unit: 'g',
          },
          400,
        );
        await api(
          '/api/changes',
          'POST',
          {
            brand: brand.name,
            type: 'increase',
            quantity: '0.0001',
            unit: 'g',
          },
          400,
        );
        const afterOverflow = await api('/api/inventory');
        assert.deepEqual(afterOverflow.brands, beforeOverflow.brands);
        assert.deepEqual(afterOverflow.records, beforeOverflow.records);
        await stop(child);
        child = await start();
        assert.deepEqual((await api('/api/inventory')).brands, beforeOverflow.brands);
        await api(
          '/api/changes',
          'POST',
          {
            brand: brand.name,
            type: 'decrease',
            quantity: '9007199254.740991',
            unit: 'kg',
          },
          201,
        );
        await api('/api/brands', 'DELETE', { id: brand.id });
      },
    );
  },
);
