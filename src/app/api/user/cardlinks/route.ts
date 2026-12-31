import { NextRequest, NextResponse } from 'next/server';
import { validateUser } from '@/lib/services/users';
import { createCardLink } from '@/lib/services/cardlinks';
import { getUserCardLinks } from '@/lib/db/cardlinks';

/**
 * 获取用户的卡密链接
 */
export async function GET(request: NextRequest) {
  try {
    console.log('收到获取用户卡密链接请求');

    // 获取用户名和密码
    const username = request.headers.get('x-username');
    const password = request.headers.get('x-password');
    console.log(`请求头: username=${username}, password=${password ? '已提供' : '未提供'}`);

    if (!username || !password) {
      console.log('错误: 缺少用户名或密码');
      return NextResponse.json({ success: false, message: '请提供用户名和密码' }, { status: 401 });
    }

    // 验证用户
    const validateResult = await validateUser(username, password);
    if (!validateResult.success) {
      console.log(`错误: 用户验证失败，用户: ${username}`);
      return NextResponse.json(validateResult, { status: 401 });
    }
    console.log(`用户验证成功: ${username}`);

    // 获取分页参数
    const url = new URL(request.url);
    const page = parseInt(url.searchParams.get('page') || '1');
    const pageSize = parseInt(url.searchParams.get('pageSize') || '10');
    // 获取状态过滤参数
    const status = url.searchParams.get('status');
    const search = url.searchParams.get('search');
    const tag = url.searchParams.get('tag');
    const templateId = url.searchParams.get('templateId');
    const type = url.searchParams.get('type');

    console.log(
      `分页参数: page=${page}, pageSize=${pageSize}, status=${status || '全部'}, search=${
        search || '无'
      }, tag=${tag || '无'}, templateId=${templateId || '无'}`,
    );

    // 获取用户的卡密链接
    const { links, total } = await getUserCardLinks(
      username,
      page,
      pageSize,
      status,
      search,
      tag,
      templateId,
      type,
    );
    console.log(`成功获取用户 ${username} 的 ${links.length} 个卡密链接，总数: ${total}`);

    return NextResponse.json({
      success: true,
      data: links,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    });
  } catch (error) {
    console.error('获取用户卡密链接失败:', error);
    return NextResponse.json({ success: false, message: '获取卡密链接失败' }, { status: 500 });
  }
}

/**
 * 创建新的卡密链接
 */
export async function POST(request: NextRequest) {
  try {
    const username = request.headers.get('x-username');
    const password = request.headers.get('x-password');
    if (!username || !password) {
      return NextResponse.json({ success: false, message: '请提供用户名和密码' }, { status: 401 });
    }

    const auth = await validateUser(username, password);
    if (!auth.success) {
      return NextResponse.json(auth, { status: 401 });
    }

    const result = await createCardLink(username, await request.json());
    return NextResponse.json(result, { status: result.success ? 200 : 400 });
  } catch (error) {
    console.error('创建卡密链接失败:', error);
    return NextResponse.json(
      { success: false, message: '创建卡密链接失败，请稍后重试' },
      { status: 500 },
    );
  }
}
