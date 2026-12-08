'use client';

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import {
    ArrowLeft,
    Calendar,
    ExternalLink,
    Loader2,
    Award,
    ZoomIn,
    X,
} from 'lucide-react';
import clsx from 'clsx';
import { competitionService } from '@/services/competitionService';
import { Competition } from '@/types';
import { getSafeImageUrl } from '@/utils/imageHelper';
import { getSafeExternalUrl } from '@/utils/urlHelper';
import { formatTingkatLabel as formatTingkat } from '@/utils/competitionHelpers';

export default function CompetitionDetailPage() {
    const params = useParams();
    const id = params.id as string;

    const [challenge, setChallenge] = useState<Competition | null>(null);
    const [isLoading, setIsLoading] = useState<boolean>(Boolean(id));
    const [isPosterZoomed, setIsPosterZoomed] = useState(false);
    const [nowMs] = useState<number>(() => Date.now());

    useEffect(() => {
        if (!id) return;
        let isMounted = true;
        competitionService
            .getById(id)
            .then((data) => {
                if (isMounted) {
                    setChallenge(data);
                    setIsLoading(false);
                }
            })
            .catch(() => {
                if (isMounted) {
                    setChallenge(null);
                    setIsLoading(false);
                }
            });
        return () => {
            isMounted = false;
        };
    }, [id]);

    if (isLoading) {
        return (
            <div className="max-w-5xl mx-auto py-24 flex flex-col items-center justify-center gap-3">
                <Loader2 className="w-8 h-8 text-[#D6001C] animate-spin" />
                <p className="text-sm text-neutral-500 font-medium">Memuat rincian kompetisi...</p>
            </div>
        );
    }

    if (!challenge) {
        return (
            <div className="max-w-5xl mx-auto py-20 text-center">
                <h2 className="text-xl font-bold text-neutral-900 mb-2">Kompetisi tidak ditemukan</h2>
                <p className="text-neutral-500 text-xs mb-6">Data kompetisi dengan ID ini tidak tersedia di database.</p>
                <Link
                    href="/competition"
                    className="inline-flex items-center gap-1.5 text-xs text-[#D6001C] font-bold hover:underline"
                >
                    <ArrowLeft className="h-4 w-4" />
                    <span>Kembali ke Info Lomba</span>
                </Link>
            </div>
        );
    }

    const isDeadlineActive = () => {
        if (!challenge.deadline) return true;
        const d = new Date(challenge.deadline);
        if (isNaN(d.getTime())) return true;
        d.setHours(23, 59, 59, 999);
        return d.getTime() >= nowMs;
    };

    const isActive = isDeadlineActive();
    const posterSrc = getSafeImageUrl(challenge.image || challenge.poster_url);
    const descText = (challenge.description || challenge.deskripsi || '').trim();

    return (
        <div className="w-full max-w-[1680px] mx-auto pb-16">
            {/* Layout Editorial Ala Luma / Eventbrite / Dicoding (Tanpa Card Boxy & Tanpa Rounded/Border pada Poster) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-10 items-start">
                {/* KOLOM KIRI: POSTER KOMPETISI (Edge-to-Edge di Mobile, Sticky Tanpa Border/Rounded di Desktop) */}
                <div className="lg:col-span-5 xl:col-span-4 lg:sticky lg:top-20 -mx-3.5 sm:mx-0 -mt-3.5 sm:mt-0">
                    {posterSrc ? (
                        <button
                            type="button"
                            onClick={() => setIsPosterZoomed(true)}
                            className="relative w-full aspect-[3/4] max-h-[460px] lg:max-h-[78vh] bg-neutral-100 block group cursor-zoom-in overflow-hidden"
                            aria-label="Perbesar poster lomba"
                        >
                            <Image
                                src={posterSrc}
                                alt={challenge.title}
                                fill
                                priority
                                unoptimized
                                className="object-contain transition-transform duration-200 group-hover:scale-[1.01]"
                            />
                            <span className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-neutral-900/80 text-white text-[11px] font-semibold backdrop-blur-xs shadow-xs">
                                <ZoomIn className="w-3.5 h-3.5" />
                                <span>Perbesar</span>
                            </span>
                        </button>
                    ) : (
                        <div className="aspect-[3/4] max-h-[340px] lg:max-h-[480px] w-full flex flex-col items-center justify-center text-neutral-400 gap-2 bg-neutral-100">
                            <Award className="w-12 h-12 text-neutral-300" />
                            <span className="text-xs font-semibold">Belum Ada Poster</span>
                        </div>
                    )}
                </div>

                {/* KOLOM KANAN: KONTEN EDITORIAL BERSIH */}
                <div className="lg:col-span-7 xl:col-span-8 space-y-6 pt-1 lg:pt-0">
                    {/* Header Info & Judul */}
                    <div className="space-y-3">
                        <div className="flex flex-wrap items-center gap-2">
                            <Link
                                href="/competition"
                                className="hidden md:inline-flex items-center gap-1 text-xs font-semibold text-neutral-500 hover:text-neutral-900 transition-colors"
                            >
                                <ArrowLeft className="h-3.5 w-3.5" />
                                <span>Info Lomba</span>
                            </Link>
                            <span className="hidden md:inline text-neutral-300">/</span>
                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-[#D6001C] text-white">
                                {formatTingkat(challenge.level || challenge.tingkat_lomba)}
                            </span>
                            <span
                                className={clsx(
                                    'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border bg-white',
                                    isActive
                                        ? 'text-emerald-700 border-emerald-300'
                                        : 'text-neutral-600 border-neutral-300'
                                )}
                            >
                                <span
                                    className={clsx(
                                        'w-1.5 h-1.5 rounded-full',
                                        isActive ? 'bg-emerald-500' : 'bg-neutral-400'
                                    )}
                                />
                                {isActive ? 'Pendaftaran Dibuka' : 'Pendaftaran Ditutup'}
                            </span>
                        </div>

                        <h1 className="text-xl sm:text-2xl lg:text-3xl font-black text-neutral-900 tracking-tight leading-snug">
                            {challenge.title}
                        </h1>
                    </div>

                    {/* Key Details Strip + CTA (Ala Luma / Eventbrite) */}
                    <div className="py-4 border-y border-neutral-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-neutral-100 flex items-center justify-center shrink-0">
                                <Calendar className="h-4.5 w-4.5 text-neutral-700" />
                            </div>
                            <div>
                                <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 block">
                                    Batas Pendaftaran
                                </span>
                                <strong className="text-sm font-mono font-bold text-neutral-900">
                                    {challenge.deadline || 'Tidak ditentukan'}
                                </strong>
                            </div>
                        </div>

                        {getSafeExternalUrl(challenge.link_pendaftaran) && (
                            <div className="flex flex-col sm:items-end gap-1 w-full sm:w-auto">
                                <a
                                    href={getSafeExternalUrl(challenge.link_pendaftaran)!}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-[#D6001C] text-white hover:bg-[#B50018] active:scale-[0.98] shadow-2xs transition-all cursor-pointer"
                                >
                                    <span>Buka Formulir Pendaftaran</span>
                                    <ExternalLink className="h-4 w-4" />
                                </a>
                            </div>
                        )}
                    </div>

                    {/* Deskripsi & Ketentuan (Tipografi Nyaman Dibaca) */}
                    <div className="space-y-3">
                        <h2 className="text-base sm:text-lg font-bold text-neutral-900 tracking-tight">
                            Deskripsi &amp; Ketentuan Lomba
                        </h2>
                        <div className="text-sm text-neutral-700 leading-relaxed whitespace-pre-line max-w-3xl">
                            {descText || 'Belum ada rincian deskripsi tambahan untuk lomba ini.'}
                        </div>
                    </div>

                    {getSafeExternalUrl(challenge.link_pendaftaran) && (
                        <div className="pt-4 border-t border-neutral-200/80 text-xs text-neutral-500">
                            <span className="font-semibold text-neutral-700">Tautan Pendaftaran: </span>
                            <a
                                href={getSafeExternalUrl(challenge.link_pendaftaran)!}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-mono text-[#D6001C] hover:underline break-all"
                            >
                                {challenge.link_pendaftaran}
                            </a>
                        </div>
                    )}
                </div>
            </div>

            {/* Lightbox Zoom Poster */}
            {isPosterZoomed && posterSrc && (
                <div
                    className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
                    onClick={() => setIsPosterZoomed(false)}
                >
                    <button
                        type="button"
                        onClick={() => setIsPosterZoomed(false)}
                        className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors cursor-pointer"
                        aria-label="Tutup pratinjau poster"
                    >
                        <X className="w-5 h-5" />
                    </button>
                    <div
                        className="relative w-full max-w-2xl h-[85vh]"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <Image
                            src={posterSrc}
                            alt={challenge.title}
                            fill
                            unoptimized
                            className="object-contain"
                        />
                    </div>
                </div>
            )}
        </div>
    );
}
