import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { resolveLaravelHttpError, isHtmlErrorPayload } from '../src/utils/laravelErrorHandler.ts';

function loadApiBaseUrl() {
    if (process.env.NEXT_PUBLIC_API_URL) {
        return process.env.NEXT_PUBLIC_API_URL.replace(/\/+$/, '');
    }
    const envLocalPath = path.resolve(process.cwd(), '.env.local');
    if (fs.existsSync(envLocalPath)) {
        const content = fs.readFileSync(envLocalPath, 'utf-8');
        const match = content.match(/^NEXT_PUBLIC_API_URL\s*=\s*(.+)$/m);
        if (match && match[1]) {
            return match[1].trim().replace(/^['"]|['"]$/g, '').replace(/\/+$/, '');
        }
    }
    throw new Error('NEXT_PUBLIC_API_URL tidak ditemukan di environment atau .env.local.');
}

async function probeEndpoint({ baseUrl, method = 'GET', endpoint, body, isLoginRequest = false, expectedStatuses }) {
    const url = `${baseUrl}${endpoint}`;
    const headers = { Accept: 'application/json' };
    if (body !== undefined) {
        headers['Content-Type'] = 'application/json';
    }

    const response = await fetch(url, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(15_000),
    });

    const rawText = await response.text();
    assert.equal(isHtmlErrorPayload(rawText), false, `${method} ${endpoint} mengembalikan HTML (${response.status})`);

    let jsonData = null;
    try {
        jsonData = rawText.trim() ? JSON.parse(rawText) : null;
    } catch {
        throw new Error(`${method} ${endpoint} tidak mengembalikan JSON valid (status ${response.status})`);
    }

    assert.ok(
        expectedStatuses.includes(response.status),
        `${method} ${endpoint} mengembalikan status ${response.status}, diharapkan salah satu dari [${expectedStatuses.join(', ')}]`
    );

    const resolved = resolveLaravelHttpError({
        status: response.status,
        rawText,
        jsonData,
        isLoginRequest,
    });
    assert.ok(resolved.message.length > 0, `${method} ${endpoint} gagal menghasilkan pesan error ramah`);
    console.log(`[PASS] ${method} ${endpoint} -> HTTP ${response.status} | pesan: "${resolved.message}"`);
}

const baseUrl = loadApiBaseUrl();
console.log(`Memeriksa kontrak backend live: ${baseUrl}`);

await probeEndpoint({
    baseUrl,
    method: 'GET',
    endpoint: '/me',
    expectedStatuses: [401],
});

await probeEndpoint({
    baseUrl,
    method: 'GET',
    endpoint: '/sesi-kelas/status-hari-ini',
    expectedStatuses: [401],
});

await probeEndpoint({
    baseUrl,
    method: 'POST',
    endpoint: '/login',
    body: { username: '', password: '' },
    isLoginRequest: true,
    expectedStatuses: [401, 422],
});

console.log('Semua kontrak HTTP dasar backend live valid dan tertangani.');
