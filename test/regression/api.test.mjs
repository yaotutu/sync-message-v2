import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { cardLookup, createUser, startApp } from '../support/app.mjs';

const day = 86_400_000;

function webhook(user, data) {
  return {
    method: 'POST',
    body: { username: user.username, webhookKey: user.webhookKey, sourceType: 'SMS', ...data },
  };
}

async function createCard(api, user, body) {
  const response = await api('/api/user/cardlinks', { method: 'POST', headers: user.headers, body });
  return response.data;
}

test('API regression suite with a migrated SQLite database', { timeout: 180_000 }, async (t) => {
  const { api, db } = await startApp(t);

  await t.test('login, client configuration, profile and administrator controls', async () => {
    const admin = await createUser(db, 'test-admin', { isAdmin: true });
    const username = 'test-account';
    const password = 'local-test-password';
    const credentials = { username, password };
    const headers = { 'x-username': username, 'x-password': password };
    await api('/api/admin/users', { status: 401 });
    await api('/api/admin/users', {
      method: 'POST', headers: admin.headers, body: { ...credentials, showAds: false, showFooter: true },
    });
    await api('/api/admin/users', { headers, status: 401 });
    const users = await api('/api/admin/users', { headers: admin.headers });
    assert.equal(users.data.find((user) => user.username === username).showAds, false);

    await api('/api/user/login', { method: 'POST', body: {}, status: 400 });
    await api('/api/user/login', { method: 'POST', body: { ...credentials, password: 'wrong' }, success: false });
    const login = await api('/api/user/login', { method: 'POST', body: credentials });
    assert.equal(login.data.username, username);
    assert.equal(login.data.isAdmin, false);
    assert.equal(login.data.showAds, false);
    const webhookLogin = await api('/api/webhook/login', { method: 'POST', body: credentials });
    await api('/api/user/config', { status: 401 });
    const { data: config } = await api('/api/user/config', { headers });
    assert.deepEqual(JSON.parse(config.configJson), config.config);
    assert.equal(config.config.username, username);
    assert.equal(config.config.webhookKey, webhookLogin.data.webhookKey);
    assert.equal(config.config.sourceType, 'SMS');
    assert.equal(config.config.timeFormat, 'iso');

    await api('/api/user/profile', {
      method: 'PATCH', headers, body: { cardLinkTags: ['测试标签', '待使用'] },
    });
    const profile = await api('/api/user/profile', { headers });
    assert.deepEqual(profile.data.cardLinkTags, ['测试标签', '待使用']);
    await api('/api/user/profile', { method: 'PATCH', headers, body: { showAds: true }, status: 400 });
    await api(`/api/admin/users/${username}`, {
      method: 'PATCH', headers: admin.headers, body: { expiryDate: '20000101', showFooter: false },
    });
    await api('/api/user/login', { method: 'POST', body: credentials, status: 403 });
    const revisedProfile = await api('/api/user/profile', { headers });
    assert.equal(revisedProfile.data.showFooter, false);
    await api(`/api/admin/users/${username}`, { method: 'DELETE', headers: admin.headers });
    assert.equal(await db.user.findUnique({ where: { username } }), null);
  });

  await t.test('card footer follows the owner tier and separates platform and merchant permissions', async () => {
    const admin = await createUser(db, 'footer-admin', { isAdmin: true });
    const owner = await createUser(db, 'footer-owner');
    const other = await createUser(db, 'footer-other', { isPaid: true });
    const platformPath = '/api/admin/footer-settings';
    const merchantPath = '/api/user/footer-settings';
    const platform = { enabled: true, content: '平台广告' };
    const custom = { enabled: true, content: '商家售后联系信息' };
    const write = (path, user, body, status = 200) => api(path, { method: 'PATCH', headers: user.headers, body, status });
    const card = await createCard(api, owner, { appName: '底部规则校验', phone: '13900000082' });
    const otherCard = await createCard(api, other, { appName: '独立卡密', phone: '13900000083' });
    const footer = async (link) => (await api(`/api/public/user-ads-setting?cardKey=${link.cardKey}`)).data.footerContent;

    await api(platformPath, { status: 401 });
    await api(merchantPath, { status: 401 });
    await api('/api/public/user-ads-setting', { status: 400 });
    await api('/api/public/user-ads-setting?cardKey=nonexistent', { status: 404 });
    assert.equal(await footer(card), null);
    await api(platformPath, { headers: owner.headers, status: 401 });
    await write(platformPath, owner, platform, 401);
    await write('/api/admin/users/footer-owner', owner, { isPaid: true }, 401);
    await write('/api/admin/users/footer-owner', admin, { isPaid: 'true' }, 400);
    await write(platformPath, admin, { enabled: true, content: ' ' }, 400);
    await write(platformPath, admin, platform);
    assert.equal(await footer(card), platform.content);
    assert.equal(await footer(otherCard), null);
    await api(merchantPath, { headers: owner.headers, status: 403 });
    await write(merchantPath, owner, custom, 403);
    await write(merchantPath, admin, custom, 403);
    await write('/api/user/profile', owner, { isPaid: true }, 400);

    await write('/api/admin/users/footer-owner', admin, { isPaid: true });
    const upgraded = await api(merchantPath, { headers: owner.headers });
    assert.deepEqual(upgraded.data, { enabled: false, content: '' });
    assert.equal(await footer(card), null);

    await write(merchantPath, other, { ...custom, username: owner.username }, 400);
    await write(merchantPath, owner, { enabled: true, content: 'a'.repeat(501) }, 400);
    await write(merchantPath, owner, custom);
    assert.equal(await footer(card), custom.content);
    assert.equal(await footer(otherCard), null);

    await write(merchantPath, owner, { ...custom, enabled: false });
    assert.deepEqual((await api(merchantPath, { headers: owner.headers })).data, { ...custom, enabled: false });
    assert.equal(await footer(card), null);
    await write(merchantPath, owner, custom);

    await write('/api/admin/users/footer-owner', admin, { isPaid: false });
    assert.equal(await footer(card), platform.content);
    await write('/api/admin/users/footer-owner', admin, { isPaid: true });
    assert.equal(await footer(card), null);
    assert.deepEqual((await api(merchantPath, { headers: owner.headers })).data, { ...custom, enabled: false });

    await write('/api/admin/users/footer-owner', admin, { isPaid: false });
    await write(platformPath, admin, { ...platform, enabled: false });
    assert.equal(await footer(card), null);
  });

  await t.test('template visibility, permissions and rule editing', async () => {
    const owner = await createUser(db, 'template-owner', { canManageTemplates: true });
    const reader = await createUser(db, 'template-reader');
    const body = { name: '私有模板', rules: [{ mode: 'simple_include', pattern: '测试', isActive: true }] };
    await api('/api/templates', { method: 'POST', headers: reader.headers, body, status: 401 });
    const { data: template } = await api('/api/templates', { method: 'POST', headers: owner.headers, body });
    const before = await api('/api/templates', { headers: reader.headers });
    assert.ok(!before.data.some(({ id }) => id === template.id));
    await api('/api/templates', {
      method: 'PATCH', headers: owner.headers,
      body: { id: template.id, name: '公开模板', isPublic: true,
        rules: [{ mode: 'regex_include', pattern: '\\d{6}', isActive: true }] },
    });
    const visible = (await api('/api/templates', { headers: owner.headers })).data
      .find(({ id }) => id === template.id);
    assert.equal(visible.name, '公开模板');
    assert.equal(visible.isPublic, true);
    assert.deepEqual(visible.rules.map(({ mode, pattern }) => [mode, pattern]), [['regex_include', '\\d{6}']]);
    await api('/api/templates', {
      method: 'PATCH', headers: owner.headers, body: { id: template.id, isPublic: false },
    });
    const updated = (await api('/api/templates', { headers: owner.headers })).data.find(({ id }) => id === template.id);
    assert.equal(updated.rules.length, 1);
    await api(`/api/templates?id=${template.id}`, { method: 'DELETE', headers: owner.headers });
    assert.equal(await db.rule.count({ where: { templateId: template.id } }), 0);
  });

  await t.test('card creation respects template visibility and template edits belong to the owner', async (t) => {
    const owner = await createUser(db, 'permission-template-owner', { canManageTemplates: true });
    const other = await createUser(db, 'permission-template-other', { canManageTemplates: true });
    const { data: template } = await api('/api/templates', {
      method: 'POST', headers: owner.headers, body: { name: '账号专属' },
    });
    const body = { appName: template.name, templateId: template.id, phone: '13900000012' };

    await t.test('a private template cannot be used by another account', async () => {
      await api('/api/user/cardlinks', { method: 'POST', headers: other.headers, body, status: 400 });
      assert.equal(await db.cardLink.count({ where: { username: other.username } }), 0);
    });
    await t.test('template changes and deletion require the owning account', async () => {
      await api('/api/templates', {
        method: 'PATCH', headers: other.headers, body: { id: template.id, name: '修改模板' }, status: 404,
      });
      await api(`/api/templates?id=${template.id}`, { method: 'DELETE', headers: other.headers, status: 404 });
      const stored = await db.template.findUnique({ where: { id: template.id } });
      assert.equal(stored.username, owner.username);
      assert.equal(stored.name, template.name);
    });
    await t.test('another account can use a shared template without gaining edit rights', async () => {
      await api('/api/templates', {
        method: 'PATCH', headers: owner.headers, body: { id: template.id, isPublic: true },
      });
      assert.equal((await createCard(api, other, body)).templateId, template.id);
      await api('/api/templates', {
        method: 'PATCH', headers: other.headers, body: { id: template.id, name: '共享模板修改' }, status: 404,
      });
    });
  });

  await t.test('card lookup skips rejected candidates and keeps the earliest matching message', async () => {
    const user = await createUser(db, 'candidate-owner', { canManageTemplates: true });
    const { data: template } = await api('/api/templates', {
      method: 'POST', headers: user.headers,
      body: { name: '验证码候选', rules: [
        { mode: 'simple_include', pattern: '验证码' },
        { mode: 'simple_exclude', pattern: '广告' },
        { mode: 'regex_exclude', pattern: 'TEST', isActive: true },
      ] },
    });
    const card = await createCard(api, user, { appName: template.name, templateId: template.id, phone: '13900000013' });
    const { firstUsedAt } = await api(cardLookup(card));
    const messages = ['广告验证码 123456', 'TEST 验证码 789012', ...Array(100).fill('产品提醒'),
      '验证码 000123', '验证码 456789'];
    await db.message.createMany({ data: messages.map((smsContent, index) => ({
      username: user.username, sourceType: 'SMS', senderPhone: card.phone, smsContent,
      smsReceivedAt: Number(firstUsedAt) + 1, systemReceivedAt: Number(firstUsedAt) + 1 + index,
      createdAt: Number(firstUsedAt) + 1,
    })) });
    assert.equal((await api(cardLookup(card))).message, '验证码 000123');
  });

  await t.test('time and length rule modes filter the oldest candidate', async (t) => {
    const user = await createUser(db, 'rule-mode-owner', { canManageTemplates: true });
    const now = Date.now();
    const cases = [
      ['within_minutes', '1', '较旧短信', '新短信', 120_000],
      ['within_hours', '1', '较旧短信', '新短信', 7_200_000],
      ['within_days', '1', '较旧短信', '新短信', 2 * day],
      ['min_length', '4', '短短', '长度足够', 2_000],
      ['max_length', '4', '这条内容过长', '四个汉字', 2_000],
      ['exact_length', '4', '不是四个字', '四个汉字', 2_000],
      ['regex', '^\\d{4}$', 'PREFIX1234', '1234', 2_000],
    ];
    for (const [index, [mode, pattern, rejected, accepted, rejectedAge]] of cases.entries()) {
      await t.test(mode, async () => {
        const { data: template } = await api('/api/templates', {
          method: 'POST', headers: user.headers, body: { name: mode, rules: [{ mode, pattern }] },
        });
        const phone = `1390000002${index}`;
        const card = await createCard(api, user, { appName: mode, templateId: template.id, phone });
        await db.cardLink.update({ where: { id: card.id }, data: { firstUsedAt: now - 3 * day } });
        await db.message.createMany({ data: [[rejected, now - rejectedAge], [accepted, now - 1_000]].map(
          ([smsContent, time]) => ({ username: user.username, sourceType: 'SMS', senderPhone: phone,
            smsContent, smsReceivedAt: time, systemReceivedAt: time, createdAt: time }),
        ) });
        assert.equal((await api(cardLookup(card))).message, accepted);
      });
    }
  });

  await t.test('concurrent lookups set the activation time and message binding only once', async () => {
    const user = await createUser(db, 'concurrent-owner');
    const card = await createCard(api, user, { appName: '并发查码', phone: '13900000014' });
    await db.$executeRaw`CREATE TABLE test_card_writes (cardId TEXT, action TEXT)`;
    await db.$executeRaw`CREATE TRIGGER test_activation_writes AFTER UPDATE OF first_used_at ON cardLinks
      BEGIN INSERT INTO test_card_writes VALUES (NEW.id, 'activate'); END`;
    await db.$executeRaw`CREATE TRIGGER test_binding_writes AFTER UPDATE OF message_id ON cardLinks
      BEGIN INSERT INTO test_card_writes VALUES (NEW.id, 'bind'); END`;
    await api('/api/public/messages', { status: 400 });
    const lookup = () => Promise.all(Array.from({ length: 8 }, () => api(cardLookup(card))));
    const first = await lookup();
    assert.equal(new Set(first.map(({ firstUsedAt }) => String(firstUsedAt))).size, 1);
    const systemReceivedAt = Number(first[0].firstUsedAt) + 1;
    await api('/api/webhook', webhook(user, { smsContent: '验证码 000246', senderPhone: card.phone, systemReceivedAt }));
    const matched = await lookup();
    assert.ok(matched.every(({ message }) => message === '验证码 000246'));
    assert.equal(new Set(matched.map(({ rawMessage }) => rawMessage.id)).size, 1);
    const writes = await db.$queryRaw`SELECT action FROM test_card_writes WHERE cardId = ${card.id} ORDER BY rowid`;
    assert.deepEqual(writes, [{ action: 'activate' }, { action: 'bind' }]);
  });

  await t.test('SMS ingestion, activation cutoff, template matching and stable code binding', async () => {
    const owner = await createUser(db, 'sms-owner', { canManageTemplates: true, showAds: false });
    const other = await createUser(db, 'sms-other');
    const { data: template } = await api('/api/templates', {
      method: 'POST', headers: owner.headers,
      body: { name: '应用 % 测试', rules: [
        { mode: 'simple_include', pattern: '测试应用', isActive: true, orderNum: 1 },
        { mode: 'regex_include', pattern: '验证码\\s+\\d{6}', isActive: true, orderNum: 2 },
        { mode: 'simple_exclude', pattern: '测试应用', isActive: false, orderNum: 3 },
      ] },
    });
    const phone = '13900000001';
    const card = await createCard(api, owner, { appName: template.name, templateId: template.id, phone, expiryDays: 1 });
    const validText = '测试应用验证码 314159';
    const request = (user, data) => api('/api/webhook', webhook(user, { smsContent: validText, senderPhone: phone, ...data }));
    await api('/api/webhook', { ...webhook(owner, { smsContent: validText, webhookKey: 'wrong' }), status: 401 });
    await api('/api/webhook', { ...webhook(owner, { smsContent: validText, sourceType: 'OTHER' }), status: 400 });
    await request(owner, { smsContent: '测试应用验证码 000000', systemReceivedAt: Date.now() - day });
    await api('/api/public/messages', { status: 400 });
    await api(cardLookup({ ...card, phone: '13900000009' }), { status: 404 });
    const waiting = await api(cardLookup(card));
    assert.equal(waiting.message, '');
    assert.ok(Number(waiting.firstUsedAt) > 0);
    const afterActivation = Number(waiting.firstUsedAt) + 1;
    await request(other, { smsContent: '测试应用验证码 111111', systemReceivedAt: afterActivation });
    await request(owner, { senderPhone: '13900000009', systemReceivedAt: afterActivation });
    const clientTime = new Date(afterActivation + 1).toISOString();
    const rawData = '{"fixture":true}';
    assert.deepEqual(await request(owner, {
      sourceType: 'sms', smsReceivedAt: clientTime, timeFormat: 'iso', systemReceivedAt: afterActivation + 1,
      rawData, receiverCard: 'SIM-test', sourceApp: 'fixture-client',
    }), { success: true });
    const found = await api(cardLookup(card));
    assert.equal(found.message, validText);
    assert.equal(found.isExpired, false);
    const stored = await db.message.findUnique({ where: { id: found.rawMessage.id } });
    assert.equal(stored.smsReceivedAt, BigInt(Date.parse(clientTime)));
    assert.equal(stored.systemReceivedAt, BigInt(afterActivation + 1));
    assert.equal(stored.rawData, rawData);
    assert.equal(stored.receiverCard, 'SIM-test');
    assert.equal(stored.sourceApp, 'fixture-client');
    await request(owner, { smsContent: '测试应用验证码 222222', systemReceivedAt: afterActivation + 2 });
    const cached = await api(cardLookup(card));
    assert.equal(cached.message, validText);
    assert.equal(cached.rawMessage.id, found.rawMessage.id);

    const rejected = await createCard(api, owner, { appName: template.name, templateId: template.id, phone: '13900000002' });
    const rejectedStart = await api(cardLookup(rejected));
    await request(owner, {
      senderPhone: rejected.phone, smsContent: '测试应用维护通知',
      systemReceivedAt: Number(rejectedStart.firstUsedAt) + 1,
    });
    assert.equal((await api(cardLookup(rejected))).message, '');
    assert.equal((await db.cardLink.findUnique({ where: { id: rejected.id } })).messageId, null);
    await db.cardLink.update({ where: { id: card.id }, data: { firstUsedAt: Date.now() - 2 * day } });
    assert.equal((await api(cardLookup(card))).isExpired, true);
    const settings = await api(`/api/public/user-ads-setting?cardKey=${card.cardKey}`);
    assert.equal(settings.data.showAds, false);
    assert.equal(settings.data.username, owner.username);
  });

  await t.test('email binding and delivery, source filtering and recipient separation', async () => {
    const owner = await createUser(db, 'mail-owner');
    const receiver = await createUser(db, 'mail-receiver');
    const unrelated = await createUser(db, 'mail-unrelated');
    const email = 'relay@example.test';
    for (const [user, boundEmail] of [[owner, email], [receiver, email], [unrelated, `other-${email}`]]) {
      await api('/api/user/emails', { method: 'POST', headers: user.headers, body: { email: boundEmail } });
    }
    await api('/api/user/emails', { method: 'POST', headers: owner.headers, body: { email }, status: 400 });
    assert.deepEqual((await api('/api/user/emails', { headers: owner.headers })).data.emails, [email]);
    const card = await createCard(api, owner, { type: 'email', phone: email, appName: '邮件验证' });
    const waiting = await api(cardLookup(card));
    assert.equal(waiting.message, '');
    if (Date.now() <= Number(waiting.firstUsedAt)) await delay(2);
    await api('/api/user/emails', {
      method: 'POST', headers: owner.headers, body: { email: `other-${email}` },
    });
    await api('/api/webhook/mail', { method: 'POST',
      body: { senderPhone: `other-${email}`, smsReceivedAt: Date.now(), smsContent: '其他邮箱的验证码 999999' },
    });
    await api('/api/webhook', webhook(owner, {
      senderPhone: email, smsContent: '短信来源的验证码 888888',
    }));
    assert.equal((await api(cardLookup(card))).message, '');
    const content = '邮件验证码 271828';
    const delivery = { senderPhone: email, smsContent: content, smsReceivedAt: String(Date.now()) };
    await api('/api/webhook/mail', { method: 'POST', body: { ...delivery, smsReceivedAt: 'invalid' }, status: 400 });
    const result = await api('/api/webhook/mail', { method: 'POST', body: delivery });
    assert.deepEqual(result.data.map(({ username }) => username).sort(), [owner.username, receiver.username]);
    assert.ok(result.data.every(({ sourceType, rawData }) => sourceType === 'EMAIL' && rawData === null));
    assert.equal((await api(cardLookup(card))).message, content);
    await api('/api/webhook', webhook(owner, { senderPhone: '13900000007', smsContent: '短信验证码 555555' }));
    const filtered = await api('/api/user/messages?sourceType=email&search=271828&page=1&pageSize=1', { headers: owner.headers });
    assert.deepEqual(filtered.data.map(({ smsContent }) => smsContent), [content]);
    assert.deepEqual(filtered.pagination, { page: 1, pageSize: 1, total: 1, totalPages: 1 });
    const sms = await api('/api/user/messages?sourceType=sms', { headers: owner.headers });
    assert.deepEqual(sms.data.map(({ sourceType }) => sourceType), ['SMS', 'SMS']);
    const unrelatedInbox = await api('/api/user/messages', { headers: unrelated.headers });
    assert.equal(unrelatedInbox.pagination.total, 1);
    assert.equal(unrelatedInbox.data[0].smsContent, '其他邮箱的验证码 999999');
    for (const user of [owner, receiver]) {
      await api('/api/user/emails', { method: 'DELETE', headers: user.headers, body: { email } });
    }
    await api('/api/webhook/mail', { method: 'POST', body: delivery, status: 404 });
  });

  await t.test('card filters, default SMS validation and removal of unused cards', async () => {
    const owner = await createUser(db, 'card-owner');
    const other = await createUser(db, 'card-other');
    await api('/api/user/cardlinks', { method: 'POST', headers: owner.headers,
      body: { appName: '错误手机格式', phone: 'invalid' }, status: 400 });
    const data = { appName: '本地测试卡', phone: '13900000003' };
    const used = await createCard(api, owner, { ...data, tags: ['活动'] });
    const unused = await createCard(api, owner, { ...data, tags: ['活动补充'] });
    const foreign = await createCard(api, other, { ...data, tags: ['活动'] });
    const mail = await createCard(api, owner, { ...data, type: 'email', phone: 'cards@example.test', tags: ['活动'] });
    assert.equal(used.type, 'sms');
    await api(cardLookup(used));
    const query = new URLSearchParams({ type: 'sms', status: 'used', tag: '活动', search: data.phone });
    const filtered = await api(`/api/user/cardlinks?${query}`, { headers: owner.headers });
    assert.deepEqual(filtered.data.map(({ cardKey }) => cardKey), [used.cardKey]);
    const exactTag = await api(`/api/user/cardlinks?${new URLSearchParams({ tag: '活动', type: 'sms' })}`,
      { headers: owner.headers });
    assert.equal(exactTag.pagination.total, 1);
    const removal = await api('/api/user/cardlinks/delete', { method: 'POST', headers: owner.headers,
      body: { keys: [used.cardKey, unused.cardKey, foreign.cardKey] } });
    assert.equal(removal.data.deletedCount, 1);
    assert.equal(await db.cardLink.findUnique({ where: { id: unused.id } }), null);
    await api(`/api/user/cardlinks/${foreign.cardKey}`, { method: 'DELETE', headers: owner.headers, status: 404 });
    await api(`/api/user/cardlinks/${mail.cardKey}`, { method: 'DELETE', headers: owner.headers });
    const spare = await createCard(api, owner, data);
    const result = await api('/api/user/cardlinks/delete-unused', { method: 'POST', headers: owner.headers });
    assert.equal(result.data.deletedCount, 1);
    assert.equal(await db.cardLink.findUnique({ where: { id: spare.id } }), null);
    assert.ok(await db.cardLink.findUnique({ where: { id: used.id } }));
    assert.ok(await db.cardLink.findUnique({ where: { id: foreign.id } }));
  });
});
