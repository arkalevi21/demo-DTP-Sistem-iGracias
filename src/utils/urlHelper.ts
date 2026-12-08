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
