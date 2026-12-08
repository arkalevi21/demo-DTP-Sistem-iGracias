'use client';

import React, { useMemo } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import clsx from 'clsx';
import {
    ArrowRight,
    Award,
    Bell,
    BookOpen,
    Calendar,
    CheckSquare,
    DollarSign,
    FileEdit,
    History,
    Image as ImageIcon,
    LucideIcon,
    Play,
    Users,
} from 'lucide-react';
import { SesiKelasStatus } from '@/services/sesiBelajarService';
import { getSafeAvatarUrl } from '@/utils/imageHelper';

export interface MentorQuickMenuItem {
    href: string;
    label: string;
    icon: LucideIcon;
}

export interface MentorQuickStatItem {
    label: string;
    value: string | number;
}

// Prioritas Guru Internal (Rabu): Sesi & Jurnal -> Presensi -> Pantauan Siswa -> Materi -> Jadwal -> Riwayat -> Lomba -> Galeri
const INTERNAL_MOBILE_MENU: MentorQuickMenuItem[] = [
    { href: '/jurnal', label: 'Jurnal', icon: BookOpen },
    { href: '/attendance', label: 'Presensi', icon: CheckSquare },
    { href: '/students', label: 'Siswa', icon: Users },
    { href: '/materials', label: 'Materi', icon: FileEdit },
    { href: '/schedule', label: 'Jadwal', icon: Calendar },
    { href: '/jurnal/history', label: 'Riwayat', icon: History },
    { href: '/competition', label: 'Lomba', icon: Award },
    { href: '/gallery', label: 'Galeri', icon: ImageIcon },
];

// Prioritas Praktisi Industri (Kamis): Jurnal Praktik -> Siswa Binaan -> Honor Saya -> Review Galeri -> Presensi -> Materi -> Lomba -> Riwayat
const INDUSTRY_MOBILE_MENU: MentorQuickMenuItem[] = [
    { href: '/jurnal', label: 'Jurnal', icon: BookOpen },
    { href: '/students', label: 'Siswa', icon: Users },
    { href: '/payroll', label: 'Honor', icon: DollarSign },
    { href: '/gallery', label: 'Galeri', icon: ImageIcon },
    { href: '/attendance', label: 'Presensi', icon: CheckSquare },
    { href: '/materials', label: 'Materi', icon: FileEdit },
    { href: '/competition', label: 'Lomba', icon: Award },
    { href: '/jurnal/history', label: 'Riwayat', icon: History },
];

interface MentorDashboardShellProps {
    variant: 'internal' | 'industry';
    mentorName: string;
    mentorAvatar?: string | null;
    mentorBidang: string;
    dayLabel: 'Rabu' | 'Kamis';
    isTeachingDay: boolean;
    sesiStatus: SesiKelasStatus;
    commandTitle: string;
    contextNote?: string;
    hasUpcomingMaterial?: boolean;
    hasAlertDot?: boolean;
    quickStats: [MentorQuickStatItem, MentorQuickStatItem, MentorQuickStatItem];
    onOpenCheckIn: () => void;
    periodFilter?: {
        selectedAcademicYear: string;
        onAcademicYearChange: (value: string) => void;
        academicYearOptions: string[];
        selectedSemester: 'all' | 'ganjil' | 'genap';
        onSemesterChange: (value: 'all' | 'ganjil' | 'genap') => void;
    };
    children: React.ReactNode;
}

/**
 * Shell layout terpadu untuk Dashboard Pengajar (Guru Internal & Praktisi Industri)
 * dengan palet merah Telkom seragam serta urutan aksi sesuai prioritas masing-masing peran.
 */
export function MentorDashboardShell({
    variant,
    mentorName,
    mentorAvatar,
    mentorBidang,
    dayLabel,
    isTeachingDay,
    sesiStatus,
    commandTitle,
    contextNote,
    hasUpcomingMaterial = true,
    hasAlertDot = false,
    quickStats,
    onOpenCheckIn,
    periodFilter,
    children,
}: MentorDashboardShellProps) {
    const now = useMemo(() => new Date(), []);
    const compactDate = useMemo(
        () =>
            now.toLocaleDateString('id-ID', {
                weekday: 'short',
                day: 'numeric',
                month: 'short',
            }),
        [now]
    );

    const roleLabel = variant === 'industry' ? 'Praktisi Industri' : 'Guru Internal';
    const mobileMenu = variant === 'industry' ? INDUSTRY_MOBILE_MENU : INTERNAL_MOBILE_MENU;

    const isLive = Boolean(sesiStatus.is_active || sesiStatus.sudah_check_in);
    const isCompleted = Boolean(sesiStatus.is_completed_today);
    const canStartClassNow = isTeachingDay && !isLive && !isCompleted;

    const statusBadge = isLive
        ? { label: 'Berlangsung', dot: 'bg-emerald-500', text: 'text-neutral-900 bg-neutral-100' }
        : isCompleted
        ? { label: 'Sesi Selesai', dot: 'bg-emerald-500', text: 'text-neutral-900 bg-neutral-100' }
        : isTeachingDay
        ? { label: 'Jadwal Hari Ini', dot: 'bg-[#D6001C]', text: 'text-white bg-[#D6001C]' }
        : { label: `Rutin ${dayLabel}`, dot: 'bg-neutral-400', text: 'text-neutral-700 bg-neutral-100' };

    const secondaryAction =
        variant === 'industry' && !isTeachingDay
            ? { href: '/payroll', mobileLabel: 'Honor', icon: DollarSign }
            : { href: '/materials', mobileLabel: 'Materi', icon: FileEdit };
    const SecondaryIcon = secondaryAction.icon;

    return (
        <div className="w-full text-neutral-900">
            {/* ── MOBILE HERO BANNER (Telkom Red seragam dengan Dashboard Siswa & Admin) ── */}
            <div className="md:hidden relative w-full bg-gradient-to-r from-[#D6001C] via-[#ED1C24] to-[#C00018] text-white rounded-b-[28px] pt-5 pb-16 px-4 shadow-sm overflow-hidden">
                <div className="absolute -bottom-10 -right-10 w-44 h-44 rounded-full bg-white/10 blur-xl pointer-events-none" />
                <div className="absolute top-0 right-1/4 w-32 h-32 rounded-full bg-black/5 blur-lg pointer-events-none" />

                <div className="relative z-10 flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                        <Link
                            href="/settings"
                            className="w-11 h-11 rounded-full overflow-hidden relative shrink-0 border-2 border-white/30 bg-white active:scale-95 transition-transform"
                            aria-label="Profil & Pengaturan Akun"
                        >
                            <Image
                                src={getSafeAvatarUrl(mentorAvatar, mentorName)}
                                alt={mentorName}
                                fill
                                unoptimized
                                className="object-cover"
                            />
                        </Link>
                        <div className="min-w-0 flex-1">
                            <h1 className="text-[15px] font-extrabold text-white tracking-tight truncate leading-snug">
                                {mentorName}
                            </h1>
                            <p className="text-xs text-white/90 font-medium truncate mt-0.5">
                                {roleLabel} • {mentorBidang} • {compactDate}
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                        <Link
                            href="/notifications"
                            className="relative w-9.5 h-9.5 rounded-full bg-white hover:bg-neutral-100 active:scale-95 text-neutral-900 flex items-center justify-center shadow-xs transition-all"
                            aria-label="Lihat notifikasi"
                        >
                            <Bell className="w-4.5 h-4.5" />
                            {hasAlertDot && (
                                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#D6001C] ring-2 ring-white" />
                            )}
                        </Link>
                    </div>
                </div>
            </div>

            {/* ── MOBILE FLOATING COMMAND CARD (-mt-10) ── */}
            <div className="md:hidden relative z-10 -mt-10 px-3.5">
                <div className="bg-white rounded-2xl border border-neutral-200/80 p-4 shadow-md space-y-3.5">
                    <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 block">
                                Sesi {dayLabel}
                            </span>
                            <h2 className="text-sm sm:text-base font-extrabold text-neutral-900 mt-0.5 leading-snug line-clamp-1">
                                {commandTitle}
                            </h2>
                            {contextNote && (
                                <p className="text-xs text-neutral-600 mt-0.5 line-clamp-1">
                                    {contextNote}
                                </p>
                            )}
                        </div>
                        <span
                            className={clsx(
                                'shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold whitespace-nowrap',
                                statusBadge.text
                            )}
                        >
                            {!(isTeachingDay && !isLive && !isCompleted) && (
                                <span className={clsx('w-1.5 h-1.5 rounded-full shrink-0', statusBadge.dot)} />
                            )}
                            <span>{statusBadge.label}</span>
                        </span>
                    </div>

                    {/* 3 Angka Cepat */}
                    <div className="grid grid-cols-3 divide-x divide-neutral-100 py-2.5 bg-neutral-50/80 rounded-xl border border-neutral-200/60 text-center">
                        {quickStats.map((stat) => (
                            <div key={stat.label} className="px-1.5 min-w-0">
                                <span className="text-xs text-neutral-500 font-medium block truncate">
                                    {stat.label}
                                </span>
                                <span className="text-base font-extrabold font-mono text-neutral-900 block truncate mt-0.5">
                                    {stat.value}
                                </span>
                            </div>
                        ))}
                    </div>

                    <div className="flex items-center gap-2">
                        {canStartClassNow ? (
                            <button
                                type="button"
                                onClick={onOpenCheckIn}
                                className="flex-1 h-10 px-3 rounded-xl bg-[#D6001C] hover:bg-[#B50018] active:scale-[0.98] text-white text-[13px] font-bold inline-flex items-center justify-center gap-1.5 shadow-xs transition-all cursor-pointer"
                            >
                                <Play className="w-3.5 h-3.5 fill-current" />
                                <span>Mulai Kelas</span>
                            </button>
                        ) : !isTeachingDay && !hasUpcomingMaterial ? (
                            <Link
                                href="/materials"
                                className="flex-1 h-10 px-3 rounded-xl bg-[#D6001C] hover:bg-[#B50018] active:scale-[0.98] text-white text-[13px] font-bold inline-flex items-center justify-center gap-1.5 shadow-xs transition-all"
                            >
                                <span>Unggah Materi</span>
                                <ArrowRight className="w-3.5 h-3.5" />
                            </Link>
                        ) : (
                            <Link
                                href="/jurnal"
                                className="flex-1 h-10 px-3 rounded-xl bg-[#D6001C] hover:bg-[#B50018] active:scale-[0.98] text-white text-[13px] font-bold inline-flex items-center justify-center gap-1.5 shadow-xs transition-all"
                            >
                                <span>{isLive ? 'Presensi & Jurnal' : 'Buka Jurnal'}</span>
                                <ArrowRight className="w-3.5 h-3.5" />
                            </Link>
                        )}
                        <Link
                            href={!isTeachingDay && !hasUpcomingMaterial && variant === 'internal' ? '/jurnal' : secondaryAction.href}
                            className="h-10 px-3.5 rounded-xl border border-neutral-300 bg-white hover:bg-neutral-50 text-neutral-800 text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors shrink-0"
                        >
                            <SecondaryIcon className="w-3.5 h-3.5" />
                            <span>{!isTeachingDay && !hasUpcomingMaterial && variant === 'internal' ? 'Jurnal' : secondaryAction.mobileLabel}</span>
                        </Link>
                    </div>
                </div>
            </div>

            {/* ── KONTEN UTAMA CONTAINER (Simetris dengan AdminDashboard) ── */}
            <div className="w-full max-w-[1680px] mx-auto px-3.5 sm:px-6 lg:px-7 2xl:px-8 pt-4 md:pt-5 space-y-4 sm:space-y-5 pb-24 md:pb-12">
                {/* ── MYTELU-STYLE 4x2 APP GRID KHUSUS MOBILE ── */}
                <section aria-label={`Menu Utama ${roleLabel}`} className="md:hidden space-y-3 pt-1">
                    <h3 className="text-sm font-extrabold text-neutral-900 tracking-tight">
                        Menu Utama
                    </h3>
                    <div className="grid grid-cols-4 gap-x-2 gap-y-3.5">
                        {mobileMenu.map(({ href, label, icon: Icon }) => (
                            <Link
                                key={href}
                                href={href}
                                className="flex flex-col items-center gap-1.5 group active:scale-95 transition-transform"
                            >
                                <div className="w-13 h-13 rounded-2xl bg-white border border-neutral-200/80 shadow-xs flex items-center justify-center text-[#D6001C] group-hover:border-[#D6001C]/40 transition-colors">
                                    <Icon className="w-5 h-5 stroke-[1.9]" />
                                </div>
                                <span className="text-xs font-semibold text-neutral-800 text-center leading-tight">
                                    {label}
                                </span>
                            </Link>
                        ))}
                    </div>
                </section>

                {/* ── FILTER TAHUN AJARAN & SEMESTER (MOBILE) ── */}
                {periodFilter && (
                    <div className="md:hidden grid grid-cols-2 gap-2">
                        <select
                            value={periodFilter.selectedAcademicYear}
                            onChange={(e) => periodFilter.onAcademicYearChange(e.target.value)}
                            aria-label="Filter tahun ajaran mobile"
                            className="h-10 px-3 rounded-xl border border-neutral-200 bg-white text-base font-semibold text-neutral-800 outline-none focus:border-[#D6001C]"
                        >
                            <option value="all">Semua Th. Ajaran</option>
                            {periodFilter.academicYearOptions.map((ay) => (
                                <option key={ay} value={ay}>
                                    TA {ay}
                                </option>
                            ))}
                        </select>
                        <select
                            value={periodFilter.selectedSemester}
                            onChange={(e) =>
                                periodFilter.onSemesterChange(e.target.value as 'all' | 'ganjil' | 'genap')
                            }
                            aria-label="Filter semester mobile"
                            className="h-10 px-3 rounded-xl border border-neutral-200 bg-white text-base font-semibold text-neutral-800 outline-none focus:border-[#D6001C]"
                        >
                            <option value="all">Semua Semester</option>
                            <option value="ganjil">Sem. Ganjil</option>
                            <option value="genap">Sem. Genap</option>
                        </select>
                    </div>
                )}

                {/* ── DESKTOP EXECUTIVE HEADER (Seragam dengan AdminDashboard) ── */}
                <div className="hidden md:flex items-center justify-between gap-4 pb-3.5 border-b border-neutral-200/80">
                    <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-11 h-11 rounded-full bg-neutral-100 overflow-hidden relative shrink-0 border border-neutral-200 shadow-2xs">
                            <Image
                                src={getSafeAvatarUrl(mentorAvatar, mentorName)}
                                alt={mentorName}
                                fill
                                unoptimized
                                className="object-cover"
                            />
                        </div>
                        <div className="min-w-0">
                            <h1 className="text-xl lg:text-2xl font-extrabold text-neutral-900 tracking-tight truncate">
                                {mentorName}
                            </h1>
                            <p className="text-xs sm:text-sm text-neutral-600 font-medium mt-0.5 truncate">
                                {roleLabel} • {mentorBidang}
                            </p>
                        </div>
                    </div>

                    {periodFilter && (
                        <div className="flex items-center gap-2 shrink-0">
                            <select
                                value={periodFilter.selectedAcademicYear}
                                onChange={(e) => periodFilter.onAcademicYearChange(e.target.value)}
                                aria-label="Filter tahun ajaran dashboard pengajar"
                                className="h-9.5 px-3 rounded-xl border border-neutral-300 bg-white text-xs font-semibold text-neutral-800 outline-none focus:border-[#D6001C] cursor-pointer"
                            >
                                <option value="all">Semua Th. Ajaran</option>
                                {periodFilter.academicYearOptions.map((ay) => (
                                    <option key={ay} value={ay}>
                                        TA {ay}
                                    </option>
                                ))}
                            </select>
                            <select
                                value={periodFilter.selectedSemester}
                                onChange={(e) =>
                                    periodFilter.onSemesterChange(e.target.value as 'all' | 'ganjil' | 'genap')
                                }
                                aria-label="Filter semester dashboard pengajar"
                                className="h-9.5 px-3 rounded-xl border border-neutral-300 bg-white text-xs font-semibold text-neutral-800 outline-none focus:border-[#D6001C] cursor-pointer"
                            >
                                <option value="all">Semua Semester</option>
                                <option value="ganjil">Sem. Ganjil</option>
                                <option value="genap">Sem. Genap</option>
                            </select>
                        </div>
                    )}
                </div>

                {children}
            </div>
        </div>
    );
}
