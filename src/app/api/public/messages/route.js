import { NextResponse } from 'next/server';
import { lookupCardMessage } from '@/lib/services/cardlinks';
import { missingCardMessage, parseCardLookup } from './request';

export async function GET(request) {
  const { lookup, error } = parseCardLookup(request);
  if (error) return NextResponse.json({ success: false, error }, { status: 400 });

  try {
    const result = await lookupCardMessage(lookup);
    if (!result) {
      return NextResponse.json(
        { success: false, error: missingCardMessage },
        { status: 404 },
      );
    }

    return NextResponse.json({ success: true, ...result }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[public-messages] 处理请求失败:', error);
    return NextResponse.json({ success: false, error: '获取消息失败' }, { status: 500 });
  }
}
