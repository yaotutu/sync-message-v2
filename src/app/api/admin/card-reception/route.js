import { NextResponse } from 'next/server';
import { getDefaultReceptionMinutes, saveDefaultReceptionMinutes } from '@/lib/db/card-reception';
import { verifyAdminAuth } from '@/lib/services/auth';
import { isReceptionMinutes } from '@/lib/services/card-reception';

export async function GET(request) {
  const auth = await verifyAdminAuth(request);
  if (!auth.success) return NextResponse.json(auth, { status: 401 });

  return NextResponse.json({ success: true, data: { defaultMinutes: await getDefaultReceptionMinutes() } });
}

export async function PATCH(request) {
  const auth = await verifyAdminAuth(request);
  if (!auth.success) return NextResponse.json(auth, { status: 401 });

  const body = await request.json().catch(() => null);
  if (!isReceptionMinutes(body?.defaultMinutes)) {
    return NextResponse.json({ success: false, message: '接收时长必须是正整数分钟' }, { status: 400 });
  }

  const { defaultMinutes } = await saveDefaultReceptionMinutes(body.defaultMinutes);
  return NextResponse.json({ success: true, data: { defaultMinutes } });
}
