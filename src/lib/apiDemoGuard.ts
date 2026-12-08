import { NextResponse } from 'next/server';

interface TokenPayload {
    sub?: string;
    role?: string;
    exp?: number;
}

function extractTokenFromRequest(request: Request): string | null {
    const authHeader = request.headers.get('authorization') || '';
    if (authHeader.toLowerCase().startsWith('bearer ')) {
        const bearer = authHeader.slice(7).trim();
        if (bearer) return bearer;
    }

    const cookieHeader = request.headers.get('cookie') || '';
    const match = /(?:^|;\s*)dtp_auth_token=([^;]+)/.exec(cookieHeader);
    return match ? decodeURIComponent(match[1]) : null;
}

function parseTokenPayload(token: string): TokenPayload | null {
    const parts = token.split('.');
    if (parts.length < 2 || !parts[1]) return null;
    try {
        return JSON.parse(Buffer.from(parts[1], 'base64').toString('utf-8')) as TokenPayload;
    } catch {
        return null;
    }
}

/**
 * Menjaga endpoint mock Next.js (`/api/*`):
 * 1. Saat `NEXT_PUBLIC_API_URL` aktif (mode backend live), seluruh endpoint mock lokal dinonaktifkan (403).
 * 2. Pada mode lokal/pengujian, mewajibkan sesi token aktif dan (jika diperlukan) peran admin.
 */
export function guardLocalApiRoute(
    request: Request,
    options: { requireAuth?: boolean; requireAdmin?: boolean } = {}
): NextResponse | null {
    if (process.env.NEXT_PUBLIC_API_URL) {
        return NextResponse.json(
            {
                success: false,
                message: 'Endpoint mock lokal dinonaktifkan karena sistem terhubung ke backend utama.',
            },
            { status: 403 }
        );
    }

    if (!options.requireAuth && !options.requireAdmin) {
        return null;
    }

    const token = extractTokenFromRequest(request);
    if (!token) {
        return NextResponse.json(
            {
                success: false,
                code: 'AF1.4',
                message: 'Autentikasi diperlukan untuk mengakses endpoint ini.',
            },
            { status: 401 }
        );
    }

    const payload = parseTokenPayload(token);
    if (!payload) {
        return NextResponse.json(
            {
                success: false,
                code: 'AF1.4',
                message: 'Token sesi tidak valid.',
            },
            { status: 401 }
        );
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.exp && payload.exp < nowSec) {
        return NextResponse.json(
            {
                success: false,
                code: 'AF1.4',
                message: 'Sesi Anda telah habis, silakan login kembali.',
            },
            { status: 401 }
        );
    }

    if (options.requireAdmin && String(payload.role || '').toLowerCase() !== 'admin') {
        return NextResponse.json(
            {
                success: false,
                message: 'Akses ditolak: hanya Admin yang diizinkan.',
            },
            { status: 403 }
        );
    }

    return null;
}
