import { NextResponse } from 'next/server';
import { transaction } from '@/lib/db';
import { findUsersByEmail } from '@/lib/db/users';
import { storeMessage } from '@/lib/services/messages';

export async function POST(request) {
  try {
    const { senderPhone, smsReceivedAt, smsContent } = await request.json();

    if (typeof senderPhone !== 'string' || !senderPhone.trim()) {
      return NextResponse.json({ success: false, error: '缺少发件人邮箱' }, { status: 400 });
    }
    if (typeof smsContent !== 'string' || !smsContent.trim()) {
      return NextResponse.json({ success: false, error: '缺少邮件内容' }, { status: 400 });
    }

    const timestamp = typeof smsReceivedAt === 'string' && /^\d+$/.test(smsReceivedAt)
      ? Number(smsReceivedAt)
      : smsReceivedAt;
    if (!Number.isSafeInteger(timestamp) || timestamp < 0) {
      return NextResponse.json({ success: false, error: '邮件接收时间必须为毫秒时间戳' }, { status: 400 });
    }

    const sender = senderPhone.trim();
    const users = await findUsersByEmail(sender);
    if (users.length === 0) {
      return NextResponse.json({ success: false, error: '未找到匹配用户' }, { status: 404 });
    }

    const systemReceivedAt = Date.now();
    const messages = await transaction((client) => Promise.all(
      users.map(({ username }) => storeMessage({
        username,
        smsContent,
        sourceType: 'EMAIL',
        smsReceivedAt: timestamp,
        systemReceivedAt,
        senderPhone: sender,
      }, client)),
    ));

    return NextResponse.json({
      success: true,
      message: `邮件消息处理成功，共存储 ${messages.length} 条记录`,
      data: messages,
    });
  } catch (error) {
    console.error('邮件webhook处理错误:', error);
    return NextResponse.json({ success: false, error: '服务器内部错误' }, { status: 500 });
  }
}
