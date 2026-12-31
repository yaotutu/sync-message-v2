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

  await t.test('reception defaults apply once at issuance and a closed card only reads its binding', async () => {
    const admin = await createUser(db, 'reception-admin', { isAdmin: true });
    const owner = await createUser(db, 'reception-owner');
    const other = await createUser(db, 'reception-other');
    const userSettings = '/api/user/card-reception';
    const adminSettings = '/api/admin/card-reception';
    const patch = (user, body, status = 200) => ({ method: 'PATCH', headers: user.headers, body, status });
    const issue = (appName) => createCard(api, owner, { appName, phone: '13900000085' });
    const windowMinutes = (card) => (Number(card.receiveUntil) - Number(card.createdAt)) / 60_000;

    await api(userSettings, { status: 401 });
    await api(adminSettings, patch(owner, { defaultMinutes: 20 }, 401));
    const defaultCard = await issue('默认时长');
    assert.equal(windowMinutes(defaultCard), 30);
    await api(adminSettings, patch(admin, { defaultMinutes: 45 }));
    await api(userSettings, patch(owner, { userMinutes: 0 }, 400));
    await api(userSettings, patch(owner, { userMinutes: 60 }));
    const boundCard = await issue('自定义时长');
    assert.equal(windowMinutes(boundCard), 60);
    assert.deepEqual((await api(userSettings, { headers: other.headers })).data, { defaultMinutes: 45, userMinutes: null });
    await api(userSettings, patch(owner, { userMinutes: null }));
    const unboundCard = await issue('截止测试');
    assert.equal(windowMinutes(unboundCard), 45);
    assert.equal((await db.cardLink.findUnique({ where: { id: defaultCard.id } })).receiveUntil, BigInt(defaultCard.receiveUntil));

    const boundStart = await api(cardLookup(boundCard));
    const unboundStart = await api(cardLookup(unboundCard));
    const received = Math.max(Number(boundStart.firstUsedAt), Number(unboundStart.firstUsedAt)) + 1;
    await api('/api/webhook', webhook(owner, {
      smsContent: '验证码 621345', senderPhone: boundCard.phone, systemReceivedAt: received,
    }));
    const bound = await api(cardLookup(boundCard));
    assert.equal(bound.message, '验证码 621345');

    await db.cardLink.updateMany({ where: { username: owner.username }, data: { receiveUntil: received + 1 } });
    await delay(Math.max(0, received + 1 - Date.now()));
    const readOnly = await api(cardLookup(boundCard));
    assert.equal(readOnly.receiveClosed, true);
    assert.equal(readOnly.rawMessage.id, bound.rawMessage.id);
    const closed = await api(cardLookup(unboundCard));
    assert.equal(closed.receiveClosed, true);
    assert.equal(closed.rawMessage, null);
    assert.equal((await db.cardLink.findUnique({ where: { id: unboundCard.id } })).messageId, null);
    assert.equal((await api(cardLookup(defaultCard))).firstUsedAt, null);
  });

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

  await t.test('a signed-in user can create, edit and delete their own template', async () => {
    const owner = await createUser(db, 'template-owner');
    const body = { name: '个人模板', rules: [{ mode: 'simple_include', pattern: '测试' }] };
    await api('/api/templates', { status: 401 });
    await api('/api/templates', { method: 'POST', body, status: 401 });
    const { data: template } = await api('/api/templates', { method: 'POST', headers: owner.headers, body });
    await api('/api/templates', {
      method: 'PATCH', headers: owner.headers,
      body: { id: template.id, name: '修改后的个人模板',
        rules: [{ mode: 'regex_include', pattern: '[0-9]{6}', isActive: true }] },
    });
    const visible = (await api('/api/templates', { headers: owner.headers })).data
      .find(({ id }) => id === template.id);
    assert.equal(visible.name, '修改后的个人模板');
    assert.deepEqual(visible.rules.map(({ mode, pattern }) => [mode, pattern]), [['regex_include', '[0-9]{6}']]);
    await api(`/api/templates?id=${template.id}`, { method: 'DELETE', headers: owner.headers });
    assert.equal(await db.rule.count({ where: { templateId: template.id } }), 0);
  });

  await t.test('deleting a template atomically invalidates all linked cards and leaves unrelated cards alone', async () => {
    const owner = await createUser(db, 'template-delete-owner');
    const other = await createUser(db, 'template-delete-other');
    const { data: template } = await api('/api/templates', {
      method: 'POST', headers: owner.headers,
      body: { name: '删除测试', rules: [{ mode: 'simple_include', pattern: '验证码' }] },
    });
    const waiting = await createCard(api, owner, { appName: template.name, templateId: template.id, phone: '13900000092' });
    const bound = await createCard(api, owner, { appName: template.name, templateId: template.id, phone: '13900000093' });
    const unrelated = await createCard(api, owner, { appName: '独立卡密', phone: '13900000094' });
    const { firstUsedAt } = await api(cardLookup(bound));
    await api('/api/webhook', webhook(owner, {
      senderPhone: bound.phone, smsContent: '验证码 729034', systemReceivedAt: Number(firstUsedAt) + 1,
    }));
    const { rawMessage } = await api(cardLookup(bound));
    assert.ok(rawMessage);

    const endpoint = `/api/templates?id=${template.id}`;
    await api(endpoint, { method: 'DELETE', headers: other.headers, status: 404 });
    assert.equal(await db.cardLink.count({ where: { templateId: template.id } }), 2);

    await db.$executeRaw`CREATE TRIGGER test_reject_template_delete BEFORE DELETE ON "Template"
      WHEN OLD.name = '删除测试' BEGIN SELECT RAISE(ABORT, 'fixture rejects template deletion'); END`;
    try {
      await api(endpoint, { method: 'DELETE', headers: owner.headers, status: 500 });
      assert.equal(await db.cardLink.count({ where: { templateId: template.id } }), 2);
      assert.equal((await api(cardLookup(bound))).rawMessage.id, rawMessage.id);
    } finally {
      await db.$executeRaw`DROP TRIGGER test_reject_template_delete`;
    }

    await api(endpoint, { method: 'DELETE', headers: owner.headers });
    const missing = await api(cardLookup({ ...waiting, cardKey: 'nonexistent-card-key' }), { status: 404 });
    assert.equal(missing.error, '卡密链接不存在或已失效，请联系发卡方重新获取');
    for (const card of [waiting, bound]) {
      assert.deepEqual(await api(cardLookup(card), { status: 404 }), missing);
      assert.equal(await db.cardLink.findUnique({ where: { id: card.id } }), null);
    }
    assert.equal(await db.rule.count({ where: { templateId: template.id } }), 0);
    assert.ok(await db.message.findUnique({ where: { id: rawMessage.id } }));
    await api(cardLookup(unrelated));
  });

  await t.test('card creation validates requests and preserves SMS and email values', async () => {
    const owner = await createUser(db, 'card-creation-validation');
    const endpoint = '/api/user/cardlinks';
    const base = { appName: '校验商品' };
    const denied = await api(endpoint, { method: 'POST', body: base, status: 401 });
    assert.equal(denied.message, '请提供用户名和密码');

    const invalid = [
      [{ appName: '' }, '应用名称不能为空'],
      [{ phone: '   ' }, '请提供有效的手机号（11位数字，以1开头）'],
      [{ tags: '活动' }, '标签必须是数组格式'],
      [{ tags: [' '] }, '标签不能为空'],
      [{ tags: ['字'.repeat(51)] }, '标签长度不能超过50个字符'],
      [{ templateId: 'unknown-template' }, '指定的模板不存在'],
    ];
    for (const [fields, message] of invalid) {
      const response = await api(endpoint, { method: 'POST', headers: owner.headers, body: { ...base, ...fields }, status: 400 });
      assert.deepEqual(response, { success: false, message });
    }
    assert.equal(await db.cardLink.count({ where: { username: owner.username } }), 0);

    const sms = await createCard(api, owner, { ...base, phone: ' 13900000090 ', expiryDays: '3', tags: [' 活动 '] });
    assert.equal(sms.type, 'sms');
    assert.equal(sms.phone, '13900000090');
    assert.equal(sms.expiryDays, 3);
    assert.deepEqual(sms.tags, [' 活动 ']);
    assert.equal((await createCard(api, owner, base)).phone, null);
    const email = await createCard(api, owner, { ...base, type: 'email', phone: ' relay@example.test ' });
    assert.equal(email.phone, 'relay@example.test');
  });

  await t.test('card creation respects template visibility and template edits belong to the owner', async (t) => {
    const owner = await createUser(db, 'permission-template-owner');
    const other = await createUser(db, 'permission-template-other');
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
    await t.test('only the owner can list and use the template for issuance', async () => {
      assert.deepEqual((await api('/api/templates', { headers: other.headers })).data, []);
      const card = await createCard(api, owner, { ...body, appName: '请求中的名称' });
      assert.equal(card.templateId, template.id);
      assert.equal(card.appName, template.name);
    });
  });

  await t.test('card lookup crosses a batch of tied timestamps and keeps the first matching message', async () => {
    const user = await createUser(db, 'candidate-owner');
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
    const receivedAt = Number(firstUsedAt) + 1;
    await db.message.createMany({ data: messages.map((smsContent) => ({
      username: user.username, sourceType: 'SMS', senderPhone: card.phone, smsContent,
      smsReceivedAt: receivedAt, systemReceivedAt: receivedAt, createdAt: receivedAt,
    })) });
    const found = await api(cardLookup(card));
    assert.equal(found.message, '验证码 000123');
    const stored = await db.cardLink.findUnique({ where: { id: card.id } });
    assert.equal(stored.messageId, found.rawMessage.id);
  });

  await t.test('time and length rule modes filter the oldest candidate', async (t) => {
    const user = await createUser(db, 'rule-mode-owner');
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
    const owner = await createUser(db, 'sms-owner', { showAds: false });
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
    for (const [changes, error] of [
      [{ senderPhone: ' ' }, '缺少发件人邮箱'],
      [{ smsContent: ' ' }, '缺少邮件内容'],
      [{ smsReceivedAt: 'invalid' }, '邮件接收时间必须为毫秒时间戳'],
    ]) {
      const invalid = await api('/api/webhook/mail', { method: 'POST', body: { ...delivery, ...changes }, status: 400 });
      assert.deepEqual(invalid, { success: false, error });
    }
    const result = await api('/api/webhook/mail', { method: 'POST', body: delivery });
    assert.equal(result.message, '邮件消息处理成功，共存储 2 条记录');
    assert.deepEqual(result.data.map(({ username }) => username).sort(), [owner.username, receiver.username]);
    assert.ok(result.data.every(({ sourceType, rawData }) => sourceType === 'EMAIL' && rawData === null));
    assert.equal(new Set(result.data.map(({ systemReceivedAt }) => systemReceivedAt)).size, 1);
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
    const unbound = await api('/api/webhook/mail', { method: 'POST', body: delivery, status: 404 });
    assert.deepEqual(unbound, { success: false, error: '未找到匹配用户' });
  });

  await t.test('mail delivery rolls back all recipients if a later write fails', async () => {
    const email = 'atomic-mail@example.test';
    const recipients = await Promise.all(['mail-atomic-a', 'mail-atomic-b'].map((username) =>
      createUser(db, username, { emails: JSON.stringify([email]) }),
    ));
    const delivery = { senderPhone: email, smsReceivedAt: Date.now(), smsContent: '邮件事务测试' };
    await db.$executeRaw`CREATE TRIGGER test_mail_delivery_rollback BEFORE INSERT ON messages
      WHEN NEW.sender_phone = 'atomic-mail@example.test'
        AND EXISTS (SELECT 1 FROM messages WHERE sender_phone = NEW.sender_phone)
      BEGIN SELECT RAISE(ABORT, 'fixture rejects the second mail write'); END`;
    try {
      const failed = await api('/api/webhook/mail', { method: 'POST', body: delivery, status: 500 });
      assert.deepEqual(failed, { success: false, error: '服务器内部错误' });
      assert.equal(await db.message.count({ where: { senderPhone: email } }), 0);
    } finally {
      await db.$executeRaw`DROP TRIGGER test_mail_delivery_rollback`;
    }
    const retried = await api('/api/webhook/mail', { method: 'POST', body: delivery });
    assert.deepEqual(retried.data.map(({ username }) => username).sort(), recipients.map(({ username }) => username));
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
