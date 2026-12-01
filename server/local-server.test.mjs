import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createSocket } from 'node:dgram';
import { once } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function freePort() {
  const probe = createServer();
  probe.listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const port = probe.address().port;
  await new Promise((resolve) => probe.close(resolve));
  return port;
}

async function stop(child) {
  if (child.exitCode === null && child.signalCode === null) {
    const done = once(child, 'exit');
    child.kill();
    await done;
  }
}

test(
  'API records use network Beijing time with a wrong computer date, preserve existing data, and reject offline writes',
  { timeout: 20000 },
  async (t) => {
    const temp = await mkdtemp(path.join(tmpdir(), 'inventory-network-time-'));
    const udp = createSocket('udp4');
    let online = true;
    const expectedTime = Date.parse('2026-11-30T16:00:01Z');
    const started = performance.now();
    udp.on('message', (request, remote) => {
      if (!online) return;
      const packet = Buffer.alloc(48);
      packet[0] = 0x24;
      packet[1] = 1;
      request.copy(packet, 24, 40, 48);
      const unixMs = expectedTime + performance.now() - started;
      for (const offset of [32, 40]) {
        packet.writeUInt32BE((Math.floor(unixMs / 1000) + 2_208_988_800) >>> 0, offset);
        packet.writeUInt32BE(Math.floor(((unixMs % 1000) / 1000) * 2 ** 32), offset + 4);
      }
      udp.send(packet, remote.port, remote.address);
    });
    udp.bind(0, '127.0.0.1');
    await once(udp, 'listening');
    const httpPort = await freePort();
    const preload = path.join(temp, 'wrong-computer-clock.mjs');
    await writeFile(
      preload,
      `const RealDate = Date;\nglobalThis.Date = class extends RealDate { constructor(...args) { super(...(args.length ? args : ['2001-01-01T00:00:00Z'])); } static now() { return RealDate.parse('2001-01-01T00:00:00Z'); } };\n`,
    );
    const children = [];
    t.after(async () => {
      for (const child of children) await stop(child);
      await new Promise((resolve) => udp.close(resolve));
      await rm(temp, { recursive: true, force: true });
    });
    async function start() {
      const child = spawn(
        process.execPath,
        [
          '--import',
          pathToFileURL(preload).href,
          path.join(projectRoot, 'server/local-server.mjs'),
        ],
        {
          cwd: projectRoot,
          windowsHide: true,
          env: {
            ...process.env,
            TZ: 'Pacific/Honolulu',
            INVENTORY_PORT: String(httpPort),
            INVENTORY_DATA_DIR: path.join(temp, 'data'),
            INVENTORY_NTP_SERVERS: '127.0.0.1',
            INVENTORY_NTP_PORT: String(udp.address().port),
          },
          stdio: ['ignore', 'pipe', 'pipe'],
        },
      );
      children.push(child);
      let logs = '';
      child.stdout.on('data', (data) => {
        logs += data;
      });
      child.stderr.on('data', (data) => {
        logs += data;
      });
      let error;
      child.on('error', (value) => {
        error = value;
      });
      for (let attempt = 0; attempt < 100; attempt++) {
        if (error) throw error;
        if (child.exitCode !== null) throw new Error(logs);
        try {
          if ((await fetch(`http://127.0.0.1:${httpPort}/api/health`)).ok) return child;
        } catch {}
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      throw new Error(`Server not ready: ${logs}`);
    }
    async function api(route, method = 'GET', body, status = 200) {
      const response = await fetch(`http://127.0.0.1:${httpPort}${route}`, {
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
    assert.equal(inventory.clock.currentDate, '2026-12-01');
    assert.equal(inventory.clock.currentMonth, '2026-12');
    assert.equal(inventory.clock.synchronized, true);
    const addedBrand = await api('/api/brands', 'POST', { name: '网络校时测试品牌' }, 201);
    assert.ok(addedBrand.createdAt.startsWith('2026-12-01 '));
    const addedChange = await api(
      '/api/changes',
      'POST',
      { brand: '网络校时测试品牌', type: 'increase', quantity: 12, unit: 'kg' },
      201,
    );
    assert.ok(addedChange.createdAt.startsWith('2026-12-01 '));
    await api(
      '/api/changes',
      'POST',
      { brand: '网络校时测试品牌', type: 'decrease', quantity: 5, unit: 'kg' },
      201,
    );
    inventory = await api('/api/inventory');
    assert.equal(inventory.brands[0].stock, 7);
    assert.equal(inventory.records.length, 2);
    assert.ok(inventory.records.every((record) => record.createdAt.startsWith('2026-12-01 ')));
    assert.ok(inventory.brands[0].createdAt.startsWith('2026-12-01 '));
    await stop(child);

    const db = new DatabaseSync(path.join(temp, 'data/inventory.sqlite'));
    const brand = db.prepare('SELECT id FROM brands').get();
    db.prepare(
      `INSERT INTO inventory_changes (id, brand_id, brand_name, type, quantity, created_at, operator, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      'legacy-record',
      brand.id,
      '网络校时测试品牌',
      'increase',
      1,
      '2026-11-30 23:59',
      '历史操作人',
      '保留原始时间',
    );
    db.close();
    child = await start();
    inventory = await api('/api/inventory');
    assert.equal(inventory.brands[0].stock, 7);
    assert.equal(inventory.records.length, 3);
    assert.equal(
      inventory.records.find((record) => record.id === 'legacy-record').createdAt,
      '2026-11-30 23:59',
    );
    await stop(child);

    online = false;
    await start();
    inventory = await api('/api/inventory');
    assert.equal(inventory.clock.synchronized, false);
    assert.equal(inventory.clock.currentDate, null);
    assert.equal(inventory.records.length, 3);
    await api('/api/brands', 'POST', { name: '不应保存的品牌' }, 503);
    await api(
      '/api/changes',
      'POST',
      { brand: '网络校时测试品牌', type: 'increase', quantity: 100 },
      503,
    );
    await api(
      '/api/changes/batch',
      'POST',
      {
        brand: '网络校时测试品牌',
        type: 'increase',
        entries: [{ quantity: '1', note: '离线不应保存' }, { quantity: '2' }],
      },
      503,
    );
    inventory = await api('/api/inventory');
    assert.equal(inventory.brands.length, 1);
    assert.equal(inventory.brands[0].stock, 7);
    assert.equal(inventory.records.length, 3);
  },
);
