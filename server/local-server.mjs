import { exec } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync, backup } from 'node:sqlite';
import { createNetworkClock } from './network-clock.mjs';
import { upgradeWeightSchema } from './weight-schema.mjs';
import { upgradeOpeningSchema } from './opening-schema.mjs';
import { DEFAULT_WEIGHT_UNIT, formatWeight, toMilligrams } from '../shared/weight.mjs';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDirectory = path.join(projectRoot, 'dist');
const dataDirectory = path.resolve(
  process.env.INVENTORY_DATA_DIR || path.join(projectRoot, 'data'),
);
const databasePath = path.join(dataDirectory, 'inventory.sqlite');
const port = Number(process.env.INVENTORY_PORT || 4171);
const serveDist = process.argv.includes('--serve-dist');
if (!Number.isInteger(port) || port < 0 || port > 65535) {
  console.error('INVENTORY_PORT 必须是 0 到 65535 之间的整数。');
  process.exit(1);
}
const maxBodyBytes = 1024 * 1024;
const networkClock = createNetworkClock({
  servers: process.env.INVENTORY_NTP_SERVERS?.split(',')
    .map((host) => host.trim())
    .filter(Boolean),
  port: Number(process.env.INVENTORY_NTP_PORT || 123),
});

if (serveDist && !existsSync(path.join(distDirectory, 'index.html'))) {
  console.error('找不到 dist/index.html，请先运行 yarn build。');
  process.exit(1);
}

mkdirSync(dataDirectory, { recursive: true });

const database = new DatabaseSync(databasePath);
database.exec(`
  PRAGMA foreign_keys = ON;
  PRAGMA journal_mode = DELETE;
  CREATE TABLE IF NOT EXISTS brands (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL COLLATE NOCASE UNIQUE,
    status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'inactive')),
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS stocks (
    brand_id TEXT PRIMARY KEY REFERENCES brands(id),
    quantity INTEGER NOT NULL DEFAULT 0 CHECK(quantity >= 0),
    updated_at TEXT NOT NULL,
    weight_mg INTEGER CHECK(weight_mg >= 0),
    opening_weight_mg INTEGER CHECK(opening_weight_mg >= 0)
  );
  CREATE TABLE IF NOT EXISTS inventory_changes (
    id TEXT PRIMARY KEY,
    brand_id TEXT NOT NULL REFERENCES brands(id),
    brand_name TEXT NOT NULL,
    type TEXT NOT NULL CHECK(type IN ('increase', 'decrease')),
    quantity INTEGER NOT NULL CHECK(quantity > 0),
    created_at TEXT NOT NULL,
    operator TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    weight_mg INTEGER CHECK(weight_mg > 0),
    entered_amount TEXT,
    entered_unit TEXT,
    record_kind TEXT NOT NULL DEFAULT 'movement' CHECK(record_kind IN ('movement', 'opening'))
  );
  CREATE INDEX IF NOT EXISTS inventory_changes_brand_id ON inventory_changes(brand_id);
  CREATE INDEX IF NOT EXISTS inventory_changes_created_at ON inventory_changes(created_at);
`);
await upgradeWeightSchema(database, dataDirectory);
await upgradeOpeningSchema(database, dataDirectory);

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function localTimestamp() {
  const clock = networkClock.getStatus();
  if (!clock.currentTime) throw new HttpError(503, clock.message);
  return clock.currentTime;
}

function readWeight(value, unit = 'kg', allowZero = false) {
  let amount;
  try {
    amount = toMilligrams(value, unit);
  } catch (error) {
    throw new HttpError(400, error.message);
  }
  if (!allowZero && amount === 0) throw new HttpError(400, '变动重量必须大于 0');
  return amount;
}

function sendJson(response, status, payload) {
  const origin = response.req?.headers?.origin;
  const allowedOrigin =
    origin === 'http://localhost:8000' ||
    origin === 'http://127.0.0.1:8000' ||
    origin === 'http://localhost:4171' ||
    origin === 'http://127.0.0.1:4171'
      ? origin
      : undefined;
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...(allowedOrigin ? { 'Access-Control-Allow-Origin': allowedOrigin } : {}),
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
  });
  response.end(JSON.stringify(payload));
}

function readJson(request) {
  return new Promise((resolve, reject) => {
    let body = '';
    request.setEncoding('utf8');
    request.on('data', (chunk) => {
      body += chunk;
      if (Buffer.byteLength(body) > maxBodyBytes) {
        reject(new HttpError(413, '请求内容过大'));
        request.destroy();
      }
    });
    request.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new HttpError(400, '请求内容不是有效 JSON'));
      }
    });
    request.on('error', reject);
  });
}

function withTransaction(action) {
  database.exec('BEGIN IMMEDIATE');
  try {
    const result = action();
    database.exec('COMMIT');
    return result;
  } catch (error) {
    database.exec('ROLLBACK');
    throw error;
  }
}

function getInventory() {
  const brands = database
    .prepare(
      `SELECT b.id, b.name, b.created_at AS createdAt,
              COALESCE(s.quantity, 0) AS stock, s.weight_mg AS stockMg, s.opening_weight_mg AS openingStockMg
       FROM brands b LEFT JOIN stocks s ON s.brand_id = b.id
       ORDER BY b.created_at DESC, b.rowid DESC`,
    )
    .all();
  const records = database
    .prepare(
      `SELECT id, brand_name AS brand, type, quantity, created_at AS createdAt, operator, note,
              weight_mg AS weightMg, entered_amount AS enteredQuantity, entered_unit AS enteredUnit
       FROM inventory_changes WHERE record_kind = 'movement' ORDER BY created_at DESC, rowid DESC`,
    )
    .all();
  return {
    brands,
    records,
    clock: networkClock.getStatus(),
    weightSchemaVersion: 1,
    openingSchemaVersion: 1,
  };
}

function addBrand(input) {
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (!name) throw new HttpError(400, '请输入品牌名称');
  if (name.length > 40) throw new HttpError(400, '品牌名称最多 40 个字符');
  if (database.prepare('SELECT id FROM brands WHERE name = ?').get(name)) {
    throw new HttpError(409, '这个品牌已经存在');
  }
  const unit = input.unit ?? DEFAULT_WEIGHT_UNIT;
  const initialWeight = readWeight(input.initialQuantity ?? 0, unit, true);

  return withTransaction(() => {
    const id = randomUUID();
    const now = localTimestamp();
    database
      .prepare('INSERT INTO brands (id, name, status, created_at) VALUES (?, ?, ?, ?)')
      .run(id, name, 'active', now);
    database
      .prepare(
        'INSERT INTO stocks (brand_id, quantity, updated_at, weight_mg, opening_weight_mg) VALUES (?, ?, ?, ?, ?)',
      )
      .run(id, initialWeight / 1_000_000, now, initialWeight, initialWeight);
    return {
      id,
      name,
      createdAt: now,
      stock: initialWeight / 1_000_000,
      stockMg: initialWeight,
      openingStockMg: initialWeight,
    };
  });
}

function editOpeningStock(input) {
  const id = typeof input.id === 'string' ? input.id : '';
  if (!id) throw new HttpError(400, '请指定要修改的品牌');
  const unit = input.unit ?? DEFAULT_WEIGHT_UNIT;
  const opening = readWeight(input.quantity, unit, true);
  return withTransaction(() => {
    const brand = database
      .prepare(
        'SELECT b.name, s.weight_mg FROM brands b LEFT JOIN stocks s ON s.brand_id = b.id WHERE b.id = ?',
      )
      .get(id);
    if (!brand) throw new HttpError(404, '这个品牌已不存在');
    if (brand.weight_mg === null) throw new HttpError(409, '请先确认该品牌旧数据的原重量单位');
    const records = database
      .prepare(
        "SELECT type, weight_mg FROM inventory_changes WHERE brand_id = ? AND record_kind = 'movement'",
      )
      .all(id);
    if (records.some((record) => record.weight_mg === null))
      throw new HttpError(409, '该品牌存在单位待确认的变动记录，请先确认原重量单位');
    const net = records.reduce(
      (sum, record) => sum + BigInt(record.weight_mg) * (record.type === 'increase' ? 1n : -1n),
      0n,
    );
    const current = BigInt(opening) + net;
    if (current < 0n)
      throw new HttpError(409, '期初总库存过小，按现有出入库记录计算后库存会小于 0');
    if (current > BigInt(Number.MAX_SAFE_INTEGER))
      throw new HttpError(400, '修改后的累计库存重量超出可记录范围');
    const now = localTimestamp();
    database
      .prepare(
        'UPDATE stocks SET opening_weight_mg = ?, weight_mg = ?, quantity = ?, updated_at = ? WHERE brand_id = ?',
      )
      .run(opening, Number(current), Number(current) / 1_000_000, now, id);
    return { ok: true, openingStockMg: opening, stockMg: Number(current) };
  });
}

function deleteBrand(input) {
  const id = typeof input.id === 'string' ? input.id : '';
  if (!id) throw new HttpError(400, '请指定要删除的品牌');
  return withTransaction(() => {
    const brand = database.prepare('SELECT id FROM brands WHERE id = ?').get(id);
    if (!brand) throw new HttpError(404, '这个品牌已不存在');
    const stock = database.prepare('SELECT weight_mg FROM stocks WHERE brand_id = ?').get(id);
    if (stock?.weight_mg === null || stock?.weight_mg === undefined) {
      throw new HttpError(409, '库存重量单位待确认，请先确认原单位并清空库存后再删除');
    }
    if (stock.weight_mg !== 0) {
      throw new HttpError(409, '库存未清空，请先清空库存后再删除品牌');
    }
    database.prepare('DELETE FROM inventory_changes WHERE brand_id = ?').run(id);
    database.prepare('DELETE FROM stocks WHERE brand_id = ?').run(id);
    database.prepare('DELETE FROM brands WHERE id = ?').run(id);
    return { ok: true };
  });
}

function addInventoryChange(input) {
  return addInventoryChanges({
    ...input,
    entries: [{ quantity: input.quantity, note: input.note }],
  });
}

function addInventoryChanges(input) {
  const name = typeof input.brand === 'string' ? input.brand : '';
  const type = input.type;
  const unit = input.unit ?? DEFAULT_WEIGHT_UNIT;
  if (!['increase', 'decrease'].includes(type)) {
    throw new HttpError(400, '请选择增加或减少库存');
  }
  if (!Array.isArray(input.entries) || input.entries.length === 0) {
    throw new HttpError(400, '请至少填写一行库存变动');
  }
  const entries = input.entries.map((entry, index) => {
    try {
      const weight = readWeight(entry?.quantity, unit);
      const note = typeof entry?.note === 'string' ? entry.note.trim() : '';
      if (note.length > 80) throw new HttpError(400, '备注最多 80 个字符');
      return { weight, note, quantity: String(entry.quantity) };
    } catch (error) {
      if (error instanceof HttpError)
        throw new HttpError(error.status, `第 ${index + 1} 行：${error.message}`);
      throw error;
    }
  });
  const totalWeight = entries.reduce((sum, entry) => sum + BigInt(entry.weight), 0n);
  if (totalWeight > BigInt(Number.MAX_SAFE_INTEGER))
    throw new HttpError(400, '本次合计重量超出可记录范围');
  const weight = Number(totalWeight);

  return withTransaction(() => {
    const brand = database.prepare('SELECT id, name FROM brands WHERE name = ?').get(name);
    if (!brand) throw new HttpError(404, '所选品牌已不存在');

    const stockRow = database
      .prepare('SELECT weight_mg FROM stocks WHERE brand_id = ?')
      .get(brand.id);
    const currentStock = stockRow?.weight_mg;
    if (currentStock === null || currentStock === undefined) {
      throw new HttpError(409, '该品牌的旧数据单位尚未确认，请先在品牌管理中确认原重量单位');
    }
    if (type === 'decrease' && weight > currentStock) {
      throw new HttpError(
        409,
        `当前库存仅剩 ${formatWeight(currentStock, unit)}，无法减少合计 ${formatWeight(weight, unit)}`,
      );
    }

    const now = localTimestamp();
    const nextStock = currentStock + (type === 'increase' ? weight : -weight);
    if (!Number.isSafeInteger(nextStock)) throw new HttpError(400, '累计库存重量超出可记录范围');
    database
      .prepare(
        `INSERT INTO stocks (brand_id, quantity, updated_at, weight_mg) VALUES (?, ?, ?, ?)
         ON CONFLICT(brand_id) DO UPDATE SET quantity = excluded.quantity, updated_at = excluded.updated_at, weight_mg = excluded.weight_mg`,
      )
      .run(brand.id, nextStock / 1_000_000, now, nextStock);
    const insertChange = database.prepare(
      `INSERT INTO inventory_changes
         (id, brand_id, brand_name, type, quantity, created_at, operator, note, weight_mg, entered_amount, entered_unit)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const entry of entries) {
      insertChange.run(
        randomUUID(),
        brand.id,
        brand.name,
        type,
        entry.weight / 1_000_000,
        now,
        '库存管理员',
        entry.note,
        entry.weight,
        entry.quantity,
        unit,
      );
    }
    return { ok: true, createdAt: now, weightMg: weight, count: entries.length };
  });
}

function editInventoryChange(input) {
  const id = typeof input.id === 'string' ? input.id : '';
  if (!id) throw new HttpError(400, '请指定要编辑的变动记录');
  const name = typeof input.brand === 'string' ? input.brand : '';
  const type = input.type;
  if (!['increase', 'decrease'].includes(type)) {
    throw new HttpError(400, '请选择增加或减少库存');
  }
  const unit = input.unit ?? DEFAULT_WEIGHT_UNIT;
  const weight = readWeight(input.quantity, unit);
  const note = typeof input.note === 'string' ? input.note.trim() : '';
  if (note.length > 80) throw new HttpError(400, '备注最多 80 个字符');

  return withTransaction(() => {
    const original = database.prepare('SELECT * FROM inventory_changes WHERE id = ?').get(id);
    if (!original) throw new HttpError(404, '这条变动记录已不存在');
    if (original.record_kind === 'opening')
      throw new HttpError(409, '该记录已归入期初总库存，请到品牌管理修改期初总库存');
    if (original.weight_mg === null) {
      throw new HttpError(409, '这条旧记录的重量单位尚未确认，请先在品牌管理中确认原单位');
    }
    const target = database.prepare('SELECT id, name FROM brands WHERE name = ?').get(name);
    if (!target) throw new HttpError(404, '所选品牌已不存在');
    const deltas = new Map();
    const originalEffect = BigInt(original.weight_mg) * (original.type === 'increase' ? 1n : -1n);
    deltas.set(original.brand_id, -originalEffect);
    deltas.set(
      target.id,
      (deltas.get(target.id) ?? 0n) + BigInt(weight) * (type === 'increase' ? 1n : -1n),
    );
    const changes = [];
    for (const [brandId, delta] of deltas) {
      const brand = database
        .prepare(
          'SELECT b.name, s.weight_mg FROM brands b LEFT JOIN stocks s ON s.brand_id = b.id WHERE b.id = ?',
        )
        .get(brandId);
      if (!brand || brand.weight_mg === null) {
        throw new HttpError(409, '相关品牌的库存单位尚未确认，请先确认原重量单位');
      }
      const nextWeight = BigInt(brand.weight_mg) + delta;
      if (nextWeight < 0n) {
        throw new HttpError(409, `修改后“${brand.name}”库存不足，无法保存这次编辑`);
      }
      if (nextWeight > BigInt(Number.MAX_SAFE_INTEGER)) {
        throw new HttpError(400, '修改后的累计库存重量超出可记录范围');
      }
      changes.push({ brandId, nextWeight: Number(nextWeight) });
    }
    const now = localTimestamp();
    const updateStock = database.prepare(
      'UPDATE stocks SET quantity = ?, weight_mg = ?, updated_at = ? WHERE brand_id = ?',
    );
    for (const change of changes) {
      updateStock.run(change.nextWeight / 1_000_000, change.nextWeight, now, change.brandId);
    }
    database
      .prepare(
        `UPDATE inventory_changes SET brand_id = ?, brand_name = ?, type = ?, quantity = ?, note = ?, weight_mg = ?, entered_amount = ?, entered_unit = ? WHERE id = ?`,
      )
      .run(
        target.id,
        target.name,
        type,
        weight / 1_000_000,
        note,
        weight,
        String(input.quantity),
        unit,
        id,
      );
    return { ok: true, createdAt: original.created_at, weightMg: weight };
  });
}

async function confirmLegacyWeightUnit(input) {
  const name = typeof input.name === 'string' ? input.name : '';
  const unit = input.unit ?? 'kg';
  readWeight(0, unit, true);
  const existing = database.prepare('SELECT id FROM brands WHERE name = ?').get(name);
  if (!existing) throw new HttpError(404, '这个品牌已不存在');
  const backupDirectory = path.join(dataDirectory, 'backups');
  mkdirSync(backupDirectory, { recursive: true });
  await backup(
    database,
    path.join(backupDirectory, `before-unit-confirmation-${randomUUID()}.sqlite`),
  );
  return withTransaction(() => {
    const brand = database.prepare('SELECT id FROM brands WHERE name = ?').get(name);
    if (!brand) throw new HttpError(404, '这个品牌已不存在');
    const stock = database
      .prepare('SELECT quantity, weight_mg FROM stocks WHERE brand_id = ?')
      .get(brand.id);
    const records = database
      .prepare(
        'SELECT id, quantity FROM inventory_changes WHERE brand_id = ? AND weight_mg IS NULL',
      )
      .all(brand.id);
    if (!stock) throw new HttpError(409, '找不到该品牌的库存数据');
    if (stock.weight_mg !== null && !records.length)
      throw new HttpError(409, '该品牌已确认重量单位，无需重复转换');
    const stockMg = stock.weight_mg ?? readWeight(stock.quantity, unit, true);
    const updates = records.map((record) => ({ ...record, mg: readWeight(record.quantity, unit) }));
    database
      .prepare('UPDATE stocks SET quantity = ?, weight_mg = ? WHERE brand_id = ?')
      .run(stockMg / 1_000_000, stockMg, brand.id);
    const updateRecord = database.prepare(
      'UPDATE inventory_changes SET quantity = ?, weight_mg = ?, entered_amount = ?, entered_unit = ? WHERE id = ?',
    );
    for (const record of updates)
      updateRecord.run(record.mg / 1_000_000, record.mg, String(record.quantity), unit, record.id);
    const movements = database
      .prepare(
        "SELECT type, weight_mg FROM inventory_changes WHERE brand_id = ? AND record_kind = 'movement'",
      )
      .all(brand.id);
    const net = movements.reduce(
      (sum, record) => sum + BigInt(record.weight_mg) * (record.type === 'increase' ? 1n : -1n),
      0n,
    );
    const opening = BigInt(stockMg) - net;
    database
      .prepare('UPDATE stocks SET opening_weight_mg = ? WHERE brand_id = ?')
      .run(
        opening >= 0n && opening <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(opening) : null,
        brand.id,
      );
    return { ok: true, convertedRecords: updates.length };
  });
}

function importLegacyData(input) {
  if (!Array.isArray(input.brands) || !Array.isArray(input.records)) {
    throw new HttpError(400, '迁移数据格式不正确');
  }
  const existing = database.prepare('SELECT COUNT(*) AS count FROM brands').get().count;
  if (existing > 0) return { migrated: false };

  return withTransaction(() => {
    const idByName = new Map();
    const insertBrand = database.prepare(
      'INSERT INTO brands (id, name, status, created_at) VALUES (?, ?, ?, ?)',
    );
    const insertStock = database.prepare(
      'INSERT INTO stocks (brand_id, quantity, updated_at) VALUES (?, ?, ?)',
    );
    for (const brand of input.brands) {
      const name = typeof brand.name === 'string' ? brand.name.trim() : '';
      const stock = Number(brand.stock);
      if (!name || idByName.has(name) || !Number.isInteger(stock) || stock < 0) continue;
      const id = randomUUID();
      idByName.set(name, id);
      insertBrand.run(id, name, 'active', String(brand.createdAt || localTimestamp()));
      insertStock.run(id, stock, localTimestamp());
    }

    const insertChange = database.prepare(
      `INSERT INTO inventory_changes
       (id, brand_id, brand_name, type, quantity, created_at, operator, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const record of input.records) {
      const brandId = idByName.get(record.brand);
      const quantity = Number(record.quantity);
      if (
        !brandId ||
        String(record.id).startsWith('seed-') ||
        !['increase', 'decrease'].includes(record.type) ||
        !Number.isInteger(quantity) ||
        quantity < 1
      ) {
        continue;
      }
      insertChange.run(
        String(record.id || randomUUID()),
        brandId,
        String(record.brand),
        record.type,
        quantity,
        String(record.createdAt || localTimestamp()),
        String(record.operator || '库存管理员'),
        String(record.note || '').slice(0, 80),
      );
    }
    return { migrated: true };
  });
}

async function handleApi(request, response, url) {
  if (request.method === 'GET' && url.pathname === '/api/health') {
    sendJson(response, 200, {
      ok: true,
      databasePath,
      serveDist,
      port: server.address()?.port,
    });
    return;
  }
  if (request.method === 'GET' && url.pathname === '/api/inventory') {
    await initialTimeSync;
    await networkClock.synchronize();
    sendJson(response, 200, getInventory());
    return;
  }
  if (request.method === 'GET' && url.pathname === '/api/time') {
    await initialTimeSync;
    await networkClock.synchronize();
    sendJson(response, 200, networkClock.getStatus());
    return;
  }
  if (request.method === 'POST' && url.pathname === '/api/brands') {
    await initialTimeSync;
    sendJson(response, 201, addBrand(await readJson(request)));
    return;
  }
  if (request.method === 'DELETE' && url.pathname === '/api/brands') {
    sendJson(response, 200, deleteBrand(await readJson(request)));
    return;
  }
  if (request.method === 'PATCH' && url.pathname === '/api/brands/opening-stock') {
    await initialTimeSync;
    sendJson(response, 200, editOpeningStock(await readJson(request)));
    return;
  }
  if (request.method === 'PATCH' && url.pathname === '/api/brands/weight-unit') {
    sendJson(response, 200, await confirmLegacyWeightUnit(await readJson(request)));
    return;
  }
  if (request.method === 'POST' && url.pathname === '/api/changes') {
    await initialTimeSync;
    sendJson(response, 201, addInventoryChange(await readJson(request)));
    return;
  }
  if (request.method === 'POST' && url.pathname === '/api/changes/batch') {
    await initialTimeSync;
    sendJson(response, 201, addInventoryChanges(await readJson(request)));
    return;
  }
  if (request.method === 'PATCH' && url.pathname === '/api/changes') {
    await initialTimeSync;
    sendJson(response, 200, editInventoryChange(await readJson(request)));
    return;
  }
  if (request.method === 'POST' && url.pathname === '/api/migrate') {
    await initialTimeSync;
    sendJson(response, 200, importLegacyData(await readJson(request)));
    return;
  }
  sendJson(response, 404, { message: '本地 API 路径不存在' });
}

const contentTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

function serveStatic(request, response, url) {
  if (!['GET', 'HEAD'].includes(request.method)) {
    sendJson(response, 405, { message: '请求方式不支持' });
    return;
  }

  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    sendJson(response, 400, { message: '请求路径不正确' });
    return;
  }

  const target = path.resolve(distDirectory, `.${pathname}`);
  if (target !== distDirectory && !target.startsWith(`${distDirectory}${path.sep}`)) {
    sendJson(response, 403, { message: '不允许访问此路径' });
    return;
  }

  let filePath = target;
  if (!existsSync(filePath) || statSync(filePath).isDirectory()) {
    filePath = path.join(distDirectory, 'index.html');
  }
  if (!existsSync(filePath)) {
    sendJson(response, 404, { message: '找不到页面文件，请先运行 yarn build' });
    return;
  }

  const content = readFileSync(filePath);
  response.writeHead(200, {
    'Content-Type':
      contentTypes[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
    'Cache-Control': path.basename(filePath) === 'index.html' ? 'no-cache' : 'public, max-age=3600',
    'Content-Length': content.length,
  });
  response.end(request.method === 'HEAD' ? undefined : content);
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url || '/', `http://127.0.0.1:${port}`);
  try {
    if (request.method === 'OPTIONS') {
      const origin = request.headers.origin;
      const allowedOrigin =
        origin === 'http://localhost:8000' ||
        origin === 'http://127.0.0.1:8000' ||
        origin === 'http://localhost:4171' ||
        origin === 'http://127.0.0.1:4171'
          ? origin
          : undefined;
      response.writeHead(204, {
        ...(allowedOrigin ? { 'Access-Control-Allow-Origin': allowedOrigin } : {}),
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
      });
      response.end();
      return;
    }
    if (url.pathname.startsWith('/api/')) {
      await handleApi(request, response, url);
    } else if (serveDist) {
      serveStatic(request, response, url);
    } else {
      sendJson(response, 404, { message: '本地 API 路径不存在' });
    }
  } catch (error) {
    if (response.headersSent) return response.destroy();
    const status = error instanceof HttpError ? error.status : 500;
    if (status === 500) console.error(error);
    sendJson(response, status, {
      message: status === 500 ? '本地数据服务发生错误' : error.message,
    });
  }
});

const initialTimeSync = networkClock.synchronize();
const timeSyncTimer = setInterval(() => void networkClock.synchronize(), 30_000);
timeSyncTimer.unref();

let listenPort = port;
const lastFallbackPort = Math.min(port + 20, 65535);

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE' && serveDist && listenPort > 0 && listenPort < lastFallbackPort) {
    console.warn(`端口 ${listenPort} 已被占用，正在尝试端口 ${listenPort + 1}…`);
    listenPort += 1;
    server.listen(listenPort, '127.0.0.1');
    return;
  }
  console.error(
    error.code === 'EADDRINUSE'
      ? `启动失败：端口 ${listenPort} 已被占用，请关闭占用端口的服务，或设置 INVENTORY_PORT 后重试。`
      : `本地服务启动失败：${error.message}`,
  );
  clearInterval(timeSyncTimer);
  database.close();
  process.exit(1);
});

server.on('listening', () => {
  const activePort = server.address().port;
  console.log(`本地数据服务已启动：http://127.0.0.1:${activePort}`);
  console.log(`SQLite 数据文件：${databasePath}`);
  if (serveDist) console.log(`访问页面：http://127.0.0.1:${activePort}`);
  if (serveDist && process.argv.includes('--open-browser') && process.platform === 'win32') {
    const pageUrl = `http://127.0.0.1:${activePort}/#/`;
    exec(`start "" "${pageUrl}"`, { windowsHide: true }, (error) => {
      if (error) console.error(`无法自动打开浏览器，请手动访问：${pageUrl}`);
    });
  }
});
server.listen(listenPort, '127.0.0.1');

function close() {
  clearInterval(timeSyncTimer);
  server.close(() => {
    database.close();
    process.exit(0);
  });
}

process.on('SIGINT', close);
process.on('SIGTERM', close);
