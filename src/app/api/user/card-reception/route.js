import { NextResponse } from 'next/server';
import { saveUserReceptionMinutes } from '@/lib/db/card-reception';
import { verifyUserAuth } from '@/lib/services/auth';
import { getReceptionSettings, isReceptionMinutes } from '@/lib/services/card-reception';

export async function GET(request) {
  const auth = await verifyUserAuth(request);
  if (!auth.success) return NextResponse.json(auth, { status: 401 });

  return NextResponse.json({ success: true, data: await getReceptionSettings(auth.username) });
}

export async function PATCH(request) {
  const auth = await verifyUserAuth(request);
  if (!auth.success) return NextResponse.json(auth, { status: 401 });

  const body = await request.json().catch(() => null);
  if (body?.userMinutes !== null && !isReceptionMinutes(body?.userMinutes)) {
    return NextResponse.json({ success: false, message: '接收时长必须是正整数分钟' }, { status: 400 });
  }

  await saveUserReceptionMinutes(auth.username, body.userMinutes);
  return NextResponse.json({ success: true, data: await getReceptionSettings(auth.username) });
}
