'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import clsx from 'clsx';
import {
    AlertCircle,
    ArrowRight,
    Award,
    Banknote,
    BarChart3,
    Bell,
    BookOpen,
    Calendar,
    CheckCircle2,
    CheckSquare,
    ChevronRight,
    ClipboardCheck,
    Clock,
    DollarSign,
    GraduationCap,
    History,
    Layers,
    Loader2,
    Search,
    UserCheck,
    UserCog,
    Users,
} from 'lucide-react';
import { authService } from '@/services/authService';
import { authStorage } from '@/services/apiClient';
import { studentService } from '@/services/studentService';
import { userService } from '@/services/userService';
import { subjectService } from '@/services/subjectService';
import { materialService } from '@/services/materialService';
import { payrollService } from '@/services/payrollService';
import { journalService } from '@/services/journalService';
import { competitionService, KlaimPrestasiDTO } from '@/services/competitionService';
import { formatRupiah } from '@/utils/formatters';
import { getSafeAvatarUrl } from '@/utils/imageHelper';
import { getAcademicYearOptions, matchesAcademicPeriodDate } from '@/utils/dateHelpers';
import type { AppUserDTO, Competition, JournalEntry, Material, PayrollItem, Student, SubjectDTO } from '@/types';
import {
    AdminBidangRow,
    buildAdminBidangMatrix,
    buildAdminNearestAgendas,
    buildAdminTodoList,
    computeJournalMonthSummary,
    getJournalWeekdayFromEntry,
    matchesSubjectRecord,
} from './admin/adminDashboardHelpers';
import {
    buildMentorAttendanceRecords,
    getManualMentorAttendanceLogs,
} from '@/components/features/attendance/mentorAttendanceHelpers';
import { AdminBidangDetailSheet } from './admin/AdminBidangDetailSheet';

const MOBILE_APP_MENU = [
    { href: '/users', label: 'Akun', icon: UserCog },
    { href: '/planner', label: 'Bidang', icon: Layers },
    { href: '/payroll', label: 'Honor', icon: DollarSign },
    { href: '/jurnal/history', label: 'Jurnal', icon: History },
    { href: '/attendance', label: 'Presensi', icon: CheckSquare },
    { href: '/students', label: 'Siswa', icon: Users },
    { href: '/materials', label: 'Materi', icon: BookOpen },
    { href: '/reports', label: 'Laporan', icon: BarChart3 },
];

const BIDANG_STATUS_META: Record<
    AdminBidangRow['status'],
    { label: string; classes: string; dot: string }
> = {
    ready: {
        label: 'Siap',
        classes: 'text-emerald-700',
        dot: 'bg-emerald-600',
    },
    needs_mentor: {
        label: 'Butuh Pengajar',
        classes: 'text-[#D6001C]',
        dot: 'bg-[#D6001C]',
    },
    needs_material: {
        label: 'Belum Ada Modul',
        classes: 'text-amber-700',
        dot: 'bg-amber-500',
    },
    needs_students: {
        label: 'Belum Ada Siswa',
        classes: 'text-neutral-600',
        dot: 'bg-neutral-400',
    },
    active: {
        label: 'Aktif',
        classes: 'text-neutral-700',
        dot: 'bg-neutral-600',
    },
};

export const AdminDashboard: React.FC = () => {
    const [loading, setLoading] = useState(true);
    const [currentUser, setCurrentUser] = useState<AppUserDTO | null>(null);
    const [students, setStudents] = useState<Student[]>([]);
    const [users, setUsers] = useState<AppUserDTO[]>([]);
    const [subjects, setSubjects] = useState<SubjectDTO[]>([]);
    const [materials, setMaterials] = useState<Material[]>([]);
    const [payrolls, setPayrolls] = useState<PayrollItem[]>([]);
    const [journals, setJournals] = useState<JournalEntry[]>([]);
    const [competitions, setCompetitions] = useState<Competition[]>([]);
    const [prestasiList, setPrestasiList] = useState<KlaimPrestasiDTO[]>([]);

    const [searchQuery, setSearchQuery] = useState('');
    const [selectedTab, setSelectedTab] = useState<'all' | 'ready' | 'attention'>('all');
    const [selectedAcademicYear, setSelectedAcademicYear] = useState<string>('all');
    const [selectedSemester, setSelectedSemester] = useState<'all' | 'ganjil' | 'genap'>('all');
    const [selectedAngkatan, setSelectedAngkatan] = useState<string>('all');
    const [selectedBidang, setSelectedBidang] = useState<string>('all');
    const [selectedBidangSheet, setSelectedBidangSheet] = useState<AdminBidangRow | null>(null);

    const now = useMemo(() => new Date(), []);
    const dayOfWeek = now.getDay();
    const isWednesday = dayOfWeek === 3;
    const isThursday = dayOfWeek === 4;
    const todayIso = useMemo(() => now.toLocaleDateString('sv-SE'), [now]);
    const monthPrefix = useMemo(() => todayIso.slice(0, 7), [todayIso]);

    const compactMobileDate = useMemo(
        () =>
            now.toLocaleDateString('id-ID', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
            }),
        [now]
    );

    useEffect(() => {
        let isMounted = true;
        const localUser = authStorage.getUser();
        if (localUser) setCurrentUser(localUser);

        async function fetchDashboardData() {
            setLoading(true);
            try {
                const [
                    stList,
                    uList,
                    subList,
                    matList,
                    payList,
                    jList,
                    compList,
                    presList,
                    liveUser,
                ] = await Promise.all([
                    studentService.getAll().catch(() => [] as Student[]),
                    userService.getAll().catch(() => [] as AppUserDTO[]),
                    subjectService.getAll().catch(() => [] as SubjectDTO[]),
                    materialService.getAll().catch(() => [] as Material[]),
                    payrollService.getPayrollList().catch(() => [] as PayrollItem[]),
                    journalService.getAll().catch(() => [] as JournalEntry[]),
                    competitionService.getAll().catch(() => [] as Competition[]),
                    competitionService.getPrestasiList().catch(() => [] as KlaimPrestasiDTO[]),
                    authService.getCurrentUser().catch(() => null),
                ]);

                if (!isMounted) return;
                if (liveUser) setCurrentUser(liveUser);

                const inactiveIds = new Set(
                    (uList || [])
                        .filter((u) => {
                            const st = String(u.status || '').toLowerCase();
                            return st === 'inactive' || st === 'nonaktif';
                        })
                        .map((u) => String(u.id_user || u.id || ''))
                        .filter(Boolean)
                );

                const onlyStudents = (stList || []).filter((s) => {
                    const isStudentRole =
                        !s.role || s.role === 'student' || (s.role as string) === 'siswa';
                    if (!isStudentRole) return false;
                    const sid = String(s.id_user || s.id || '');
                    return !sid || !inactiveIds.has(sid);
                });

                setStudents(onlyStudents);
                setUsers(uList || []);
                setSubjects(subList || []);
                setMaterials(matList || []);
                setPayrolls(payList || []);
                setJournals(jList || []);
                setCompetitions(compList || []);
                setPrestasiList(presList || []);
            } finally {
                if (isMounted) setLoading(false);
            }
        }

        fetchDashboardData();
        return () => {
            isMounted = false;
        };
    }, []);

    const adminName = currentUser?.nama_lengkap || currentUser?.name || 'Administrator DTP';

    const selectedBidangSubject = useMemo(
        () =>
            selectedBidang === 'all'
                ? null
                : subjects.find((sub) => String(sub.id) === selectedBidang) || null,
        [subjects, selectedBidang]
    );

    const scopedSubjects = useMemo(
        () => (selectedBidangSubject ? [selectedBidangSubject] : subjects),
        [subjects, selectedBidangSubject]
    );

    const scopedUsers = useMemo(
        () =>
            users.filter((u) => {
                const st = String(u.status || '').toLowerCase();
                if (st === 'inactive' || st === 'nonaktif') return false;
                if (!selectedBidangSubject) return true;
                return matchesSubjectRecord(u.bidang_id, u.subject, selectedBidangSubject);
            }),
        [users, selectedBidangSubject]
    );

    const internalMentorsCount = useMemo(
        () => scopedUsers.filter((u) => u.role === 'internal_mentor').length,
        [scopedUsers]
    );
    const industryMentorsCount = useMemo(
        () => scopedUsers.filter((u) => u.role === 'industry_mentor').length,
        [scopedUsers]
    );

    const availableAngkatans = useMemo(() => {
        const set = new Set<string>();
        students.forEach((s) => {
            if (s.angkatan && s.angkatan.trim()) set.add(s.angkatan.trim());
        });
        return Array.from(set).sort((a, b) => b.localeCompare(a));
    }, [students]);

    const scopedStudents = useMemo(
        () =>
            students.filter((s) => {
                if (selectedAngkatan !== 'all' && (s.angkatan || '').trim() !== selectedAngkatan) {
                    return false;
                }
                if (
                    selectedBidangSubject &&
                    !matchesSubjectRecord(s.bidang_id, s.subject, selectedBidangSubject)
                ) {
                    return false;
                }
                return true;
            }),
        [students, selectedAngkatan, selectedBidangSubject]
    );

    const studentMapping = useMemo(() => {
        const fast = scopedStudents.filter((s) => s.kategori_mapping === 'fast').length;
        const middle = scopedStudents.filter((s) => s.kategori_mapping === 'middle').length;
        const slow = scopedStudents.filter((s) => s.kategori_mapping === 'slow').length;
        const unmapped = scopedStudents.filter(
            (s) => !s.kategori_mapping || s.kategori_mapping === 'belum_dipetakan'
        ).length;
        return { total: scopedStudents.length, fast, middle, slow, unmapped };
    }, [scopedStudents]);

    const avgGlobalAttendance = useMemo(() => {
        const withAtt = scopedStudents.filter(
            (s) => typeof s.attendance === 'number' && !isNaN(s.attendance)
        );
        if (withAtt.length === 0) return null;
        return Math.round(
            withAtt.reduce((acc, s) => acc + (s.attendance as number), 0) / withAtt.length
        );
    }, [scopedStudents]);

    const availableAcademicYears = useMemo(
        () =>
            getAcademicYearOptions([
                ...journals.map((j) => j.waktu_mulai || j.date),
                ...materials.map((m) => m.date || m.tanggal_sesi),
            ]),
        [journals, materials]
    );

    const scopedJournals = useMemo(
        () =>
            journals.filter((j) => {
                if (!matchesAcademicPeriodDate(j.waktu_mulai || j.date, selectedAcademicYear, selectedSemester)) {
                    return false;
                }
                if (
                    selectedBidangSubject &&
                    !matchesSubjectRecord(j.subjectId, j.subject, selectedBidangSubject)
                ) {
                    return false;
                }
                return true;
            }),
        [journals, selectedAcademicYear, selectedSemester, selectedBidangSubject]
    );

    const scopedMaterials = useMemo(
        () =>
            materials.filter((m) => {
                if (!matchesAcademicPeriodDate(m.date || m.tanggal_sesi, selectedAcademicYear, selectedSemester)) {
                    return false;
                }
                if (
                    selectedBidangSubject &&
                    !matchesSubjectRecord(m.bidang_id, m.subject, selectedBidangSubject)
                ) {
                    return false;
                }
                return true;
            }),
        [materials, selectedAcademicYear, selectedSemester, selectedBidangSubject]
    );

    const bidangMatrix = useMemo(
        () =>
            buildAdminBidangMatrix({
                subjects: scopedSubjects,
                students: scopedStudents,
                users,
                materials: scopedMaterials,
                journals: scopedJournals,
            }),
        [scopedSubjects, scopedStudents, users, scopedMaterials, scopedJournals]
    );

    const readyBidangCount = useMemo(
        () => bidangMatrix.filter((b) => b.status === 'ready').length,
        [bidangMatrix]
    );

    const todoList = useMemo(() => {
        const base = buildAdminTodoList({
            matrix: bidangMatrix,
            payrolls,
            students: scopedStudents,
            prestasiList,
        });
        const pendingValidationCount = scopedJournals.filter(
            (j) => j.status_sesi === 'selesai' && (!j.status_validasi || j.status_validasi === 'menunggu')
        ).length;
        if (pendingValidationCount > 0) {
            base.unshift({
                id: 'jurnal-validasi',
                title: 'Jurnal Menunggu Validasi Admin',
                description: `${pendingValidationCount} jurnal sesi KBM menunggu pemeriksaan & validasi koordinator`,
                count: pendingValidationCount,
                severity: 'warning',
                href: '/jurnal/history',
                ctaLabel: 'Validasi Jurnal',
            });
        }
        return base;
    }, [bidangMatrix, payrolls, scopedStudents, prestasiList, scopedJournals]);

    const urgentTodosCount = useMemo(
        () => todoList.filter((t) => t.severity === 'urgent' || t.severity === 'warning').length,
        [todoList]
    );

    const nearestAgendas = useMemo(
        () =>
            buildAdminNearestAgendas({
                materials: scopedMaterials,
                competitions,
                todayIso,
            }),
        [scopedMaterials, competitions, todayIso]
    );

    const journalSummary = useMemo(
        () => computeJournalMonthSummary({ journals: scopedJournals, monthPrefix }),
        [scopedJournals, monthPrefix]
    );

    const mentorAttendanceSummary = useMemo(
        () =>
            buildMentorAttendanceRecords({
                users: scopedUsers,
                journals: scopedJournals,
                payrolls,
                manualLogs: getManualMentorAttendanceLogs(),
                periodMode: selectedSemester === 'all' ? 'monthly' : 'semester',
                monthCode: monthPrefix,
                selectedBidangName: selectedBidangSubject?.name,
            }),
        [scopedUsers, scopedJournals, payrolls, selectedSemester, monthPrefix, selectedBidangSubject]
    );

    const payrollStats = useMemo(() => {
        const totalAmount = payrolls.reduce(
            (acc, p) => acc + (Number(p.total_honor) || Number(p.total) || Number(p.honor) || 0),
            0
        );
        const pendingCount = payrolls.filter(
            (p) => (p.status || 'pending').toLowerCase() === 'pending'
        ).length;
        const paidCount = payrolls.filter((p) => {
            const s = (p.status || '').toLowerCase();
            return s === 'paid' || s === 'dibayar';
        }).length;
        return { totalAmount, pendingCount, paidCount };
    }, [payrolls]);

    const filteredMatrix = useMemo(() => {
        const q = searchQuery.toLowerCase().trim();
        return bidangMatrix.filter((row) => {
            const matchSearch =
                !q ||
                row.name.toLowerCase().includes(q) ||
                row.code.toLowerCase().includes(q) ||
                (row.internalMentorName || '').toLowerCase().includes(q) ||
                (row.industryMentorName || '').toLowerCase().includes(q);
            if (!matchSearch) return false;
            if (selectedTab === 'ready') return row.status === 'ready';
            if (selectedTab === 'attention') {
                return row.status === 'needs_mentor' || row.status === 'needs_material';
            }
            return true;
        });
    }, [bidangMatrix, searchQuery, selectedTab]);

    const recentJournals = useMemo(() => scopedJournals.slice(0, 4), [scopedJournals]);

    if (loading) {
        return (
            <div className="w-full max-w-[1680px] mx-auto py-24 flex flex-col items-center justify-center gap-3">
                <Loader2 className="w-7 h-7 text-[#D6001C] animate-spin" />
                <p className="text-sm text-neutral-600 font-medium">Memuat pusat kendali admin...</p>
            </div>
        );
    }

    const primaryAction = todoList[0]
        ? { href: todoList[0].href, label: todoList[0].ctaLabel + ' Sekarang' }
        : { href: '/jurnal/history', label: 'Pantau Jurnal KBM' };

    const mapBase = studentMapping.total || 1;
    const fastPct = Math.round((studentMapping.fast / mapBase) * 100);
    const middlePct = Math.round((studentMapping.middle / mapBase) * 100);
    const slowPct = Math.round((studentMapping.slow / mapBase) * 100);

    return (
        <div className="w-full text-neutral-900">
            <AdminBidangDetailSheet
                bidang={selectedBidangSheet}
                onClose={() => setSelectedBidangSheet(null)}
            />

            {/* ── MOBILE NATIVE HERO BANNER (Telkom Red seragam dengan Siswa & Pengajar, tanpa double header) ── */}
            <div className="md:hidden relative w-full bg-gradient-to-r from-[#D6001C] via-[#ED1C24] to-[#C00018] text-white rounded-b-[28px] pt-5 pb-16 px-4 shadow-sm overflow-hidden">
                <div className="absolute -bottom-10 -right-10 w-44 h-44 rounded-full bg-white/10 blur-xl pointer-events-none" />
                <div className="absolute top-0 right-1/4 w-32 h-32 rounded-full bg-black/5 blur-lg pointer-events-none" />

                <div className="relative z-10 flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                        <Link
                            href="/settings"
                            className="w-11 h-11 rounded-full overflow-hidden relative shrink-0 border-2 border-white/30 bg-white active:scale-95 transition-transform"
                            aria-label="Profil Admin"
                        >
                            <Image
                                src={getSafeAvatarUrl(currentUser?.foto_profil, adminName)}
                                alt={adminName}
                                fill
                                sizes="44px"
                                unoptimized
                                className="object-cover"
                            />
                        </Link>
                        <div className="min-w-0 flex-1">
                            <h1 className="text-[15px] font-extrabold text-white tracking-tight truncate leading-snug">
                                {adminName}
                            </h1>
                            <p className="text-xs text-white/90 font-medium truncate mt-0.5">
                                Admin DTP • {compactMobileDate}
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
                            {urgentTodosCount > 0 && (
                                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#D6001C] ring-2 ring-white" />
                            )}
                        </Link>
                    </div>
                </div>
            </div>

            {/* ── FLOATING HERO COMMAND CARD KHUSUS MOBILE ── */}
            <div className="md:hidden relative z-10 -mt-10 px-3.5">
                <div className="bg-white rounded-2xl border border-neutral-200/80 p-4 shadow-md space-y-3.5">
                    <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 block">
                                Ringkasan Operasional
                            </span>
                            <h2 className="text-sm font-extrabold text-neutral-900 mt-0.5 leading-snug">
                                {isWednesday
                                    ? 'Sesi Guru Internal Hari Ini'
                                    : isThursday
                                    ? 'Sesi Mentor Industri Hari Ini'
                                    : 'Pusat Kendali Program DTP'}
                            </h2>
                        </div>
                        <span
                            className={clsx(
                                'shrink-0 px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap',
                                urgentTodosCount > 0
                                    ? 'bg-[#D6001C] text-white'
                                    : 'bg-neutral-100 text-neutral-800'
                            )}
                        >
                            {urgentTodosCount > 0 ? `${urgentTodosCount} Perlu Aksi` : 'Semua Aman'}
                        </span>
                    </div>

                    {/* 3 Angka Cepat */}
                    <div className="grid grid-cols-3 divide-x divide-neutral-100 py-2 bg-neutral-50/80 rounded-xl border border-neutral-200/60 text-center">
                        <div className="px-1">
                            <span className="text-[11px] text-neutral-500 font-medium block">Siswa</span>
                            <span className="text-base font-extrabold font-mono text-neutral-900">
                                {studentMapping.total}
                            </span>
                        </div>
                        <div className="px-1">
                            <span className="text-[11px] text-neutral-500 font-medium block">Bidang Siap</span>
                            <span className="text-base font-extrabold font-mono text-neutral-900">
                                {readyBidangCount}/{bidangMatrix.length}
                            </span>
                        </div>
                        <div className="px-1">
                            <span className="text-[11px] text-neutral-500 font-medium block">Jurnal Bln</span>
                            <span className="text-base font-extrabold font-mono text-neutral-900">
                                {journalSummary.totalMonth}
                            </span>
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        <Link
                            href={primaryAction.href}
                            className="flex-1 h-10 px-3 rounded-xl bg-[#D6001C] hover:bg-[#B50018] active:scale-[0.98] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-xs transition-all"
                        >
                            <span>{primaryAction.label}</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                        <Link
                            href="/users"
                            className="h-10 px-3.5 rounded-xl border border-neutral-300 bg-white hover:bg-neutral-50 text-neutral-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                        >
                            <UserCog className="w-3.5 h-3.5" />
                            <span>Akun</span>
                        </Link>
                    </div>
                </div>
            </div>

            {/* ── KONTEN UTAMA CONTAINER ── */}
            <div className="w-full max-w-[1680px] mx-auto px-3.5 sm:px-6 lg:px-7 2xl:px-8 pt-4 md:pt-5 space-y-4 sm:space-y-5 pb-24 md:pb-12">
                {/* ── MYTELU-STYLE 4x2 APP GRID KHUSUS MOBILE ── */}
                <section aria-label="Menu Utama Admin" className="md:hidden space-y-3 pt-1">
                    <div className="flex items-center justify-between">
                        <h3 className="text-sm font-extrabold text-neutral-900 tracking-tight">
                            Menu Utama
                        </h3>
                        <span className="text-xs font-medium text-neutral-500">
                            {scopedSubjects.length} Bidang • {internalMentorsCount + industryMentorsCount} Pengajar
                        </span>
                    </div>
                    <div className="grid grid-cols-4 gap-x-2 gap-y-3.5">
                        {MOBILE_APP_MENU.map(({ href, label, icon: Icon }) => (
                            <Link
                                key={href}
                                href={href}
                                className="flex flex-col items-center gap-1.5 group active:scale-95 transition-transform"
                            >
                                <div className="w-13 h-13 rounded-2xl bg-white border border-neutral-200/80 shadow-xs flex items-center justify-center text-[#D6001C] group-hover:border-[#D6001C]/40 transition-colors">
                                    <Icon className="w-5 h-5 stroke-[1.9]" />
                                </div>
                                <span className="text-[11px] font-semibold text-neutral-800 text-center leading-tight">
                                    {label}
                                </span>
                            </Link>
                        ))}
                    </div>
                </section>

                {/* ── DESKTOP EXECUTIVE HEADER (Prioritas Admin: Pengawasan & Antrean Tindak Lanjut) ── */}
                <div className="hidden md:flex items-center justify-between gap-4 pb-3.5 border-b border-neutral-200/80">
                    <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-11 h-11 rounded-full bg-neutral-100 overflow-hidden relative shrink-0 border border-neutral-200 shadow-2xs">
                            <Image
                                src={getSafeAvatarUrl(currentUser?.foto_profil, adminName)}
                                alt={adminName}
                                fill
                                sizes="44px"
                                unoptimized
                                className="object-cover"
                            />
                        </div>
                        <div className="min-w-0">
                            <h1 className="text-xl lg:text-2xl font-extrabold text-neutral-900 tracking-tight truncate">
                                {adminName}
                            </h1>
                            <p className="text-xs sm:text-sm text-neutral-600 font-medium mt-0.5">
                                Pusat Kendali Admin DTP
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center flex-wrap gap-2 shrink-0">
                        <select
                            value={selectedAcademicYear}
                            onChange={(e) => setSelectedAcademicYear(e.target.value)}
                            className="h-9.5 px-3 rounded-xl border border-neutral-300 bg-white text-xs font-semibold text-neutral-800 outline-none focus:border-[#D6001C] cursor-pointer"
                            aria-label="Filter tahun ajaran dashboard"
                        >
                            <option value="all">Semua Th. Ajaran</option>
                            {availableAcademicYears.map((ay) => (
                                <option key={ay} value={ay}>
                                    TA {ay}
                                </option>
                            ))}
                        </select>
                        <select
                            value={selectedSemester}
                            onChange={(e) => setSelectedSemester(e.target.value as 'all' | 'ganjil' | 'genap')}
                            className="h-9.5 px-3 rounded-xl border border-neutral-300 bg-white text-xs font-semibold text-neutral-800 outline-none focus:border-[#D6001C] cursor-pointer"
                            aria-label="Filter semester dashboard"
                        >
                            <option value="all">Semua Semester</option>
                            <option value="ganjil">Sem. Ganjil</option>
                            <option value="genap">Sem. Genap</option>
                        </select>
                        {availableAngkatans.length > 0 && (
                            <select
                                value={selectedAngkatan}
                                onChange={(e) => setSelectedAngkatan(e.target.value)}
                                className="h-9.5 px-3 rounded-xl border border-neutral-300 bg-white text-xs font-semibold text-neutral-800 outline-none focus:border-[#D6001C] cursor-pointer"
                                aria-label="Filter angkatan dashboard"
                            >
                                <option value="all">Semua Angkatan</option>
                                {availableAngkatans.map((ang) => (
                                    <option key={ang} value={ang}>
                                        Angkatan {ang}
                                    </option>
                                ))}
                            </select>
                        )}
                        {subjects.length > 0 && (
                            <select
                                value={selectedBidang}
                                onChange={(e) => setSelectedBidang(e.target.value)}
                                className="h-9.5 px-3 rounded-xl border border-neutral-300 bg-white text-xs font-semibold text-neutral-800 outline-none focus:border-[#D6001C] cursor-pointer max-w-[190px]"
                                aria-label="Filter bidang dashboard"
                            >
                                <option value="all">Semua Bidang</option>
                                {subjects.map((sub) => (
                                    <option key={sub.id} value={String(sub.id)}>
                                        {sub.name}
                                    </option>
                                ))}
                            </select>
                        )}
                        <Link
                            href="/reports"
                            className="h-9.5 px-3.5 rounded-xl border border-neutral-300 bg-white hover:bg-neutral-50 text-neutral-800 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                        >
                            <BarChart3 className="w-3.5 h-3.5" />
                            <span>Laporan Bidang</span>
                        </Link>
                        <Link
                            href={urgentTodosCount > 0 ? primaryAction.href : '/planner'}
                            className="h-9.5 px-4 rounded-xl bg-[#D6001C] hover:bg-[#B50018] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition-colors"
                        >
                            {urgentTodosCount > 0 ? (
                                <>
                                    <span>{primaryAction.label}</span>
                                    <ArrowRight className="w-3.5 h-3.5" />
                                </>
                            ) : (
                                <>
                                    <Layers className="w-3.5 h-3.5" />
                                    <span>Kelola Bidang</span>
                                </>
                            )}
                        </Link>
                    </div>
                </div>

                {/* ── RINGKASAN EKSEKUTIF 4 KARTU (2x2 MOBILE KONTRAS JELAS, 4-COL DESKTOP) ── */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                    <Link
                        href="/students"
                        className="bg-white rounded-2xl border border-neutral-200 hover:border-neutral-300 p-4 shadow-2xs flex flex-col justify-between space-y-2 transition-colors group"
                    >
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-xs sm:text-sm font-semibold text-neutral-600 truncate">
                                Siswa Aktif
                            </span>
                            <Users className="w-4 h-4 sm:w-5 sm:h-5 text-[#D6001C] shrink-0" />
                        </div>
                        <div>
                            <div className="text-2xl sm:text-3xl font-bold font-mono text-neutral-900">
                                {studentMapping.total}
                            </div>
                            <p className="text-xs text-neutral-600 mt-1 truncate">
                                {selectedBidangSubject
                                    ? `Bidang ${selectedBidangSubject.name}`
                                    : `Tersebar di ${subjects.length} bidang`}
                            </p>
                        </div>
                    </Link>

                    <Link
                        href="/attendance?view=pengajar"
                        className="bg-white rounded-2xl border border-neutral-200 hover:border-neutral-300 p-4 shadow-2xs flex flex-col justify-between space-y-2 transition-colors group"
                    >
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-xs sm:text-sm font-semibold text-neutral-600 truncate">
                                Guru &amp; Mentor
                            </span>
                            <GraduationCap className="w-4 h-4 sm:w-5 sm:h-5 text-blue-600 shrink-0" />
                        </div>
                        <div>
                            <div className="text-2xl sm:text-3xl font-bold font-mono text-neutral-900">
                                {internalMentorsCount + industryMentorsCount}
                            </div>
                            <p className="text-xs text-neutral-600 mt-1 truncate">
                                {internalMentorsCount} Int • {industryMentorsCount} Ind •{' '}
                                {mentorAttendanceSummary.totalHadirSessions} hadir
                            </p>
                        </div>
                    </Link>

                    <Link
                        href="/jurnal/history"
                        className="bg-white rounded-2xl border border-neutral-200 hover:border-neutral-300 p-4 shadow-2xs flex flex-col justify-between space-y-2 transition-colors group"
                    >
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-xs sm:text-sm font-semibold text-neutral-600 truncate">
                                Jurnal &amp; Presensi
                            </span>
                            <ClipboardCheck className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-600 shrink-0" />
                        </div>
                        <div>
                            <div className="text-2xl sm:text-3xl font-bold font-mono text-neutral-900">
                                {journalSummary.totalMonth}{' '}
                                <span className="text-xs sm:text-sm font-normal text-neutral-500 font-sans">
                                    sesi bln ini
                                </span>
                            </div>
                            <p className="text-xs text-neutral-600 mt-1 truncate">
                                {avgGlobalAttendance !== null
                                    ? `Rata hadir ${avgGlobalAttendance}% • ${journalSummary.wednesdayCount}R/${journalSummary.thursdayCount}K`
                                    : `${journalSummary.wednesdayCount} Rabu • ${journalSummary.thursdayCount} Kamis`}
                            </p>
                        </div>
                    </Link>

                    <Link
                        href="/payroll"
                        className="bg-white rounded-2xl border border-neutral-200 hover:border-neutral-300 p-4 shadow-2xs flex flex-col justify-between space-y-2 transition-colors group"
                    >
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-xs sm:text-sm font-semibold text-neutral-600 truncate">
                                Honor Praktisi
                            </span>
                            <Banknote className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-600 shrink-0" />
                        </div>
                        <div>
                            <div className="text-lg sm:text-2xl font-bold font-mono text-neutral-900 truncate">
                                {formatRupiah(payrollStats.totalAmount)}
                            </div>
                            <p
                                className={clsx(
                                    'text-xs mt-1 truncate font-medium',
                                    payrollStats.pendingCount > 0 ? 'text-[#D6001C]' : 'text-emerald-700'
                                )}
                            >
                                {payrollStats.pendingCount > 0
                                    ? `${payrollStats.pendingCount} menunggu validasi`
                                    : `${payrollStats.paidCount} sesi sudah dibayar`}
                            </p>
                        </div>
                    </Link>
                </div>

                {/* ── ANTREAN TUGAS ADMIN (TO DO LIST) & AGENDA TERDEKAT (SEJAJAR PENUH TANPA SPACE KOSONG) ── */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch">
                    {/* To-Do List Validasi & Tindak Lanjut Admin */}
                    <div className="lg:col-span-7 bg-white rounded-2xl border border-neutral-200 p-4 sm:p-5 shadow-2xs flex flex-col justify-between gap-3">
                        <div className="space-y-3">
                            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-neutral-100">
                                <div>
                                    <h2 className="text-sm sm:text-base font-bold text-neutral-900">
                                        Perlu Perhatian Admin
                                    </h2>
                                    <p className="text-xs text-neutral-600 mt-0.5">
                                        Antrean validasi &amp; tindak lanjut operasional DTP
                                    </p>
                                </div>
                                <span
                                    className={clsx(
                                        'px-2.5 py-0.5 rounded-full text-xs font-bold shrink-0 whitespace-nowrap',
                                        todoList.length > 0
                                            ? 'bg-neutral-900 text-white'
                                            : 'bg-neutral-100 text-neutral-700'
                                    )}
                                >
                                    {todoList.length} Item
                                </span>
                            </div>

                            {todoList.length === 0 ? (
                                <div className="py-8 text-center space-y-1.5">
                                    <CheckCircle2 className="w-7 h-7 text-emerald-600 mx-auto" />
                                    <p className="text-sm font-bold text-neutral-900">
                                        Semua Operasional Terkendali
                                    </p>
                                    <p className="text-xs text-neutral-600">
                                        Tidak ada antrean validasi atau kendala mendesak saat ini.
                                    </p>
                                </div>
                            ) : (
                                <div className="space-y-2">
                                    {todoList.slice(0, 5).map((todo) => (
                                        <Link
                                            key={todo.id}
                                            href={todo.href}
                                            className={clsx(
                                                'p-3 rounded-xl border border-neutral-200 hover:border-neutral-300 bg-white hover:bg-neutral-50/70 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-l-4',
                                                todo.severity === 'urgent'
                                                    ? 'border-l-[#D6001C]'
                                                    : todo.severity === 'warning'
                                                    ? 'border-l-amber-500'
                                                    : 'border-l-blue-600'
                                            )}
                                        >
                                            <div className="flex items-start gap-2.5 min-w-0">
                                                <AlertCircle
                                                    className={clsx(
                                                        'w-4 h-4 shrink-0 mt-0.5',
                                                        todo.severity === 'urgent'
                                                            ? 'text-[#D6001C]'
                                                            : todo.severity === 'warning'
                                                            ? 'text-amber-600'
                                                            : 'text-blue-600'
                                                    )}
                                                />
                                                <div className="min-w-0">
                                                    <p className="text-xs sm:text-sm font-bold text-neutral-900 leading-snug">
                                                        {todo.title}
                                                    </p>
                                                    <p className="text-xs text-neutral-600 mt-0.5">
                                                        {todo.description}
                                                    </p>
                                                </div>
                                            </div>

                                            <span className="self-end sm:self-center shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-neutral-900 text-xs font-bold">
                                                <span>{todo.ctaLabel}</span>
                                                <ChevronRight className="w-3.5 h-3.5" />
                                            </span>
                                        </Link>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Agenda Terdekat (Materi Terjadwal & Lomba Aktif) */}
                    <div className="lg:col-span-5 bg-white rounded-2xl border border-neutral-200 p-4 sm:p-5 shadow-2xs flex flex-col justify-between gap-3">
                        <div className="space-y-3">
                            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-neutral-100">
                                <div>
                                    <h2 className="text-sm sm:text-base font-bold text-neutral-900">
                                        Agenda DTP Terdekat
                                    </h2>
                                    <p className="text-xs text-neutral-600 mt-0.5">
                                        Jadwal materi sesi berikutnya &amp; lomba aktif
                                    </p>
                                </div>
                                <Link
                                    href="/competition"
                                    className="text-xs font-semibold text-[#D6001C] hover:text-[#B50018] inline-flex items-center gap-0.5 shrink-0"
                                >
                                    <span>Lomba</span>
                                    <ChevronRight className="w-3.5 h-3.5" />
                                </Link>
                            </div>

                            {nearestAgendas.length === 0 ? (
                                <div className="py-8 text-center space-y-1.5">
                                    <Calendar className="w-6 h-6 text-neutral-300 mx-auto" />
                                    <p className="text-xs text-neutral-600">
                                        Belum ada agenda materi terjadwal atau lomba aktif mendatang.
                                    </p>
                                </div>
                            ) : (
                                <div className="space-y-2.5">
                                    {nearestAgendas.map((agenda) => (
                                        <Link
                                            key={agenda.id}
                                            href={agenda.href}
                                            className="p-3 rounded-xl border border-neutral-200 hover:border-neutral-400 hover:bg-neutral-50 transition-all flex items-center justify-between gap-3 group"
                                        >
                                            <div className="flex items-start gap-2.5 min-w-0">
                                                {agenda.kind === 'competition' ? (
                                                    <Award className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                                                ) : (
                                                    <Calendar className="w-4 h-4 text-[#D6001C] shrink-0 mt-0.5" />
                                                )}
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-1.5 flex-wrap">
                                                        <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-neutral-100 text-neutral-800">
                                                            {agenda.badge}
                                                        </span>
                                                        <span className="text-[11px] font-mono text-neutral-500">
                                                            {agenda.dateLabel}
                                                        </span>
                                                    </div>
                                                    <p className="text-xs sm:text-sm font-bold text-neutral-900 group-hover:text-[#D6001C] truncate mt-1">
                                                        {agenda.title}
                                                    </p>
                                                    <p className="text-xs text-neutral-600 truncate">
                                                        {agenda.subtitle}
                                                    </p>
                                                </div>
                                            </div>
                                            <ChevronRight className="w-4 h-4 text-neutral-400 group-hover:text-neutral-900 shrink-0" />
                                        </Link>
                                    ))}
                                </div>
                            )}
                        </div>

                        <div className="pt-3 border-t border-neutral-100 flex items-center justify-between gap-2 flex-wrap text-xs">
                            <Link
                                href="/schedule"
                                className="font-semibold text-neutral-700 hover:text-[#D6001C] transition-colors"
                            >
                                Lihat Jadwal KBM
                            </Link>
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
                                    <span>Rekap Prestasi ({prestasiList.length})</span>
                                    <ChevronRight className="w-3.5 h-3.5" />
                                </Link>
                            </div>
                        </div>
                    </div>
                </div>

                {/* ── MATRIKS BIDANG DTP: KESINAMBUNGAN RABU (INTERNAL) & KAMIS (INDUSTRI) ── */}
                <div className="bg-white rounded-2xl border border-neutral-200 shadow-2xs overflow-hidden">
                    <div className="p-4 sm:p-5 border-b border-neutral-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                        <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                                <h2 className="text-sm sm:text-base font-bold text-neutral-900">
                                    Status Bidang Keahlian DTP
                                </h2>
                                <span className="text-xs font-mono font-bold px-2.5 py-0.5 rounded-full bg-neutral-100 text-neutral-700 border border-neutral-200 whitespace-nowrap shrink-0">
                                    {filteredMatrix.length} dari {bidangMatrix.length} Bidang
                                </span>
                            </div>
                            <p className="text-xs text-neutral-600 mt-0.5">
                                Pemetaan Guru Internal (Rabu), Mentor Industri (Kamis), siswa, modul, &amp; jurnal
                            </p>
                        </div>

                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                            <div className="grid grid-cols-2 md:hidden gap-2">
                                <select
                                    value={selectedAcademicYear}
                                    onChange={(e) => setSelectedAcademicYear(e.target.value)}
                                    className="h-10 px-3 rounded-xl border border-neutral-200 bg-white text-base font-semibold text-neutral-800 outline-none focus:border-[#D6001C]"
                                    aria-label="Filter tahun ajaran mobile"
                                >
                                    <option value="all">Semua Th. Ajaran</option>
                                    {availableAcademicYears.map((ay) => (
                                        <option key={ay} value={ay}>
                                            TA {ay}
                                        </option>
                                    ))}
                                </select>
                                <select
                                    value={selectedSemester}
                                    onChange={(e) => setSelectedSemester(e.target.value as 'all' | 'ganjil' | 'genap')}
                                    className="h-10 px-3 rounded-xl border border-neutral-200 bg-white text-base font-semibold text-neutral-800 outline-none focus:border-[#D6001C]"
                                    aria-label="Filter semester mobile"
                                >
                                    <option value="all">Semua Semester</option>
                                    <option value="ganjil">Sem. Ganjil</option>
                                    <option value="genap">Sem. Genap</option>
                                </select>
                                {availableAngkatans.length > 0 && (
                                    <select
                                        value={selectedAngkatan}
                                        onChange={(e) => setSelectedAngkatan(e.target.value)}
                                        className="h-10 px-3 rounded-xl border border-neutral-200 bg-white text-base font-semibold text-neutral-800 outline-none focus:border-[#D6001C]"
                                        aria-label="Filter angkatan mobile"
                                    >
                                        <option value="all">Semua Angkatan</option>
                                        {availableAngkatans.map((ang) => (
                                            <option key={ang} value={ang}>
                                                Angkatan {ang}
                                            </option>
                                        ))}
                                    </select>
                                )}
                                {subjects.length > 0 && (
                                    <select
                                        value={selectedBidang}
                                        onChange={(e) => setSelectedBidang(e.target.value)}
                                        className={clsx(
                                            'h-10 px-3 rounded-xl border border-neutral-200 bg-white text-base font-semibold text-neutral-800 outline-none focus:border-[#D6001C]',
                                            availableAngkatans.length === 0 && 'col-span-2'
                                        )}
                                        aria-label="Filter bidang mobile"
                                    >
                                        <option value="all">Semua Bidang</option>
                                        {subjects.map((sub) => (
                                            <option key={sub.id} value={String(sub.id)}>
                                                {sub.name}
                                            </option>
                                        ))}
                                    </select>
                                )}
                            </div>
                            <div className="relative flex-1 sm:w-52">
                                <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                <input
                                    type="text"
                                    placeholder="Cari bidang atau pengajar..."
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    className="w-full h-10 sm:h-9 pl-8.5 pr-3 text-base sm:text-xs border border-neutral-200 rounded-xl bg-neutral-50/60 focus:bg-white focus:outline-hidden focus:border-[#D6001C]"
                                />
                            </div>

                            <div className="flex items-center gap-1 p-1 bg-neutral-100 rounded-xl overflow-x-auto">
                                {(
                                    [
                                        { key: 'all', label: `Semua (${bidangMatrix.length})` },
                                        { key: 'ready', label: `Siap (${readyBidangCount})` },
                                        { key: 'attention', label: 'Perlu Lengkap' },
                                    ] as const
                                ).map((tab) => (
                                    <button
                                        key={tab.key}
                                        type="button"
                                        onClick={() => setSelectedTab(tab.key)}
                                        className={clsx(
                                            'px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer',
                                            selectedTab === tab.key
                                                ? 'bg-white text-neutral-900 shadow-2xs'
                                                : 'text-neutral-600 hover:text-neutral-900'
                                        )}
                                    >
                                        {tab.label}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>

                    {filteredMatrix.length === 0 ? (
                        <div className="py-12 text-center px-4">
                            <Layers className="w-7 h-7 text-neutral-300 mx-auto mb-2" />
                            <p className="text-xs font-medium text-neutral-600">
                                {searchQuery
                                    ? 'Tidak ada bidang yang cocok dengan pencarian Anda.'
                                    : 'Belum ada data bidang keahlian.'}
                            </p>
                        </div>
                    ) : (
                        <>
                            {/* Desktop Table */}
                            <div className="hidden md:block overflow-x-auto">
                                <table className="w-full min-w-[860px] text-left text-xs">
                                    <thead>
                                        <tr className="border-b border-neutral-100 bg-neutral-50/70 text-neutral-600 uppercase tracking-wider font-bold text-[11px] whitespace-nowrap">
                                            <th className="px-5 py-3 min-w-[180px]">Bidang DTP</th>
                                            <th className="px-3.5 py-3 min-w-[150px]">Guru Internal (Rabu)</th>
                                            <th className="px-3.5 py-3 min-w-[150px]">Mentor Industri (Kamis)</th>
                                            <th className="px-3.5 py-3 text-center">Siswa &amp; Hadir</th>
                                            <th className="px-3.5 py-3 text-center">Modul &amp; Jurnal</th>
                                            <th className="px-3.5 py-3 text-center">Status</th>
                                            <th className="px-5 py-3 text-right">Detail</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-neutral-100">
                                        {filteredMatrix.map((row) => {
                                            const meta = BIDANG_STATUS_META[row.status];
                                            return (
                                                <tr
                                                    key={row.id}
                                                    onClick={() => setSelectedBidangSheet(row)}
                                                    className="hover:bg-neutral-50/80 transition-colors cursor-pointer"
                                                >
                                                    <td className="px-5 py-3.5">
                                                        <div className="font-bold text-neutral-900 text-sm">
                                                            {row.name}
                                                        </div>
                                                        <span className="inline-block whitespace-nowrap text-[11px] font-mono text-neutral-500">
                                                            {row.code}
                                                        </span>
                                                    </td>
                                                    <td className="px-3.5 py-3.5">
                                                        <span
                                                            className={clsx(
                                                                'font-medium',
                                                                row.internalMentorName
                                                                    ? 'text-neutral-900'
                                                                    : 'text-neutral-400 italic'
                                                            )}
                                                        >
                                                            {row.internalMentorName || 'Belum ada'}
                                                        </span>
                                                    </td>
                                                    <td className="px-3.5 py-3.5">
                                                        <span
                                                            className={clsx(
                                                                'font-medium',
                                                                row.industryMentorName
                                                                    ? 'text-neutral-900'
                                                                    : 'text-neutral-400 italic'
                                                            )}
                                                        >
                                                            {row.industryMentorName || 'Belum ada'}
                                                        </span>
                                                    </td>
                                                    <td className="px-3.5 py-3.5 text-center font-mono whitespace-nowrap">
                                                        <span className="font-bold text-neutral-900">
                                                            {row.studentsCount}
                                                        </span>
                                                        <span className="text-neutral-400 mx-1">•</span>
                                                        <span className="text-neutral-700">
                                                            {row.avgAttendance !== null
                                                                ? `${row.avgAttendance}%`
                                                                : '—'}
                                                        </span>
                                                    </td>
                                                    <td className="px-3.5 py-3.5 text-center font-mono text-neutral-800 whitespace-nowrap">
                                                        {row.materialsCount} mdl • {row.journalsCount} jrn
                                                    </td>
                                                    <td className="px-3.5 py-3.5 text-center whitespace-nowrap">
                                                        <span
                                                            className={clsx(
                                                                'inline-flex items-center gap-1.5 text-[11px] font-semibold whitespace-nowrap',
                                                                meta.classes
                                                            )}
                                                        >
                                                            <span className={clsx('w-1.5 h-1.5 rounded-full', meta.dot)} />
                                                            {meta.label}
                                                        </span>
                                                    </td>
                                                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                                                        <span className="inline-flex items-center gap-1 text-xs font-bold text-[#D6001C] whitespace-nowrap">
                                                            <span>Tinjau</span>
                                                            <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                                                        </span>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>

                            {/* Mobile Cards: Native Tap -> Opens Bottom Sheet */}
                            <div className="md:hidden divide-y divide-neutral-100">
                                {filteredMatrix.map((row) => {
                                    const meta = BIDANG_STATUS_META[row.status];
                                    return (
                                        <button
                                            key={row.id}
                                            type="button"
                                            onClick={() => setSelectedBidangSheet(row)}
                                            className="w-full text-left p-4 hover:bg-neutral-50 active:bg-neutral-100/80 transition-colors space-y-2.5 cursor-pointer"
                                        >
                                            <div className="flex items-start justify-between gap-2">
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-1.5">
                                                        <span className="text-[11px] font-mono font-bold px-1.5 py-0.5 rounded bg-neutral-100 text-neutral-700 shrink-0">
                                                            {row.code}
                                                        </span>
                                                        <h3 className="text-sm font-bold text-neutral-900 truncate">
                                                            {row.name}
                                                        </h3>
                                                    </div>
                                                </div>
                                                <span
                                                    className={clsx(
                                                        'shrink-0 inline-flex items-center gap-1 text-[11px] font-semibold whitespace-nowrap',
                                                        meta.classes
                                                    )}
                                                >
                                                    <span className={clsx('w-1.5 h-1.5 rounded-full', meta.dot)} />
                                                    {meta.label}
                                                </span>
                                            </div>

                                            <div className="space-y-1 text-xs text-neutral-700">
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="text-neutral-500">Rabu (Internal):</span>
                                                    <span className="font-semibold text-neutral-900 truncate">
                                                        {row.internalMentorName || 'Belum ada'}
                                                    </span>
                                                </div>
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="text-neutral-500">Kamis (Industri):</span>
                                                    <span className="font-semibold text-neutral-900 truncate">
                                                        {row.industryMentorName || 'Belum ada'}
                                                    </span>
                                                </div>
                                            </div>

                                            <div className="flex items-center justify-between gap-2 pt-2 border-t border-neutral-100 text-xs font-mono text-neutral-600">
                                                <span>
                                                    {row.studentsCount} Siswa •{' '}
                                                    {row.avgAttendance !== null
                                                        ? `Hadir ${row.avgAttendance}%`
                                                        : 'Presensi —'}
                                                </span>
                                                <span className="text-[#D6001C] font-sans font-bold inline-flex items-center gap-0.5">
                                                    Detail <ChevronRight className="w-3.5 h-3.5" />
                                                </span>
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        </>
                    )}
                </div>

                {/* ── DUA PANEL PENDUKUNG BAWAH: PEMETAAN SISWA & JURNAL TERBARU (SEJAJAR PENUH) ── */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch">
                    {/* Sebaran Pemetaan Siswa (Istilah Sekolah) */}
                    <div className="lg:col-span-6 bg-white rounded-2xl border border-neutral-200 p-4 sm:p-5 shadow-2xs flex flex-col justify-between gap-3.5">
                        <div className="space-y-3.5">
                            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-neutral-100">
                                <div>
                                    <h3 className="text-sm font-bold text-neutral-900">
                                        Sebaran Kesiapan Siswa
                                    </h3>
                                    <p className="text-xs text-neutral-600 mt-0.5">
                                        Ringkasan capaian {studentMapping.total} peserta DTP
                                    </p>
                                </div>
                                <Link
                                    href="/students"
                                    className="text-xs font-semibold text-[#D6001C] hover:text-[#B50018] inline-flex items-center gap-0.5 shrink-0"
                                >
                                    <span>Semua Siswa</span>
                                    <ChevronRight className="w-3.5 h-3.5" />
                                </Link>
                            </div>

                            <div className="w-full h-2.5 rounded-full bg-neutral-100 overflow-hidden flex">
                                {fastPct > 0 && (
                                    <div style={{ width: `${fastPct}%` }} className="bg-emerald-600 h-full" />
                                )}
                                {middlePct > 0 && (
                                    <div style={{ width: `${middlePct}%` }} className="bg-neutral-700 h-full" />
                                )}
                                {slowPct > 0 && (
                                    <div style={{ width: `${slowPct}%` }} className="bg-[#D6001C] h-full" />
                                )}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                                <div className="p-3 rounded-xl bg-white border border-emerald-300 flex items-center justify-between">
                                    <span className="font-semibold text-emerald-800">Melampaui Target</span>
                                    <span className="font-mono font-bold text-emerald-700">
                                        {studentMapping.fast} ({fastPct}%)
                                    </span>
                                </div>
                                <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200 flex items-center justify-between">
                                    <span className="font-semibold text-neutral-800">Sesuai Target</span>
                                    <span className="font-mono font-bold text-neutral-900">
                                        {studentMapping.middle} ({middlePct}%)
                                    </span>
                                </div>
                                <div className="p-3 rounded-xl bg-white border border-red-300 flex items-center justify-between">
                                    <span className="font-semibold text-[#D6001C]">Perlu Pendampingan</span>
                                    <span className="font-mono font-bold text-[#D6001C]">
                                        {studentMapping.slow} ({slowPct}%)
                                    </span>
                                </div>
                                <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200 flex items-center justify-between">
                                    <span className="font-semibold text-neutral-600">Belum Dinilai</span>
                                    <span className="font-mono font-bold text-neutral-700">
                                        {studentMapping.unmapped}
                                    </span>
                                </div>
                            </div>
                        </div>

                        <div className="pt-3 border-t border-neutral-100 flex items-center justify-between text-xs text-neutral-600">
                            <span>Rasio terpetakan</span>
                            <Link
                                href="/reports"
                                className="font-semibold text-neutral-800 hover:text-[#D6001C] inline-flex items-center gap-0.5"
                            >
                                <span>Laporan Bidang</span>
                                <ChevronRight className="w-3.5 h-3.5" />
                            </Link>
                        </div>
                    </div>

                    {/* Jurnal Mengajar Terbaru Lintas Hari */}
                    <div className="lg:col-span-6 bg-white rounded-2xl border border-neutral-200 p-4 sm:p-5 shadow-2xs flex flex-col justify-between gap-3.5">
                        <div className="space-y-3.5">
                            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-neutral-100">
                                <div>
                                    <h3 className="text-sm font-bold text-neutral-900">
                                        Jurnal Mengajar Terbaru
                                    </h3>
                                    <p className="text-xs text-neutral-600 mt-0.5">
                                        Rekaman sesi Rabu (Internal) &amp; Kamis (Industri)
                                    </p>
                                </div>
                                <Link
                                    href="/jurnal/history"
                                    className="text-xs font-semibold text-[#D6001C] hover:text-[#B50018] inline-flex items-center gap-0.5 shrink-0"
                                >
                                    <span>Riwayat Jurnal</span>
                                    <ChevronRight className="w-3.5 h-3.5" />
                                </Link>
                            </div>

                            {recentJournals.length === 0 ? (
                                <div className="py-8 text-center space-y-1.5">
                                    <Clock className="w-6 h-6 text-neutral-300 mx-auto" />
                                    <p className="text-xs text-neutral-600">
                                        Belum ada jurnal sesi mengajar yang tercatat.
                                    </p>
                                </div>
                            ) : (
                                <div className="divide-y divide-neutral-100">
                                    {recentJournals.map((j) => {
                                        const wd = getJournalWeekdayFromEntry(j);
                                        const hadirCount = j.attendanceStats
                                            ? `${j.attendanceStats.hadir}/${j.attendanceStats.total} hadir`
                                            : null;
                                        return (
                                            <Link
                                                key={j.id}
                                                href={`/jurnal/history/${j.id}`}
                                                className="py-2.5 first:pt-1 last:pb-1 hover:bg-neutral-50/80 -mx-2 px-2 rounded-xl transition-colors flex items-center justify-between gap-3 group"
                                            >
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-1.5 flex-wrap">
                                                        <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-neutral-100 text-neutral-800">
                                                            {j.subject || 'DTP'}
                                                        </span>
                                                        {wd === 3 && (
                                                            <span className="text-[11px] font-semibold text-blue-700 inline-flex items-center gap-1">
                                                                <UserCheck className="w-3 h-3" /> Rabu
                                                            </span>
                                                        )}
                                                        {wd === 4 && (
                                                            <span className="text-[11px] font-semibold text-[#D6001C]">
                                                                Kamis
                                                            </span>
                                                        )}
                                                    </div>
                                                    <p className="text-xs sm:text-sm font-bold text-neutral-900 group-hover:text-[#D6001C] truncate mt-1">
                                                        {j.topic || 'Sesi Pembelajaran DTP'}
                                                    </p>
                                                    <p className="text-xs text-neutral-600 truncate">
                                                        {j.mentorName || 'Pengajar DTP'}
                                                        {hadirCount ? ` • ${hadirCount}` : ''}
                                                        {j.date ? ` • ${j.date}` : ''}
                                                    </p>
                                                </div>
                                                <ChevronRight className="w-4 h-4 text-neutral-400 group-hover:text-neutral-900 shrink-0" />
                                            </Link>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        <div className="pt-3 border-t border-neutral-100 flex items-center justify-between text-xs text-neutral-600">
                            <span>Total tercatat: {journalSummary.totalAll} sesi</span>
                            <Link
                                href="/attendance"
                                className="font-semibold text-neutral-800 hover:text-[#D6001C] inline-flex items-center gap-0.5"
                            >
                                <span>Rekap Presensi</span>
                                <ChevronRight className="w-3.5 h-3.5" />
                            </Link>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};
