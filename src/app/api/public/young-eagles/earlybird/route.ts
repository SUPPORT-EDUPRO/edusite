import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';

import { getServiceRoleClient } from '@/lib/supabase';
import { loadYoungEaglesEarlybirdOffer } from '@/lib/young-eagles-earlybird-offer';

export const dynamic = 'force-dynamic';

const ALLOWED_ORIGINS = new Set(['https://www.youngeagles.org.za', 'https://youngeagles.org.za']);

const CACHE_CONTROL = 'public, max-age=0, s-maxage=60, stale-while-revalidate=300';

function publicHeaders(origin: string | null): HeadersInit {
  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    'Cache-Control': CACHE_CONTROL,
    Vary: 'Origin',
  };

  if (origin && ALLOWED_ORIGINS.has(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }

  return headers;
}

export async function OPTIONS(request: NextRequest) {
  const origin = request.headers.get('origin');
  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    return new NextResponse(null, { status: 403, headers: publicHeaders(null) });
  }

  return new NextResponse(null, { status: 204, headers: publicHeaders(origin) });
}

export async function GET(request: NextRequest) {
  const origin = request.headers.get('origin');
  try {
    const offer = await loadYoungEaglesEarlybirdOffer(getServiceRoleClient());
    if (!offer) {
      return NextResponse.json(
        { error: 'offer_unavailable' },
        { status: 404, headers: publicHeaders(origin) },
      );
    }

    return NextResponse.json(
      { offer, observedAt: new Date().toISOString() },
      { status: 200, headers: publicHeaders(origin) },
    );
  } catch (error) {
    console.error(
      '[Public Young Eagles early-bird offer]',
      error instanceof Error ? error.message : 'unknown error',
    );
    return NextResponse.json(
      { error: 'temporarily_unavailable' },
      { status: 503, headers: { ...publicHeaders(origin), 'Cache-Control': 'no-store' } },
    );
  }
}
