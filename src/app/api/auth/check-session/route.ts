import { NextResponse } from 'next/server';
import { guardLocalApiRoute, verifyDemoJwt } from '@/lib/apiDemoGuard';

export async function GET(request: Request) {
  const blocked = guardLocalApiRoute(request);
  if (blocked) return blocked;
  const { searchParams } = new URL(request.url);
  const forceExpired = searchParams.get('force_expired') === 'true';

  const authHeader = request.headers.get('authorization') || '';
  const cookieHeader = request.headers.get('cookie') || '';
  const cookieTokenMatch = cookieHeader.match(/(?:^|;\s*)dtp_auth_token=([^;]+)/);
  const cookieToken = cookieTokenMatch ? decodeURIComponent(cookieTokenMatch[1].trim()) : '';
  const rawToken = authHeader.replace(/^Bearer\s+/i, '').trim() || cookieToken;

  if (forceExpired || !rawToken) {
    const response = NextResponse.json(
      {
        success: false,
        code: 'AF1.4',
        message: 'Sesi Anda telah habis, silakan login kembali',
      },
      { status: 401 }
    );

    response.cookies.delete('dtp_auth_token');
    return response;
  }

  const verified = verifyDemoJwt(rawToken);
  if (verified.valid) {
    return NextResponse.json({
      success: true,
      message: 'Sesi valid',
      user: verified.payload,
    });
  }

  const invalidResponse = NextResponse.json(
    {
      success: false,
      code: 'AF1.4',
      message:
        verified.reason === 'expired'
          ? 'Sesi Anda telah habis, silakan login kembali'
          : 'Sesi tidak valid, silakan login kembali',
    },
    { status: 401 }
  );
  invalidResponse.cookies.delete('dtp_auth_token');
  return invalidResponse;
}
