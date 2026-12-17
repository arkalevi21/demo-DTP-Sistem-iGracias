import { getStorageUrl } from '@/services/apiClient';

export function getSafeAvatarUrl(avatar?: string | null, name: string = 'User'): string {
    if (!avatar || typeof avatar !== 'string') {
        return `https://ui-avatars.com/api/?name=${encodeURIComponent(name || 'User')}&background=171717&color=fff`;
    }
    const trimmed = avatar.trim();
    if (!trimmed) {
        return `https://ui-avatars.com/api/?name=${encodeURIComponent(name || 'User')}&background=171717&color=fff`;
    }

    if (trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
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
        /\.(jpe?g|png|webp|gif|svg|bmp)$/i.test(trimmed);

    if (isStoragePath) {
        return getStorageUrl(trimmed);
    }

    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
        return trimmed;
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
        /\.(jpe?g|png|webp|gif|svg|bmp|pdf)$/i.test(trimmed);

    if (isStoragePath) {
        return getStorageUrl(trimmed);
    }

    if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('/')) {
        return trimmed;
    }

    return fallback;
}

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
