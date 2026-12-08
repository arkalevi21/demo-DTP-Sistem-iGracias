import { NextResponse } from 'next/server';
import { guardLocalApiRoute } from '@/lib/apiDemoGuard';

export async function GET(request: Request) {
  const blocked = guardLocalApiRoute(request);
  if (blocked) return blocked;
  const { searchParams } = new URL(request.url);
  const forceExpired = searchParams.get('force_expired') === 'true';

  // Baca token dari header Authorization atau cookie
  const authHeader = request.headers.get('authorization') || '';
  const cookieHeader = request.headers.get('cookie') || '';
  const hasAuthCookie = cookieHeader.includes('dtp_auth_token=');

  // AF1.4 (Token Expired / Sesi Habis):
  // Jika forceExpired diaktifkan atau tidak ada token aktif
  if (forceExpired || (!authHeader && !hasAuthCookie)) {
    const response = NextResponse.json(
      {
        success: false,
        code: 'AF1.4',
        message: 'Sesi Anda telah habis, silakan login kembali',
      },
      { status: 401 }
    );

    // Hapus cookie sesi
    response.cookies.delete('dtp_auth_token');
    return response;
  }

  // Jika token dikirimkan, periksa expiry (decode base64 payload demo)
  try {
    const rawToken = authHeader.replace(/^Bearer\s+/i, '') || '';
    if (rawToken.includes('.')) {
      const parts = rawToken.split('.');
      if (parts[1]) {
        const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString('utf-8'));
        const now = Math.floor(Date.now() / 1000);
        if (payload.exp && payload.exp < now) {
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

        return NextResponse.json({
          success: true,
          message: 'Sesi valid',
          user: payload,
        });
      }
    }
  } catch {
    // Abaikan parse error, anggap invalid
  }

  return NextResponse.json({
    success: true,
    message: 'Sesi valid',
  });
}
