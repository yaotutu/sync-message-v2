import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { cardLookup, createUser, startApp } from '../support/app.mjs';

const requestedType = process.argv[2];
const fixtures = [
  { type: 'sms', sourceType: 'SMS', sender: '13900000018', code: '012345' },
  { type: 'email', sourceType: 'EMAIL', sender: 'relay@example.test', code: '067890' },
];
const selected = fixtures.filter(({ type }) => !requestedType || type === requestedType);
assert.ok(selected.length, 'Expected sms or email as the client type.');

async function deliverSms(api, headers, { sender, content, receivedAt }) {
  const { data } = await api('/api/user/config', { headers });
  const fields = {
    '{{MSG}}': content,
    '{{RECEIVE_TIME}}': new Date(receivedAt).toISOString(),
    '{{CARD_SLOT}}': sender,
  };
  const body = Object.fromEntries(
    Object.entries(JSON.parse(data.configJson)).map(([key, value]) => [key, fields[value] ?? value]),
  );
  await api('/api/webhook', { method: 'POST', body });
}

async function deliverEmail(api, { sender, content, receivedAt }) {
  await api('/api/webhook/mail', {
    method: 'POST',
    body: { senderPhone: sender, smsContent: content, smsReceivedAt: receivedAt },
  });
}

test('Simulated client delivery', { timeout: 180_000 }, async (t) => {
  const { api, db } = await startApp(t);

  for (const { type, sourceType, sender, code } of selected) {
    await t.test(`${sourceType} webhook stores the fixture and the card retrieves it`, async () => {
      const user = await createUser(db, `client-${type}`, { canManageTemplates: true });
      if (type === 'email') {
        await api('/api/user/emails', { method: 'POST', headers: user.headers, body: { email: sender } });
      }
      const { data: template } = await api('/api/templates', {
        method: 'POST', headers: user.headers,
        body: { name: `测试应用-${type}`, rules: [{ mode: 'simple_include', pattern: '测试验证码' }] },
      });
      const { data: card } = await api('/api/user/cardlinks', {
        method: 'POST', headers: user.headers,
        body: { appName: template.name, templateId: template.id, type, phone: sender },
      });
      const lookup = cardLookup(card);
      const waiting = await api(lookup);
      assert.equal(waiting.message, '');
      assert.ok(Number(waiting.firstUsedAt) > 0);
      const untilAfterActivation = Number(waiting.firstUsedAt) + 1 - Date.now();
      if (untilAfterActivation > 0) await delay(untilAfterActivation);

      const fixture = { sender, content: `测试验证码：${code}`, receivedAt: Date.now() };
      if (type === 'sms') {
        await deliverSms(api, user.headers, fixture);
      } else {
        await deliverEmail(api, fixture);
      }

      const matched = await api(lookup);
      assert.equal(matched.message, fixture.content);
      const { id, smsReceivedAt, senderPhone } = matched.rawMessage;
      assert.equal(matched.rawMessage.sourceType, sourceType);
      assert.equal(senderPhone, sender);
      assert.equal(Number(smsReceivedAt), fixture.receivedAt);
      assert.equal((await api(lookup)).rawMessage.id, id);
      const stored = await db.message.findUnique({ where: { id } });
      assert.equal(stored.username, user.username);
      assert.equal(stored.smsContent, fixture.content);
    });
  }
});
