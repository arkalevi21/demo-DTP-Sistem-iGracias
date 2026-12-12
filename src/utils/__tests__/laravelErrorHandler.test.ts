import test from 'node:test';
import assert from 'node:assert/strict';
import {
    formatLaravelFieldLabel,
    isHtmlErrorPayload,
    resolveLaravelHttpError,
    sanitizeLaravelErrorMessage,
    translateLaravelFieldErrors,
    translateNetworkError,
} from '../laravelErrorHandler.ts';

test('isHtmlErrorPayload detects HTML error pages accurately', () => {
    assert.equal(isHtmlErrorPayload('<!DOCTYPE html><html><body>502 Bad Gateway</body></html>'), true);
    assert.equal(isHtmlErrorPayload('   <html><head><title>Whoops!</title></head></html>'), true);
    assert.equal(isHtmlErrorPayload('{"message":"Unauthenticated."}'), false);
    assert.equal(isHtmlErrorPayload(''), false);
});

test('sanitizeLaravelErrorMessage masks SQLSTATE, QueryException, and stack trace leaks', () => {
    const sqlLeak =
        "SQLSTATE[23000]: Integrity constraint violation: 1062 Duplicate entry '123' for key 'users_username_unique'";
    const traceLeak =
        'Illuminate\\Database\\QueryException in /var/www/app/Http/Controllers/UserController.php on line 42';

    assert.equal(
        sanitizeLaravelErrorMessage(sqlLeak),
        'Terjadi kesalahan pada server saat memproses data. Silakan coba lagi atau hubungi administrator.'
    );
    assert.equal(
        sanitizeLaravelErrorMessage(traceLeak),
        'Terjadi kesalahan pada server saat memproses data. Silakan coba lagi atau hubungi administrator.'
    );
    assert.equal(
        sanitizeLaravelErrorMessage('The given data was invalid.'),
        'Data yang dikirim tidak valid. Periksa kembali isian Anda.'
    );
    assert.equal(
        sanitizeLaravelErrorMessage('Too Many Attempts.'),
        'Terlalu banyak percobaan dalam waktu singkat. Silakan tunggu sebentar sebelum mencoba lagi.'
    );
});

test('formatLaravelFieldLabel & translateLaravelFieldErrors translate Laravel snake_case fields', () => {
    assert.equal(formatLaravelFieldLabel('bidang_id'), 'Bidang');
    assert.equal(formatLaravelFieldLabel('tarif_per_sesi'), 'Tarif per Sesi');
    assert.equal(formatLaravelFieldLabel('lampiran.0'), 'Lampiran');

    const { summary, normalizedErrors } = translateLaravelFieldErrors({
        bidang_id: ['Bidang wajib dipilih.'],
        tarif_per_sesi: ['Tarif minimal Rp 50.000'],
    });

    assert.equal(summary, 'Bidang: Bidang wajib dipilih.; Tarif per Sesi: Tarif minimal Rp 50.000');
    assert.deepEqual(normalizedErrors, {
        bidang_id: ['Bidang wajib dipilih.'],
        tarif_per_sesi: ['Tarif minimal Rp 50.000'],
    });
});

test('resolveLaravelHttpError handles 401 login vs session expired, 413, 419, 422, and 500 HTML', () => {
    const login401 = resolveLaravelHttpError({
        status: 401,
        jsonData: { message: 'Kredensial tidak valid' },
        isLoginRequest: true,
    });
    assert.equal(login401.message, 'Kredensial tidak valid');

    const protected401 = resolveLaravelHttpError({
        status: 401,
        jsonData: { message: 'Unauthenticated.' },
        isLoginRequest: false,
    });
    assert.equal(protected401.message, 'Sesi Anda telah habis. Silakan login kembali.');

    const validation422 = resolveLaravelHttpError({
        status: 422,
        jsonData: {
            message: 'The given data was invalid.',
            errors: {
                judul_materi: ['Judul materi wajib diisi.'],
            },
        },
    });
    assert.equal(validation422.message, 'Judul Materi: Judul materi wajib diisi.');

    const payloadTooLarge413 = resolveLaravelHttpError({ status: 413, rawText: 'Request Entity Too Large' });
    assert.equal(
        payloadTooLarge413.message,
        'Ukuran berkas yang dikirim terlalu besar untuk diproses server.'
    );

    const html502 = resolveLaravelHttpError({
        status: 502,
        rawText: '<!DOCTYPE html><html><body>502 Bad Gateway</body></html>',
    });
    assert.equal(
        html502.message,
        'Server backend sedang tidak tersedia atau dalam perbaikan. Silakan coba beberapa saat lagi.'
    );
});

test('translateNetworkError formats fetch, abort/timeout, and generic network errors', () => {
    const abortErr = new Error('The operation was aborted.');
    abortErr.name = 'AbortError';
    assert.equal(
        translateNetworkError(abortErr),
        'Koneksi ke server melebihi batas waktu (timeout). Silakan coba lagi.'
    );

    assert.equal(
        translateNetworkError(new TypeError('Failed to fetch')),
        'Gagal terhubung ke server backend. Pastikan koneksi internet stabil dan layanan backend aktif.'
    );
});
