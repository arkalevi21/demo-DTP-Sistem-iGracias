'use client';

import { useState } from 'react';
import Image from 'next/image';
import { getSafeAvatarUrl, shouldBypassImageOptimization } from '@/utils/imageHelper';

interface SafeAvatarProps {
    src?: string | null;
    name?: string;
    alt?: string;
    className?: string;
    sizes?: string;
}

/**
 * Menampilkan foto profil dengan bypass proxy untuk URL storage dan fallback otomatis jika berkas gagal dimuat.
 */
export function SafeAvatar({
    src,
    name = 'User',
    alt,
    className = 'object-cover',
    sizes = '48px',
}: SafeAvatarProps) {
    const resolvedSrc = getSafeAvatarUrl(src, name);
    const fallbackSrc = getSafeAvatarUrl(null, name);
    const [failedSrc, setFailedSrc] = useState<string | null>(null);
    const activeSrc = failedSrc === resolvedSrc ? fallbackSrc : resolvedSrc;

    return (
        <Image
            src={activeSrc}
            alt={alt || name}
            fill
            sizes={sizes}
            unoptimized={shouldBypassImageOptimization(activeSrc)}
            onError={() => {
                if (activeSrc !== fallbackSrc) {
                    setFailedSrc(resolvedSrc);
                }
            }}
            className={className}
        />
    );
}
