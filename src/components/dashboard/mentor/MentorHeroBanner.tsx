'use client';

import React from 'react';
import Link from 'next/link';
import {
    BookOpen,
    Calendar,
    CheckCircle2,
    ChevronRight,
    ClipboardCheck,
    FileText,
    Play,
    Plus,
    Users,
} from 'lucide-react';
import { TeachingSlot, formatSessionTime } from './mentorDashboardHelpers';
import { SesiKelasStatus } from '@/services/sesiBelajarService';

interface MentorHeroBannerProps {
    dayUpperLabel: 'RABU' | 'KAMIS';
    dayNameLabel: 'Rabu' | 'Kamis';
    isTeachingDay: boolean;
    sesiStatus: SesiKelasStatus;
    activeSessionTitle: string;
    upcomingSlot: TeachingSlot | null;
    mentorBidang: string;
    daysUntilUpcoming: number | null;
    todayIso: string;
    hasMaterials: boolean;
    attentionCount: number;
    partnerContextText?: string;
    statusHighlightText?: string;
    onOpenCheckIn: () => void;
}

/**
 * Panel utama paling atas bagi pengajar pada tampilan desktop (di mobile digantikan oleh Floating Command Card agar tidak ganda).
 */
export function MentorHeroBanner({
    dayUpperLabel,
    dayNameLabel,
    isTeachingDay,
    sesiStatus,
    activeSessionTitle,
    upcomingSlot,
    mentorBidang,
    daysUntilUpcoming,
    todayIso,
    attentionCount,
    partnerContextText,
    statusHighlightText,
    onOpenCheckIn,
}: MentorHeroBannerProps) {
    if (sesiStatus.is_active || sesiStatus.sudah_check_in) {
        return (
            <div className="bg-white rounded-2xl border border-neutral-200 border-l-4 border-l-emerald-600 p-4 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5 min-w-0">
                    <span className="w-3 h-3 rounded-full bg-emerald-500 animate-pulse shrink-0 mt-1.5" />
                    <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-bold bg-neutral-900 text-white">
                                Kelas Berlangsung
                            </span>
                            <span className="text-xs text-neutral-600 font-medium">
                                Mulai {formatSessionTime(sesiStatus.waktu_mulai || sesiStatus.data?.waktu_mulai)}
                            </span>
                        </div>
                        <h2 className="text-base sm:text-lg font-bold text-neutral-900 leading-snug">
                            {activeSessionTitle}
                        </h2>
                    </div>
                </div>

                <div className="shrink-0">
                    <Link
                        href="/jurnal"
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#D6001C] hover:bg-[#B50018] active:scale-[0.99] text-white text-sm font-bold shadow-xs transition-all cursor-pointer"
                    >
                        <ClipboardCheck className="w-4 h-4" />
                        <span>Presensi &amp; Jurnal</span>
                    </Link>
                </div>
            </div>
        );
    }

    if (sesiStatus.is_completed_today) {
        return (
            <div className="bg-white rounded-2xl border border-neutral-200 border-l-4 border-l-emerald-600 p-4 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5 min-w-0">
                    <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
                    <div className="space-y-1 min-w-0">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-bold bg-neutral-100 text-neutral-800">
                            Sesi Selesai
                        </span>
                        <h2 className="text-base sm:text-lg font-bold text-neutral-900">
                            Presensi &amp; Jurnal Tersimpan
                        </h2>
                        <p className="text-xs sm:text-sm text-neutral-600">
                            Sesi {dayNameLabel} • {mentorBidang} sudah tercatat.
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <Link
                        href="/jurnal"
                        className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#D6001C] hover:bg-[#B50018] text-white text-xs sm:text-sm font-semibold transition-all cursor-pointer"
                    >
                        <ClipboardCheck className="w-4 h-4" />
                        <span>Buka Jurnal &amp; Penilaian</span>
                    </Link>
                    <Link
                        href="/jurnal/history"
                        className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-white border border-neutral-300 hover:bg-neutral-50 text-neutral-800 text-xs sm:text-sm font-semibold transition-all cursor-pointer"
                    >
                        <FileText className="w-4 h-4" />
                        <span>Riwayat Jurnal</span>
                    </Link>
                </div>
            </div>
        );
    }

    if (isTeachingDay) {
        return (
            <div className="bg-white rounded-2xl border border-neutral-200 border-l-4 border-l-[#D6001C] p-4 sm:p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5 min-w-0">
                    <div className="w-13 h-14 rounded-xl border border-neutral-200 bg-white shadow-2xs flex flex-col overflow-hidden shrink-0 text-center">
                        <div className="bg-[#D6001C] text-white text-[11px] font-bold uppercase tracking-wider py-0.5 font-mono">
                            {dayUpperLabel}
                        </div>
                        <div className="flex-1 flex items-center justify-center bg-neutral-50 font-mono font-bold text-lg text-neutral-900 leading-none">
                            {upcomingSlot ? upcomingSlot.dayNum : new Date().getDate()}
                        </div>
                    </div>

                    <div className="space-y-1 min-w-0">
                        <div className="flex items-center flex-wrap gap-2">
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-bold bg-[#D6001C] text-white">
                                Mengajar Hari Ini
                            </span>
                            <span className="text-xs font-medium text-neutral-600">
                                13:00 - 15:30 WIB • {mentorBidang}
                            </span>
                        </div>
                        <h2 className="text-base sm:text-lg font-bold text-neutral-900 leading-snug">
                            {upcomingSlot?.material?.title || `Pertemuan ${dayNameLabel} • ${mentorBidang}`}
                        </h2>
                        <p className="text-xs sm:text-sm text-neutral-600">
                            {upcomingSlot?.material
                                ? 'Materi siap.'
                                : 'Materi sesi ini belum diunggah.'}
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-2 lg:pt-0 border-t border-neutral-100 lg:border-0 shrink-0">
                    <button
                        type="button"
                        onClick={onOpenCheckIn}
                        className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#D6001C] hover:bg-[#B50018] active:scale-[0.99] text-white text-xs sm:text-sm font-bold shadow-xs transition-all cursor-pointer"
                    >
                        <Play className="w-4 h-4 fill-current" />
                        <span>Mulai Kelas</span>
                    </button>

                    {upcomingSlot?.material ? (
                        <Link
                            href={`/materials/${upcomingSlot.material.id}`}
                            className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl border border-neutral-300 bg-white hover:bg-neutral-50 text-neutral-800 text-xs sm:text-sm font-semibold transition-all cursor-pointer"
                        >
                            <FileText className="w-4 h-4 text-neutral-600" />
                            <span>Buka Materi</span>
                        </Link>
                    ) : (
                        <Link
                            href={`/materials?date=${upcomingSlot?.dateIso || todayIso}`}
                            className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl border border-neutral-300 bg-white hover:bg-neutral-50 text-neutral-800 text-xs sm:text-sm font-semibold transition-all cursor-pointer"
                        >
                            <Plus className="w-4 h-4 text-[#D6001C]" />
                            <span>Unggah Materi</span>
                        </Link>
                    )}
                </div>
            </div>
        );
    }

    // Bukan hari mengajar (Senin/Selasa/dll.): fokus pada kesiapan materi pertemuan berikutnya & pantauan siswa
    const hasUpcomingMaterial = Boolean(upcomingSlot?.material);
    const materialTargetHref = upcomingSlot?.material
        ? `/materials/${upcomingSlot.material.id}`
        : `/materials?date=${upcomingSlot?.dateIso || todayIso}`;
    const sessionWhenLabel =
        daysUntilUpcoming === 1
            ? 'besok'
            : upcomingSlot
            ? upcomingSlot.formattedDate
            : dayNameLabel;

    return (
        <div className="bg-white rounded-2xl border border-neutral-200 p-4 sm:p-6 shadow-xs space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5 min-w-0">
                    <div className="w-13 h-14 rounded-xl border border-neutral-200 bg-white flex flex-col overflow-hidden shrink-0 text-center">
                        <div className="bg-neutral-900 text-white text-[11px] font-bold uppercase tracking-wider py-0.5 font-mono">
                            {dayUpperLabel}
                        </div>
                        <div className="flex-1 flex items-center justify-center bg-neutral-50 font-mono font-bold text-lg text-neutral-900 leading-none">
                            {upcomingSlot ? upcomingSlot.dayNum : '—'}
                        </div>
                    </div>

                    <div className="space-y-1 min-w-0">
                        <div className="flex items-center flex-wrap gap-2">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold bg-neutral-100 text-neutral-800 whitespace-nowrap">
                                Pertemuan Berikutnya
                            </span>
                            {daysUntilUpcoming !== null && (
                                <span className="text-xs font-bold text-[#D6001C] whitespace-nowrap">
                                    {daysUntilUpcoming === 1 ? 'Besok' : `${daysUntilUpcoming} hari lagi`}
                                </span>
                            )}
                            {statusHighlightText && (
                                <span className="text-xs font-semibold text-neutral-700">
                                    • {statusHighlightText}
                                </span>
                            )}
                        </div>
                        <h2 className="text-base sm:text-lg font-bold text-neutral-900 leading-snug">
                            {upcomingSlot
                                ? hasUpcomingMaterial
                                    ? `${dayNameLabel}, ${upcomingSlot.formattedDate} • ${upcomingSlot.material!.title}`
                                    : `${dayNameLabel}, ${upcomingSlot.formattedDate}`
                                : `Jadwal Rutin ${dayNameLabel} • 13:00 - 15:30 WIB`}
                        </h2>
                        {partnerContextText && (
                            <p className="text-xs sm:text-sm text-neutral-600">{partnerContextText}</p>
                        )}
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {!hasUpcomingMaterial ? (
                        <Link
                            href={materialTargetHref}
                            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#D6001C] hover:bg-[#B50018] active:scale-[0.99] text-white text-xs sm:text-sm font-semibold shadow-2xs transition-all cursor-pointer whitespace-nowrap"
                        >
                            <Plus className="w-4 h-4 text-white" />
                            <span>{daysUntilUpcoming === 1 ? 'Unggah Materi Besok' : 'Unggah Materi Sesi'}</span>
                        </Link>
                    ) : (
                        <Link
                            href={materialTargetHref}
                            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#D6001C] hover:bg-[#B50018] active:scale-[0.99] text-white text-xs sm:text-sm font-semibold shadow-2xs transition-all cursor-pointer whitespace-nowrap"
                        >
                            <FileText className="w-4 h-4 text-white" />
                            <span>Lihat Materi Sesi</span>
                        </Link>
                    )}

                    <Link
                        href="/jurnal"
                        className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-white border border-neutral-300 hover:bg-neutral-50 text-neutral-800 text-xs sm:text-sm font-semibold transition-all cursor-pointer whitespace-nowrap"
                    >
                        <ClipboardCheck className="w-4 h-4 text-neutral-600" />
                        <span>Buka Jurnal</span>
                    </Link>
                </div>
            </div>

            {/* 3 Ringkasan Kesiapan Pertemuan Berikutnya (Flat Divider Strip) */}
            <div className="pt-3 border-t border-neutral-100">
                <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-neutral-100">
                    <Link
                        href={materialTargetHref}
                        className="py-2.5 first:pt-0 sm:py-1 sm:first:pt-1 sm:pr-4 flex items-center justify-between gap-2 group hover:bg-neutral-50/70 sm:hover:bg-transparent rounded-lg sm:rounded-none transition-colors"
                    >
                        <div className="flex items-center gap-2.5 min-w-0">
                            <BookOpen
                                className={
                                    !hasUpcomingMaterial
                                        ? 'w-4 h-4 text-[#D6001C] shrink-0'
                                        : 'w-4 h-4 text-neutral-500 group-hover:text-neutral-900 shrink-0 transition-colors'
                                }
                            />
                            <div className="min-w-0">
                                <div className="flex items-center gap-1.5 min-w-0">
                                    {!hasUpcomingMaterial && (
                                        <span className="w-1.5 h-1.5 rounded-full bg-[#D6001C] shrink-0" />
                                    )}
                                    <p className="text-xs font-bold text-neutral-900 truncate">Materi Sesi</p>
                                </div>
                                <p
                                    className={
                                        !hasUpcomingMaterial
                                            ? 'text-xs font-semibold text-[#D6001C] truncate'
                                            : 'text-xs text-neutral-600 truncate'
                                    }
                                >
                                    {hasUpcomingMaterial
                                        ? `Siap • ${upcomingSlot!.material!.title}`
                                        : `Belum ada untuk ${sessionWhenLabel}`}
                                </p>
                            </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-neutral-300 group-hover:text-neutral-900 shrink-0 transition-colors" />
                    </Link>

                    <Link
                        href="/students"
                        className="py-2.5 sm:py-1 sm:px-4 flex items-center justify-between gap-2 group hover:bg-neutral-50/70 sm:hover:bg-transparent rounded-lg sm:rounded-none transition-colors"
                    >
                        <div className="flex items-center gap-2.5 min-w-0">
                            <Users className="w-4 h-4 text-neutral-500 group-hover:text-neutral-900 shrink-0 transition-colors" />
                            <div className="min-w-0">
                                <p className="text-xs font-bold text-neutral-900 truncate">Siswa Binaan</p>
                                <p className="text-xs text-neutral-600 truncate">
                                    {attentionCount > 0 ? `${attentionCount} perlu pendampingan` : 'Semua sesuai target'}
                                </p>
                            </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-neutral-300 group-hover:text-neutral-900 shrink-0 transition-colors" />
                    </Link>

                    <Link
                        href="/schedule"
                        className="py-2.5 last:pb-0 sm:py-1 sm:last:pb-1 sm:pl-4 flex items-center justify-between gap-2 group hover:bg-neutral-50/70 sm:hover:bg-transparent rounded-lg sm:rounded-none transition-colors"
                    >
                        <div className="flex items-center gap-2.5 min-w-0">
                            <Calendar className="w-4 h-4 text-neutral-500 group-hover:text-neutral-900 shrink-0 transition-colors" />
                            <div className="min-w-0">
                                <p className="text-xs font-bold text-neutral-900 truncate">Jadwal Mengajar</p>
                                <p className="text-xs text-neutral-600 truncate">13:00 - 15:30 WIB</p>
                            </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-neutral-300 group-hover:text-neutral-900 shrink-0 transition-colors" />
                    </Link>
                </div>
            </div>
        </div>
    );
}
