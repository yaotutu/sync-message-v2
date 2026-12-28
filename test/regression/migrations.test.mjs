import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { PrismaClient } from '@prisma/client';
import { databaseUrl, prismaCommand } from '../support/app.mjs';

const baseline = '20250704000000_pre_email_baseline';
const baselineFile = `prisma/migrations/${baseline}/migration.sql`;

test('upgrade from the pre-email schema preserves existing records and adds defaults', { timeout: 120_000 }, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'sync-message-migration-'));
  const url = databaseUrl(directory);
  const db = new PrismaClient({ datasourceUrl: url });
  try {
    await prismaCommand(url, 'db', 'execute', '--url', url, '--file', baselineFile);
    await db.$executeRaw`INSERT INTO users (username, password, webhook_key, createdAt)
      VALUES ('legacy-user', 'fixture-password', 'fixture-webhook-key', 1000)`;
    await db.$executeRaw`INSERT INTO messages (id, username, smsContent, sms_received_at, system_received_at, source_type, created_at)
      VALUES (1, 'legacy-user', '测试短信', 1000, 1001, 'SMS', 1001)`;
    await db.$executeRaw`INSERT INTO cardLinks (id, card_key, username, app_name, phone, created_at, url, message_id)
      VALUES ('legacy-id', 'legacy-card', 'legacy-user', '旧版应用', '13900000004', 1000, '/view', 1)`;
    await prismaCommand(url, 'migrate', 'resolve', '--applied', baseline);
    await prismaCommand(url, 'migrate', 'deploy');
    await prismaCommand(url, 'migrate', 'diff', '--from-url', url, '--to-schema-datamodel', 'prisma/schema.prisma', '--exit-code');

    const [user, card] = await Promise.all([
      db.user.findUnique({ where: { username: 'legacy-user' } }),
      db.cardLink.findUnique({ where: { cardKey: 'legacy-card' }, include: { message: true } }),
    ]);
    assert.deepEqual(JSON.parse(user.emails), []);
    assert.equal(card.type, 'sms');
    assert.equal(card.phone, '13900000004');
    assert.equal(card.message.smsContent, '测试短信');
  } finally {
    await db.$disconnect();
    await rm(directory, { recursive: true, force: true });
  }
});
