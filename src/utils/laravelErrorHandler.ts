/**
 * Helper terpusat untuk menerjemahkan & menyaring error respons Laravel
 * serta error jaringan agar ramah pengguna dan tidak membocorkan detail teknis.
 */

export interface LaravelErrorPayload {
    message?: unknown;
    errors?: unknown;
    code?: unknown;
    exception?: unknown;
}

export interface ResolveLaravelHttpErrorParams {
    status: number;
    rawText?: string;
    jsonData?: LaravelErrorPayload | null;
    isLoginRequest?: boolean;
}

export interface ResolvedLaravelError {
    message: string;
    errors: Record<string, string[]>;
    code?: string;
}

const LARAVEL_FIELD_LABELS: Record<string, string> = {
    username: 'Username',
    email: 'Email',
    password: 'Kata Sandi',
    password_confirmation: 'Konfirmasi Kata Sandi',
    current_password: 'Kata Sandi Saat Ini',
    nama_lengkap: 'Nama Lengkap',
    name: 'Nama',
    nis: 'NIS',
    kelas: 'Kelas',
    no_hp: 'Nomor HP',
    nomor_hp: 'Nomor HP',
    avatar: 'Foto Profil',
    foto_profil: 'Foto Profil',
    role: 'Peran',
    peran: 'Peran',
    bidang_id: 'Bidang',
    bidang_dtp: 'Bidang DTP',
    kode_bidang: 'Kode Bidang',
    nama_bidang: 'Nama Bidang',
    guru_internal_id: 'Guru Internal',
    mentor_industri_id: 'Mentor Industri',
    siswa_id: 'Siswa',
    student_id: 'Siswa',
    sesi_id: 'Sesi KBM',
    materi_id: 'Materi',
    judul_materi: 'Judul Materi',
    deskripsi_materi: 'Deskripsi Materi',
    tanggal_sesi: 'Tanggal Sesi',
    tipe_pengajaran: 'Tipe Pengajaran',
    file: 'Berkas Lampiran',
    file_materi: 'Berkas Materi',
    link_url: 'Tautan Materi',
    lampiran: 'Lampiran',
    ringkasan_jurnal: 'Ringkasan Jurnal',
    aktivitas_teori: 'Aktivitas Teori',
    aktivitas_praktik: 'Aktivitas Praktik',
    kendala: 'Kendala',
    tindak_lanjut: 'Tindak Lanjut',
    rencana_berikutnya: 'Rencana Pertemuan Berikutnya',
    foto_dokumentasi: 'Foto Dokumentasi',
    catatan_validasi: 'Catatan Validasi',
    status_validasi: 'Status Validasi',
    status: 'Status',
    alasan_koreksi: 'Alasan Koreksi',
    alasan: 'Alasan',
    tanggal: 'Tanggal',
    waktu_mulai: 'Waktu Mulai',
    waktu_selesai: 'Waktu Selesai',
    tarif_per_sesi: 'Tarif per Sesi',
    nominal: 'Nominal',
    bukti_transfer: 'Bukti Transfer',
    file_sertifikat: 'Berkas Sertifikat',
    judul_lomba: 'Judul Lomba',
    penyelenggara: 'Penyelenggara',
    peringkat: 'Peringkat',
    judul: 'Judul Karya',
    deskripsi: 'Deskripsi',
    thumbnail: 'Gambar Pratinjau',
    project_url: 'Tautan Karya',
    tanggal_deadline: 'Batas Deadline',
    topik: 'Topik',
    aktivitas: 'Aktivitas',
    hambatan: 'Hambatan',
    target_berikutnya: 'Target Berikutnya',
    skor: 'Skor',
    nilai: 'Nilai',
    kategori: 'Kategori',
    catatan: 'Catatan',
};

const RAW_TECHNICAL_LEAK_RE =
    /(SQLSTATE\[|QueryException|PDOException|Illuminate\\|Symfony\\|Stack trace:|#0\s+\/|vendor\/|\.php\s+on\s+line\s+\d+|Call to (?:a member function|undefined)|Integrity constraint violation|Unknown column|Base table or view not found|Trying to access array offset)/i;

/** Deteksi apakah payload respons berupa halaman HTML error (Apache/Nginx/Laravel debug/Cloudflare). */
export function isHtmlErrorPayload(text: string): boolean {
    const trimmed = text.trim();
    if (!trimmed) return false;
    return /^(?:<!DOCTYPE\s+html|<html\b|<head\b|<body\b|<title\b)/i.test(trimmed);
}

/** Mengubah nama field snake_case Laravel menjadi label UI yang mudah dibaca. */
export function formatLaravelFieldLabel(field: string): string {
    const baseKey = field.replace(/\.\d+$/, '').trim();
    if (LARAVEL_FIELD_LABELS[baseKey]) {
        return LARAVEL_FIELD_LABELS[baseKey];
    }
    const spaced = baseKey
        .replace(/\./g, ' ')
        .replace(/_/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    if (!spaced) return 'Input';
    return spaced.replace(/\b\w/g, (char) => char.toUpperCase());
}

/** Menyaring pesan teknis backend (SQLSTATE, trace PHP, pesan default Inggris) menjadi Bahasa Indonesia yang aman. */
export function sanitizeLaravelErrorMessage(rawMessage: string): string {
    const trimmed = String(rawMessage || '').trim();
    if (!trimmed) return '';

    if (isHtmlErrorPayload(trimmed)) {
        return 'Server sedang mengalami gangguan atau mengembalikan halaman error yang tidak valid.';
    }

    if (RAW_TECHNICAL_LEAK_RE.test(trimmed)) {
        return 'Terjadi kesalahan pada server saat memproses data. Silakan coba lagi atau hubungi administrator.';
    }

    const normalizedLower = trimmed.toLowerCase();
    if (normalizedLower === 'the given data was invalid.' || normalizedLower === 'validation failed.') {
        return 'Data yang dikirim tidak valid. Periksa kembali isian Anda.';
    }
    if (normalizedLower === 'unauthenticated.' || normalizedLower === 'unauthenticated') {
        return 'Sesi Anda telah habis. Silakan login kembali.';
    }
    if (
        normalizedLower === 'this action is unauthorized.' ||
        normalizedLower === 'unauthorized.' ||
        normalizedLower === 'forbidden.'
    ) {
        return 'Anda tidak memiliki hak akses untuk melakukan tindakan ini.';
    }
    if (normalizedLower.startsWith('too many attempts')) {
        return 'Terlalu banyak percobaan dalam waktu singkat. Silakan tunggu sebentar sebelum mencoba lagi.';
    }
    if (normalizedLower.includes('csrf token mismatch')) {
        return 'Sesi keamanan telah kedaluwarsa. Muat ulang halaman lalu coba kembali.';
    }
    if (normalizedLower === 'page expired') {
        return 'Halaman telah kedaluwarsa. Muat ulang halaman lalu coba kembali.';
    }
    if (normalizedLower === 'server error' || normalizedLower === 'internal server error') {
        return 'Terjadi gangguan internal pada server. Silakan coba beberapa saat lagi.';
    }
    if (normalizedLower.includes('route') && normalizedLower.includes('could not be found')) {
        return 'Layanan atau endpoint yang diminta tidak ditemukan di server.';
    }

    return trimmed;
}

/** Menormalisasi dan menerjemahkan objek `errors` 422 Laravel ke format aman + ringkasan singkat. */
export function translateLaravelFieldErrors(errors: unknown): {
    summary: string;
    normalizedErrors: Record<string, string[]>;
} {
    if (!errors || typeof errors !== 'object' || Array.isArray(errors)) {
        return { summary: '', normalizedErrors: {} };
    }

    const normalizedErrors: Record<string, string[]> = {};
    const summaryParts: string[] = [];

    for (const [rawField, rawValue] of Object.entries(errors as Record<string, unknown>)) {
        const rawMessages = Array.isArray(rawValue)
            ? rawValue.map((item) => String(item ?? '').trim()).filter(Boolean)
            : typeof rawValue === 'string' && rawValue.trim()
                ? [rawValue.trim()]
                : [];

        if (rawMessages.length === 0) continue;

        const safeMessages = rawMessages.map((msg) => sanitizeLaravelErrorMessage(msg));
        normalizedErrors[rawField] = safeMessages;

        const fieldLabel = formatLaravelFieldLabel(rawField);
        summaryParts.push(`${fieldLabel}: ${safeMessages.join(', ')}`);
    }

    return {
        summary: summaryParts.join('; '),
        normalizedErrors,
    };
}

function getDefaultHttpStatusMessage(status: number, isLoginRequest?: boolean): string {
    if (status === 400) return 'Permintaan tidak valid. Periksa kembali data yang dikirim.';
    if (status === 401) {
        return isLoginRequest
            ? 'Username atau kata sandi tidak sesuai.'
            : 'Sesi Anda telah habis. Silakan login kembali.';
    }
    if (status === 403) return 'Akses ditolak. Anda tidak memiliki izin untuk melakukan tindakan ini.';
    if (status === 404) return 'Data atau layanan yang diminta tidak ditemukan di server.';
    if (status === 408) return 'Permintaan ke server melebihi batas waktu. Silakan coba lagi.';
    if (status === 413) return 'Ukuran berkas yang dikirim terlalu besar untuk diproses server.';
    if (status === 419) return 'Sesi keamanan kedaluwarsa. Muat ulang halaman lalu coba kembali.';
    if (status === 422) return 'Data yang dikirim tidak valid. Periksa kembali isian Anda.';
    if (status === 429) return 'Terlalu banyak permintaan dalam waktu singkat. Silakan tunggu sebentar.';
    if (status === 502 || status === 503 || status === 504) {
        return 'Server backend sedang tidak tersedia atau dalam perbaikan. Silakan coba beberapa saat lagi.';
    }
    if (status >= 500) {
        return 'Terjadi gangguan internal pada server. Silakan coba beberapa saat lagi.';
    }
    return `Permintaan gagal diproses (kode ${status}).`;
}

/** Mengubah respons gagal dari Laravel/proxy menjadi pesan error dan field errors yang konsisten. */
export function resolveLaravelHttpError({
    status,
    rawText = '',
    jsonData = null,
    isLoginRequest = false,
}: ResolveLaravelHttpErrorParams): ResolvedLaravelError {
    const code = typeof jsonData?.code === 'string' && jsonData.code.trim() ? jsonData.code.trim() : undefined;

    if (isHtmlErrorPayload(rawText)) {
        return {
            message: getDefaultHttpStatusMessage(status >= 400 ? status : 502, isLoginRequest),
            errors: {},
            code,
        };
    }

    const { summary, normalizedErrors } = translateLaravelFieldErrors(jsonData?.errors);

    // Untuk 401 di endpoint terproteksi, paksa pesan sesi habis agar tidak tertukar error lain
    if (status === 401 && !isLoginRequest) {
        return {
            message: getDefaultHttpStatusMessage(401, false),
            errors: normalizedErrors,
            code,
        };
    }

    const rawMsg = typeof jsonData?.message === 'string' ? jsonData.message.trim() : '';
    const sanitizedMsg = sanitizeLaravelErrorMessage(rawMsg);
    const defaultMsg = getDefaultHttpStatusMessage(status, isLoginRequest);

    // Untuk 5xx / 413 / 419 / 429, prioritaskan pesan ramah jika backend hanya mengirim pesan generic
    let finalMessage = sanitizedMsg || defaultMsg;
    if (status >= 500 && !rawMsg) {
        finalMessage = defaultMsg;
    } else if ((status === 413 || status === 419 || status === 429) && !sanitizedMsg) {
        finalMessage = defaultMsg;
    }

    if (summary) {
        finalMessage =
            status === 422 && (!sanitizedMsg || sanitizedMsg === defaultMsg)
                ? summary
                : `${finalMessage} (${summary})`;
    }

    return {
        message: finalMessage,
        errors: normalizedErrors,
        code,
    };
}

/** Menerjemahkan exception fetch / timeout / koneksi terputus ke pesan Bahasa Indonesia. */
export function translateNetworkError(err: unknown): string {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return 'Perangkat sedang offline. Periksa koneksi internet Anda lalu coba lagi.';
    }

    if (err instanceof Error) {
        const name = err.name || '';
        const msg = err.message || '';
        if (name === 'AbortError' || name === 'TimeoutError' || /timeout|timed out|aborted/i.test(msg)) {
            return 'Koneksi ke server melebihi batas waktu (timeout). Silakan coba lagi.';
        }
        if (/failed to fetch|load failed|networkerror|network request failed|fetch failed|err_network/i.test(msg)) {
            return 'Gagal terhubung ke server backend. Pastikan koneksi internet stabil dan layanan backend aktif.';
        }
        const sanitized = sanitizeLaravelErrorMessage(msg);
        if (sanitized) return sanitized;
    }

    return 'Terjadi gangguan jaringan saat menghubungi server. Silakan coba lagi.';
}
