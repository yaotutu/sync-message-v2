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

test('upgrade from the pre-email schema preserves existing records and adds defaults', { timeout: 120_000 }, async () => {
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
    await prismaCommand(relativeUrl, 'migrate', 'resolve', '--applied', baseline);
    await prismaCommand(relativeUrl, 'migrate', 'deploy');
    await prismaCommand(relativeUrl, 'migrate', 'diff', '--from-config-datasource', '--to-schema', 'prisma/schema.prisma', '--exit-code');

    const [user, card] = await Promise.all([
      db.user.findUnique({ where: { username: 'legacy-user' } }),
      db.cardLink.findUnique({ where: { cardKey: 'legacy-card' }, include: { message: true } }),
    ]);
    assert.deepEqual(JSON.parse(user.emails), []);
    assert.equal(user.isPaid, false);
    assert.equal(user.footerEnabled, false);
    assert.equal(user.footerContent, '');
    assert.deepEqual(await db.platformFooter.findUnique({ where: { id: 1 } }), {
      id: 1, enabled: false, content: '',
    });
    assert.equal(card.type, 'sms');
    assert.equal(card.phone, '13900000004');
    assert.equal(card.message.smsContent, '测试短信');
  } finally {
    await db.$disconnect();
    await rm(directory, { recursive: true, force: true });
  }
});
