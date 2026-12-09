import { getStorageUrl } from '@/services/apiClient';

/**
 * Helper untuk normalisasi URL gambar dan avatar agar aman digunakan pada Next.js <Image />
 */

export function getSafeAvatarUrl(avatar?: string | null, name: string = 'User'): string {
    if (!avatar || typeof avatar !== 'string') {
        return `https://ui-avatars.com/api/?name=${encodeURIComponent(name || 'User')}&background=171717&color=fff`;
    }
    const trimmed = avatar.trim();
    if (!trimmed) {
        return `https://ui-avatars.com/api/?name=${encodeURIComponent(name || 'User')}&background=171717&color=fff`;
    }

    // Data URI (base64) atau blob URL lokal browser
    if (trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
        return trimmed;
    }

    // Backend Laravel storage path (contoh: "foto_profil/xxx.png", "/storage/...", "storage/...")
    const isStoragePath =
        trimmed.startsWith('foto_profil/') ||
        trimmed.startsWith('storage/') ||
        trimmed.startsWith('/storage/') ||
        trimmed.startsWith('bukti_transfer_payroll/') ||
        trimmed.startsWith('lampiran_materi/') ||
        trimmed.startsWith('proyek/') ||
        trimmed.startsWith('sertifikat/') ||
        /\.(jpe?g|png|webp|gif|svg|bmp)$/i.test(trimmed);

    if (isStoragePath) {
        return getStorageUrl(trimmed);
    }

    // Absolute HTTP/HTTPS URLs (e.g. Cloudinary, Google Drive, ui-avatars)
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
        return trimmed;
    }

    // Local Next.js public assets (e.g. /images/default-avatar.png)
    if (trimmed.startsWith('/')) {
        return trimmed;
    }

    // Jika berupa text slug atau nama (misal "Admin DTP" atau "John Doe")
    return `https://ui-avatars.com/api/?name=${encodeURIComponent(trimmed)}&background=171717&color=fff`;
}

export function getSafeImageUrl(url?: string | null, fallback: string = ''): string {
    if (!url || typeof url !== 'string') {
        return fallback;
    }
    const trimmed = url.trim();
    if (!trimmed) {
        return fallback;
    }

    // Data URI (base64) atau blob URL
    if (trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
        return trimmed;
    }

    // Backend storage path
    const isStoragePath =
        trimmed.startsWith('foto_profil/') ||
        trimmed.startsWith('storage/') ||
        trimmed.startsWith('/storage/') ||
        trimmed.startsWith('bukti_transfer_payroll/') ||
        trimmed.startsWith('lampiran_materi/') ||
        trimmed.startsWith('proyek/') ||
        trimmed.startsWith('sertifikat/') ||
        /\.(jpe?g|png|webp|gif|svg|bmp|pdf)$/i.test(trimmed);

    if (isStoragePath) {
        return getStorageUrl(trimmed);
    }

    if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('/')) {
        return trimmed;
    }

    return fallback;
}

/**
 * Mengembalikan true untuk URL inline (data:/blob:), localhost/127.0.0.1, atau SVG avatar dinamis
 * agar tidak memicu kegagalan loader /_next/image, sementara URL storage/CDN jarak jauh tetap dioptimasi Next.js.
 */
export function shouldBypassImageOptimization(url?: string | null): boolean {
    if (!url) return true;
    const s = url.trim().toLowerCase();
    return (
        s.startsWith('data:') ||
        s.startsWith('blob:') ||
        s.includes('ui-avatars.com') ||
        s.includes('/storage/') ||
        s.includes('://localhost') ||
        s.includes('://127.0.0.1')
    );
}
