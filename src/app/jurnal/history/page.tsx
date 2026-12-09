'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
    BookOpen,
    Users,
    CheckCircle2,
    Loader2,
    ChevronRight,
    Bell,
    AlertTriangle,
    BarChart3,
} from 'lucide-react';
import clsx from 'clsx';
import {
    getJournalReminders,
    journalService,
    saveJournalReminder,
} from '@/services/journalService';
import { subjectService } from '@/services/subjectService';
import { userService } from '@/services/userService';
import { authService } from '@/services/authService';
import { authStorage } from '@/services/apiClient';
import { useSidebar } from '@/components/SidebarContext';
import { JournalEntry, AppUserDTO, SubjectDTO } from '@/types';
import { EmptyState } from '@/components/ui/EmptyState';
import { HistoryFilterBar, FilterOptionItem } from '@/components/features/jurnal/HistoryFilterBar';
import { downloadCsv } from '@/utils/csvExport';
import { downloadExcel } from '@/utils/excelExport';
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
    const [dateFrom, setDateFrom] = useState<string>('');
    const [dateTo, setDateTo] = useState<string>('');
    const [selectedMentor, setSelectedMentor] = useState<string>('all');
    const [activeSection, setActiveSection] = useState<'riwayat' | 'kelengkapan' | 'rekap'>('riwayat');
    const [pagination, setPagination] = useState<{ key: string; limit: number }>({
        key: '',
        limit: HISTORY_PAGE_SIZE,
    });
    const [entries, setEntries] = useState<JournalEntry[]>([]);
    const [subjects, setSubjects] = useState<SubjectDTO[]>([]);
    const [allUsers, setAllUsers] = useState<AppUserDTO[]>([]);
    const [remindedKeys, setRemindedKeys] = useState<string[]>([]);
    const [toastMsg, setToastMsg] = useState<string | null>(null);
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
                const isAdminCached = String(cachedUser?.role || userRole || '').toLowerCase() === 'admin';
                const [journalList, subjectList, liveUser, usersList] = await Promise.all([
                    journalService.getAll().catch(() => []),
                    subjectService.getAll().catch(() => []),
                    authService.getCurrentUser().catch(() => null),
                    isAdminCached ? userService.getAll().catch(() => [] as AppUserDTO[]) : Promise.resolve([] as AppUserDTO[]),
                ]);
                if (!isMounted) return;
                if (liveUser) setCurrentUser(liveUser as HistoryUser);
                setEntries(journalList || []);
                setSubjects(subjectList || []);
                setAllUsers(usersList || []);
                setRemindedKeys(
                    getJournalReminders().map((r) => `${r.subjectName.toLowerCase()}::${r.dateIso}`)
                );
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

    // Mentor melihat semua jurnal di bidangnya (Rabu & Kamis agar berkesinambungan); Admin melihat semua bidang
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
        let ganjilCount = 0;
        let genapCount = 0;

        roleFilteredEntries.forEach((e) => {
            const raw = e.waktu_mulai || e.date;
            if (!raw) return;
            const d = new Date(raw);
            if (isNaN(d.getTime())) return;
            const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
            monthCounts.set(key, (monthCounts.get(key) || 0) + 1);
            if (d.getMonth() >= 6) ganjilCount++;
            else genapCount++;
        });

        const opts: FilterOptionItem[] = [
            { key: 'sem:ganjil', label: 'Sem. Ganjil (Jul–Des)', count: ganjilCount, group: 'Semester' },
            { key: 'sem:genap', label: 'Sem. Genap (Jan–Jun)', count: genapCount, group: 'Semester' },
        ];

        Array.from(monthCounts.entries())
            .sort((a, b) => b[0].localeCompare(a[0]))
            .forEach(([key, count]) => {
                const [yr, mo] = key.split('-');
                const monthLabel = MONTH_NAMES_ID[Number(mo) - 1] || mo;
                opts.push({ key: `month:${key}`, label: `${monthLabel} ${yr}`, count, group: 'Bulan' });
            });

        return opts;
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
            } else if (selectedPeriod === 'sem:ganjil') {
                if (d.getMonth() < 6) return false;
            } else if (selectedPeriod === 'sem:genap') {
                if (d.getMonth() >= 6) return false;
            }
        }

        if (selectedDayFilter !== 'all') {
            const weekday = getJournalWeekday(entry);
            if (selectedDayFilter === 'rabu' && weekday !== 3) return false;
            if (selectedDayFilter === 'kamis' && weekday !== 4) return false;
        }

        if (dateFrom || dateTo) {
            const raw = entry.waktu_mulai || entry.date;
            const entryIso = raw ? String(raw).split('T')[0] : '';
            if (!entryIso) return false;
            if (dateFrom && entryIso < dateFrom) return false;
            if (dateTo && entryIso > dateTo) return false;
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

    // Deteksi kelengkapan pertemuan terjadwal bulan ini (Rabu = 3, Kamis = 4) s.d. hari ini
    const completenessSummary = useMemo(() => {
        const now = new Date();
        const year = now.getFullYear();
        const month = now.getMonth();
        const todayIso = now.toLocaleDateString('sv-SE');
        const daysInMonth = new Date(year, month + 1, 0).getDate();

        const targetDates: Array<{ dateIso: string; weekday: 3 | 4; dayLabel: string }> = [];
        for (let d = 1; d <= daysInMonth; d++) {
            const dt = new Date(year, month, d);
            const wd = dt.getDay();
            const iso = dt.toLocaleDateString('sv-SE');
            if (iso > todayIso) break;
            if (wd === 3 || wd === 4) {
                targetDates.push({
                    dateIso: iso,
                    weekday: wd,
                    dayLabel: wd === 3 ? 'Rabu (Internal)' : 'Kamis (Industri)',
                });
            }
        }

        const relevantSubjects = isAdmin
            ? subjects
            : subjects.filter((s) =>
                  matchesMentorBidang(s.id, s.name, mentorBidangId, mentorBidangName)
              );
        const scopeSubjects =
            relevantSubjects.length > 0
                ? relevantSubjects
                : mentorBidangName
                  ? [{ id: String(mentorBidangId || 'bidang'), name: mentorBidangName, code: 'DTP', description: '' }]
                  : [];

        const missingSlots: Array<{
            key: string;
            dateIso: string;
            dayLabel: string;
            subjectId: string;
            subjectName: string;
            mentorId?: string;
            mentorName: string;
        }> = [];
        let expectedCount = 0;
        let completedCount = 0;

        for (const sub of scopeSubjects) {
            const subName = sub.name || 'Bidang DTP';
            const subId = String(sub.id || '');
            for (const slot of targetDates) {
                if (!isAdmin) {
                    if (isInternalMentor && slot.weekday !== 3) continue;
                    if (isIndustryMentor && slot.weekday !== 4) continue;
                }
                expectedCount++;
                const isFilled = roleFilteredEntries.some((e) => {
                    const raw = e.waktu_mulai || e.date;
                    const eIso = raw ? String(raw).split('T')[0] : '';
                    if (eIso !== slot.dateIso) return false;
                    return matchesMentorBidang(e.subjectId, e.subject, subId, subName);
                });
                if (isFilled) {
                    completedCount++;
                } else {
                    const targetRole = slot.weekday === 3 ? 'internal_mentor' : 'industry_mentor';
                    const matchedUser = allUsers.find(
                        (u) =>
                            u.role === targetRole &&
                            matchesMentorBidang(u.bidang_id, u.subject, subId, subName)
                    );
                    const mentorName =
                        matchedUser?.nama_lengkap ||
                        matchedUser?.name ||
                        (slot.weekday === 3 ? 'Guru Internal' : 'Mentor Industri');
                    missingSlots.push({
                        key: `${subId || subName}::${slot.dateIso}`,
                        dateIso: slot.dateIso,
                        dayLabel: slot.dayLabel,
                        subjectId: subId,
                        subjectName: subName,
                        mentorId: matchedUser ? String(matchedUser.id_user || matchedUser.id || '') : undefined,
                        mentorName,
                    });
                }
            }
        }

        const pct = expectedCount > 0 ? Math.round((completedCount / expectedCount) * 100) : 100;
        return {
            expectedCount,
            completedCount,
            pct,
            missingSlots: missingSlots.sort((a, b) => b.dateIso.localeCompare(a.dateIso)),
        };
    }, [
        isAdmin,
        isInternalMentor,
        isIndustryMentor,
        subjects,
        roleFilteredEntries,
        allUsers,
        mentorBidangId,
        mentorBidangName,
    ]);

    // Rekap Agregat Bulanan / Semester & Kendala Tiap Bidang
    const monthlyAggregateRows = useMemo(() => {
        const map = new Map<
            string,
            {
                monthKey: string;
                label: string;
                semesterLabel: string;
                total: number;
                rabu: number;
                kamis: number;
                attSum: number;
                attCount: number;
                validated: number;
            }
        >();

        filteredEntries.forEach((e) => {
            const raw = e.waktu_mulai || e.date;
            if (!raw) return;
            const d = new Date(raw);
            if (isNaN(d.getTime())) return;
            const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
            const monthName = MONTH_NAMES_ID[d.getMonth()] || String(d.getMonth() + 1);
            const semesterLabel = d.getMonth() >= 6 ? 'Sem. Ganjil' : 'Sem. Genap';
            const row = map.get(monthKey) || {
                monthKey,
                label: `${monthName} ${d.getFullYear()}`,
                semesterLabel,
                total: 0,
                rabu: 0,
                kamis: 0,
                attSum: 0,
                attCount: 0,
                validated: 0,
            };
            row.total++;
            const wd = getJournalWeekday(e);
            if (wd === 3) row.rabu++;
            if (wd === 4) row.kamis++;
            if (e.attendanceStats && typeof e.attendanceStats.percentage === 'number') {
                row.attSum += e.attendanceStats.percentage;
                row.attCount++;
            }
            if (e.status_validasi === 'disetujui') row.validated++;
            map.set(monthKey, row);
        });

        return Array.from(map.values()).sort((a, b) => b.monthKey.localeCompare(a.monthKey));
    }, [filteredEntries]);

    const bidangChallengeRows = useMemo(() => {
        const map = new Map<
            string,
            {
                bidang: string;
                totalSessions: number;
                challenges: Array<{ id: string; date: string; text: string; followUp?: string }>;
                openFollowUpCount: number;
            }
        >();

        filteredEntries.forEach((e) => {
            const bidang = e.subject || mentorBidangName || 'Bidang DTP';
            const cur = map.get(bidang) || {
                bidang,
                totalSessions: 0,
                challenges: [],
                openFollowUpCount: 0,
            };
            cur.totalSessions++;
            if (e.challenges && e.challenges.trim()) {
                cur.challenges.push({
                    id: e.id,
                    date: e.date,
                    text: e.challenges.trim(),
                    followUp: e.followUpStatus,
                });
            }
            if (e.followUpStatus && e.followUpStatus !== 'selesai') {
                cur.openFollowUpCount++;
            }
            map.set(bidang, cur);
        });

        return Array.from(map.values()).sort((a, b) => b.challenges.length - a.challenges.length || a.bidang.localeCompare(b.bidang));
    }, [filteredEntries, mentorBidangName]);

    const handleSendReminder = (slot: {
        key: string;
        dateIso: string;
        subjectId: string;
        subjectName: string;
        mentorId?: string;
        mentorName: string;
    }) => {
        saveJournalReminder({
            subjectId: slot.subjectId,
            subjectName: slot.subjectName,
            dateIso: slot.dateIso,
            mentorId: slot.mentorId,
            mentorName: slot.mentorName,
            senderName: currentUser?.nama_lengkap || currentUser?.name || 'Admin DTP',
        });
        setRemindedKeys((prev) => (prev.includes(slot.key) ? prev : [...prev, slot.key]));
        setToastMsg(`Pengingat jurnal terkirim ke ${slot.mentorName} (${slot.dateIso}).`);
        setTimeout(() => setToastMsg(null), 3200);
    };

    const historyFilterKey = `${searchQuery}:${selectedDayFilter}:${selectedBidang}:${selectedMentor}:${selectedPeriod}:${dateFrom}:${dateTo}:${filteredEntries.length}`;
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

    return (
        <div className="w-full max-w-[1680px] mx-auto space-y-4 pb-16">
            {/* Header & Aksi (judul disembunyikan di mobile Admin & Pengajar karena tampil di app bar) */}
            <div className={clsx('flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1', (isAdmin || isMentor) && 'hidden md:flex')}>
                <div className="min-w-0">
                    <h1 className="text-xl sm:text-2xl font-black text-neutral-900 tracking-tight">
                        Riwayat Jurnal &amp; Sesi Mengajar
                    </h1>
                    <p className="text-xs text-neutral-500 mt-0.5">
                        {isAdmin
                            ? 'Pantau jurnal sesi Rabu (Guru Internal) dan Kamis (Mentor Industri) di seluruh bidang'
                            : `Catatan KBM Rabu & Kamis${mentorBidangName ? ` • Bidang ${mentorBidangName}` : ''}`}
                    </p>
                </div>

                {!isAdmin && (
                    <Link
                        href="/jurnal"
                        className="inline-flex items-center gap-1.5 h-9 px-4 bg-white border border-neutral-200/90 hover:border-neutral-900 rounded-xl text-neutral-800 text-xs font-semibold shadow-2xs transition-all self-start sm:self-auto cursor-pointer shrink-0"
                    >
                        <span>Ke Lembar Jurnal</span>
                        <ChevronRight className="w-3.5 h-3.5 text-neutral-500" />
                    </Link>
                )}
            </div>

            {/* Strip Ringkasan Statistik Arsip */}
            <div className="-mx-3.5 sm:-mx-6 lg:-mx-7 2xl:-mx-9 bg-white border-y border-neutral-200/90 px-3.5 sm:px-6 lg:px-7 2xl:px-9 py-3 sm:py-4">
                <div className="grid grid-cols-4 divide-x divide-neutral-200/80">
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
                                <span className="sm:hidden">Lengkap</span>
                                <span className="hidden sm:inline">Kelengkapan Bln Ini</span>
                            </span>
                            <Bell className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-600 shrink-0 hidden sm:block" />
                        </div>
                        <div className="mt-0.5 sm:mt-1 flex items-baseline gap-1">
                            <span className="text-base sm:text-3xl font-black font-mono text-neutral-900 tracking-tight">
                                {isLoading ? '...' : `${completenessSummary.pct}%`}
                            </span>
                            <span className="hidden sm:inline text-xs text-neutral-500 font-medium">
                                ({completenessSummary.completedCount}/{completenessSummary.expectedCount})
                            </span>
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

            {toastMsg && (
                <div className="fixed bottom-22 left-4 right-4 sm:left-auto sm:right-6 md:bottom-6 z-50 px-4 py-2.5 rounded-xl bg-neutral-900 text-white text-xs font-semibold shadow-xl flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>{toastMsg}</span>
                </div>
            )}

            {/* Switcher Tampilan (Riwayat vs Kelengkapan & Reminder vs Rekap & Kendala) */}
            <div className="-mx-3.5 sm:-mx-6 lg:-mx-7 2xl:-mx-9 bg-white border-b border-neutral-200/90 px-3.5 sm:px-6 lg:px-7 2xl:px-9 flex items-center overflow-x-auto">
                {(
                    [
                        { key: 'riwayat', label: 'Daftar Jurnal', count: filteredEntries.length },
                        { key: 'kelengkapan', label: 'Kelengkapan & Pengingat', count: completenessSummary.missingSlots.length },
                        { key: 'rekap', label: 'Rekap & Kendala', count: monthlyAggregateRows.length },
                    ] as const
                ).map((tab) => (
                    <button
                        key={tab.key}
                        type="button"
                        onClick={() => setActiveSection(tab.key)}
                        className={clsx(
                            'flex-1 sm:flex-initial min-h-[42px] px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap inline-flex items-center justify-center gap-1.5 cursor-pointer',
                            activeSection === tab.key
                                ? 'border-[#D6001C] text-[#D6001C] font-bold'
                                : 'border-transparent text-neutral-600 hover:text-neutral-900'
                        )}
                    >
                        <span>{tab.label}</span>
                        <span className="px-1.5 py-0.5 rounded-full bg-neutral-100 text-neutral-700 font-mono text-[10px]">
                            {tab.count}
                        </span>
                    </button>
                ))}
            </div>

            {/* Filter & Toolbar Pencarian */}
            <HistoryFilterBar
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                selectedDayFilter={selectedDayFilter}
                onDayFilterChange={setSelectedDayFilter}
                selectedPeriod={selectedPeriod}
                onPeriodChange={setSelectedPeriod}
                periodOptions={periodOptions}
                dateFrom={dateFrom}
                onDateFromChange={setDateFrom}
                dateTo={dateTo}
                onDateToChange={setDateTo}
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
                    setDateFrom('');
                    setDateTo('');
                }}
                onExportCSV={handleExportCSV}
                onExportExcel={handleExportExcel}
            />

            {/* Konten Tab Utama */}
            {isLoading ? (
                <div className="-mx-3.5 sm:-mx-6 lg:-mx-7 2xl:-mx-9 py-20 flex flex-col items-center justify-center gap-3 bg-white border-y border-neutral-200/80">
                    <Loader2 className="w-8 h-8 text-[#D6001C] animate-spin" />
                    <p className="text-xs font-medium text-neutral-500">Memuat riwayat jurnal mengajar...</p>
                </div>
            ) : activeSection === 'kelengkapan' ? (
                <div className="-mx-3.5 sm:-mx-6 lg:-mx-7 2xl:-mx-9 bg-white border-y border-neutral-200/80 overflow-hidden">
                    <div className="px-3.5 sm:px-6 lg:px-7 2xl:px-9 py-3 border-b border-neutral-100 flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <h2 className="text-sm font-bold text-neutral-900">
                                Deteksi Pertemuan Belum Memiliki Jurnal ({completenessSummary.missingSlots.length})
                            </h2>
                            <p className="text-xs text-neutral-500 mt-0.5">
                                Ketercapaian bulan berjalan: {completenessSummary.completedCount} dari {completenessSummary.expectedCount} sesi terjadwal ({completenessSummary.pct}%)
                            </p>
                        </div>
                    </div>
                    {completenessSummary.missingSlots.length === 0 ? (
                        <div className="p-8 text-center text-xs text-neutral-600">
                            Semua sesi Rabu &amp; Kamis hingga hari ini sudah memiliki jurnal mengajar.
                        </div>
                    ) : (
                        <div className="divide-y divide-neutral-100">
                            {completenessSummary.missingSlots.map((slot) => {
                                const key = `${slot.subjectName.toLowerCase()}::${slot.dateIso}`;
                                const isReminded = remindedKeys.includes(key);
                                return (
                                    <div
                                        key={slot.key}
                                        className="px-4 py-3 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                                    >
                                        <div className="min-w-0 space-y-0.5">
                                            <div className="flex items-center gap-2 text-xs">
                                                <span className="font-mono font-bold text-neutral-900">
                                                    {formatDate(slot.dateIso, true)}
                                                </span>
                                                <span className="text-neutral-300">&bull;</span>
                                                <span className="font-medium text-neutral-700">{slot.dayLabel}</span>
                                            </div>
                                            <p className="text-xs sm:text-sm font-bold text-neutral-900 truncate">
                                                {slot.subjectName} &mdash; {slot.mentorName}
                                            </p>
                                        </div>
                                        <div className="shrink-0">
                                            {isAdmin ? (
                                                <button
                                                    type="button"
                                                    onClick={() => handleSendReminder(slot)}
                                                    disabled={isReminded}
                                                    className={clsx(
                                                        'w-full sm:w-auto h-10 sm:h-8.5 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer',
                                                        isReminded
                                                            ? 'bg-neutral-100 text-neutral-500 border border-neutral-200 cursor-default'
                                                            : 'bg-white text-[#D6001C] border border-red-300 hover:bg-neutral-50'
                                                    )}
                                                >
                                                    <Bell className="w-3.5 h-3.5" />
                                                    <span>{isReminded ? 'Pengingat Terkirim' : 'Ingatkan Pengajar'}</span>
                                                </button>
                                            ) : (
                                                <Link
                                                    href={`/jurnal?date=${slot.dateIso}`}
                                                    className="w-full sm:w-auto h-10 sm:h-8.5 px-3.5 rounded-xl bg-[#D6001C] hover:bg-[#B50018] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                                                >
                                                    <span>Isi Jurnal</span>
                                                    <ChevronRight className="w-3.5 h-3.5" />
                                                </Link>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            ) : activeSection === 'rekap' ? (
                <div className="space-y-4">
                    {/* Tabel Rekap Agregat Bulanan/Semester */}
                    <div className="-mx-3.5 sm:-mx-6 lg:-mx-7 2xl:-mx-9 bg-white border-y border-neutral-200/80 overflow-hidden">
                        <div className="px-3.5 sm:px-6 lg:px-7 2xl:px-9 py-3 border-b border-neutral-100 flex items-center gap-2">
                            <BarChart3 className="w-4 h-4 text-[#D6001C]" />
                            <h2 className="text-sm font-bold text-neutral-900">
                                Rekap Agregat Jurnal per Bulan &amp; Semester
                            </h2>
                        </div>
                        {monthlyAggregateRows.length === 0 ? (
                            <div className="p-8 text-center text-xs text-neutral-500">Belum ada data rekap pada filter ini.</div>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-xs border-collapse">
                                    <thead>
                                        <tr className="border-b border-neutral-200 bg-neutral-50/70 text-[11px] uppercase tracking-wider font-bold text-neutral-500 whitespace-nowrap">
                                            <th className="py-2.5 px-4">Periode</th>
                                            <th className="py-2.5 px-3">Semester</th>
                                            <th className="py-2.5 px-3 text-center">Rabu</th>
                                            <th className="py-2.5 px-3 text-center">Kamis</th>
                                            <th className="py-2.5 px-3 text-center">Total Sesi</th>
                                            <th className="py-2.5 px-3 text-center">Rata Hadir</th>
                                            <th className="py-2.5 px-4 text-center">Tervalidasi</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-neutral-100">
                                        {monthlyAggregateRows.map((row) => (
                                            <tr key={row.monthKey}>
                                                <td className="py-2.5 px-4 font-bold text-neutral-900 whitespace-nowrap">{row.label}</td>
                                                <td className="py-2.5 px-3 text-neutral-600 whitespace-nowrap">{row.semesterLabel}</td>
                                                <td className="py-2.5 px-3 text-center font-mono">{row.rabu}</td>
                                                <td className="py-2.5 px-3 text-center font-mono">{row.kamis}</td>
                                                <td className="py-2.5 px-3 text-center font-mono font-bold text-neutral-900">{row.total}</td>
                                                <td className="py-2.5 px-3 text-center font-mono">
                                                    {row.attCount > 0 ? `${Math.round(row.attSum / row.attCount)}%` : '—'}
                                                </td>
                                                <td className="py-2.5 px-4 text-center font-mono">
                                                    {row.validated}/{row.total}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>

                    {/* Ringkasan Agregat Kendala Tiap Bidang */}
                    <div className="-mx-3.5 sm:-mx-6 lg:-mx-7 2xl:-mx-9 bg-white border-y border-neutral-200/80 overflow-hidden">
                        <div className="px-3.5 sm:px-6 lg:px-7 2xl:px-9 py-3 border-b border-neutral-100 flex items-center gap-2">
                            <AlertTriangle className="w-4 h-4 text-amber-600" />
                            <h2 className="text-sm font-bold text-neutral-900">
                                Ringkasan Kendala per Bidang
                            </h2>
                        </div>
                        <div className="divide-y divide-neutral-100">
                            {bidangChallengeRows.map((b) => (
                                <div key={b.bidang} className="px-4 py-3.5 sm:px-5 space-y-2 text-xs">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <span className="font-bold text-sm text-neutral-900">{b.bidang}</span>
                                        <div className="flex items-center gap-2 font-mono text-[11px] text-neutral-600">
                                            <span>{b.totalSessions} sesi</span>
                                            <span>&bull;</span>
                                            <span>{b.challenges.length} kendala</span>
                                            {b.openFollowUpCount > 0 && (
                                                <>
                                                    <span>&bull;</span>
                                                    <span className="text-[#D6001C] font-semibold">
                                                        {b.openFollowUpCount} perlu tindak lanjut
                                                    </span>
                                                </>
                                            )}
                                        </div>
                                    </div>
                                    {b.challenges.length > 0 ? (
                                        <ul className="space-y-1 text-neutral-700 border-l-2 border-neutral-200 pl-3">
                                            {b.challenges.slice(0, 3).map((ch) => (
                                                <li key={ch.id}>
                                                    <Link href={`/jurnal/history/${ch.id}`} className="hover:text-[#D6001C]">
                                                        <span className="font-mono text-neutral-500 mr-1.5">{ch.date}:</span>
                                                        <span>{ch.text}</span>
                                                    </Link>
                                                </li>
                                            ))}
                                        </ul>
                                    ) : (
                                        <p className="text-neutral-500">Tidak ada kendala tercatat pada bidang ini.</p>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            ) : filteredEntries.length === 0 ? (
                <div className="-mx-3.5 sm:-mx-6 lg:-mx-7 2xl:-mx-9 bg-white border-y border-neutral-200/80 p-8 sm:p-12 text-center">
                    <EmptyState
                        icon={BookOpen}
                        title="Belum Ada Riwayat Jurnal Tersimpan"
                        description="Data jurnal mengajar dan evaluasi asesmen siswa yang tersimpan akan tercatat rapi di sini."
                        actionLabel={isAdmin ? undefined : 'Ke Halaman Jurnal'}
                        onAction={isAdmin ? undefined : () => (window.location.href = '/jurnal')}
                    />
                </div>
            ) : (
                <div className="space-y-3">
                    <div className="-mx-3.5 sm:-mx-6 lg:-mx-7 2xl:-mx-9 bg-white border-y border-neutral-200/80 divide-y divide-neutral-100 overflow-hidden">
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
                            const followUpText =
                                entry.followUpStatus === 'selesai'
                                    ? 'Tindak Lanjut Selesai'
                                    : entry.followUpStatus === 'dalam_proses'
                                      ? 'Tindak Lanjut Proses'
                                      : entry.followUpStatus === 'belum_ditindaklanjuti'
                                        ? 'Perlu Tindak Lanjut'
                                        : null;

                            return (
                                <Link
                                    key={entry.id}
                                    href={targetHref}
                                    className="block hover:bg-neutral-50/70 active:bg-neutral-100/70 transition-colors px-4 py-3.5 sm:px-5 sm:py-4 group"
                                >
                                    <div className="flex items-center justify-between gap-3">
                                        <div className="space-y-1 flex-1 min-w-0">
                                            {/* Baris 1: Tanggal + Bidang (Admin) + Status */}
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
                                                                    : entry.status_validasi === 'perlu_revisi'
                                                                    ? 'bg-amber-500'
                                                                    : 'bg-emerald-500'
                                                            )}
                                                        />
                                                        <span>
                                                            {entry.status_sesi === 'aktif'
                                                                ? 'Berlangsung'
                                                                : entry.status_validasi === 'perlu_revisi'
                                                                ? 'Revisi'
                                                                : entry.status_validasi === 'disetujui'
                                                                ? 'Tervalidasi'
                                                                : 'Selesai'}
                                                        </span>
                                                    </span>
                                                    {!isActiveSession && (
                                                        <ChevronRight className="w-4 h-4 text-neutral-400 group-hover:text-neutral-900 sm:hidden shrink-0" />
                                                    )}
                                                </div>
                                            </div>

                                            {/* Baris 2: Topik Pembelajaran */}
                                            <h3 className="text-sm sm:text-base font-bold text-neutral-900 group-hover:text-[#D6001C] transition-colors tracking-tight truncate">
                                                {entry.topic || 'Sesi Pembelajaran DTP'}
                                            </h3>

                                            {/* Baris 3: Pengajar + Presensi + Status Tindak Lanjut */}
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
                                                {followUpText && (
                                                    <>
                                                        <span className="text-neutral-300 shrink-0">&bull;</span>
                                                        <span
                                                            className={clsx(
                                                                'font-medium',
                                                                entry.followUpStatus === 'selesai'
                                                                    ? 'text-emerald-700'
                                                                    : entry.followUpStatus === 'belum_ditindaklanjuti'
                                                                      ? 'text-[#D6001C]'
                                                                      : 'text-neutral-700'
                                                            )}
                                                        >
                                                            {followUpText}
                                                        </span>
                                                    </>
                                                )}
                                            </div>
                                        </div>

                                        {/* Tombol Aksi */}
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
    );
}
