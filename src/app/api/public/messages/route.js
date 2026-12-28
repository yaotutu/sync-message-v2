import { NextResponse } from 'next/server';
import { activatePublicCardLink, bindPublicCardMessage, getPublicCardLink } from '@/lib/db/cardlinks';
import { findCardMessageCandidates } from '@/lib/db/messages';
import { processMessagesWithRules } from '@/lib/services/messageProcessor';
import { checkExpiration } from '@/lib/utils/type-conversion';

const messageBatchSize = 100;

function cardNotFound() {
  return NextResponse.json({ success: false, error: '卡密链接不存在' }, { status: 404 });
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  let lookup;
  try {
    lookup = Object.fromEntries(
      ['cardKey', 'appName', 'phone'].map((key) => [key, decodeURIComponent(searchParams.get(key) || '')]),
    );
  } catch {
    return NextResponse.json({ success: false, error: '卡密链接参数格式错误' }, { status: 400 });
  }
  if (!lookup.cardKey || !lookup.appName || !lookup.phone) {
    return NextResponse.json(
      { success: false, error: '缺少必要参数 (cardKey, appName, phone)' },
      { status: 400 },
    );
  }

  try {
    let card = await getPublicCardLink(lookup);
    if (!card) return cardNotFound();

    if (card.firstUsedAt === null && !card.message) {
      await activatePublicCardLink(card.id);
      card = await getPublicCardLink(lookup);
      if (!card) return cardNotFound();
    }

    let message = card.message;
    if (!message) {
      let after;
      const limit = card.templateId ? messageBatchSize : 1;
      do {
        const candidates = await findCardMessageCandidates(card, after, limit);
        const matches = card.templateId
          ? await processMessagesWithRules(candidates, card.templateId)
          : candidates;
        [message] = matches;
        if (message) {
          const binding = await bindPublicCardMessage(card.id, message.id);
          if (binding.count > 0) break;
        }
        after = !message && candidates.length === limit ? candidates.at(-1) : undefined;
      } while (after);

      // A concurrent request may have bound a message before this lookup finished.
      const currentCard = await getPublicCardLink(lookup);
      if (!currentCard) return cardNotFound();
      message = currentCard.message?.id === message?.id ? message : currentCard.message;
    }

    return NextResponse.json({
      success: true,
      message: message?.smsContent ?? '',
      firstUsedAt: card.firstUsedAt,
      rawMessage: message ?? null,
      expiryDays: card.expiryDays,
      isExpired: checkExpiration(card.firstUsedAt, card.expiryDays),
    });
  } catch (error) {
    console.error('[public-messages] 处理请求失败:', error);
    return NextResponse.json({ success: false, error: '获取消息失败' }, { status: 500 });
  }
}
