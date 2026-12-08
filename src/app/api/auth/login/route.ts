import { NextResponse } from 'next/server';
import { DEMO_USERS } from '@/lib/demoUsers';
import { guardLocalApiRoute } from '@/lib/apiDemoGuard';

export async function POST(request: Request) {
  const blocked = guardLocalApiRoute(request);
  if (blocked) return blocked;
  try {
    const body = await request.json().catch(() => ({}));
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    // AF1.1 (Form Kosong): Jika username atau password kosong
    if (!username || !password) {
      return NextResponse.json(
        {
          success: false,
          code: 'AF1.1',
          message: 'Username dan Password wajib diisi',
          fields: {
            username: !username ? 'Username wajib diisi' : null,
            password: !password ? 'Kata sandi wajib diisi' : null,
          },
        },
        { status: 400 }
      );
    }

    const cleanUsername = username.toLowerCase();
    const user = DEMO_USERS.find(
      (u) => u.username.toLowerCase() === cleanUsername
    );

    // AF1.3 (Akun Tidak Terdaftar): Jika akun belum terdaftar
    if (!user) {
      return NextResponse.json(
        {
          success: false,
          code: 'AF1.3',
          message: 'Akun tidak ditemukan dalam sistem',
        },
        { status: 404 }
      );
    }

    // AF1.2 (Kredensial Salah): Jika data tidak cocok dengan database
    if (user.password !== password) {
      return NextResponse.json(
        {
          success: false,
          code: 'AF1.2',
          message: 'Username atau Password salah',
        },
        { status: 401 }
      );
    }

    // Login Berhasil - Buat Demo JWT Token dengan payload standar
    const payload = {
      sub: user.username,
      name: user.name,
      role: user.role,
      desc: user.desc,
      exp: Math.floor(Date.now() / 1000) + 3600, // Valid 1 jam
      iat: Math.floor(Date.now() / 1000),
    };
    const encodedPayload = Buffer.from(JSON.stringify(payload)).toString('base64');
    const mockJwt = `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.${encodedPayload}.mock_dtp_signature`;

    const response = NextResponse.json({
      success: true,
      message: 'Login berhasil',
      token: mockJwt,
      user: {
        username: user.username,
        name: user.name,
        role: user.role,
        desc: user.desc,
      },
    });

    // Simpan token di cookie httpOnly untuk keamanan sesi demo
    response.cookies.set('dtp_auth_token', mockJwt, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      maxAge: 3600,
      path: '/',
      sameSite: 'lax',
    });

    return response;
  } catch {
    return NextResponse.json(
      {
        success: false,
        message: 'Terjadi kesalahan internal server.',
      },
      { status: 500 }
    );
  }
}
