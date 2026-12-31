import {
  generateCardLinkKey as dbGenerateCardLinkKey,
  generateCardLinkUrl as dbGenerateCardLinkUrl,
  createCardLink as dbCreateCardLink,
  getUserCardLinks as dbGetUserCardLinks,
  getCardLink as dbGetCardLink,
  getUserByCardKey as dbGetUserByCardKey,
  activatePublicCardLink,
  bindPublicCardMessage,
  getPublicCardLink,
} from '../db/cardlinks.js';
import { findCardMessageCandidates } from '../db/messages.js';
import { getUsableTemplateById } from '../db/templates.js';
import { checkExpiration } from '../utils/type-conversion.js';
import { processMessagesWithRules } from './messageProcessor.js';
import { getReceptionSettings } from './card-reception.js';
import { getTemplateRules } from './templates.js';

const messageBatchSize = 100;

async function findFirstMatchingMessage(card) {
  const limit = card.templateId ? messageBatchSize : 1;
  let after;
  do {
    const candidates = await findCardMessageCandidates(card, after, limit);
    const [match] = card.templateId
      ? processMessagesWithRules(candidates, await getTemplateRules(card.templateId))
      : candidates;
    if (match) return match;
    after = candidates.length === limit ? candidates.at(-1) : undefined;
  } while (after && Date.now() < card.receiveUntil);
}

export async function lookupCardMessage(lookup) {
  let card = await getPublicCardLink(lookup);
  if (!card) return null;

  if (card.firstUsedAt === null && !card.message && Date.now() < card.receiveUntil) {
    await activatePublicCardLink(card.id);
    card = await getPublicCardLink(lookup);
    if (!card) return null;
  }

  let message = card.message;
  if (!message && card.firstUsedAt !== null && Date.now() < card.receiveUntil) {
    const candidate = await findFirstMatchingMessage(card);
    if (candidate) await bindPublicCardMessage(card.id, candidate.id);

    // Read the stored binding so concurrent lookups agree on the winning message.
    const currentCard = await getPublicCardLink(lookup);
    if (!currentCard) return null;
    message = currentCard.message?.id === candidate?.id ? candidate : currentCard.message;
  }

  return {
    message: message?.smsContent ?? '',
    firstUsedAt: card.firstUsedAt,
    rawMessage: message ?? null,
    expiryDays: card.expiryDays,
    receiveUntil: card.receiveUntil,
    receiveClosed: Date.now() >= card.receiveUntil,
    isExpired: checkExpiration(card.firstUsedAt, card.expiryDays),
  };
}

/**
 * 生成卡密链接的key
 * @returns {string}
 */
export function generateCardLinkKey() {
  return dbGenerateCardLinkKey();
}

/**
 * 生成卡密链接URL
 * @param {string} key
 * @param {string} appName
 * @param {string|null} phone
 * @returns {string}
 */
export function generateCardLinkUrl(key, appName, phone) {
  return dbGenerateCardLinkUrl(key, appName, phone);
}

/**
 * 创建新的卡密链接
 * @param {string} username
 * @param {import('../../types').CreateCardLinkDTO} data
 */
export async function createCardLink(username, data) {
  if (!data.appName) {
    return { success: false, message: '应用名称不能为空' };
  }

  const type = data.type || 'sms';
  const phone = type === 'sms' && !data.phone ? undefined : data.phone?.trim();
  if (type === 'sms' && phone !== undefined && !/^1\d{10}$/.test(phone)) {
    return { success: false, message: '请提供有效的手机号（11位数字，以1开头）' };
  }

  let tags = [];
  if (data.tags) {
    if (!Array.isArray(data.tags)) {
      return { success: false, message: '标签必须是数组格式' };
    }
    for (const tag of data.tags) {
      if (typeof tag !== 'string' || tag.trim().length === 0) {
        return { success: false, message: '标签不能为空' };
      }
      if (tag.length > 50) {
        return { success: false, message: '标签长度不能超过50个字符' };
      }
    }
    tags = data.tags;
  }

  let appName = data.appName;
  if (data.templateId) {
    const template = await getUsableTemplateById(data.templateId, username);
    if (!template) {
      return { success: false, message: '指定的模板不存在' };
    }
    appName = template.name || appName;
  }

  const { defaultMinutes, userMinutes } = await getReceptionSettings(username);
  const card = await dbCreateCardLink(username, {
    appName,
    phone: phone || undefined,
    templateId: data.templateId,
    expiryDays: data.expiryDays,
    tags,
    type,
  }, userMinutes ?? defaultMinutes);
  return { success: true, data: card };
}

/**
 * 获取用户的卡密链接列表
 * @param {string} username
 * @returns {Promise<Array<Object>>}
 */
export async function getUserCardLinks(username) {
  const { links } = await dbGetUserCardLinks(username);
  return links;
}

/**
 * 根据卡密获取卡密链接
 * @param {string} key
 * @returns {Promise<Object|null>}
 */
export async function getCardLink(key) {
  console.log(`[services/cardlinks] 尝试获取卡密链接: ${key}`);

  try {
    const cardLink = await dbGetCardLink(key);

    if (!cardLink) {
      console.log(`[services/cardlinks] 未找到卡密链接: ${key}`);
      return null;
    }

    console.log(`[services/cardlinks] 成功获取卡密链接: ${JSON.stringify(cardLink)}`);
    return cardLink;
  } catch (error) {
    console.error(`[services/cardlinks] 获取卡密链接失败:`, error);
    return null;
  }
}

/**
 * 根据卡密链接key获取用户信息
 * @param {string} cardKey
 * @returns {Promise<Object|null>}
 */
export async function getUserByCardKey(cardKey) {
  return dbGetUserByCardKey(cardKey);
}
