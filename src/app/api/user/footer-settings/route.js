import { NextResponse } from 'next/server';
import { getPaidFooter, savePaidFooter } from '@/lib/db/footer';
import { verifyUserAuth } from '@/lib/services/auth';
import { parseFooterSettings } from '@/lib/services/footer';

function paidAccountRequired() {
  return NextResponse.json({ success: false, message: '只有付费商家可以自定义买家页底部' }, { status: 403 });
}

export async function GET(request) {
  const auth = await verifyUserAuth(request);
  if (!auth.success) return NextResponse.json(auth, { status: 401 });

  const settings = await getPaidFooter(auth.username);
  return settings ? NextResponse.json({ success: true, data: settings }) : paidAccountRequired();
}

export async function PATCH(request) {
  const auth = await verifyUserAuth(request);
  if (!auth.success) return NextResponse.json(auth, { status: 401 });

  const { settings, error } = parseFooterSettings(await request.json().catch(() => null));
  if (error) return NextResponse.json({ success: false, message: error }, { status: 400 });

  if (!await savePaidFooter(auth.username, settings)) return paidAccountRequired();

  return NextResponse.json({ success: true, data: settings });
}
