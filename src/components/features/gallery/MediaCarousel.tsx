'use client';

import React, { useRef, useState } from 'react';
import Image from 'next/image';
import clsx from 'clsx';
import { ChevronLeft, ChevronRight, Layers, Play } from 'lucide-react';
import { PortfolioMediaItem } from '@/types';
import { getSafeImageUrl, shouldBypassImageOptimization } from '@/utils/imageHelper';

interface MediaCarouselProps {
    items: PortfolioMediaItem[];
    title: string;
    aspectClass?: string;
    objectFit?: 'cover' | 'contain';
    className?: string;
    onDoubleTapLike?: () => void;
    onOpenLightbox?: (url: string, title: string) => void;
    overlayTopRight?: React.ReactNode;
    overlayCenter?: React.ReactNode;
}

export function MediaCarousel({
    items,
    title,
    aspectClass = 'aspect-[4/3] w-full',
    objectFit = 'cover',
    className,
    onDoubleTapLike,
    overlayTopRight,
    overlayCenter,
}: MediaCarouselProps) {
    const [activeIdx, setActiveIdx] = useState(0);
    const touchStartX = useRef<number | null>(null);

    const safeIdx = items.length > 0 ? Math.min(activeIdx, items.length - 1) : 0;
    const activeItem = items[safeIdx];

    const goPrev = (e?: React.MouseEvent) => {
        e?.stopPropagation();
        if (items.length <= 1) return;
        setActiveIdx((prev) => (prev - 1 + items.length) % items.length);
    };

    const goNext = (e?: React.MouseEvent) => {
        e?.stopPropagation();
        if (items.length <= 1) return;
        setActiveIdx((prev) => (prev + 1) % items.length);
    };

    const handleTouchStart = (e: React.TouchEvent) => {
        if (items.length <= 1) return;
        touchStartX.current = e.touches[0]?.clientX ?? null;
    };

    const handleTouchEnd = (e: React.TouchEvent) => {
        if (touchStartX.current === null || items.length <= 1) return;
        const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
        const delta = endX - touchStartX.current;
        touchStartX.current = null;
        if (Math.abs(delta) < 35) return;
        if (delta < 0) {
            setActiveIdx((prev) => (prev + 1) % items.length);
        } else {
            setActiveIdx((prev) => (prev - 1 + items.length) % items.length);
        }
    };

    if (!activeItem) {
        return (
            <div className={clsx(aspectClass, 'bg-neutral-900 flex flex-col items-center justify-center text-neutral-500 gap-1.5', className)}>
                <Layers className="w-7 h-7 text-neutral-600" />
                <span className="text-[10px] font-mono text-neutral-400">Dokumentasi Karya</span>
            </div>
        );
    }

    const resolvedUrl = activeItem.url ? getSafeImageUrl(activeItem.url) : '';

    return (
        <div
            className={clsx('relative overflow-hidden select-none', aspectClass, className)}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            onClick={() => {
                if (activeItem.type === 'image') {
                    onDoubleTapLike?.();
                }
            }}
        >
            {activeItem.type === 'video' ? (
                <div className="w-full h-full bg-black flex items-center justify-center" onClick={(e) => e.stopPropagation()}>
                    <video
                        key={resolvedUrl}
                        src={resolvedUrl}
                        controls
                        playsInline
                        preload="metadata"
                        className="w-full h-full object-contain"
                    />
                </div>
            ) : resolvedUrl ? (
                <Image
                    src={resolvedUrl}
                    alt={`${title} (${safeIdx + 1})`}
                    fill
                    sizes="(max-width: 768px) 100vw, 60vw"
                    loading="lazy"
                    unoptimized={shouldBypassImageOptimization(resolvedUrl)}
                    className={objectFit === 'contain' ? 'object-contain' : 'object-cover'}
                />
            ) : (
                <div className="w-full h-full flex flex-col items-center justify-center text-neutral-500 gap-1.5 bg-neutral-900">
                    <Layers className="w-7 h-7 text-neutral-600" />
                    <span className="text-[10px] font-mono text-neutral-400">Dokumentasi Karya</span>
                </div>
            )}

            {items.length > 1 && (
                <div className="absolute top-2.5 left-2.5 z-10 pointer-events-none">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/65 text-white text-[10px] font-mono font-bold backdrop-blur-xs border border-white/10">
                        {activeItem.type === 'video' && <Play className="w-2.5 h-2.5 fill-white" />}
                        <span>{safeIdx + 1}/{items.length}</span>
                    </span>
                </div>
            )}

            {overlayTopRight}

            {items.length > 1 && (
                <>
                    <button
                        type="button"
                        onClick={goPrev}
                        aria-label="Slide sebelumnya"
                        className="absolute left-2 top-1/2 -translate-y-1/2 z-10 w-7 h-7 rounded-full bg-black/55 hover:bg-black/80 text-white flex items-center justify-center backdrop-blur-xs border border-white/15 transition-all cursor-pointer active:scale-90"
                    >
                        <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                        type="button"
                        onClick={goNext}
                        aria-label="Slide berikutnya"
                        className="absolute right-2 top-1/2 -translate-y-1/2 z-10 w-7 h-7 rounded-full bg-black/55 hover:bg-black/80 text-white flex items-center justify-center backdrop-blur-xs border border-white/15 transition-all cursor-pointer active:scale-90"
                    >
                        <ChevronRight className="w-4 h-4" />
                    </button>
                </>
            )}

            {items.length > 1 && (
                <div
                    className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1.5 px-2 py-1 rounded-full bg-black/45 backdrop-blur-xs"
                    onClick={(e) => e.stopPropagation()}
                >
                    {items.map((item, idx) => (
                        <button
                            key={`${item.url}-${idx}`}
                            type="button"
                            onClick={() => setActiveIdx(idx)}
                            aria-label={`Slide ${idx + 1}`}
                            className={clsx(
                                'h-1.5 rounded-full transition-all cursor-pointer',
                                idx === safeIdx ? 'w-4 bg-white' : 'w-1.5 bg-white/50 hover:bg-white/80'
                            )}
                        />
                    ))}
                </div>
            )}

            {overlayCenter}
        </div>
    );
}
