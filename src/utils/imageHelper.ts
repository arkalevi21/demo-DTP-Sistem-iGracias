import { getStorageUrl } from '@/services/apiClient';

const SAFE_DATA_IMAGE_RE = /^data:image\/(png|jpe?g|webp|gif|bmp|avif);/i;

function isSafeDataOrBlobUrl(url: string): boolean {
    return SAFE_DATA_IMAGE_RE.test(url) || url.startsWith('blob:');
}

export function getSafeAvatarUrl(avatar?: string | null, name: string = 'User'): string {
    const fallbackAvatar = `https://ui-avatars.com/api/?name=${encodeURIComponent(name || 'User')}&background=171717&color=fff`;
    if (!avatar || typeof avatar !== 'string') {
        return fallbackAvatar;
    }
    const trimmed = avatar.trim();
    if (!trimmed) {
        return fallbackAvatar;
    }

    if (trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
        return isSafeDataOrBlobUrl(trimmed) ? trimmed : fallbackAvatar;
    }

    if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
        return fallbackAvatar;
    }

    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
        return trimmed;
    }

    const isStoragePath =
        trimmed.startsWith('foto_profil/') ||
        trimmed.startsWith('storage/') ||
        trimmed.startsWith('/storage/') ||
        trimmed.startsWith('bukti_transfer_payroll/') ||
        trimmed.startsWith('lampiran_materi/') ||
        trimmed.startsWith('proyek/') ||
        trimmed.startsWith('sertifikat/') ||
        /\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(trimmed);

    if (isStoragePath) {
        return getStorageUrl(trimmed);
    }

    if (trimmed.startsWith('/')) {
        return trimmed;
    }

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

    if (trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
        return isSafeDataOrBlobUrl(trimmed) ? trimmed : fallback;
    }

    if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
        return fallback;
    }

    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
        return trimmed;
    }

    const isStoragePath =
        trimmed.startsWith('foto_profil/') ||
        trimmed.startsWith('storage/') ||
        trimmed.startsWith('/storage/') ||
        trimmed.startsWith('bukti_transfer_payroll/') ||
        trimmed.startsWith('lampiran_materi/') ||
        trimmed.startsWith('proyek/') ||
        trimmed.startsWith('sertifikat/') ||
        /\.(jpe?g|png|webp|gif|bmp|avif|pdf)$/i.test(trimmed);

    if (isStoragePath) {
        return getStorageUrl(trimmed);
    }

    if (trimmed.startsWith('/')) {
        return trimmed;
    }

    return fallback;
}

export function shouldBypassImageOptimization(url?: string | null): boolean {
    if (!url) return true;
    const s = url.trim().toLowerCase();
    return (
        s.startsWith('http://') ||
        s.startsWith('https://') ||
        s.startsWith('data:') ||
        s.startsWith('blob:') ||
        s.startsWith('/storage/')
    );
}
