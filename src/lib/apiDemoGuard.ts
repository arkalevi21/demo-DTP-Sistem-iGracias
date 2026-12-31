import crypto from 'node:crypto';
import { NextResponse } from 'next/server';

export interface TokenPayload {
    sub?: string;
    name?: string;
    role?: string;
    desc?: string;
    iat?: number;
    exp?: number;
}

function getDemoJwtSecret(): string {
    return process.env.DEMO_JWT_SECRET || 'dtp-local-demo-hmac-secret-dev-only';
}

export function signDemoJwt(payload: TokenPayload): string {
    const headerB64 = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
    const payloadB64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const signingInput = `${headerB64}.${payloadB64}`;
    const signatureB64 = crypto
        .createHmac('sha256', getDemoJwtSecret())
        .update(signingInput)
        .digest('base64url');
    return `${signingInput}.${signatureB64}`;
}

export function verifyDemoJwt(token: string): { valid: true; payload: TokenPayload } | { valid: false; reason: 'invalid' | 'expired' } {
    const parts = token.split('.');
    if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
        return { valid: false, reason: 'invalid' };
    }

    const signingInput = `${parts[0]}.${parts[1]}`;
    const expectedSig = crypto
        .createHmac('sha256', getDemoJwtSecret())
        .update(signingInput)
        .digest();

    let providedSig: Buffer;
    try {
        providedSig = Buffer.from(parts[2], 'base64url');
    } catch {
        return { valid: false, reason: 'invalid' };
    }

    if (providedSig.length !== expectedSig.length || !crypto.timingSafeEqual(providedSig, expectedSig)) {
        return { valid: false, reason: 'invalid' };
    }

    try {
        const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf-8')) as TokenPayload;
        if (!payload || typeof payload !== 'object' || typeof payload.exp !== 'number') {
            return { valid: false, reason: 'invalid' };
        }
        const nowSec = Math.floor(Date.now() / 1000);
        if (payload.exp < nowSec) {
            return { valid: false, reason: 'expired' };
        }
        return { valid: true, payload };
    } catch {
        return { valid: false, reason: 'invalid' };
    }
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

    const verified = verifyDemoJwt(token);
    if (!verified.valid) {
        return NextResponse.json(
            {
                success: false,
                code: 'AF1.4',
                message:
                    verified.reason === 'expired'
                        ? 'Sesi Anda telah habis, silakan login kembali.'
                        : 'Token sesi tidak valid.',
            },
            { status: 401 }
        );
    }

    if (options.requireAdmin && String(verified.payload.role || '').toLowerCase() !== 'admin') {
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
