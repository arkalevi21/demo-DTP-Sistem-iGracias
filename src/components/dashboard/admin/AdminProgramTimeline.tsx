'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import {
    Award,
    Banknote,
    BookOpen,
    Calendar,
    ChevronRight,
    Clock,
    Layers,
    Megaphone,
    Trophy,
} from 'lucide-react';
import type { Competition, JournalEntry, Material, PayrollItem, Project } from '@/types';
import type { KlaimPrestasiDTO } from '@/services/competitionService';
import type { AnnouncementDTO } from '@/services/announcementService';
import { formatIndoNotificationDate } from '@/services/notificationService';

export interface TimelineEntryItem {
    id: string;
    kind: 'agenda' | 'activity';
    badge: string;
    title: string;
    subtitle: string;
    dateLabel: string;
    timestampMs: number;
    tone: 'red' | 'amber' | 'emerald' | 'neutral';
    href: string;
}

interface AdminProgramTimelineProps {
    materials: Material[];
    journals: JournalEntry[];
    competitions: Competition[];
    payrolls: PayrollItem[];
    prestasiList: KlaimPrestasiDTO[];
    projects: Project[];
    announcements: AnnouncementDTO[];
    todayIso: string;
}

const DEFAULT_VISIBLE = 6;

export function AdminProgramTimeline({
    materials,
    journals,
    competitions,
    payrolls,
    prestasiList,
    projects,
    announcements,
    todayIso,
}: AdminProgramTimelineProps) {
    const [tab, setTab] = useState<'all' | 'agenda' | 'activity'>('all');
    const [showAll, setShowAll] = useState(false);

    const timelineItems = useMemo<TimelineEntryItem[]>(() => {
        const list: TimelineEntryItem[] = [];

        materials.forEach((m) => {
            const matDate = String(m.date || m.tanggal_sesi || '').split('T')[0];
            if (!matDate || matDate < todayIso) return;
            const isKamis = m.type === 'Industrial' || m.dayOfWeek === 'Kamis';
            const { timeLabel, timestampMs } = formatIndoNotificationDate(matDate);
            list.push({
                id: `agenda-mat-${m.id}`,
                kind: 'agenda',
                badge: isKamis ? 'KBM Kamis' : 'KBM Rabu',
                title: m.title || m.judul_materi || 'Sesi Pembelajaran DTP',
                subtitle: `${m.subject || 'Bidang DTP'} • ${m.teacherName || 'Pengajar'}`,
                dateLabel: matDate === todayIso ? `Hari Ini (${timeLabel})` : timeLabel,
                timestampMs,
                tone: matDate === todayIso ? 'red' : 'neutral',
                href: `/materials/${m.id}`,
            });
        });

        competitions.forEach((c) => {
            const rawDeadline = c.deadline || c.tanggal_deadline;
            const deadlineIso = rawDeadline ? String(rawDeadline).split('T')[0] : '';
            if (!deadlineIso || deadlineIso < todayIso) return;
            const { timeLabel, timestampMs } = formatIndoNotificationDate(deadlineIso);
            list.push({
                id: `agenda-comp-${c.id}`,
                kind: 'agenda',
                badge: 'Deadline Lomba',
                title: c.title || c.judul_lomba || 'Info Lomba DTP',
                subtitle: c.tingkat_lomba ? `Tingkat ${c.tingkat_lomba}` : 'Kompetisi siswa DTP',
                dateLabel: timeLabel,
                timestampMs,
                tone: 'amber',
                href: `/competition/${c.id}`,
            });
        });

        const pendingWorks = projects.filter((p) => p.status === 'pending');
        if (pendingWorks.length > 0) {
            const latestPending = pendingWorks[0];
            const { timeLabel, timestampMs } = formatIndoNotificationDate(latestPending.createdAt || todayIso);
            list.push({
                id: 'agenda-mod-karya',
                kind: 'agenda',
                badge: 'Moderasi Karya',
                title: `${pendingWorks.length} Karya Menunggu Persetujuan`,
                subtitle: `Terbaru: "${latestPending.title}" oleh ${latestPending.student}`,
                dateLabel: timeLabel,
                timestampMs: timestampMs + 1000,
                tone: 'red',
                href: '/gallery',
            });
        }

        const disputedPayrolls = payrolls.filter((p) => p.status_sanggahan === 'diajukan');
        const pendingPayrolls = payrolls.filter((p) => (p.status || '').toLowerCase() === 'pending' && p.sessions > 0);
        if (disputedPayrolls.length > 0 || pendingPayrolls.length > 0) {
            const firstDispute = disputedPayrolls[0];
            const { timeLabel, timestampMs } = formatIndoNotificationDate(
                firstDispute?.tanggal_sanggahan || todayIso
            );
            list.push({
                id: 'agenda-payroll',
                kind: 'agenda',
                badge: disputedPayrolls.length > 0 ? 'Sanggahan Honor' : 'Validasi Honor',
                title:
                    disputedPayrolls.length > 0
                        ? `${disputedPayrolls.length} Sanggahan Honor Perlu Ditanggapi`
                        : `${pendingPayrolls.length} Slip Honor Siap Divalidasi`,
                subtitle: firstDispute
                    ? `Mentor: ${firstDispute.mentor}`
                    : 'Periode honorarium aktif',
                dateLabel: timeLabel,
                timestampMs,
                tone: disputedPayrolls.length > 0 ? 'red' : 'amber',
                href: '/payroll',
            });
        }

        journals.slice(0, 6).forEach((j) => {
            const { timeLabel, timestampMs } = formatIndoNotificationDate(j.created_at || j.date);
            list.push({
                id: `act-jurnal-${j.id}`,
                kind: 'activity',
                badge: 'Jurnal KBM',
                title: j.topic || 'Jurnal Pembelajaran Disimpan',
                subtitle: `${j.mentorName || 'Pengajar'} • ${j.subject || 'Bidang DTP'}`,
                dateLabel: timeLabel,
                timestampMs,
                tone: 'emerald',
                href: `/jurnal/history/${j.id}`,
            });
        });

        projects.slice(0, 5).forEach((p) => {
            const { timeLabel, timestampMs } = formatIndoNotificationDate(p.createdAt || todayIso);
            list.push({
                id: `act-port-${p.id}`,
                kind: 'activity',
                badge: 'Karya Siswa',
                title: p.title,
                subtitle: `${p.student} • ${
                    p.status === 'pending' ? 'Menunggu persetujuan' : p.status === 'rejected' ? 'Ditolak' : 'Terbit di Galeri'
                }`,
                dateLabel: timeLabel,
                timestampMs,
                tone: p.status === 'pending' ? 'amber' : 'neutral',
                href: `/gallery?project=${p.id}`,
            });
        });

        prestasiList.slice(0, 4).forEach((pr) => {
            const { timeLabel, timestampMs } = formatIndoNotificationDate(pr.created_at || todayIso);
            list.push({
                id: `act-prestasi-${pr.id}`,
                kind: 'activity',
                badge: 'Prestasi',
                title: pr.nama_lomba || pr.nama_lomba_kustom || 'Klaim Prestasi Baru',
                subtitle: `${pr.siswa_name || pr.siswa?.nama_lengkap || 'Siswa'} • ${pr.capaian_prestasi || pr.tingkat || 'DTP'}`,
                dateLabel: timeLabel,
                timestampMs,
                tone: 'emerald',
                href: '/prestasi',
            });
        });

        announcements.slice(0, 4).forEach((ann) => {
            const { timeLabel, timestampMs } = formatIndoNotificationDate(ann.createdAt);
            list.push({
                id: `act-ann-${ann.id}`,
                kind: 'activity',
                badge: 'Pengumuman',
                title: ann.title,
                subtitle: `Diterbitkan oleh ${ann.adminName}`,
                dateLabel: timeLabel,
                timestampMs,
                tone: 'red',
                href: '/notifications',
            });
        });

        return list.sort((a, b) => {
            if (tab === 'agenda') return a.timestampMs - b.timestampMs;
            if (tab === 'activity') return b.timestampMs - a.timestampMs;
            if (a.kind !== b.kind) return a.kind === 'agenda' ? -1 : 1;
            return a.kind === 'agenda' ? a.timestampMs - b.timestampMs : b.timestampMs - a.timestampMs;
        });
    }, [materials, journals, competitions, payrolls, prestasiList, projects, announcements, todayIso, tab]);

    const filtered = useMemo(() => {
        if (tab === 'agenda') return timelineItems.filter((i) => i.kind === 'agenda');
        if (tab === 'activity') return timelineItems.filter((i) => i.kind === 'activity');
        return timelineItems;
    }, [timelineItems, tab]);

    const visible = showAll ? filtered : filtered.slice(0, DEFAULT_VISIBLE);

    const getToneDot = (tone: TimelineEntryItem['tone']) => {
        if (tone === 'red') return 'bg-[#D6001C] ring-red-100';
        if (tone === 'amber') return 'bg-amber-500 ring-amber-100';
        if (tone === 'emerald') return 'bg-emerald-600 ring-emerald-100';
        return 'bg-neutral-400 ring-neutral-100';
    };

    const getIcon = (badge: string) => {
        if (badge.includes('KBM')) return Calendar;
        if (badge.includes('Lomba')) return Award;
        if (badge.includes('Moderasi') || badge.includes('Karya')) return Layers;
        if (badge.includes('Honor')) return Banknote;
        if (badge.includes('Prestasi')) return Trophy;
        if (badge.includes('Pengumuman')) return Megaphone;
        return BookOpen;
    };

    return (
        <div className="lg:col-span-5 -mx-3.5 sm:-mx-6 md:mx-0 bg-white rounded-none md:rounded-2xl border-x-0 border-t-0 border-b md:border border-neutral-200 p-4 sm:p-5 shadow-none md:shadow-2xs flex flex-col justify-between gap-3.5">
            <div className="space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-neutral-100">
                    <div>
                        <h2 className="text-sm sm:text-base font-bold text-neutral-900">
                            Timeline Program DTP
                        </h2>
                        <p className="text-[11px] text-neutral-500 mt-0.5">
                            Agenda terdekat &amp; aktivitas lintas menu
                        </p>
                    </div>
                    <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-neutral-100 border border-neutral-200/70">
                        {(
                            [
                                { key: 'all' as const, label: 'Semua' },
                                { key: 'agenda' as const, label: 'Agenda' },
                                { key: 'activity' as const, label: 'Aktivitas' },
                            ] as const
                        ).map((opt) => (
                            <button
                                key={opt.key}
                                type="button"
                                onClick={() => setTab(opt.key)}
                                className={clsx(
                                    'px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer',
                                    tab === opt.key
                                        ? 'bg-white text-neutral-900 shadow-2xs'
                                        : 'text-neutral-500 hover:text-neutral-800'
                                )}
                            >
                                {opt.label}
                            </button>
                        ))}
                    </div>
                </div>

                {visible.length === 0 ? (
                    <div className="py-8 text-center space-y-1.5">
                        <Clock className="w-6 h-6 text-neutral-300 mx-auto" />
                        <p className="text-xs text-neutral-600">
                            Belum ada jadwal atau aktivitas tercatat.
                        </p>
                    </div>
                ) : (
                    <div className="relative ml-2 pl-4 border-l-2 border-neutral-200/80 space-y-3">
                        {visible.map((item) => {
                            const Icon = getIcon(item.badge);
                            return (
                                <Link
                                    key={item.id}
                                    href={item.href}
                                    className="relative block group rounded-xl p-2 -my-1 hover:bg-neutral-50 transition-colors"
                                >
                                    <span
                                        className={clsx(
                                            'absolute -left-[22px] top-3.5 w-2.5 h-2.5 rounded-full ring-4 transition-transform group-hover:scale-110',
                                            getToneDot(item.tone)
                                        )}
                                    />
                                    <div className="flex items-start justify-between gap-2.5">
                                        <div className="min-w-0 flex-1 space-y-0.5">
                                            <div className="flex items-center gap-1.5 flex-wrap">
                                                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-neutral-100 text-neutral-800">
                                                    <Icon className="w-2.5 h-2.5 text-neutral-500" />
                                                    <span>{item.badge}</span>
                                                </span>
                                                <span className="text-[11px] font-mono text-neutral-500 truncate">
                                                    {item.dateLabel}
                                                </span>
                                            </div>
                                            <p className="text-xs sm:text-[13px] font-bold text-neutral-900 group-hover:text-[#D6001C] truncate">
                                                {item.title}
                                            </p>
                                            <p className="text-[11px] text-neutral-600 truncate">
                                                {item.subtitle}
                                            </p>
                                        </div>
                                        <ChevronRight className="w-4 h-4 text-neutral-400 group-hover:text-neutral-900 shrink-0 mt-1" />
                                    </div>
                                </Link>
                            );
                        })}
                    </div>
                )}
            </div>

            <div className="pt-3 border-t border-neutral-100 flex items-center justify-between gap-2 flex-wrap text-xs">
                {filtered.length > DEFAULT_VISIBLE ? (
                    <button
                        type="button"
                        onClick={() => setShowAll((prev) => !prev)}
                        className="font-semibold text-neutral-700 hover:text-[#D6001C] transition-colors cursor-pointer"
                    >
                        {showAll ? 'Tampilkan Ringkas' : `Lihat Semua (${filtered.length})`}
                    </button>
                ) : (
                    <Link
                        href="/schedule"
                        className="font-semibold text-neutral-700 hover:text-[#D6001C] transition-colors"
                    >
                        Jadwal KBM
                    </Link>
                )}
                <div className="flex items-center gap-3">
                    <Link
                        href="/gallery"
                        className="font-semibold text-neutral-700 hover:text-[#D6001C] transition-colors"
                    >
                        Galeri Karya
                    </Link>
                    <Link
                        href="/prestasi"
                        className="font-semibold text-[#D6001C] hover:text-[#B50018] inline-flex items-center gap-0.5 transition-colors"
                    >
                        <span>Prestasi ({prestasiList.length})</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                    </Link>
                </div>
            </div>
        </div>
    );
}
