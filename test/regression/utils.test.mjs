import assert from 'node:assert/strict';
import { test } from 'node:test';
import { extractVerificationCode } from '../../src/app/view/utils/messageUtils.js';
import {
  calculateExpiryTime, calculateRemainingDays, checkExpiration, formatTimestamp,
  safeToBoolean, safeToNumber, safeToString,
} from '../../src/lib/utils/type-conversion.js';
import { formatExpiryDate, isAccountActive } from '../../src/lib/utils/account.js';
import { processMessagesWithRules } from '../../src/lib/services/messageProcessor.js';

const day = 86_400_000;

test('message rules preserve order and skip inactive, unknown and malformed rules', (t) => {
  const log = t.mock.method(console, 'error', () => {});
  const messages = ['通知', 'Code 01', 'TEST code 02', 'CODE 03'].map((smsContent) => ({ smsContent }));
  const rules = [
    { mode: 'regex_exclude', pattern: 'test', orderNum: 5, isActive: true },
    { mode: 'simple_exclude', pattern: 'Code', orderNum: 4, isActive: false },
    { mode: 'unknown', pattern: '', orderNum: 3, isActive: true },
    { mode: 'regex', pattern: '[', orderNum: 2, isActive: true },
    { mode: 'regex_include', pattern: '^.*code [0-9]{2}$', orderNum: 1, isActive: true },
  ];
  assert.deepEqual(processMessagesWithRules(messages, rules), [messages[1], messages[3]]);
  assert.deepEqual(rules.map(({ orderNum }) => orderNum), [5, 4, 3, 2, 1]);
  assert.equal(log.mock.callCount(), 1);

  let timeChecks = 0;
  const clock = () => { timeChecks += 1; return 60_000; };
  assert.deepEqual(processMessagesWithRules(messages, [
    { mode: 'within_minutes', pattern: '1', orderNum: 2, isActive: true },
    { mode: 'simple_include', pattern: '不存在的内容', orderNum: 1, isActive: true },
  ], clock), []);
  assert.equal(timeChecks, 0);
});

test('code extraction preserves leading zeroes and handles absent codes', () => {
  assert.equal(extractVerificationCode('订单 123456，验证码：001234'), '001234');
  assert.equal(extractVerificationCode('验证码: 1234'), '1234');
  assert.equal(extractVerificationCode('验证码: 12345678'), '12345678');
  assert.equal(extractVerificationCode('验证码 123'), null);
  assert.equal(extractVerificationCode('一般消息 314159'), null);
  assert.equal(extractVerificationCode(null), null);
});

test('timestamp conversion supports Prisma BigInt and JSON strings', () => {
  const time = 1_750_000_000_000;
  for (const value of [time, String(time), BigInt(time)]) {
    assert.equal(safeToNumber(value), time);
    assert.equal(safeToString(value), String(time));
    assert.equal(formatTimestamp(value, 'en-US'), formatTimestamp(time, 'en-US'));
  }
  assert.equal(safeToNumber('invalid', 42), 42);
  assert.equal(safeToString(null, 'fallback'), 'fallback');
  assert.equal(formatTimestamp(0), '');
  assert.equal(safeToBoolean('TRUE'), true);
  assert.equal(safeToBoolean('false'), false);
});

test('card expiration remains stable for pending, permanent and expired cards', () => {
  const time = Date.now();
  assert.equal(calculateExpiryTime(String(time), 2), time + 2 * day);
  assert.equal(checkExpiration(null, 1), false);
  assert.equal(checkExpiration(time - 3 * day, null), false);
  assert.equal(checkExpiration(time - 3 * day, 1), true);
  assert.equal(checkExpiration(time - day / 2, 1), false);
  assert.equal(calculateRemainingDays(BigInt(time - day / 2), 2), 2);
  assert.equal(calculateRemainingDays(time - 3 * day, 1), 0);
});

test('account expiry uses YYYYMMDD dates and includes the expiry day', () => {
  const today = new Date().toISOString().slice(0, 10).replaceAll('-', '');
  assert.equal(isAccountActive(today), true);
  assert.equal(isAccountActive('20000101'), false);
  assert.equal(isAccountActive(null), true);
  assert.equal(formatExpiryDate(null), '永久有效');
  assert.equal(formatExpiryDate('20000101'), '20000101');
});
