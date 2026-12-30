import { NextResponse } from 'next/server';
import { getUserByCardKey } from '@/lib/services/cardlinks';
import { getVisibleFooter } from '@/lib/services/footer';

export async function GET(request) {
  const cardKey = new URL(request.url).searchParams.get('cardKey');
  if (!cardKey) return NextResponse.json({ success: false, error: '缺少cardKey参数' }, { status: 400 });

  try {
    const owner = await getUserByCardKey(cardKey);
    if (!owner) return NextResponse.json({ success: false, error: '卡密链接不存在' }, { status: 404 });

    return NextResponse.json({
      success: true,
      data: {
        // Keep the previous response fields for existing integrations.
        username: owner.username,
        showAds: owner.showAds,
        showFooter: owner.showFooter,
        footerContent: await getVisibleFooter(owner),
      },
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('获取买家页底部设置失败:', error);
    return NextResponse.json({ success: false, error: '服务器内部错误' }, { status: 500 });
  }
}
