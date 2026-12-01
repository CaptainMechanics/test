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
  DEFAULT_WEIGHT_UNIT,
  WEIGHT_UNITS,
  formatWeight,
  toMilligrams,
  milligramsToDecimal,
  convertWeight,
  sumMilligrams,
} from '../shared/weight.mjs';
import { upgradeWeightSchema } from './weight-schema.mjs';

test('warehouse units convert exactly and display defaults to tonnes', () => {
  assert.equal(DEFAULT_WEIGHT_UNIT, 't');
  assert.equal(WEIGHT_UNITS[0].value, 't');
  assert.equal(formatWeight(1_000_000_000), '1 吨');
  assert.equal(formatWeight(1_000_000_000, 'kg'), '1,000 kg');
  assert.equal(formatWeight(1_000_000_000, 'jin'), '2,000 斤');
  assert.equal(formatWeight(1_000_000_000, 'g'), '1,000,000 g');
  // Low-level conversion defaults retain compatibility with existing kg data.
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
    await api(
      '/api/changes',
      'PATCH',
      { id: 'old-in', brand: '旧品牌', type: 'increase', quantity: '1', unit: 'kg' },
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
      { brand: '白糖重量测试', type: 'increase', quantity: '0.25', unit: 'kg' },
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
    assert.equal(
      inventory.brands.find((brand) => brand.name === '白糖重量测试').openingStockMg,
      500_000_000,
    );
    assert.equal(
      inventory.records.some((record) => record.note === '添加品牌时登记的初始入库'),
      false,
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
      'tonnes are the entry default and batch changes preserve row notes atomically',
      async () => {
        const brand = await api(
          '/api/brands',
          'POST',
          { name: '批量录入测试', initialQuantity: '1.25' },
          201,
        );
        assert.equal(brand.stockMg, 1_250_000_000);
        assert.equal(brand.openingStockMg, 1_250_000_000);
        assert.equal(
          (await api('/api/inventory')).records.some((record) => record.brand === brand.name),
          false,
        );
        const increased = await api(
          '/api/changes/batch',
          'POST',
          {
            brand: brand.name,
            type: 'increase',
            entries: [
              { quantity: '0.1', note: '第一车到货' },
              { quantity: '0.2', note: '第二车到货' },
            ],
          },
          201,
        );
        assert.equal(increased.count, 2);
        assert.equal(increased.weightMg, 300_000_000);
        let saved = await api('/api/inventory');
        assert.equal(saved.brands.find((item) => item.id === brand.id).stockMg, 1_550_000_000);
        const batchRecords = saved.records.filter(
          (record) =>
            record.brand === brand.name &&
            record.createdAt === increased.createdAt &&
            record.note !== '添加品牌时登记的初始入库',
        );
        assert.equal(batchRecords.length, 2);
        for (const [quantity, note] of [
          ['0.1', '第一车到货'],
          ['0.2', '第二车到货'],
        ]) {
          const record = batchRecords.find((item) => item.note === note);
          assert.equal(record.enteredQuantity, quantity);
          assert.equal(record.enteredUnit, 't');
          assert.equal(record.weightMg, toMilligrams(quantity, 't'));
        }
        const single = await api(
          '/api/changes',
          'POST',
          { brand: brand.name, type: 'increase', quantity: '0.05' },
          201,
        );
        assert.equal(single.weightMg, 50_000_000);
        await api(
          '/api/changes/batch',
          'POST',
          {
            brand: brand.name,
            type: 'decrease',
            unit: 'jin',
            entries: [
              { quantity: '1000', note: '门店甲' },
              { quantity: '2000', note: '门店乙' },
            ],
          },
          201,
        );
        saved = await api('/api/inventory');
        assert.equal(saved.brands.find((item) => item.id === brand.id).stockMg, 100_000_000);
        assert.equal(saved.records.find((record) => record.note === '门店乙').enteredUnit, 'jin');

        for (const [payload, status] of [
          [{ entries: [] }, 400],
          [{ entries: null }, 400],
          [{ entries: [{ quantity: '0.01' }, { quantity: '0' }] }, 400],
          [{ entries: [{ quantity: '0.01' }, null] }, 400],
          [{ entries: [{ quantity: '0.01' }, { quantity: '-1' }] }, 400],
          [{ entries: [{ quantity: '0.01' }, { quantity: '0.01', note: 'a'.repeat(81) }] }, 400],
          [{ unit: 'g', entries: [{ quantity: '1' }, { quantity: '0.0001' }] }, 400],
          [{ unit: 'bag', entries: [{ quantity: '1' }] }, 400],
          [{ type: 'invalid', entries: [{ quantity: '1' }] }, 400],
          [{ brand: '不存在的批量品牌', entries: [{ quantity: '1' }] }, 404],
          [{ type: 'decrease', entries: [{ quantity: '0.06' }, { quantity: '0.06' }] }, 409],
          [
            { unit: 'kg', entries: [{ quantity: '9007199254.740991' }, { quantity: '0.000001' }] },
            400,
          ],
          [{ unit: 'kg', entries: [{ quantity: '9007199254.740991' }] }, 400],
        ]) {
          await api(
            '/api/changes/batch',
            'POST',
            { brand: brand.name, type: 'increase', ...payload },
            status,
          );
          const unchanged = await api('/api/inventory');
          assert.deepEqual(unchanged.brands, saved.brands);
          assert.deepEqual(unchanged.records, saved.records);
        }
        const rowError = await api(
          '/api/changes/batch',
          'POST',
          {
            brand: brand.name,
            type: 'increase',
            entries: [{ quantity: '0.01' }, { quantity: '0' }],
          },
          400,
        );
        assert.match(rowError.message, /第 2 行/);
        await stop(child);
        child = await start();
        const persisted = await api('/api/inventory');
        assert.deepEqual(persisted.brands, saved.brands);
        assert.deepEqual(persisted.records, saved.records);
        await api(
          '/api/changes/batch',
          'POST',
          {
            brand: brand.name,
            type: 'decrease',
            entries: [
              { quantity: '0.03', note: '出库一' },
              { quantity: '0.07', note: '出库二' },
            ],
          },
          201,
        );
        assert.equal(
          (await api('/api/inventory')).brands.find((item) => item.id === brand.id).stockMg,
          0,
        );
        await api('/api/brands', 'DELETE', { id: brand.id });
        inventory = await api('/api/inventory');
      },
    );

    await t.test(
      'opening stock edits recompute the current balance without creating movement records',
      async () => {
        const before = await api('/api/inventory');
        const brand = await api(
          '/api/brands',
          'POST',
          { name: '期初总库存测试', initialQuantity: '10' },
          201,
        );
        let saved = await api('/api/inventory');
        assert.equal(brand.stockMg, 10_000_000_000);
        assert.equal(brand.openingStockMg, 10_000_000_000);
        assert.deepEqual(saved.records, before.records);
        await api(
          '/api/changes',
          'POST',
          { brand: brand.name, type: 'increase', quantity: '2', note: '正常入库' },
          201,
        );
        await api(
          '/api/changes',
          'POST',
          { brand: brand.name, type: 'decrease', quantity: '3', note: '正常出库' },
          201,
        );
        saved = await api('/api/inventory');
        const movements = saved.records;
        assert.equal(saved.brands.find((item) => item.id === brand.id).stockMg, 9_000_000_000);
        await api('/api/brands/opening-stock', 'PATCH', { id: brand.id, quantity: '15' });
        saved = await api('/api/inventory');
        assert.equal(saved.brands.find((item) => item.id === brand.id).stockMg, 14_000_000_000);
        assert.equal(
          saved.brands.find((item) => item.id === brand.id).openingStockMg,
          15_000_000_000,
        );
        assert.deepEqual(saved.records, movements);
        await api('/api/brands/opening-stock', 'PATCH', {
          id: brand.id,
          quantity: '15000',
          unit: 'kg',
        });
        assert.deepEqual((await api('/api/inventory')).records, movements);
        for (const [values, status] of [
          [{ quantity: '0' }, 409],
          [{ quantity: '-1' }, 400],
          [{ quantity: '0.0000000001' }, 400],
          [{ quantity: '9007199.254740992' }, 400],
          [{ unit: 'bag' }, 400],
          [{ id: 'not-found' }, 404],
          [{ id: '' }, 400],
        ]) {
          await api(
            '/api/brands/opening-stock',
            'PATCH',
            { id: brand.id, quantity: '1', ...values },
            status,
          );
          const unchanged = await api('/api/inventory');
          assert.deepEqual(unchanged.brands, saved.brands);
          assert.deepEqual(unchanged.records, saved.records);
        }
        await stop(child);
        child = await start();
        assert.deepEqual((await api('/api/inventory')).brands, saved.brands);
        await api(
          '/api/changes',
          'POST',
          { brand: brand.name, type: 'increase', quantity: '1' },
          201,
        );
        const balanced = await api('/api/inventory');
        assert.equal(balanced.brands.find((item) => item.id === brand.id).stockMg, 15_000_000_000);
        await api('/api/brands/opening-stock', 'PATCH', { id: brand.id, quantity: '0' });
        const zero = await api('/api/inventory');
        assert.equal(zero.brands.find((item) => item.id === brand.id).stockMg, 0);
        assert.deepEqual(zero.records, balanced.records);
        await api('/api/brands', 'DELETE', { id: brand.id });
        inventory = await api('/api/inventory');
      },
    );

    await t.test(
      'record edits apply exact stock differences, preserve dates and roll back both brands on failure',
      async () => {
        const source = await api('/api/brands', 'POST', { name: '编辑来源品牌' }, 201);
        const target = await api('/api/brands', 'POST', { name: '编辑目标品牌' }, 201);
        for (const [brand, quantity, note] of [
          [source.name, '5', '待编辑入库'],
          [source.name, '2', '另一笔入库'],
          [target.name, '4', '目标品牌入库'],
        ]) {
          await api('/api/changes', 'POST', { brand, type: 'increase', quantity, note }, 201);
        }
        let saved = await api('/api/inventory');
        let incoming = saved.records.find((record) => record.note === '待编辑入库');
        const originalTime = incoming.createdAt;
        const originalOperator = incoming.operator;
        const originalCount = saved.records.length;
        async function edit(record, values) {
          return api('/api/changes', 'PATCH', {
            id: record.id,
            brand: record.brand,
            type: record.type,
            quantity: record.enteredQuantity,
            unit: record.enteredUnit,
            note: record.note,
            ...values,
          });
        }
        await edit(incoming, { quantity: '4', note: '入库更正' });
        saved = await api('/api/inventory');
        assert.equal(saved.brands.find((brand) => brand.id === source.id).stockMg, 6_000_000_000);
        incoming = saved.records.find((record) => record.id === incoming.id);
        assert.equal(incoming.createdAt, originalTime);
        assert.equal(incoming.operator, originalOperator);
        assert.equal(saved.records.length, originalCount);
        await edit(incoming, { quantity: '4000', unit: 'kg', note: '换单位不重复记账' });
        saved = await api('/api/inventory');
        assert.equal(saved.brands.find((brand) => brand.id === source.id).stockMg, 6_000_000_000);
        assert.equal(saved.records.find((record) => record.id === incoming.id).enteredUnit, 'kg');
        await api(
          '/api/changes',
          'POST',
          { brand: source.name, type: 'decrease', quantity: '1', note: '待编辑出库' },
          201,
        );
        let outgoing = (await api('/api/inventory')).records.find(
          (record) => record.note === '待编辑出库',
        );
        await edit(outgoing, { quantity: '2' });
        saved = await api('/api/inventory');
        assert.equal(saved.brands.find((brand) => brand.id === source.id).stockMg, 4_000_000_000);
        outgoing = saved.records.find((record) => record.id === outgoing.id);
        await edit(outgoing, { type: 'increase' });
        saved = await api('/api/inventory');
        assert.equal(saved.brands.find((brand) => brand.id === source.id).stockMg, 8_000_000_000);
        outgoing = saved.records.find((record) => record.id === outgoing.id);
        await edit(outgoing, { brand: target.name });
        saved = await api('/api/inventory');
        assert.equal(saved.brands.find((brand) => brand.id === source.id).stockMg, 6_000_000_000);
        assert.equal(saved.brands.find((brand) => brand.id === target.id).stockMg, 6_000_000_000);
        incoming = saved.records.find((record) => record.id === incoming.id);
        await edit(incoming, { quantity: '1', unit: 't' });
        await api(
          '/api/changes',
          'POST',
          { brand: source.name, type: 'decrease', quantity: '2.5' },
          201,
        );
        incoming = (await api('/api/inventory')).records.find(
          (record) => record.id === incoming.id,
        );
        await edit(incoming, { quantity: '0.75', note: '差额仍可用' });
        saved = await api('/api/inventory');
        assert.equal(saved.brands.find((brand) => brand.id === source.id).stockMg, 250_000_000);
        incoming = saved.records.find((record) => record.id === incoming.id);
        for (const [values, status] of [
          [{ quantity: '0.1' }, 409],
          [{ brand: target.name, quantity: '2' }, 409],
          [{ quantity: '9007199.254740992' }, 400],
          [{ quantity: '0' }, 400],
          [{ quantity: '-1' }, 400],
          [{ quantity: '0.0000000001' }, 400],
          [{ note: 'a'.repeat(81) }, 400],
          [{ brand: '不存在的品牌' }, 404],
          [{ id: 'not-found' }, 404],
          [{ id: '' }, 400],
          [{ type: 'invalid' }, 400],
        ]) {
          await api(
            '/api/changes',
            'PATCH',
            {
              id: incoming.id,
              brand: incoming.brand,
              type: incoming.type,
              quantity: incoming.enteredQuantity,
              unit: incoming.enteredUnit,
              note: incoming.note,
              ...values,
            },
            status,
          );
          const unchanged = await api('/api/inventory');
          assert.deepEqual(unchanged.brands, saved.brands);
          assert.deepEqual(unchanged.records, saved.records);
        }
        await stop(child);
        child = await start();
        const persisted = await api('/api/inventory');
        assert.deepEqual(persisted.brands, saved.brands);
        assert.deepEqual(persisted.records, saved.records);
        for (const brand of [source, target]) {
          const current = persisted.brands.find((item) => item.id === brand.id);
          await api(
            '/api/changes',
            'POST',
            {
              brand: brand.name,
              type: 'decrease',
              quantity: milligramsToDecimal(current.stockMg, 't'),
            },
            201,
          );
          await api('/api/brands', 'DELETE', { id: brand.id });
        }
        inventory = await api('/api/inventory');
      },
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
