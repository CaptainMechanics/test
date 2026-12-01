import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cp, copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const packageInfo = JSON.parse(await readFile(path.join(projectRoot, 'package.json'), 'utf8'));
if (process.platform !== 'win32' || process.arch !== 'x64') {
  throw new Error('当前便携包需要在 Windows x64 环境构建。');
}
await readFile(path.join(projectRoot, 'dist', 'index.html'));
const stamp = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
})
  .format(new Date())
  .replace(/\D/g, '');
const name = `sugar-inventory-v${packageInfo.version}-${stamp}`;
const releaseRoot = path.join(projectRoot, 'release');
const target = path.join(releaseRoot, name);
const page = path.join(target, 'page');

// Resolve the license before creating an output directory, so a failed download leaves no partial package.
const licenseIndex = process.argv.indexOf('--node-license');
let nodeLicense;
if (licenseIndex >= 0) {
  if (!process.argv[licenseIndex + 1]) throw new Error('--node-license 后需要提供许可证路径。');
  nodeLicense = await readFile(path.resolve(process.argv[licenseIndex + 1]));
} else {
  const response = await fetch(
    `https://raw.githubusercontent.com/nodejs/node/${process.version}/LICENSE`,
    { signal: AbortSignal.timeout(20000) },
  );
  if (!response.ok) throw new Error(`下载 Node.js 许可证失败：HTTP ${response.status}`);
  nodeLicense = Buffer.from(await response.arrayBuffer());
}
if (!nodeLicense.toString().includes('Node.js')) throw new Error('Node.js 许可证内容无效。');

await mkdir(releaseRoot, { recursive: true });
await mkdir(target);
for (const folder of ['page', 'data']) await mkdir(path.join(target, folder));
for (const folder of ['server', 'shared', 'runtime']) await mkdir(path.join(page, folder));
await cp(path.join(projectRoot, 'dist'), path.join(page, 'dist'), { recursive: true });
for (const file of await readdir(path.join(projectRoot, 'server'))) {
  if (file.endsWith('.mjs') && !file.endsWith('.test.mjs')) {
    await copyFile(path.join(projectRoot, 'server', file), path.join(page, 'server', file));
  }
}
await copyFile(
  path.join(projectRoot, 'shared', 'weight.mjs'),
  path.join(page, 'shared', 'weight.mjs'),
);
await copyFile(
  path.join(projectRoot, 'scripts', 'start-package.cmd'),
  path.join(target, 'start.cmd'),
);
await copyFile(process.execPath, path.join(page, 'runtime', 'node.exe'));
for (const file of await readdir(path.dirname(process.execPath))) {
  if (file.endsWith('.dll')) {
    await copyFile(
      path.join(path.dirname(process.execPath), file),
      path.join(page, 'runtime', file),
    );
  }
}
await writeFile(path.join(page, 'runtime', 'NODE-LICENSE.txt'), nodeLicense);
await writeFile(
  path.join(page, 'package.json'),
  JSON.stringify(
    { name: 'sugar-inventory-runtime', version: packageInfo.version, private: true },
    null,
    2,
  ),
);
await writeFile(
  path.join(target, 'data', '数据目录说明.txt'),
  '\uFEFF本目录保存 inventory.sqlite 数据库和 backups 备份。更新时保留整个 data 文件夹。\r\n',
);
await writeFile(
  path.join(target, '使用说明.txt'),
  '\uFEFF' +
    [
      '白糖仓储管理 Windows x64 便携版',
      `构建编号：${name}`,
      `内置运行环境：Node.js ${process.version}，无需另行安装。`,
      '',
      '目录：',
      '  start.cmd  双击启动入口',
      '  data/      数据库 inventory.sqlite 及 backups/ 自动备份，更新时保留',
      '  page/      页面、服务程序及运行环境，更新时整体替换',
      '',
      '首次使用：完整解压到可写目录，再双击 start.cmd，不要直接在压缩包中运行。',
      '服务启动后自动打开浏览器；运行期间保持命令窗口开启，按 Ctrl+C 停止。',
      '默认使用 4171 端口，端口占用时自动尝试后续端口，以窗口显示的地址为准。',
      '首次启动需要联网校准北京时间；校时完成前可以查看历史数据，不能新增登记。',
      '',
      '以后更新：',
      '1. 关闭旧程序的命令窗口，确认程序已经停止。',
      '2. 备份整个 data 文件夹。',
      '3. 将页面更新包解压到当前目录，整体替换 page 文件夹。',
      '4. 保留原来的 data 文件夹和 start.cmd，再双击 start.cmd。',
      '更新包只包含 page，不包含 data；原数据仍由同一启动入口读取。',
      '',
      '从旧版迁移：关闭旧程序并备份，将旧版整个 data 文件夹复制到本目录，再启动。',
      '本完整包不附带已有业务数据库，第一次启动时自动创建数据库。',
      '不要让不同版本同时使用同一数据库。后续数据库升级可能自动备份并迁移结构。',
    ].join('\r\n'),
);
const hashes = {};
async function collect(folder) {
  for (const entry of await readdir(path.join(page, folder), { withFileTypes: true })) {
    const relative = path.join(folder, entry.name);
    if (entry.isDirectory()) await collect(relative);
    else {
      hashes[relative.replaceAll('\\', '/')] = createHash('sha256')
        .update(await readFile(path.join(page, relative)))
        .digest('hex');
    }
  }
}
await collect('');
await writeFile(
  path.join(page, 'build-info.json'),
  JSON.stringify(
    {
      name,
      version: packageInfo.version,
      builtAt: new Date().toISOString(),
      node: process.version,
      platform: process.platform,
      arch: process.arch,
      dataDirectory: '../data',
      businessDataIncluded: false,
      sha256: hashes,
    },
    null,
    2,
  ),
);

// Pass paths through the environment rather than interpolating them into shell code.
execFileSync(
  'powershell.exe',
  [
    '-NoProfile',
    '-NonInteractive',
    '-Command',
    "$ErrorActionPreference = 'Stop'; Compress-Archive -LiteralPath $env:INVENTORY_PACKAGE_ROOT -DestinationPath $env:INVENTORY_FULL_ZIP -CompressionLevel Optimal; Compress-Archive -LiteralPath (Join-Path $env:INVENTORY_PACKAGE_ROOT 'page') -DestinationPath $env:INVENTORY_UPDATE_ZIP -CompressionLevel Optimal",
  ],
  {
    windowsHide: true,
    stdio: 'inherit',
    env: {
      ...process.env,
      INVENTORY_PACKAGE_ROOT: target,
      INVENTORY_FULL_ZIP: `${target}.zip`,
      INVENTORY_UPDATE_ZIP: `${target}-page-update.zip`,
    },
  },
);
console.log(`完整包：${target}.zip`);
console.log(`页面更新包：${target}-page-update.zip`);
console.log(`运行目录：${target}`);
