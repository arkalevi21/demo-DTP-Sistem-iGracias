'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
    BookOpen,
    Users,
    CheckCircle2,
    Loader2,
    ChevronRight,
} from 'lucide-react';
import clsx from 'clsx';
import { journalService } from '@/services/journalService';
import { subjectService } from '@/services/subjectService';
import { authService } from '@/services/authService';
import { authStorage } from '@/services/apiClient';
import { useSidebar } from '@/components/SidebarContext';
import { JournalEntry, AppUserDTO, SubjectDTO } from '@/types';
import { EmptyState } from '@/components/ui/EmptyState';
import { HistoryFilterBar, FilterOptionItem } from '@/components/features/jurnal/HistoryFilterBar';
import { downloadCsv } from '@/utils/csvExport';
import { downloadExcel } from '@/utils/excelExport';
import { groupBidangExportSections } from '@/utils/dtpDocxExports';
import { downloadJurnalDocx } from '@/utils/dtpWordExport';
import {
    getJournalWeekday,
    matchesMentorBidang,
    MONTH_NAMES_ID,
} from '@/components/dashboard/mentor/mentorDashboardHelpers';

interface HistoryUser extends AppUserDTO {
    bidang?: { nama_bidang?: string };
    bidang_kompetensi?: { nama_bidang?: string };
}

const HISTORY_PAGE_SIZE = 20;

export default function JurnalHistoryPage() {
    const { userRole } = useSidebar();
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedDayFilter, setSelectedDayFilter] = useState<'all' | 'rabu' | 'kamis'>('all');
    const [selectedBidang, setSelectedBidang] = useState<string>('all');
    const [selectedPeriod, setSelectedPeriod] = useState<string>('all');
    const [selectedMentor, setSelectedMentor] = useState<string>('all');
    const [pagination, setPagination] = useState<{ key: string; limit: number }>({
        key: '',
        limit: HISTORY_PAGE_SIZE,
    });
    const [entries, setEntries] = useState<JournalEntry[]>([]);
    const [subjects, setSubjects] = useState<SubjectDTO[]>([]);
    const [currentUser, setCurrentUser] = useState<HistoryUser | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    const effectiveRole = currentUser?.role || userRole;
    const isAdmin = effectiveRole === 'admin';
    const isIndustryMentor = effectiveRole === 'industry_mentor';
    const isInternalMentor = effectiveRole === 'internal_mentor';
    const isMentor = isInternalMentor || isIndustryMentor;

    useEffect(() => {
        let isMounted = true;
        const cachedUser = authStorage.getUser();
        if (cachedUser && isMounted) setCurrentUser(cachedUser as HistoryUser);

        async function loadHistory() {
            setIsLoading(true);
            try {
                const [journalList, subjectList, liveUser] = await Promise.all([
                    journalService.getAll().catch(() => []),
                    subjectService.getAll().catch(() => []),
                    authService.getCurrentUser().catch(() => null),
                ]);
                if (!isMounted) return;
                if (liveUser) setCurrentUser(liveUser as HistoryUser);
                setEntries(journalList || []);
                setSubjects(subjectList || []);
            } finally {
                if (isMounted) setIsLoading(false);
            }
        }
        loadHistory();
        return () => {
            isMounted = false;
        };
    }, [userRole]);

    const mentorBidangObj = useMemo(() => {
        const rawBidangName =
            currentUser?.bidang?.nama_bidang ||
            currentUser?.bidang_kompetensi?.nama_bidang ||
            currentUser?.subject ||
            '';
        return subjects.find(
            (s) =>
                (currentUser?.bidang_id && String(s.id) === String(currentUser.bidang_id)) ||
                (rawBidangName && s.name.toLowerCase() === rawBidangName.toLowerCase())
        );
    }, [subjects, currentUser]);

    const mentorBidangId = mentorBidangObj?.id || currentUser?.bidang_id;
    const mentorBidangName =
        mentorBidangObj?.name ||
        currentUser?.bidang?.nama_bidang ||
        currentUser?.bidang_kompetensi?.nama_bidang ||
        currentUser?.subject ||
        '';

    const roleFilteredEntries = useMemo(() => {
        if (isMentor) {
            const currentUserId = currentUser?.id_user || currentUser?.id;
            return entries.filter((e) => {
                const isOwn = currentUserId && e.mentorId && String(e.mentorId) === String(currentUserId);
                const sameTrack =
                    Boolean(mentorBidangId || mentorBidangName) &&
                    matchesMentorBidang(e.subjectId, e.subject, mentorBidangId, mentorBidangName);
                return Boolean(isOwn || sameTrack);
            });
        }
        return entries;
    }, [entries, isMentor, currentUser, mentorBidangId, mentorBidangName]);

    const bidangOptions = useMemo<FilterOptionItem[]>(() => {
        const counts = new Map<string, number>();
        roleFilteredEntries.forEach((e) => {
            if (e.subject) {
                counts.set(e.subject, (counts.get(e.subject) || 0) + 1);
            }
        });
        subjects.forEach((s) => {
            if (s.name && !counts.has(s.name)) {
                counts.set(s.name, 0);
            }
        });
        return Array.from(counts.entries())
            .sort((a, b) => a[0].localeCompare(b[0]))
            .map(([name, count]) => ({ key: name, label: name, count }));
    }, [subjects, roleFilteredEntries]);

    const periodOptions = useMemo<FilterOptionItem[]>(() => {
        const monthCounts = new Map<string, number>();

        roleFilteredEntries.forEach((e) => {
            const raw = e.waktu_mulai || e.date;
            if (!raw) return;
            const d = new Date(raw);
            if (isNaN(d.getTime())) return;
            const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
            monthCounts.set(key, (monthCounts.get(key) || 0) + 1);
        });

        return Array.from(monthCounts.entries())
            .sort((a, b) => b[0].localeCompare(a[0]))
            .map(([key, count]) => {
                const [yr, mo] = key.split('-');
                const monthLabel = MONTH_NAMES_ID[Number(mo) - 1] || mo;
                return { key: `month:${key}`, label: `${monthLabel} ${yr}`, count };
            });
    }, [roleFilteredEntries]);

    const mentorOptions = useMemo<FilterOptionItem[]>(() => {
        const counts = new Map<string, number>();
        roleFilteredEntries.forEach((e) => {
            if (isAdmin && selectedBidang !== 'all') {
                if ((e.subject || '').toLowerCase() !== selectedBidang.toLowerCase()) return;
            }
            const name = (e.mentorName || '').trim();
            if (!name) return;
            counts.set(name, (counts.get(name) || 0) + 1);
        });
        return Array.from(counts.entries())
            .sort((a, b) => a[0].localeCompare(b[0]))
            .map(([name, count]) => ({ key: name, label: name, count }));
    }, [roleFilteredEntries, isAdmin, selectedBidang]);

    const filteredEntries = roleFilteredEntries.filter((entry) => {
        const topic = entry.topic || '';
        const mentor = entry.mentorName || '';
        const subject = entry.subject || '';
        const notes = entry.notes || entry.ringkasan_jurnal || '';
        const q = searchQuery.toLowerCase();
        const matchesSearch =
            !q ||
            topic.toLowerCase().includes(q) ||
            mentor.toLowerCase().includes(q) ||
            subject.toLowerCase().includes(q) ||
            notes.toLowerCase().includes(q);
        if (!matchesSearch) return false;

        if (isAdmin && selectedBidang !== 'all') {
            if ((entry.subject || '').toLowerCase() !== selectedBidang.toLowerCase()) {
                return false;
            }
        }

        if (selectedMentor !== 'all') {
            if ((entry.mentorName || '').trim().toLowerCase() !== selectedMentor.toLowerCase()) {
                return false;
            }
        }

        if (selectedPeriod !== 'all') {
            const raw = entry.waktu_mulai || entry.date;
            if (!raw) return false;
            const d = new Date(raw);
            if (isNaN(d.getTime())) return false;
            if (selectedPeriod.startsWith('month:')) {
                const targetMonth = selectedPeriod.slice(6);
                const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
                if (monthKey !== targetMonth) return false;
            }
        }

        if (selectedDayFilter !== 'all') {
            const weekday = getJournalWeekday(entry);
            if (selectedDayFilter === 'rabu' && weekday !== 3) return false;
            if (selectedDayFilter === 'kamis' && weekday !== 4) return false;
        }

        return true;
    });

    const formatDate = (dateStr?: string, compact = false) => {
        if (!dateStr) return '-';
        try {
            const date = new Date(dateStr);
            if (isNaN(date.getTime())) return dateStr;
            return date.toLocaleDateString('id-ID', {
                weekday: compact ? 'short' : 'long',
                day: 'numeric',
                month: compact ? 'short' : 'long',
                year: 'numeric',
            });
        } catch {
            return dateStr;
        }
    };

    const totalSessions = roleFilteredEntries.length;
    const totalStudentsTrained = roleFilteredEntries.reduce((acc, curr) => acc + (curr.presensi?.length || curr.evaluations?.length || 0), 0);
    const { totalEvaluated, totalGreenEvaluated } = roleFilteredEntries.reduce(
        (acc, curr) => {
            const evals = curr.evaluations || [];
            acc.totalEvaluated += evals.length;
            acc.totalGreenEvaluated += evals.filter(
                (e) => e.capaian_kompetensi === 'tercapai' || e.flag === 'green'
            ).length;
            return acc;
        },
        { totalEvaluated: 0, totalGreenEvaluated: 0 }
    );
    const tuntasRate = totalEvaluated > 0 ? Math.round((totalGreenEvaluated / totalEvaluated) * 100) : null;

    const historyFilterKey = `${searchQuery}:${selectedDayFilter}:${selectedBidang}:${selectedMentor}:${selectedPeriod}:${filteredEntries.length}`;
    const visibleLimit = pagination.key === historyFilterKey ? pagination.limit : HISTORY_PAGE_SIZE;
    const visibleEntries = filteredEntries.slice(0, visibleLimit);
    const remainingEntries = Math.max(0, filteredEntries.length - visibleEntries.length);

    const buildJurnalExportPayload = () => {
        const headers = [
            'Tanggal Sesi',
            'Jadwal Hari',
            'Bidang',
            'Pengajar',
            'Topik / Materi',
            'Ringkasan Jurnal',
            'Status Sesi',
            'Jumlah Siswa Tercatat',
            'Capaian Tercapai (Hijau)',
        ];
        const rows = filteredEntries.map((entry) => {
            const weekday = getJournalWeekday(entry);
            const dayLabel = weekday === 3 ? 'Rabu (Internal)' : weekday === 4 ? 'Kamis (Industri)' : '-';
            const evaluations = entry.evaluations || [];
            const greenCount = evaluations.filter(
                (e) => e.capaian_kompetensi === 'tercapai' || e.flag === 'green'
            ).length;
            const recordedCount = entry.presensi?.length || evaluations.length || 0;

            return [
                formatDate(entry.waktu_mulai || entry.date),
                dayLabel,
                entry.subject || mentorBidangName || 'Bidang DTP',
                entry.mentorName || '-',
                entry.topic || 'Sesi Pembelajaran DTP',
                entry.notes || entry.ringkasan_jurnal || '-',
                entry.status_sesi === 'aktif' ? 'Sedang Berlangsung' : 'Selesai',
                recordedCount,
                greenCount,
            ];
        });
        return { headers, rows };
    };

    const handleExportCSV = () => {
        const { headers, rows } = buildJurnalExportPayload();
        downloadCsv('riwayat_jurnal_mengajar_dtp.csv', headers, rows);
    };

    const handleExportExcel = async () => {
        const { headers, rows } = buildJurnalExportPayload();
        await downloadExcel('riwayat_jurnal_mengajar_dtp.xlsx', headers, rows, 'Riwayat Jurnal');
    };

    const handleExportDtpFormat = async () => {
        if (filteredEntries.length === 0) return;

        const sections = groupBidangExportSections({
            subjects,
            journals: filteredEntries,
            fallbackBidangName: mentorBidangName || 'Bidang DTP',
        });
        if (sections.length === 0) return;

        const filename =
            sections.length === 1
                ? `jurnal_hadir_dtp_${sections[0].bidangName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.docx`
                : 'jurnal_hadir_dtp_lengkap.docx';

        await downloadJurnalDocx(filename, { sections });
    };

    return (
        <div className="w-full max-w-[1680px] mx-auto pb-16">
            <div
                className={clsx(
                    'flex flex-col sm:flex-row sm:items-center justify-between lg:justify-end gap-3 pt-0.5 md:pt-1',
                    isAdmin
                        ? 'hidden md:flex lg:hidden md:mb-4'
                        : isMentor
                        ? 'hidden md:flex md:mb-3'
                        : 'mb-3 sm:mb-4'
                )}
            >
                <div className="min-w-0 lg:hidden">
                    <h1 className="text-xl sm:text-2xl font-black text-neutral-900 tracking-tight whitespace-nowrap">
                        Riwayat Jurnal &amp; Sesi Mengajar
                    </h1>
                    {!isAdmin && (
                        <p className="text-xs text-neutral-500 mt-0.5 font-medium">
                            {mentorBidangName ? `Bidang ${mentorBidangName}` : 'Arsip sesi mengajar'}
                        </p>
                    )}
                </div>

                {!isAdmin && (
                    <Link
                        href="/jurnal"
                        className="inline-flex items-center gap-1.5 h-9 px-4 bg-white border border-neutral-200/90 hover:border-neutral-900 rounded-xl text-neutral-800 text-xs font-semibold shadow-2xs transition-all self-start sm:self-auto cursor-pointer shrink-0 whitespace-nowrap"
                    >
                        <span>Ke Lembar Jurnal</span>
                        <ChevronRight className="w-3.5 h-3.5 text-neutral-500" />
                    </Link>
                )}
            </div>

            <div className="space-y-3 sm:space-y-4">
                <div
                    className={clsx(
                        '-mx-3.5 sm:-mx-6 md:mx-0 bg-white border-y md:border border-neutral-200/90 px-3.5 sm:px-6 py-2.5 sm:py-4 md:rounded-2xl md:shadow-2xs',
                        (isAdmin || isMentor) && '-mt-3.5 sm:-mt-6 md:mt-0 border-t-0 md:border-t'
                    )}
                >
                <div className="grid grid-cols-3 divide-x divide-neutral-200/80">
                    <div className="pr-2 sm:pr-4 min-w-0">
                        <div className="flex items-center justify-between gap-1">
                            <span className="text-[10px] sm:text-[11px] font-bold text-neutral-600 uppercase tracking-wider truncate">
                                <span className="sm:hidden">Sesi</span>
                                <span className="hidden sm:inline">Total Sesi Terlaksana</span>
                            </span>
                            <CheckCircle2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-600 shrink-0 hidden sm:block" />
                        </div>
                        <div className="mt-0.5 sm:mt-1 flex items-baseline gap-1">
                            <span className="text-base sm:text-3xl font-black font-mono text-neutral-900 tracking-tight">
                                {isLoading ? '...' : totalSessions}
                            </span>
                            <span className="hidden sm:inline text-xs text-neutral-500 font-medium">Sesi KBM</span>
                        </div>
                    </div>

                    <div className="px-2 sm:px-4 min-w-0">
                        <div className="flex items-center justify-between gap-1">
                            <span className="text-[10px] sm:text-[11px] font-bold text-neutral-600 uppercase tracking-wider truncate">
                                <span className="sm:hidden">Presensi</span>
                                <span className="hidden sm:inline">Total Catatan Presensi</span>
                            </span>
                            <Users className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-blue-600 shrink-0 hidden sm:block" />
                        </div>
                        <div className="mt-0.5 sm:mt-1 flex items-baseline gap-1">
                            <span className="text-base sm:text-3xl font-black font-mono text-neutral-900 tracking-tight">
                                {isLoading ? '...' : totalStudentsTrained}
                            </span>
                            <span className="hidden sm:inline text-xs text-neutral-500 font-medium">Siswa Terdata</span>
                        </div>
                    </div>

                    <div className="pl-2 sm:pl-4 min-w-0">
                        <div className="flex items-center justify-between gap-1">
                            <span className="text-[10px] sm:text-[11px] font-bold text-neutral-600 uppercase tracking-wider truncate">
                                <span className="sm:hidden">Tuntas</span>
                                <span className="hidden sm:inline">Capaian Tuntas</span>
                            </span>
                            <BookOpen className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#A30015] shrink-0 hidden sm:block" />
                        </div>
                        <div className="mt-0.5 sm:mt-1 flex items-baseline gap-1">
                            <span className="text-base sm:text-3xl font-black font-mono text-neutral-900 tracking-tight">
                                {isLoading ? '...' : tuntasRate !== null ? `${tuntasRate}%` : '—'}
                            </span>
                            {totalEvaluated > 0 && (
                                <span className="hidden sm:inline text-xs text-neutral-500 font-medium">
                                    ({totalGreenEvaluated}/{totalEvaluated})
                                </span>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            <HistoryFilterBar
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                selectedDayFilter={selectedDayFilter}
                onDayFilterChange={setSelectedDayFilter}
                selectedPeriod={selectedPeriod}
                onPeriodChange={setSelectedPeriod}
                periodOptions={periodOptions}
                selectedMentor={selectedMentor}
                onMentorChange={setSelectedMentor}
                mentorOptions={mentorOptions}
                isAdmin={isAdmin}
                selectedBidang={selectedBidang}
                onBidangChange={(val) => {
                    setSelectedBidang(val);
                    setSelectedMentor('all');
                }}
                bidangOptions={bidangOptions}
                filteredCount={filteredEntries.length}
                totalCount={roleFilteredEntries.length}
                onResetAll={() => {
                    setSearchQuery('');
                    setSelectedDayFilter('all');
                    setSelectedBidang('all');
                    setSelectedMentor('all');
                    setSelectedPeriod('all');
                }}
                onExportCSV={handleExportCSV}
                onExportExcel={handleExportExcel}
                onExportDtpFormat={handleExportDtpFormat}
            />

            {isLoading ? (
                <div className="-mx-3.5 sm:-mx-6 md:mx-0 py-20 flex flex-col items-center justify-center gap-3 bg-white border-y md:border border-neutral-200/90 md:rounded-2xl md:shadow-2xs">
                    <Loader2 className="w-8 h-8 text-[#D6001C] animate-spin" />
                    <p className="text-xs font-medium text-neutral-500">Memuat riwayat jurnal mengajar...</p>
                </div>
            ) : filteredEntries.length === 0 ? (
                <div className="-mx-3.5 sm:-mx-6 md:mx-0 bg-white border-y md:border border-neutral-200/90 md:rounded-2xl md:shadow-2xs p-8 sm:p-12 text-center">
                    <EmptyState
                        icon={BookOpen}
                        title="Belum Ada Riwayat Jurnal"
                        description="Belum ada sesi mengajar tersimpan."
                        actionLabel={isAdmin ? undefined : 'Ke Halaman Jurnal'}
                        onAction={isAdmin ? undefined : () => (window.location.href = '/jurnal')}
                    />
                </div>
            ) : (
                <div className="space-y-3">
                    <div className="-mx-3.5 sm:-mx-6 md:mx-0 bg-white border-y md:border border-neutral-200/90 md:rounded-2xl md:shadow-2xs divide-y divide-neutral-100 overflow-hidden">
                        {visibleEntries.map((entry) => {
                            const attStats = entry.attendanceStats;
                            const presensiList = entry.presensi || [];
                            const assessedTotal = entry.assessedCount ?? 0;
                            const isActiveSession = entry.status_sesi === 'aktif' && !isAdmin;
                            const targetHref = isActiveSession ? '/jurnal' : `/jurnal/history/${entry.id}`;
                            const attendanceText = attStats
                                ? `${attStats.hadir}/${attStats.total} Hadir`
                                : `${presensiList.length} Siswa`;
                            const assessmentText =
                                assessedTotal > 0 ? `${assessedTotal} Dinilai` : 'Belum dinilai';

                            return (
                                <Link
                                    key={entry.id}
                                    href={targetHref}
                                    className="block hover:bg-neutral-50/70 active:bg-neutral-100/70 transition-colors px-4 py-3.5 sm:px-5 sm:py-4 group"
                                >
                                    <div className="flex items-center justify-between gap-3">
                                        <div className="space-y-1 flex-1 min-w-0">
                                            <div className="flex items-center justify-between sm:justify-start gap-2">
                                                <div className="flex items-center gap-1.5 min-w-0">
                                                    <span className="sm:hidden text-[11px] font-mono font-semibold text-neutral-500 truncate">
                                                        {formatDate(entry.waktu_mulai || entry.date, true)}
                                                    </span>
                                                    <span className="hidden sm:inline text-xs font-mono font-semibold text-neutral-500">
                                                        {formatDate(entry.waktu_mulai || entry.date)}
                                                    </span>
                                                    {isAdmin && (
                                                        <>
                                                            <span className="text-neutral-300">&bull;</span>
                                                            <span className="text-[11px] font-semibold text-neutral-700 truncate max-w-[130px] sm:max-w-none">
                                                                {entry.subject || mentorBidangName || 'Bidang DTP'}
                                                            </span>
                                                        </>
                                                    )}
                                                </div>

                                                <div className="flex items-center gap-1.5 shrink-0">
                                                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-semibold text-neutral-800 border border-neutral-200/80 bg-white font-mono whitespace-nowrap">
                                                        <span
                                                            className={clsx(
                                                                'w-1.5 h-1.5 rounded-full shrink-0',
                                                                entry.status_sesi === 'aktif'
                                                                    ? 'bg-[#D6001C]'
                                                                    : 'bg-emerald-500'
                                                            )}
                                                        />
                                                        <span>
                                                            {entry.status_sesi === 'aktif'
                                                                ? 'Berlangsung'
                                                                : 'Selesai'}
                                                        </span>
                                                    </span>
                                                    {!isActiveSession && (
                                                        <ChevronRight className="w-4 h-4 text-neutral-400 group-hover:text-neutral-900 sm:hidden shrink-0" />
                                                    )}
                                                </div>
                                            </div>

                                            <h3 className="text-sm sm:text-base font-bold text-neutral-900 group-hover:text-[#D6001C] transition-colors tracking-tight truncate">
                                                {entry.topic || 'Sesi Pembelajaran DTP'}
                                            </h3>

                                            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] sm:text-xs text-neutral-500">
                                                <span className="font-medium text-neutral-700 truncate">
                                                    {entry.mentorName || 'Pengajar DTP'}
                                                </span>
                                                <span className="text-neutral-300 shrink-0">&bull;</span>
                                                <span className="font-mono shrink-0">{attendanceText}</span>
                                                <span className="text-neutral-300 shrink-0">&bull;</span>
                                                <span
                                                    className={clsx(
                                                        'font-medium shrink-0',
                                                        assessedTotal > 0 ? 'text-emerald-700' : 'text-neutral-400'
                                                    )}
                                                >
                                                    {assessmentText}
                                                </span>
                                            </div>
                                        </div>

                                        <div
                                            className={clsx(
                                                'shrink-0 items-center',
                                                isActiveSession ? 'flex' : 'hidden sm:flex'
                                            )}
                                        >
                                            {isActiveSession ? (
                                                <span className="px-3 py-1.5 sm:px-4 sm:py-2 bg-[#D6001C] group-hover:bg-[#B50018] text-white text-[11px] sm:text-xs font-semibold rounded-xl shadow-2xs transition-all inline-flex items-center justify-center gap-1 whitespace-nowrap">
                                                    <span className="sm:hidden">Lanjutkan</span>
                                                    <span className="hidden sm:inline">Lanjutkan Isi Jurnal</span>
                                                    <ChevronRight className="w-3.5 h-3.5" />
                                                </span>
                                            ) : (
                                                <span className="px-3.5 py-2 bg-neutral-900 group-hover:bg-black text-white text-xs font-semibold rounded-xl shadow-2xs transition-all inline-flex items-center justify-center gap-1.5 whitespace-nowrap">
                                                    <span>Detail</span>
                                                    <ChevronRight className="w-3.5 h-3.5" />
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                </Link>
                            );
                        })}
                    </div>

                    {remainingEntries > 0 && (
                        <div className="flex items-center justify-center pt-1">
                            <button
                                type="button"
                                onClick={() =>
                                    setPagination({
                                        key: historyFilterKey,
                                        limit: visibleLimit + HISTORY_PAGE_SIZE,
                                    })
                                }
                                className="h-10 sm:h-9 px-5 rounded-xl bg-white border border-neutral-300 hover:border-neutral-900 text-xs font-semibold text-neutral-800 shadow-2xs transition-colors cursor-pointer"
                            >
                                Tampilkan Lebih Banyak Jurnal ({remainingEntries} tersisa)
                            </button>
                        </div>
                    )}
                </div>
            )}
            </div>
        </div>
    );
}
