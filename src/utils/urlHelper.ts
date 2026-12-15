/**
 * Sanitasi tautan eksternal/lampiran agar hanya mengizinkan protokol aman (http/https atau path internal relatif)
 * dan menolak payload berbahaya seperti javascript:, data:, atau vbscript:.
 */
export function getSafeExternalUrl(rawUrl?: string | null): string | null {
    if (!rawUrl || typeof rawUrl !== 'string') return null;

    // Hilangkan karakter kontrol/whitespace tersembunyi sebelum pengecekan skema
    const stripped = rawUrl.replace(/[\u0000-\u001F\u007F]+/g, '').trim();
    if (!stripped || stripped === '#') return null;

    // Tolak protocol-relative URL (//evil.com)
    if (stripped.startsWith('//')) return null;

    // Izinkan path internal relatif (misal /storage/...)
    if (stripped.startsWith('/')) {
        return stripped;
    }

    // Jika mengandung skema eksplisit, pastikan hanya http: atau https:
    const schemeMatch = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(stripped);
    if (schemeMatch) {
        const scheme = schemeMatch[1].toLowerCase();
        if (scheme !== 'http' && scheme !== 'https') {
            return null;
        }
        try {
            const parsed = new URL(stripped);
            return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.toString() : null;
        } catch {
            return null;
        }
    }

    // Jika domain tanpa skema (misal "github.com/org/repo"), tambahkan https://
    try {
        const candidate = `https://${stripped}`;
        const parsed = new URL(candidate);
        if (!parsed.hostname || !parsed.hostname.includes('.')) return null;
        return parsed.toString();
    } catch {
        return null;
    }
}

/**
 * Normalisasi & validasi URL input formulir agar sesuai aturan URL HTTP/HTTPS backend.
 * Mengembalikan URL lengkap (misal "github.com/repo" -> "https://github.com/repo"),
 * atau null jika format bukan URL web yang valid.
 */
export function normalizeHttpUrlInput(rawUrl?: string | null): string | null {
    if (!rawUrl || typeof rawUrl !== 'string') return null;
    const stripped = rawUrl.replace(/[\u0000-\u001F\u007F]+/g, '').trim();
    if (!stripped || /\s/.test(stripped)) return null;
    if (stripped.startsWith('/') || stripped.startsWith('//')) return null;

    const hasExplicitHttp = /^https?:\/\//i.test(stripped);
    const hasOtherScheme = !hasExplicitHttp && /^([a-zA-Z][a-zA-Z0-9+.-]*):/.test(stripped);
    if (hasOtherScheme) return null;

    const candidate = hasExplicitHttp ? stripped : `https://${stripped}`;
    try {
        const parsed = new URL(candidate);
        if (
            (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') ||
            !parsed.hostname ||
            !parsed.hostname.includes('.')
        ) {
            return null;
        }
        return parsed.toString();
    } catch {
        return null;
    }
}

/**
 * Mengambil label ekstensi berkas (misal "PDF", "PPTX", "DOCX", "ZIP") dari URL tanpa query/hash.
 */
export function getFileExtensionLabel(url?: string | null): string {
    if (!url || typeof url !== 'string') return '';
    const clean = url.split(/[?#]/)[0].trim();
    const lastSegment = clean.split('/').pop() || '';
    const dotIdx = lastSegment.lastIndexOf('.');
    if (dotIdx <= 0 || dotIdx === lastSegment.length - 1) return '';
    return lastSegment.slice(dotIdx + 1).toUpperCase();
}

/**
 * Hanya true untuk berkas PDF eksplisit yang aman dirender di viewer PDF browser.
 * Mencegah file non-PDF (DOCX, PPTX, ZIP, PKT, SQL, dll.) di /storage/ memicu auto-download saat iframe dimuat.
 */
export function isInlinePdfUrl(url?: string | null): boolean {
    if (!url || typeof url !== 'string') return false;
    const trimmed = url.trim().toLowerCase();
    if (trimmed.startsWith('data:application/pdf')) return true;
    const clean = trimmed.split(/[?#]/)[0];
    return clean.endsWith('.pdf');
}

/**
 * Mengidentifikasi URL gambar raster yang dapat langsung dirender di elemen <img>.
 */
export function isInlineImageUrl(url?: string | null): boolean {
    if (!url || typeof url !== 'string') return false;
    const trimmed = url.trim().toLowerCase();
    if (trimmed.startsWith('data:image/') && !trimmed.startsWith('data:image/svg')) return true;
    const clean = trimmed.split(/[?#]/)[0];
    return /\.(png|jpe?g|webp|gif|bmp)$/.test(clean);
}
