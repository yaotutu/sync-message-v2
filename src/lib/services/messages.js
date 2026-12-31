import prisma, { transaction } from '../db/index.js';
import { createMessage, findUserMessages } from '../db/messages.js';
import { findUsersByEmail } from '../db/users.js';
import { notifyCardChanges } from './card-notifications.js';

/**
 * @typedef {Omit<import('@prisma/client').Prisma.MessageUncheckedCreateInput, 'createdAt' | 'smsReceivedAt' | 'systemReceivedAt'> & { smsReceivedAt: number | bigint, systemReceivedAt?: number | bigint }} MessageInput
 */
/** @param {MessageInput} message */
export async function addMessage(message) {
  try {
    await storeMessage(message);
    notifyCardChanges(message.username);
    return { success: true };
  } catch (error) {
    console.error('添加消息失败:', error);
    return { success: false, message: '添加消息失败' };
  }
}

export async function deliverMail({ senderPhone, smsContent, smsReceivedAt }) {
  const users = await findUsersByEmail(senderPhone);
  if (users.length === 0) return [];

  const systemReceivedAt = Date.now();
  const delivered = await transaction((client) => Promise.all(
    users.map(({ username }) => storeMessage({
      username,
      smsContent,
      sourceType: 'EMAIL',
      smsReceivedAt,
      systemReceivedAt,
      senderPhone,
    }, client)),
  ));
  for (const { username } of delivered) notifyCardChanges(username);
  return delivered;
}

/**
 * @param {MessageInput} message
 * @param {import('@prisma/client').Prisma.TransactionClient} [client]
 */
function storeMessage({ smsReceivedAt, systemReceivedAt = Date.now(), ...data }, client) {
  return createMessage({
    ...data,
    smsReceivedAt: BigInt(smsReceivedAt),
    systemReceivedAt: BigInt(systemReceivedAt),
    createdAt: BigInt(Date.now()),
  }, client);
}

/**
 * 获取用户消息
 * @param {string} username - 用户名
 * @param {number} [page=1] - 页码
 * @param {number} [pageSize=10] - 每页数量
 * @param {string} [search] - 搜索内容
 * @param {string} [sourceType] - 来源类型筛选 (sms, email)
 * @returns {Promise<{success: boolean, data?: Array<Message>, total?: number, message?: string}>}
 */
export async function getUserMessages(username, page = 1, pageSize = 10, search, sourceType) {
  try {
    const { messages, total } = await findUserMessages(username, page, pageSize, search, sourceType);
    return { success: true, data: messages, total };
  } catch (error) {
    console.error('获取用户消息失败:', error);
    return { success: false, message: '获取用户消息失败' };
  }
}

/**
 * 清理旧消息(保留最近1000条)
 * @param {string} username
 * @returns {Promise<{success: boolean, message?: string}>}
 */
export async function cleanupOldMessages(username) {
  try {
    const count = await prisma.message.count({
      where: { username },
    });

    if (count > 1000) {
      const toDelete = count - 1000;
      const oldestMessages = await prisma.message.findMany({
        where: { username },
        orderBy: { systemReceivedAt: 'asc' },
        take: toDelete,
        select: { id: true },
      });

      await prisma.message.deleteMany({
        where: {
          id: { in: oldestMessages.map((m) => m.id) },
        },
      });
    }

    return { success: true };
  } catch (error) {
    console.error('清理旧消息失败:', error);
    return { success: false, message: '清理旧消息失败' };
  }
}

/**
 * 获取所有消息
 * @returns {Promise<{success: boolean, data?: Array<Message>, message?: string}>}
 */
export async function getAllMessages() {
  try {
    const messages = await prisma.message.findMany({
      orderBy: { systemReceivedAt: 'desc' },
    });
    return { success: true, data: messages };
  } catch (error) {
    console.error('获取所有消息失败:', error);
    return { success: false, message: '获取所有消息失败' };
  }
}
