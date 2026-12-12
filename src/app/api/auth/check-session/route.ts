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
  const cookieTokenMatch = cookieHeader.match(/(?:^|;\s*)dtp_auth_token=([^;]+)/);
  const cookieToken = cookieTokenMatch ? decodeURIComponent(cookieTokenMatch[1].trim()) : '';
  const rawToken = authHeader.replace(/^Bearer\s+/i, '').trim() || cookieToken;

  // AF1.4 (Token Expired / Sesi Habis):
  // Jika forceExpired diaktifkan atau tidak ada token aktif
  if (forceExpired || !rawToken) {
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

  // Periksa struktur & expiry token
  try {
    const parts = rawToken.split('.');
    if (parts.length >= 2 && parts[1]) {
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
  } catch {
    // Parse error menandakan format token tidak valid
  }

  const invalidResponse = NextResponse.json(
    {
      success: false,
      code: 'AF1.4',
      message: 'Sesi tidak valid, silakan login kembali',
    },
    { status: 401 }
  );
  invalidResponse.cookies.delete('dtp_auth_token');
  return invalidResponse;
}
