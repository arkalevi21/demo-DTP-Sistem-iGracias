import test from 'node:test';
import assert from 'node:assert/strict';

process.env.NEXT_PUBLIC_API_URL = 'https://mock-dtp.test/api';

const { apiFetch, ApiValidationError, authStorage } = await import('../apiClient.ts');
const { sesiBelajarService } = await import('../sesiBelajarService.ts');
const { journalService } = await import('../journalService.ts');

function createStorageMock() {
    const store = new Map<string, string>();
    return {
        getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
        setItem: (key: string, val: string) => {
            store.set(key, String(val));
        },
        removeItem: (key: string) => {
            store.delete(key);
        },
        clear: () => store.clear(),
    };
}

function setupBrowserGlobals() {
    const listeners = new Map<string, Array<(e: Event) => void>>();
    const localStorage = createStorageMock();
    const sessionStorage = createStorageMock();
    const dispatchedEvents: Array<{ type: string; defaultPrevented: boolean }> = [];

    const mockWindow = {
        location: {
            hostname: 'dtp.test',
            origin: 'https://dtp.test',
            pathname: '/jurnal',
            search: '',
            href: 'https://dtp.test/jurnal',
        },
        addEventListener: (type: string, cb: (e: Event) => void) => {
            const arr = listeners.get(type) || [];
            arr.push(cb);
            listeners.set(type, arr);
        },
        removeEventListener: (type: string, cb: (e: Event) => void) => {
            const arr = (listeners.get(type) || []).filter((fn) => fn !== cb);
            listeners.set(type, arr);
        },
        dispatchEvent: (event: Event) => {
            const arr = listeners.get(event.type) || [];
            arr.forEach((cb) => cb(event));
            dispatchedEvents.push({ type: event.type, defaultPrevented: event.defaultPrevented });
            return !event.defaultPrevented;
        },
    };

    Object.assign(globalThis, {
        window: mockWindow,
        localStorage,
        sessionStorage,
    });

    return { mockWindow, dispatchedEvents };
}

test('apiFetch distinguishes /login 401 from expired session 401 and dispatches SPA event', async () => {
    const { dispatchedEvents } = setupBrowserGlobals();
    const originalFetch = globalThis.fetch;

    try {
        authStorage.setToken('token-abc.payload-123.sig-xyz', true);
        dispatchedEvents.length = 0;

        // 1. 401 on /login must preserve credential message and NOT trigger session-expired redirect
        globalThis.fetch = (async () =>
            new Response(JSON.stringify({ message: 'Kredensial tidak valid' }), {
                status: 401,
                headers: { 'Content-Type': 'application/json' },
            })) as typeof fetch;

        await assert.rejects(
            () => apiFetch('/login', { method: 'POST', body: JSON.stringify({ username: 'x', password: 'y' }) }),
            (err: unknown) => {
                assert.ok(err instanceof ApiValidationError);
                assert.equal(err.status, 401);
                assert.equal(err.message, 'Kredensial tidak valid');
                return true;
            }
        );
        assert.equal(authStorage.getToken(), 'token-abc.payload-123.sig-xyz');
        assert.equal(dispatchedEvents.some((e) => e.type === 'dtp:auth-expired'), false);

        // 2. 401 on protected endpoint clears token and dispatches cancelable dtp:auth-expired event
        globalThis.window.addEventListener('dtp:auth-expired', (ev) => {
            ev.preventDefault();
        });

        await assert.rejects(
            () => apiFetch('/users', { cache: 'no-store' }),
            (err: unknown) => {
                assert.ok(err instanceof ApiValidationError);
                assert.equal(err.status, 401);
                assert.equal(err.message, 'Sesi Anda telah habis. Silakan login kembali.');
                return true;
            }
        );
        assert.equal(authStorage.getToken(), null);
        const expiredEvt = dispatchedEvents.find((e) => e.type === 'dtp:auth-expired');
        assert.ok(expiredEvt);
        assert.equal(expiredEvt.defaultPrevented, true);
    } finally {
        globalThis.fetch = originalFetch;
    }
});

test('apiFetch omits Content-Type on GET, maps Laravel 422, and rejects HTML proxy payloads', async () => {
    setupBrowserGlobals();
    const originalFetch = globalThis.fetch;
    const seenHeaders: Array<Record<string, string>> = [];

    try {
        globalThis.fetch = (async (_url, init) => {
            seenHeaders.push((init?.headers || {}) as Record<string, string>);
            if (seenHeaders.length === 1) {
                return new Response(
                    JSON.stringify({
                        message: 'The given data was invalid.',
                        errors: { bidang_id: ['Bidang wajib dipilih.'] },
                    }),
                    { status: 422, headers: { 'Content-Type': 'application/json' } }
                );
            }
            return new Response('<!DOCTYPE html><html><body>502 Bad Gateway</body></html>', {
                status: 200,
                headers: { 'Content-Type': 'text/html' },
            });
        }) as typeof fetch;

        await assert.rejects(
            () => apiFetch('/materi-pembelajaran', { cache: 'no-store' }),
            (err: unknown) => {
                assert.ok(err instanceof ApiValidationError);
                assert.equal(err.status, 422);
                assert.equal(err.message, 'Bidang: Bidang wajib dipilih.');
                return true;
            }
        );
        assert.equal(seenHeaders[0]['Content-Type'], undefined);

        await assert.rejects(
            () => apiFetch('/users', { cache: 'no-store' }),
            (err: unknown) => {
                assert.ok(err instanceof ApiValidationError);
                assert.equal(err.status, 502);
                return true;
            }
        );
    } finally {
        globalThis.fetch = originalFetch;
    }
});

test('sesiBelajarService read endpoints throw errors on failure instead of returning silent empty arrays', async () => {
    setupBrowserGlobals();
    const originalFetch = globalThis.fetch;

    try {
        globalThis.fetch = (async () =>
            new Response(JSON.stringify({ message: 'Internal Server Error' }), {
                status: 500,
                headers: { 'Content-Type': 'application/json' },
            })) as typeof fetch;

        await assert.rejects(() => sesiBelajarService.statusHariIni(), ApiValidationError);
        await assert.rejects(() => sesiBelajarService.getDaftarSiswa('1'), ApiValidationError);
        await assert.rejects(() => sesiBelajarService.getOpsiMateri(), ApiValidationError);
        await assert.rejects(() => sesiBelajarService.getRiwayatSesi(), ApiValidationError);
        await assert.rejects(() => sesiBelajarService.getJurnalAsesmen(), ApiValidationError);
    } finally {
        globalThis.fetch = originalFetch;
    }
});

test('sesiBelajarService.simpanJurnalAsesmen executes bounded concurrency and surfaces partial failures', async () => {
    setupBrowserGlobals();
    const originalFetch = globalThis.fetch;
    let activeRequests = 0;
    let maxConcurrent = 0;

    try {
        globalThis.fetch = (async (_url, init) => {
            activeRequests++;
            maxConcurrent = Math.max(maxConcurrent, activeRequests);
            await new Promise((resolve) => setTimeout(resolve, 10));
            activeRequests--;

            const parsed = JSON.parse(String(init?.body || '{}')) as { siswa_id?: string };
            if (parsed.siswa_id === '3' || parsed.siswa_id === '9') {
                return new Response(JSON.stringify({ message: 'Validasi gagal untuk siswa' }), {
                    status: 422,
                    headers: { 'Content-Type': 'application/json' },
                });
            }
            return new Response(JSON.stringify({ success: true }), {
                status: 201,
                headers: { 'Content-Type': 'application/json' },
            });
        }) as typeof fetch;

        const students = Array.from({ length: 12 }, (_, idx) => ({
            siswa_id: String(idx + 1),
            flag: 'green' as const,
            komentar: 'Bagus',
        }));

        await assert.rejects(
            () => sesiBelajarService.simpanJurnalAsesmen('10', { siswa: students }),
            (err: unknown) => {
                assert.ok(err instanceof Error);
                assert.match(err.message, /2 dari 12 data asesmen siswa gagal disimpan/);
                return true;
            }
        );

        assert.ok(maxConcurrent > 1, `expected concurrent calls > 1, got ${maxConcurrent}`);
        assert.ok(maxConcurrent <= 5, `expected bounded concurrency <= 5, got ${maxConcurrent}`);
    } finally {
        globalThis.fetch = originalFetch;
    }
});

test('journalService.create propagates simpan-journal error instead of swallowing it', async () => {
    setupBrowserGlobals();
    const originalFetch = globalThis.fetch;

    try {
        globalThis.fetch = (async () =>
            new Response(JSON.stringify({ message: 'Sesi kelas tidak aktif' }), {
                status: 400,
                headers: { 'Content-Type': 'application/json' },
            })) as typeof fetch;

        await assert.rejects(
            () =>
                journalService.create({
                    id_sesi: '77',
                    subject: 'Fullstack Web',
                    subjectId: '1',
                    date: '2026-12-10',
                    topic: 'React Hooks',
                    notes: 'Ringkasan test',
                    sessionType: 'regular',
                    evaluations: [],
                }),
            (err: unknown) => {
                assert.ok(err instanceof ApiValidationError);
                assert.equal(err.status, 400);
                assert.equal(err.message, 'Sesi kelas tidak aktif');
                return true;
            }
        );
    } finally {
        globalThis.fetch = originalFetch;
    }
});
