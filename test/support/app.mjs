import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { cp, mkdtemp, rm, symlink } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { PrismaClient } from '@prisma/client';

const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL('../../', import.meta.url));
const run = promisify(execFile);
const prismaCli = join(dirname(require.resolve('prisma/package.json')), 'build/index.js');
const nextCli = require.resolve('next/dist/bin/next');

export function databaseUrl(dir, filename = 'test.db') {
  return `file:${join(dir, filename)}`;
}

export async function prismaCommand(url, ...args) {
  try {
    return await run(process.execPath, [prismaCli, ...args], {
      cwd: root,
      env: { ...process.env, DATABASE_URL: url, CHECKPOINT_DISABLE: '1' },
      timeout: 60_000,
    });
  } catch (error) {
    throw new Error(`prisma ${args.join(' ')} failed\n${error.stdout}\n${error.stderr}`, { cause: error });
  }
}

export async function createUser(db, username, options = {}) {
  const password = `fixture-password-${username}`;
  const webhookKey = `fixture-webhook-${username}`;
  await db.user.create({
    data: { username, password, webhookKey, createdAt: Date.now(), ...options },
  });
  return { username, password, webhookKey, headers: { 'x-username': username, 'x-password': password } };
}

export async function startApp(t, { production = false } = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'sync-message-app-'));
  let db;
  let server;
  let stopped;
  let log = '';
  t.after(async () => {
    if (server?.pid && server.exitCode === null && server.signalCode === null) {
      const killTimer = setTimeout(() => server.kill('SIGKILL'), 5_000);
      server.kill('SIGTERM');
      await stopped;
      clearTimeout(killTimer);
    }
    await db?.$disconnect();
    await rm(dir, { recursive: true, force: true });
  });

  const files = [
    'src', 'public', 'package.json', 'next.config.mjs', 'tsconfig.json',
    'postcss.config.js', 'tailwind.config.js',
  ];
  await Promise.all([
    ...files.map((file) => cp(join(root, file), join(dir, file), { recursive: true })),
    symlink(join(root, 'node_modules'), join(dir, 'node_modules'), 'junction'),
  ]);
  const url = databaseUrl(dir);
  await prismaCommand(url, 'migrate', 'deploy');
  db = new PrismaClient({ datasourceUrl: url });
  const env = {
    PATH: process.env.PATH,
    SystemRoot: process.env.SystemRoot,
    DATABASE_URL: url,
    NEXT_TELEMETRY_DISABLED: '1',
    NEXT_PUBLIC_USER_EXPIRATION_ENABLED: 'true',
  };
  if (production) {
    try {
      await run(process.execPath, [nextCli, 'build'], { cwd: dir, env, timeout: 600_000 });
    } catch (error) {
      throw new Error(`Next.js fixture build failed\n${error.stdout}\n${error.stderr}`, { cause: error });
    }
  }
  server = spawn(process.execPath, [nextCli, production ? 'start' : 'dev', '-H', '127.0.0.1', '-p', '0'], {
    cwd: dir,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  stopped = new Promise((resolve) => server.once('close', resolve));
  server.on('error', (error) => { log += error.message; });
  for (const stream of [server.stdout, server.stderr]) {
    stream.setEncoding('utf8');
    stream.on('data', (output) => { log += output; });
  }

  let base;
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline && server.pid && server.exitCode === null) {
    base = log.match(/Local:\s+(http:\/\/127\.0\.0\.1:\d+)/)?.[1];
    if (base && log.includes('Ready in')) break;
    await delay(100);
  }
  assert.ok(base && log.includes('Ready in'), `Next.js failed to start\n${log}`);

  async function api(path, { method = 'GET', headers, body, status = 200, success = status < 400 } = {}) {
    try {
      const response = await fetch(new URL(path, base), {
        method,
        headers: { 'content-type': 'application/json', ...headers },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(60_000),
      });
      const text = await response.text();
      assert.equal(response.status, status, `${method} ${path}: ${text.slice(0, 300)}`);
      const data = JSON.parse(text);
      assert.equal(data.success, success, `${method} ${path}: ${text}`);
      return data;
    } catch (error) {
      t.diagnostic(log.slice(-12_000));
      throw error;
    }
  }

  return { api, db, base };
}

export function cardLookup({ cardKey, appName, phone }) {
  return `/api/public/messages?${new URLSearchParams({ cardKey, appName: encodeURIComponent(appName), phone })}`;
}
