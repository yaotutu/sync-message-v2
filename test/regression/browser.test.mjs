import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { createUser, startApp } from '../support/app.mjs';

const clipboardPermissions = ['clipboard-read', 'clipboard-write'];

async function newPage(context) {
  const page = await context.newPage();
  page.setDefaultTimeout(60_000);
  page.setDefaultNavigationTimeout(90_000);
  return page;
}

async function signIn(page, base, user, destination = 'user') {
  await page.goto(base);
  await page.getByLabel('用户名', { exact: true }).fill(user.username);
  await page.getByLabel('密码', { exact: true }).fill(user.password);
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await page.waitForURL(`${base}/${destination}`);
}

function testCardUrl(link, base) {
  const { pathname, search } = new URL(link);
  return new URL(pathname + search, base);
}

async function selectTemplate(page, name) {
  await page.getByRole('combobox', { name: /选择应用模板/ }).click();
  await page.getByRole('option').filter({ hasText: name }).click();
}

async function generateCards(page, expectedCount) {
  await page.getByRole('button', { name: '生成卡密链接', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByText(`已成功生成 ${expectedCount} 个链接并复制到剪贴板！`, { exact: true }).waitFor();
  const links = (await page.evaluate(() => navigator.clipboard.readText())).trim().split('\n');
  assert.equal(links.length, expectedCount);
  assert.equal(new Set(links).size, expectedCount);
  await dialog.getByRole('button', { name: '确定', exact: true }).click();
  return links;
}

test('browser regression suite', { timeout: 900_000 }, async (t) => {
  const { api, base, db } = await startApp(t, { production: true });
  const browser = await chromium.launch();
  t.after(() => browser.close());

  await t.test('buyer waits for SMS, sees and copies the OTP, then sees the expiry state', async () => {
    const owner = await createUser(db, 'browser-buyer-card-owner', { showAds: false });
    const { data: card } = await api('/api/user/cardlinks', {
      method: 'POST', headers: owner.headers,
      body: { appName: '浏览器测试产品', phone: '13900000008', expiryDays: 1 },
    });
    const context = await browser.newContext({ permissions: clipboardPermissions });
    try {
      const page = await newPage(context);
      await page.goto(testCardUrl(card.url, base).href);
      await page.getByText('正在获取验证码，请稍候...', { exact: true }).waitFor();
      const used = await db.cardLink.findUnique({ where: { id: card.id } });
      assert.ok(used.firstUsedAt);
      await api('/api/webhook', {
        method: 'POST', body: {
          username: owner.username, webhookKey: owner.webhookKey, sourceType: 'SMS',
          smsContent: '测试验证码：012345，请勿转发。', senderPhone: card.phone,
          systemReceivedAt: Number(used.firstUsedAt) + 1,
        },
      });
      const dialog = page.getByRole('dialog');
      await dialog.getByText('验证码已获取', { exact: true }).waitFor();
      assert.equal(await dialog.getByText('012345', { exact: true }).textContent(), '012345');
      await dialog.getByRole('button', { name: '知道了' }).click();
      await page.getByRole('button', { name: '复制验证码', exact: true }).click();
      assert.equal(await page.evaluate(() => navigator.clipboard.readText()), '012345');

      await db.cardLink.update({ where: { id: card.id }, data: { firstUsedAt: Date.now() - 2 * 86_400_000 } });
      await page.reload();
      await page.getByText('卡密已过期', { exact: true }).waitFor();
    } finally {
      await context.close();
    }
  });

  await t.test('merchant signs in, opens both card managers and filters the inbox', async () => {
    const email = 'merchant-relay@example.test';
    const merchant = await createUser(db, 'browser-merchant', { emails: JSON.stringify([email]) });
    const smsText = '测试短信验证码 314159';
    const emailText = '测试邮件验证码 271828';
    await api('/api/webhook', {
      method: 'POST', body: {
        username: merchant.username, webhookKey: merchant.webhookKey, sourceType: 'SMS',
        smsContent: smsText, senderPhone: '13900000005',
      },
    });
    await api('/api/webhook/mail', {
      method: 'POST', body: { senderPhone: email, smsReceivedAt: Date.now(), smsContent: emailText },
    });
    const context = await browser.newContext();
    try {
      const page = await newPage(context);
      await signIn(page, base, merchant);
      await page.getByRole('link', { name: /短信卡密链接管理/ }).click();
      await page.getByText('手机卡密链接生成', { exact: true }).waitFor();
      await page.goto(`${base}/user`);
      await page.getByRole('link', { name: /邮件卡密链接管理/ }).click();
      await page.getByText('邮箱卡密链接生成', { exact: true }).waitFor();
      await page.goto(`${base}/user`);
      await page.getByRole('link', { name: /我的消息/ }).click();
      await page.getByText(smsText, { exact: true }).waitFor();
      await page.getByText(emailText, { exact: true }).waitFor();
      await page.getByRole('button', { name: '邮件', exact: true }).click();
      await page.getByText(smsText, { exact: true }).waitFor({ state: 'hidden' });
      await page.getByText(emailText, { exact: true }).waitFor();
      await page.getByRole('button', { name: '短信', exact: true }).click();
      await page.getByText(emailText, { exact: true }).waitFor({ state: 'hidden' });
      await page.getByText(smsText, { exact: true }).waitFor();
    } finally {
      await context.close();
    }
  });

  await t.test('merchant creates an email card in the UI and a mobile buyer receives the matching OTP', async () => {
    const merchant = await createUser(db, 'browser-email-merchant', { canManageTemplates: true, showAds: false });
    const email = 'browser-email-card@example.test';
    const templateName = '邮件商品验证';
    const rule = '邮件商品登录';
    const merchantContext = await browser.newContext({ permissions: clipboardPermissions });
    const buyerContext = await browser.newContext({
      permissions: clipboardPermissions,
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    try {
      const page = await newPage(merchantContext);
      await signIn(page, base, merchant);
      const emailInput = page.getByLabel('新邮箱地址');
      await page.getByRole('link', { name: /邮箱绑定/ }).click();
      await emailInput.fill('invalid-email');
      await page.getByRole('button', { name: '添加', exact: true }).click();
      await page.getByText('请输入有效的邮箱地址', { exact: true }).waitFor();
      await emailInput.fill(email);
      await page.getByRole('button', { name: '添加', exact: true }).click();
      await page.getByText(email, { exact: true }).waitFor();
      await page.reload();
      await page.getByText(email, { exact: true }).waitFor();

      await page.goto(`${base}/templates`);
      await page.getByRole('button', { name: '创建模板', exact: true }).click();
      await page.getByLabel('模板名称').fill(templateName);
      await page.getByRole('button', { name: '添加规则', exact: true }).click();
      await page.getByPlaceholder('输入匹配文本').fill(rule);
      await page.getByRole('button', { name: '保存', exact: true }).click();
      await page.getByRole('heading', { name: templateName, exact: true }).waitFor();
      await page.getByText(`必须包含: ${rule}`, { exact: true }).waitFor();

      await page.goto(`${base}/user/cardlinks?type=email`);
      await selectTemplate(page, templateName);
      await page.getByRole('checkbox', { name: email, exact: true }).check();
      const [emailLink] = await generateCards(page, 1);
      const url = testCardUrl(emailLink, base);
      assert.equal(url.searchParams.get('phone'), email);

      const buyer = await newPage(buyerContext);
      await buyer.goto(url.href);
      await buyer.getByText('正在获取验证码，请稍候...', { exact: true }).waitFor();
      await buyer.getByText(email, { exact: true }).waitFor();
      await buyer.getByRole('button', { name: '复制账号', exact: true }).click();
      assert.equal(await buyer.evaluate(() => navigator.clipboard.readText()), email);

      for (const smsContent of ['无关通知，验证码：999999', `${rule}，验证码：067890`]) {
        await api('/api/webhook/mail', {
          method: 'POST', body: { senderPhone: email, smsReceivedAt: Date.now(), smsContent },
        });
      }
      const codeDialog = buyer.getByRole('dialog');
      await codeDialog.getByText('067890', { exact: true }).waitFor();
      await codeDialog.getByRole('button', { name: '知道了' }).click();
      await buyer.reload();
      await codeDialog.getByText('067890', { exact: true }).waitFor();

      await page.goto(`${base}/user/emails`);
      const boundEmail = page.getByText(email, { exact: true });
      await boundEmail.locator('..').getByRole('button').click();
      await page.getByRole('dialog').getByRole('button', { name: '确认', exact: true }).click();
      await page.getByText('暂无绑定邮箱，请添加', { exact: true }).waitFor();
      await api('/api/webhook/mail', {
        method: 'POST', body: { senderPhone: email, smsReceivedAt: Date.now(), smsContent: `${rule}，验证码：777777` },
        status: 404,
      });
    } finally {
      await buyerContext.close();
      await merchantContext.close();
    }
  });

  await t.test('merchant generates grouped SMS cards, searches them and removes only unused cards', async () => {
    const merchant = await createUser(db, 'browser-sms-batch', { canManageTemplates: true });
    const templateName = '批量短信商品';
    await api('/api/templates', { method: 'POST', headers: merchant.headers, body: { name: templateName } });
    const context = await browser.newContext({ permissions: clipboardPermissions });
    const buyerContext = await browser.newContext();
    try {
      const page = await newPage(context);
      await signIn(page, base, merchant);
      await page.getByRole('link', { name: /短信卡密链接管理/ }).click();
      await selectTemplate(page, templateName);
      const phones = page.getByPlaceholder('请输入手机号（11位数字，以1开头）');
      await phones.fill('123');
      await page.getByRole('button', { name: '生成卡密链接', exact: true }).click();
      await page.getByText('请检查输入的手机号格式', { exact: true }).waitFor();
      await phones.fill('13900000030');
      await page.getByRole('button', { name: '添加手机号', exact: true }).click();
      await phones.nth(1).fill('13900000031');
      await page.getByRole('combobox', { name: /循环模式/ }).click();
      await page.getByRole('option', { name: '分组循环', exact: true }).click();
      await page.getByRole('spinbutton', { name: '', exact: true }).fill('2');
      await page.getByRole('spinbutton', { name: '过期天数' }).fill('3');
      const links = await generateCards(page, 4);
      const urls = links.map((link) => testCardUrl(link, base));
      assert.deepEqual(urls.map((url) => url.searchParams.get('phone')),
        ['13900000030', '13900000030', '13900000031', '13900000031']);

      const buyer = await newPage(buyerContext);
      await buyer.goto(urls[0].href);
      await buyer.getByText('正在获取验证码，请稍候...', { exact: true }).waitFor();

      const usedKey = urls[0].searchParams.get('cardKey');
      const unusedKey = urls[2].searchParams.get('cardKey');
      const search = page.getByPlaceholder('搜索链接、卡密或手机号');
      await page.getByRole('button', { name: '全部', exact: true }).click();
      await search.fill(usedKey);
      await page.getByRole('button', { name: '搜索', exact: true }).click();
      await page.getByText(`卡密：${usedKey}`, { exact: true }).waitFor();
      await page.getByText('过期天数：3 天', { exact: true }).waitFor();
      await page.getByText(`卡密：${unusedKey}`, { exact: true }).waitFor({ state: 'hidden' });
      await page.getByRole('button', { name: '×', exact: true }).click();

      await page.getByRole('button', { name: '批量删除未使用', exact: true }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByRole('button', { name: '确认', exact: true }).click();
      await dialog.getByText('成功删除 3 个未使用卡密链接', { exact: true }).waitFor();
      await dialog.getByRole('button', { name: '确定', exact: true }).click();
      await page.getByText(`卡密：${usedKey}`, { exact: true }).waitFor();
      await page.getByText(`卡密：${unusedKey}`, { exact: true }).waitFor({ state: 'hidden' });

      await buyer.goto(urls[2].href);
      await buyer.getByRole('alert').filter({ hasText: '卡密链接不存在' }).waitFor();
    } finally {
      await buyerContext.close();
      await context.close();
    }
  });

  await t.test('administrator creates a user and grants access to template management', async () => {
    const admin = await createUser(db, 'browser-account-admin', { isAdmin: true });
    const merchant = { username: 'browser-created-user', password: 'fixture-created-user' };
    const adminContext = await browser.newContext();
    const merchantContext = await browser.newContext();
    try {
      const adminPage = await newPage(adminContext);
      await signIn(adminPage, base, admin, 'admin');
      await adminPage.getByRole('link', { name: /用户管理/ }).click();
      await adminPage.getByLabel('用户名', { exact: true }).fill(merchant.username);
      await adminPage.getByLabel('密码', { exact: true }).fill(merchant.password);
      await adminPage.getByRole('button', { name: '添加用户', exact: true }).click();
      const row = adminPage.getByRole('row').filter({ hasText: merchant.username });
      await row.getByRole('cell', { name: merchant.username, exact: true }).waitFor();

      const page = await newPage(merchantContext);
      await signIn(page, base, merchant);
      const templateAccessHint = page.getByText('请联系管理员开通该权限', { exact: true });
      await templateAccessHint.waitFor();
      await page.goto(`${base}/admin/users`);
      await page.waitForURL(`${base}/user`);
      await templateAccessHint.waitFor();
      await page.goto(`${base}/templates`);
      await page.getByRole('alert').filter({ hasText: '无模版管理权限' }).waitFor();

      await row.getByRole('checkbox', { name: '已禁用', exact: true }).click();
      await row.getByRole('checkbox', { name: '已启用', exact: true }).waitFor();
      await page.goto(`${base}/user`);
      await page.getByRole('button', { name: '退出登录', exact: true }).click();
      await page.waitForURL(`${base}/`);
      await signIn(page, base, merchant);
      await page.getByRole('link', { name: /应用模版/ }).click();
      await page.getByRole('heading', { name: '模板管理', exact: true }).waitFor();
      await page.getByRole('button', { name: '创建模板', exact: true }).click();
      await page.getByLabel('模板名称').waitFor();
    } finally {
      await merchantContext.close();
      await adminContext.close();
    }
  });
});
