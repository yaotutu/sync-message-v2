import { NextResponse } from 'next/server';
import { getPublicCardLink } from '@/lib/db/cardlinks';
import { subscribeToCardChanges } from '@/lib/services/card-notifications';
import { lookupCardMessage } from '@/lib/services/cardlinks';
import { calculateExpiryTime } from '@/lib/utils/type-conversion';
import { missingCardMessage, parseCardLookup } from '../request';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const heartbeatMs = 20_000;
const maxTimerMs = 2_147_483_647;

export async function GET(request) {
  const { lookup, error } = parseCardLookup(request);
  if (error) return NextResponse.json({ success: false, error }, { status: 400 });

  const card = await getPublicCardLink(lookup);
  const encoder = new TextEncoder();
  let unsubscribe;
  let heartbeat;
  let deadline;
  let stopped = false;

  function stop() {
    stopped = true;
    unsubscribe?.();
    clearInterval(heartbeat);
    clearTimeout(deadline);
    request.signal.removeEventListener('abort', stop);
  }

  const stream = new ReadableStream({
    start(controller) {
      const send = (data) => controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
      if (!card || request.signal.aborted) {
        if (!request.signal.aborted) send({ success: false, error: missingCardMessage });
        controller.close();
        return;
      }

      let checking = false;
      let pending = false;
      let sentInitialState = false;
      async function refresh() {
        if (stopped) return;
        if (checking) {
          pending = true;
          return;
        }

        checking = true;
        clearTimeout(deadline);
        try {
          do {
            pending = false;
            const data = await lookupCardMessage(lookup);
            if (stopped) return;
            if (!data || data.message || data.receiveClosed || data.isExpired) {
              send(data ? { success: true, ...data } : { success: false, error: missingCardMessage });
              stop();
              controller.close();
              return;
            }
            if (!sentInitialState) {
              send({ success: true, ...data });
              sentInitialState = true;
            }
            const expiry = calculateExpiryTime(data.firstUsedAt, data.expiryDays);
            const end = Math.min(Number(data.receiveUntil), expiry ? expiry + 1 : Infinity);
            clearTimeout(deadline);
            deadline = setTimeout(refresh, Math.min(maxTimerMs, Math.max(1, end - Date.now())));
          } while (pending && !stopped);
        } catch (error) {
          if (stopped) return;
          console.error('[card-stream] 更新取码状态失败:', error);
          stop();
          controller.error(error);
        } finally {
          checking = false;
        }
      }

      request.signal.addEventListener('abort', stop, { once: true });
      unsubscribe = subscribeToCardChanges(card.username, refresh);
      controller.enqueue(encoder.encode('retry: 1000\n\n'));
      heartbeat = setInterval(() => controller.enqueue(encoder.encode(': heartbeat\n\n')), heartbeatMs);
      void refresh();
    },
    cancel: stop,
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store, no-transform',
      'X-Accel-Buffering': 'no',
    },
  });
}
