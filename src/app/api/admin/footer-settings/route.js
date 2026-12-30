import { NextResponse } from 'next/server';
import { getPlatformFooter, savePlatformFooter } from '@/lib/db/footer';
import { verifyAdminAuth } from '@/lib/services/auth';
import { parseFooterSettings } from '@/lib/services/footer';

export async function GET(request) {
  const auth = await verifyAdminAuth(request);
  if (!auth.success) return NextResponse.json(auth, { status: 401 });

  return NextResponse.json({ success: true, data: await getPlatformFooter() });
}

export async function PATCH(request) {
  const auth = await verifyAdminAuth(request);
  if (!auth.success) return NextResponse.json(auth, { status: 401 });

  const { settings, error } = parseFooterSettings(await request.json().catch(() => null));
  if (error) return NextResponse.json({ success: false, message: error }, { status: 400 });

  return NextResponse.json({ success: true, data: await savePlatformFooter(settings) });
}
