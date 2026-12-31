import { NextRequest, NextResponse } from 'next/server';
import { validateUser } from '@/lib/services/users';
import { deleteUnusedCardLinksByKeys } from '@/lib/db/cardlinks';
import { notifyCardChanges } from '@/lib/services/card-notifications';

export async function POST(request: NextRequest) {
  try {
    const username = request.headers.get('x-username');
    const password = request.headers.get('x-password');

    if (!username || !password) {
      return NextResponse.json({ success: false, error: '需要用户认证' }, { status: 401 });
    }

    const auth = await validateUser(username, password);
    if (!auth.success) {
      return NextResponse.json(
        { success: false, error: auth.message || '用户认证失败' },
        { status: 401 },
      );
    }

    const { keys } = await request.json();

    if (!Array.isArray(keys) || keys.length === 0 || keys.some((key) => typeof key !== 'string' || !key)) {
      return NextResponse.json(
        { success: false, error: '请选择要删除的卡密链接' },
        { status: 400 },
      );
    }

    const { count: deletedCount } = await deleteUnusedCardLinksByKeys(username, keys);

    if (deletedCount === 0) {
      return NextResponse.json(
        { success: false, error: '没有可删除的卡密链接或链接已被使用' },
        { status: 400 },
      );
    }

    notifyCardChanges(username);
    return NextResponse.json({
      success: true,
      data: { deletedCount },
    });
  } catch (error) {
    console.error('Delete card links error:', error);
    return NextResponse.json(
      { success: false, error: '删除卡密链接失败，请稍后重试' },
      { status: 500 },
    );
  }
}
