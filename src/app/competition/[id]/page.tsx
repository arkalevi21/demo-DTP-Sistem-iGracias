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
    Globe,
} from 'lucide-react';
import clsx from 'clsx';
import { competitionService } from '@/services/competitionService';
import { Competition } from '@/types';
import { getSafeImageUrl } from '@/utils/imageHelper';
import { formatTingkat } from '../page';

export default function CompetitionDetailPage() {
    const params = useParams();
    const id = params.id as string;

    const [challenge, setChallenge] = useState<Competition | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [nowMs] = useState<number>(() => Date.now());

    useEffect(() => {
        let isMounted = true;
        if (id) {
            competitionService.getById(id).then((data) => {
                if (isMounted) {
                    setChallenge(data);
                    setIsLoading(false);
                }
            });
        }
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

    return (
        <div className="max-w-5xl mx-auto pb-20 space-y-6">
            {/* Top Breadcrumb */}
            <div>
                <Link
                    href="/competition"
                    className="inline-flex items-center gap-1.5 text-xs text-neutral-500 hover:text-neutral-900 font-medium transition-colors"
                >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Kembali ke Info Lomba</span>
                </Link>
            </div>

            {/* Hero Card */}
            <div className="bg-white rounded-2xl border border-neutral-200/90 shadow-2xs overflow-hidden">
                {/* Poster Image / Banner */}
                <div className="relative h-56 sm:h-72 md:h-80 w-full bg-neutral-900 overflow-hidden">
                    {getSafeImageUrl(challenge.image) ? (
                        <Image
                            src={getSafeImageUrl(challenge.image)}
                            alt={challenge.title}
                            fill
                            priority
                            className="object-cover"
                        />
                    ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center text-neutral-500 gap-2 bg-neutral-950">
                            <Award className="w-12 h-12 text-neutral-700" />
                            <span className="text-xs font-semibold text-neutral-400">Poster Kompetisi</span>
                        </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />

                    <div className="absolute bottom-0 left-0 right-0 p-5 sm:p-7">
                        <div className="flex flex-wrap items-center gap-2 mb-2.5">
                            <span className="px-3 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#D6001C] text-white shadow-2xs">
                                {formatTingkat(challenge.level || challenge.tingkat_lomba)}
                            </span>
                        </div>
                        <h1 className="text-xl sm:text-2xl md:text-3xl font-extrabold text-white tracking-tight">
                            {challenge.title}
                        </h1>
                    </div>
                </div>

                {/* Meta Bar */}
                <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-neutral-100 bg-neutral-50/50">
                    <div className="flex flex-wrap items-center gap-4 text-xs">
                        {/* Batas Waktu */}
                        <div className="flex items-center gap-1.5 text-neutral-600">
                            <Calendar className="h-4 w-4 text-neutral-400" />
                            <span>Batas Deadline:</span>
                            <strong className="text-neutral-900 font-mono">
                                {challenge.deadline || 'Tidak ditentukan'}
                            </strong>
                        </div>

                        {/* Status Aktif Berdasarkan Deadline */}
                        <div className="flex items-center gap-1.5 pl-3 border-l border-neutral-200">
                            <span
                                className={clsx(
                                    'w-2 h-2 rounded-full',
                                    isActive ? 'bg-emerald-500' : 'bg-neutral-400'
                                )}
                            />
                            <span
                                className={clsx(
                                    'font-semibold text-xs',
                                    isActive ? 'text-emerald-700' : 'text-neutral-500'
                                )}
                            >
                                {isActive ? 'Pendaftaran Dibuka' : 'Pendaftaran Ditutup'}
                            </span>
                        </div>
                    </div>

                    {challenge.link_pendaftaran && (
                        <a
                            href={challenge.link_pendaftaran}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold bg-neutral-900 text-white hover:bg-black active:scale-[0.98] shadow-2xs transition-all cursor-pointer self-start sm:self-auto"
                        >
                            <span>Buka Formulir Pendaftaran</span>
                            <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                    )}
                </div>
            </div>

            {/* Description & Detail */}
            <div className="bg-white rounded-2xl border border-neutral-200/90 shadow-2xs p-5 sm:p-7 space-y-4">
                <div>
                    <h2 className="text-base font-bold text-neutral-900 tracking-tight">
                        Deskripsi &amp; Ketentuan Lomba
                    </h2>
                    <p className="text-xs text-neutral-500 mt-0.5">
                        Rincian teknis, bidang keahlian, dan ketentuan pendaftaran kompetisi
                    </p>
                </div>

                <div className="text-xs sm:text-sm text-neutral-700 leading-relaxed whitespace-pre-line pt-2 border-t border-neutral-100">
                    {challenge.description ||
                        'Informasi dan ketentuan umum pelaksanaan kompetisi bagi siswa Digital Talent Program SMK Telkom Sidoarjo.'}
                </div>

                {challenge.link_pendaftaran && (
                    <div className="pt-4 border-t border-neutral-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-neutral-50/70 p-4 rounded-xl border border-neutral-200/70">
                        <div className="flex items-center gap-2.5 text-xs text-neutral-700">
                            <Globe className="w-4 h-4 text-neutral-500 shrink-0" />
                            <div className="min-w-0">
                                <p className="font-semibold text-neutral-900">Tautan Pendaftaran Resmi:</p>
                                <p className="text-neutral-500 truncate font-mono text-[11px] mt-0.5">
                                    {challenge.link_pendaftaran}
                                </p>
                            </div>
                        </div>

                        <a
                            href={challenge.link_pendaftaran}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-white border border-neutral-200 hover:border-neutral-900 text-neutral-900 shadow-2xs transition-colors shrink-0"
                        >
                            <span>Kunjungi Tautan</span>
                            <ExternalLink className="w-3.5 h-3.5 text-neutral-500" />
                        </a>
                    </div>
                )}
            </div>
        </div>
    );
}
