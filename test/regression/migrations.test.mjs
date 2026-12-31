import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { createPrismaClient } from '../../src/lib/db/client.mjs';
import { databaseUrl, prismaCommand } from '../support/app.mjs';

const baseline = '20250704000000_pre_email_baseline';
const baselineFile = `prisma/migrations/${baseline}/migration.sql`;

test('migrations remove old cards and shared templates, preserving accounts, private templates and messages', { timeout: 120_000 }, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'sync-message-migration-'));
  const url = databaseUrl(directory);
  const schemaDirectory = fileURLToPath(new URL('../../prisma/', import.meta.url));
  const relativeUrl = `file:${relative(schemaDirectory, join(directory, 'test.db'))}`;
  const db = createPrismaClient(url);
  try {
    await prismaCommand(relativeUrl, 'db', 'execute', '--file', baselineFile);
    await db.$executeRaw`INSERT INTO users (username, password, webhook_key, createdAt)
      VALUES ('legacy-user', 'fixture-password', 'fixture-webhook-key', 1000)`;
    await db.$executeRaw`INSERT INTO messages (id, username, smsContent, sms_received_at, system_received_at, source_type, created_at)
      VALUES (1, 'legacy-user', '测试短信', 1000, 1001, 'SMS', 1001)`;
    await db.$executeRaw`INSERT INTO cardLinks (id, card_key, username, app_name, phone, created_at, url, message_id)
      VALUES ('legacy-id', 'legacy-card', 'legacy-user', '旧版应用', '13900000004', 1000, '/view', 1)`;
    await db.$executeRaw`INSERT INTO "Template" (id, name, "createdAt", "updatedAt", "isPublic", username) VALUES
      ('old-shared', '共享模板', '2025-01-01', '2025-01-01', true, 'legacy-user'),
      ('old-ownerless', '无归属模板', '2025-01-01', '2025-01-01', false, NULL),
      ('old-private', '个人模板', '2025-01-01', '2025-01-01', false, 'legacy-user')`;
    await db.$executeRaw`INSERT INTO "Rule" (id, template_id, mode, pattern, order_num) VALUES
      ('shared-rule', 'old-shared', 'simple_include', '验证码', 1),
      ('ownerless-rule', 'old-ownerless', 'simple_include', '验证码', 1),
      ('private-rule', 'old-private', 'simple_include', '验证码', 1)`;
    await prismaCommand(relativeUrl, 'migrate', 'resolve', '--applied', baseline);
    await prismaCommand(relativeUrl, 'migrate', 'deploy');
    await prismaCommand(relativeUrl, 'migrate', 'diff', '--from-config-datasource', '--to-schema', 'prisma/schema.prisma', '--exit-code');

    const [user, card, message] = await Promise.all([
      db.user.findUnique({ where: { username: 'legacy-user' } }),
      db.cardLink.findUnique({ where: { cardKey: 'legacy-card' } }),
      db.message.findUnique({ where: { id: 1 } }),
    ]);
    assert.deepEqual(JSON.parse(user.emails), []);
    assert.equal(user.isPaid, false);
    assert.equal(user.footerEnabled, false);
    assert.equal(user.footerContent, '');
    assert.deepEqual(await db.platformFooter.findUnique({ where: { id: 1 } }), {
      id: 1, enabled: false, content: '',
    });
    assert.equal(card, null);
    assert.equal(message.smsContent, '测试短信');
    assert.equal(user.receptionMinutes, null);
    assert.equal((await db.cardReceptionSettings.findUnique({ where: { id: 1 } })).defaultMinutes, 30);
    assert.deepEqual(await db.template.findMany({ select: { id: true, username: true } }), [
      { id: 'old-private', username: 'legacy-user' },
    ]);
    assert.deepEqual(await db.rule.findMany({ select: { id: true } }), [{ id: 'private-rule' }]);
    assert.deepEqual(await db.$queryRaw`PRAGMA foreign_key_check`, []);
  } finally {
    await db.$disconnect();
    await rm(directory, { recursive: true, force: true });
  }
});
