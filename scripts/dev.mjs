import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const localService = spawn(
  process.execPath,
  [path.join(projectRoot, 'server', 'local-server.mjs')],
  { cwd: projectRoot, stdio: 'inherit', env: process.env },
);
const children = [localService];
let stopping = false;
let exitCode = 0;

function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  exitCode = code;
  for (const child of children) {
    if (child.exitCode === null && !child.killed) child.kill();
  }
}

process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));

localService.on('exit', (code) => {
  if (!stopping) stop(code ?? 1);
});
localService.on('error', (error) => {
  console.error('无法启动本地数据服务。', error);
  stop(1);
});

async function waitForService() {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    if (localService.exitCode !== null) throw new Error('本地数据服务已退出');
    try {
      const response = await fetch('http://127.0.0.1:4171/api/health');
      if (response.ok) return;
    } catch {
      // The service may still be opening the database.
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error('等待本地数据服务启动超时');
}

try {
  await waitForService();
  if (stopping) throw new Error('本地数据服务启动失败');
  const umi = spawn(
    process.execPath,
    [path.join(projectRoot, 'node_modules', '@umijs', 'max', 'bin', 'max.js'), 'dev'],
    { cwd: projectRoot, stdio: 'inherit', env: process.env },
  );
  children.push(umi);
  umi.on('exit', (code) => stop(code ?? 0));
  umi.on('error', (error) => {
    console.error('无法启动 Umi 开发服务器。', error);
    stop(1);
  });
  await new Promise((resolve) => {
    const check = () => {
      if (stopping && children.every((child) => child.exitCode !== null)) resolve();
    };
    for (const child of children) child.on('exit', check);
    check();
  });
} catch (error) {
  console.error(error.message);
  stop(1);
  await new Promise((resolve) => {
    const check = () => {
      if (children.every((child) => child.exitCode !== null)) resolve();
    };
    for (const child of children) child.on('exit', check);
    check();
  });
}

process.exitCode = exitCode;
