'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import clsx from 'clsx';
import {
    Users,
    GraduationCap,
    Layers,
    Banknote,
    BookOpen,
    FileText,
    Loader2,
    Search,
    Clock,
    ChevronRight,
    Check,
    ArrowUpRight,
    UserPlus,
    FolderPlus,
    FileSpreadsheet,
} from 'lucide-react';
import { authService } from '@/services/authService';
import { authStorage } from '@/services/apiClient';
import { studentService } from '@/services/studentService';
import { userService } from '@/services/userService';
import { subjectService } from '@/services/subjectService';
import { materialService } from '@/services/materialService';
import { payrollService } from '@/services/payrollService';
import { journalService } from '@/services/journalService';
import { formatRupiah } from '@/utils/formatters';
import { getSafeAvatarUrl } from '@/utils/imageHelper';
import { SubjectDTO, AppUserDTO } from '@/types/api';
import { Student, Material, PayrollItem, JournalEntry } from '@/types';

interface SubjectMatrixRow {
    id: string;
    code: string;
    name: string;
    mentorName: string;
    mentorRole?: string;
    studentsCount: number;
    materialsCount: number;
    completionStatus: 'ready' | 'needs_students' | 'needs_mentor' | 'active';
}

interface ActivityItem {
    initials: string;
    name: string;
    time: string;
    subject: string;
    type: 'journal' | 'material' | 'payroll';
}

export const AdminDashboard: React.FC = () => {
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedTab, setSelectedTab] = useState<'all' | 'with-students' | 'ready'>('all');

    const [currentUser, setCurrentUser] = useState<AppUserDTO | null>(null);
    const [formattedDate, setFormattedDate] = useState<string>('');
    const [dayOfWeek, setDayOfWeek] = useState<number>(0);

    const isWednesday = dayOfWeek === 3;
    const isThursday = dayOfWeek === 4;

    const [stats, setStats] = useState({
        totalStudents: 0,
        fastCount: 0,
        middleCount: 0,
        slowCount: 0,
        unmappedCount: 0,
        totalMentors: 0,
        internalMentors: 0,
        industryMentors: 0,
        totalSubjects: 0,
        totalMaterials: 0,
        totalPayrollAmount: 0,
        pendingPayrollCount: 0,
        validatedPayrollCount: 0,
        paidPayrollCount: 0,
    });

    const [subjectMatrix, setSubjectMatrix] = useState<SubjectMatrixRow[]>([]);
    const [recentActivities, setRecentActivities] = useState<ActivityItem[]>([]);

    useEffect(() => {
        let isMounted = true;
        const localUser = authStorage.getUser();
        if (localUser) setCurrentUser(localUser);

        // Simulasi Hari KBM: Ditetapkan ke hari Rabu (Sesi Internal)
        const now = new Date();
        const diff = 3 - now.getDay();
        now.setDate(now.getDate() + diff);
        setDayOfWeek(3);
        setFormattedDate(
            now.toLocaleDateString('id-ID', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                year: 'numeric',
            })
        );

        async function fetchDashboardData() {
            setLoading(true);
            try {
                const [students, users, subjects, materials, payrolls, journals, liveUser] = await Promise.all([
                    studentService.getAll().catch(() => [] as Student[]),
                    userService.getAll().catch(() => [] as AppUserDTO[]),
                    subjectService.getAll().catch(() => [] as SubjectDTO[]),
                    materialService.getAll().catch(() => [] as Material[]),
                    payrollService.getPayrollList().catch(() => [] as PayrollItem[]),
                    journalService.getAll().catch(() => []),
                    authService.getCurrentUser().catch(() => null),
                ]);

                if (!isMounted) return;
                if (liveUser) setCurrentUser(liveUser);

                const studentList = (students || []).filter(
                    (s: Student) => !s.role || s.role === 'student' || s.role === 'siswa'
                );
                const totalStudents = studentList.length;
                const fastCount = studentList.filter((s) => s.kategori_mapping === 'fast').length;
                const middleCount = studentList.filter((s) => s.kategori_mapping === 'middle').length;
                const slowCount = studentList.filter((s) => s.kategori_mapping === 'slow').length;
                const unmappedCount = studentList.filter(
                    (s) => !s.kategori_mapping || s.kategori_mapping === 'belum_dipetakan'
                ).length;

                const internalMentors = users.filter((u) => u.role === 'internal_mentor').length;
                const industryMentors = users.filter((u) => u.role === 'industry_mentor').length;
                const totalMentors = internalMentors + industryMentors;
                const totalSubjects = subjects.length;
                const totalMaterials = materials.length;

                const totalPayrollAmount = payrolls.reduce(
                    (acc, p) => acc + (Number(p.total_honor) || Number(p.total) || Number(p.honor) || 0),
                    0
                );
                const pendingPayrollCount = payrolls.filter(
                    (p) => (p.status || 'pending').toLowerCase() === 'pending'
                ).length;
                const validatedPayrollCount = payrolls.filter((p) => {
                    const s = (p.status || '').toLowerCase();
                    return s === 'validated' || s === 'diverifikasi' || s === 'approved';
                }).length;
                const paidPayrollCount = payrolls.filter((p) => {
                    const s = (p.status || '').toLowerCase();
                    return s === 'paid' || s === 'dibayar';
                }).length;

                setStats({
                    totalStudents,
                    fastCount,
                    middleCount,
                    slowCount,
                    unmappedCount,
                    totalMentors,
                    internalMentors,
                    industryMentors,
                    totalSubjects,
                    totalMaterials,
                    totalPayrollAmount,
                    pendingPayrollCount,
                    validatedPayrollCount,
                    paidPayrollCount,
                });

                const matrix: SubjectMatrixRow[] = subjects.map((sub) => {
                    const assignedStudents = studentList.filter(
                        (s) => s.bidang_id === sub.id || s.subject?.toLowerCase() === sub.name?.toLowerCase()
                    ).length;
                    const assignedMaterials = materials.filter(
                        (m) => m.bidang_id === sub.id || m.subject?.toLowerCase() === sub.name?.toLowerCase()
                    ).length;
                    const bidangMaterial = materials.find((m) => m.bidang_id === sub.id);
                    const picUser = bidangMaterial?.pembuat_id
                        ? users.find((u) => u.id === bidangMaterial.pembuat_id)
                        : users.find((u) => u.bidang_id === sub.id);
                    const mentorName = picUser?.name || bidangMaterial?.teacherName || 'Belum Ditugaskan';
                    let completionStatus: 'ready' | 'needs_students' | 'needs_mentor' | 'active' = 'active';
                    if (!picUser && !bidangMaterial?.teacherName) completionStatus = 'needs_mentor';
                    else if (assignedStudents === 0) completionStatus = 'needs_students';
                    else if (assignedMaterials > 0 && assignedStudents > 0) completionStatus = 'ready';
                    return {
                        id: sub.id,
                        code: sub.code || 'DTP',
                        name: sub.name,
                        mentorName,
                        mentorRole:
                            picUser?.role === 'industry_mentor'
                                ? 'Industri'
                                : picUser?.role === 'internal_mentor'
                                ? 'Internal'
                                : undefined,
                        studentsCount: assignedStudents,
                        materialsCount: assignedMaterials,
                        completionStatus,
                    };
                });
                setSubjectMatrix(matrix);

                const activities: ActivityItem[] = (journals as JournalEntry[]).slice(0, 5).map((j: JournalEntry) => {
                    const name = j.mentorName || 'Pengajar DTP';
                    const initials = name
                        .split(' ')
                        .map((n: string) => n[0])
                        .slice(0, 2)
                        .join('')
                        .toUpperCase();
                    return {
                        initials: initials || 'DT',
                        name: `${name} — "${j.topic || 'Sesi Pembelajaran'}"`,
                        time: j.date || 'Hari ini',
                        subject: j.subject || 'DTP',
                        type: 'journal',
                    };
                });
                if (activities.length === 0 && materials.length > 0) {
                    materials.slice(0, 4).forEach((m) => {
                        const name = m.teacherName || 'Pengajar';
                        const initials = name
                            .split(' ')
                            .map((n: string) => n[0])
                            .slice(0, 2)
                            .join('')
                            .toUpperCase();
                        activities.push({
                            initials: initials || 'MD',
                            name: `${name} — "${m.title}"`,
                            time: m.date || 'Tersimpan',
                            subject: m.subject || 'DTP',
                            type: 'material',
                        });
                    });
                }
                setRecentActivities(activities);
            } finally {
                if (isMounted) setLoading(false);
            }
        }

        fetchDashboardData();
        return () => {
            isMounted = false;
        };
    }, []);

    const filteredMatrix = useMemo(() => {
        return subjectMatrix.filter((row) => {
            const matchesSearch =
                row.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                row.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
                row.mentorName.toLowerCase().includes(searchQuery.toLowerCase());
            if (!matchesSearch) return false;
            if (selectedTab === 'with-students') return row.studentsCount > 0;
            if (selectedTab === 'ready') return row.materialsCount > 0 && row.studentsCount > 0;
            return true;
        });
    }, [subjectMatrix, searchQuery, selectedTab]);

    const totalMappedBase = stats.totalStudents || 1;
    const fastPercent = Math.round((stats.fastCount / totalMappedBase) * 100);
    const middlePercent = Math.round((stats.middleCount / totalMappedBase) * 100);
    const slowPercent = Math.round((stats.slowCount / totalMappedBase) * 100);
    const unmappedPercent = Math.max(0, 100 - (fastPercent + middlePercent + slowPercent));

    const readySubjectsCount = subjectMatrix.filter((s) => s.completionStatus === 'ready').length;
    const readinessRate = subjectMatrix.length > 0 ? Math.round((readySubjectsCount / subjectMatrix.length) * 100) : 85;

    const adminName = currentUser?.nama_lengkap || currentUser?.name || 'Administrator DTP';

    if (loading) {
        return (
            <div className="w-full max-w-[1680px] mx-auto py-24 flex flex-col items-center justify-center gap-3">
                <Loader2 className="w-7 h-7 text-[#D6001C] animate-spin" />
                <p className="text-xs text-neutral-500 font-medium">Memuat data pusat kendali DTP...</p>
            </div>
        );
    }

    return (
        <div className="w-full max-w-[1680px] mx-auto px-3.5 sm:px-6 lg:px-7 2xl:px-8 pt-3.5 sm:pt-6 space-y-3.5 sm:space-y-6 pb-16 sm:pb-20">
            {/* ── 1. HEADER: Native Compact Top Section (Sejajar di Ujung Kanan) ── */}
            <div className="flex items-start justify-between gap-2.5 sm:gap-4 pb-2.5 sm:pb-3 border-b border-neutral-200/70">
                <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
                    <div className="w-8 h-8 sm:w-11 sm:h-11 rounded-full bg-neutral-100 overflow-hidden relative shrink-0 border border-neutral-200/80 shadow-2xs">
                        <Image
                            src={getSafeAvatarUrl(currentUser?.foto_profil, adminName)}
                            alt={adminName}
                            fill
                            className="object-cover"
                        />
                    </div>
                    <div className="min-w-0">
                        <h1 className="text-xs sm:text-2xl font-bold text-neutral-900 tracking-tight truncate leading-tight">
                            Halo, {adminName}
                        </h1>
                        <p className="text-[10px] sm:text-sm text-neutral-500 font-medium truncate mt-0.5">
                            Administrator Sistem • Pusat Kendali DTP
                        </p>
                    </div>
                </div>

                <div className="flex flex-col items-end text-right space-y-0.5 shrink-0">
                    <span className="text-[8px] sm:text-[10px] font-bold uppercase tracking-wider text-neutral-400 block font-mono">
                        Siklus Operasional DTP
                    </span>
                    <span className="text-[10px] sm:text-sm font-semibold text-neutral-800 block">
                        {formattedDate || 'Kamis, 14 November 2026'}
                    </span>
                    <div className="pt-0.5">
                        {isWednesday ? (
                            <span className="inline-flex items-center gap-1 sm:gap-1.5 h-6 sm:h-auto px-2 sm:px-3 py-0.5 sm:py-1 rounded-lg sm:rounded-xl bg-neutral-900 text-white text-[9px] sm:text-xs font-semibold shadow-2xs">
                                <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-[#D6001C] animate-pulse" />
                                <span className="sm:hidden">Sesi Internal</span>
                                <span className="hidden sm:inline">Sesi Guru Internal (Hari Ini)</span>
                            </span>
                        ) : isThursday ? (
                            <span className="inline-flex items-center gap-1 sm:gap-1.5 h-6 sm:h-auto px-2 sm:px-3 py-0.5 sm:py-1 rounded-lg sm:rounded-xl bg-emerald-600 text-white text-[9px] sm:text-xs font-semibold shadow-2xs">
                                <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-white animate-pulse" />
                                <span className="sm:hidden">Sesi Industri</span>
                                <span className="hidden sm:inline">Sesi Praktisi Industri (Hari Ini)</span>
                            </span>
                        ) : (
                            <span className="text-[9px] sm:text-xs font-medium text-neutral-400 block">
                                Rabu (Internal) • Kamis (Industri)
                            </span>
                        )}
                    </div>
                </div>
            </div>

            {/* ── 2. METRICS KPI STRIP (Compact & Uniform 2x2 on Mobile, 4-col on Desktop) ── */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-4">
                {/* Metric 1: Siswa Aktif */}
                <Link
                    href="/students"
                    className="bg-white rounded-2xl border border-neutral-200/80 p-2.5 sm:p-5 shadow-2xs flex flex-col justify-between space-y-1 sm:space-y-2 hover:border-neutral-300 transition-all group"
                >
                    <div className="flex items-center justify-between">
                        <span className="text-[10px] sm:text-xs font-semibold text-neutral-500 truncate">
                            <span className="sm:hidden">Siswa Aktif</span>
                            <span className="hidden sm:inline">Total Siswa Aktif</span>
                        </span>
                        <Users className="w-3.5 h-3.5 sm:w-5 sm:h-5 text-neutral-700 group-hover:text-[#D6001C] transition-colors shrink-0" />
                    </div>
                    <div>
                        <h3 className="text-base sm:text-3xl font-bold font-mono text-neutral-900 tracking-tight">
                            {stats.totalStudents} <span className="text-xs sm:text-base font-normal text-neutral-400 font-sans">Siswa</span>
                        </h3>
                        {/* Segmented bar */}
                        <div className="w-full bg-neutral-100 h-1 sm:h-1.5 rounded-full overflow-hidden mt-1.5 sm:mt-2.5 flex">
                            <div style={{ width: `${fastPercent}%` }} className="bg-[#D6001C] h-full" />
                            <div style={{ width: `${middlePercent}%` }} className="bg-neutral-800 h-full" />
                            <div style={{ width: `${slowPercent}%` }} className="bg-amber-500 h-full" />
                        </div>
                        <div className="flex items-center justify-between text-[9px] sm:text-[11px] text-neutral-400 mt-1 font-mono">
                            <span className="text-[#D6001C] font-semibold">{stats.fastCount} Fast</span>
                            <span>{stats.middleCount} Reg</span>
                            <span>{stats.slowCount} Rem</span>
                        </div>
                    </div>
                </Link>

                {/* Metric 2: Guru & Mentor */}
                <Link
                    href="/users"
                    className="bg-white rounded-2xl border border-neutral-200/80 p-2.5 sm:p-5 shadow-2xs flex flex-col justify-between space-y-1 sm:space-y-2 hover:border-neutral-300 transition-all group"
                >
                    <div className="flex items-center justify-between">
                        <span className="text-[10px] sm:text-xs font-semibold text-neutral-500 truncate">
                            <span className="sm:hidden">Pendidik</span>
                            <span className="hidden sm:inline">Tenaga Pendidik DTP</span>
                        </span>
                        <GraduationCap className="w-3.5 h-3.5 sm:w-5 sm:h-5 text-indigo-600 group-hover:text-[#D6001C] transition-colors shrink-0" />
                    </div>
                    <div>
                        <h3 className="text-base sm:text-3xl font-bold font-mono text-neutral-900 tracking-tight">
                            {stats.totalMentors} <span className="text-xs sm:text-base font-normal text-neutral-400 font-sans">Orang</span>
                        </h3>
                        <div className="flex items-center gap-1 sm:gap-2 mt-1 sm:mt-2.5">
                            <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-indigo-500 shrink-0" />
                            <span className="text-[9px] sm:text-xs font-semibold text-neutral-700 truncate">
                                {stats.internalMentors} Internal • {stats.industryMentors} Industri
                            </span>
                        </div>
                        <p className="text-[9px] text-neutral-400 mt-1 font-mono hidden sm:block">
                            Pendampingan intensif &amp; praktisi
                        </p>
                    </div>
                </Link>

                {/* Metric 3: Bidang Keahlian */}
                <Link
                    href="/planner"
                    className="bg-white rounded-2xl border border-neutral-200/80 p-2.5 sm:p-5 shadow-2xs flex flex-col justify-between space-y-1 sm:space-y-2 hover:border-neutral-300 transition-all group"
                >
                    <div className="flex items-center justify-between">
                        <span className="text-[10px] sm:text-xs font-semibold text-neutral-500 truncate">
                            <span className="sm:hidden">Bidang</span>
                            <span className="hidden sm:inline">Bidang Keahlian</span>
                        </span>
                        <Layers className="w-3.5 h-3.5 sm:w-5 sm:h-5 text-purple-600 group-hover:text-[#D6001C] transition-colors shrink-0" />
                    </div>
                    <div>
                        <h3 className="text-base sm:text-3xl font-bold font-mono text-neutral-900 tracking-tight">
                            {stats.totalSubjects} <span className="text-xs sm:text-base font-normal text-neutral-400 font-sans">Bidang</span>
                        </h3>
                        <div className="flex items-center gap-1 sm:gap-2 mt-1 sm:mt-2.5">
                            <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-purple-500 shrink-0" />
                            <span className="text-[9px] sm:text-xs font-semibold text-neutral-700 truncate">
                                {stats.totalMaterials} Modul Ajar
                            </span>
                        </div>
                        <p className="text-[9px] text-neutral-400 mt-1 font-mono hidden sm:block">
                            Tingkat kesiapan {readinessRate}%
                        </p>
                    </div>
                </Link>

                {/* Metric 4: Alokasi Honorarium */}
                <Link
                    href="/payroll"
                    className="bg-white rounded-2xl border border-neutral-200/80 p-2.5 sm:p-5 shadow-2xs flex flex-col justify-between space-y-1 sm:space-y-2 hover:border-neutral-300 transition-all group"
                >
                    <div className="flex items-center justify-between">
                        <span className="text-[10px] sm:text-xs font-semibold text-neutral-500 truncate">
                            <span className="sm:hidden">Honorarium</span>
                            <span className="hidden sm:inline">Alokasi Honor Industri</span>
                        </span>
                        <Banknote className="w-3.5 h-3.5 sm:w-5 sm:h-5 text-emerald-600 group-hover:text-[#D6001C] transition-colors shrink-0" />
                    </div>
                    <div>
                        <h3 className="text-xs sm:text-3xl font-bold font-mono text-neutral-900 tracking-tight truncate">
                            <span className="sm:hidden">Rp {(stats.totalPayrollAmount / 1000).toLocaleString('id-ID')}rb</span>
                            <span className="hidden sm:inline">{formatRupiah(stats.totalPayrollAmount)}</span>
                        </h3>
                        <div className="flex items-center gap-1 sm:gap-2 mt-1 sm:mt-2.5">
                            <span className={clsx(
                                "w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full shrink-0",
                                stats.pendingPayrollCount > 0 ? "bg-amber-500" : "bg-emerald-500"
                            )} />
                            <span className="text-[9px] sm:text-xs font-semibold text-neutral-700 truncate">
                                {stats.pendingPayrollCount > 0 ? `${stats.pendingPayrollCount} Menunggu` : 'Semua Tervalidasi'}
                            </span>
                        </div>
                        <p className="text-[9px] text-neutral-400 mt-1 font-mono hidden sm:block">
                            {stats.paidPayrollCount} sesi telah dibayarkan
                        </p>
                    </div>
                </Link>
            </div>

            {/* ── 3. CORE OPERATIONAL PANELS (2-Column Balanced Grid) ── */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-6">
                {/* Left Panel (6 cols): Klasifikasi Talenta Siswa */}
                <div className="lg:col-span-6 bg-white rounded-2xl border border-neutral-200/80 p-3.5 sm:p-5 shadow-2xs flex flex-col justify-between">
                    <div>
                        <div className="flex items-center justify-between pb-3 border-b border-neutral-100">
                            <div>
                                <h3 className="text-xs sm:text-sm font-bold text-neutral-900 tracking-tight">
                                    Klasifikasi Talenta Siswa DTP
                                </h3>
                                <p className="text-[10px] sm:text-xs text-neutral-500">
                                    Distribusi pemetaan talenta {stats.totalStudents} siswa aktif
                                </p>
                            </div>
                            <Link
                                href="/students"
                                className="text-[11px] sm:text-xs font-semibold text-neutral-600 hover:text-[#D6001C] inline-flex items-center gap-1 transition-colors"
                            >
                                <span>Monitoring</span>
                                <ChevronRight className="w-3.5 h-3.5" />
                            </Link>
                        </div>

                        {/* Segmented Distribution Bar */}
                        <div className="w-full h-2.5 sm:h-3 rounded-full overflow-hidden flex bg-neutral-100 my-3.5">
                            <div
                                style={{ width: `${fastPercent}%` }}
                                className="bg-[#D6001C] h-full transition-all duration-500"
                                title={`Fast Track: ${stats.fastCount} siswa`}
                            />
                            <div
                                style={{ width: `${middlePercent}%` }}
                                className="bg-neutral-800 h-full transition-all duration-500"
                                title={`Reguler: ${stats.middleCount} siswa`}
                            />
                            <div
                                style={{ width: `${slowPercent}%` }}
                                className="bg-amber-500 h-full transition-all duration-500"
                                title={`Remedial: ${stats.slowCount} siswa`}
                            />
                        </div>

                        {/* 3 Streamlined Rows */}
                        <div className="space-y-2 sm:space-y-2.5">
                            {/* Fast Track */}
                            <div className="flex items-center justify-between text-xs py-1.5 border-b border-neutral-100">
                                <div className="flex items-center gap-2 sm:gap-2.5">
                                    <span className="w-2 sm:w-2.5 h-2 sm:h-2.5 rounded-full bg-[#D6001C] shrink-0" />
                                    <div>
                                        <span className="font-bold text-neutral-900 block text-xs">Fast Track</span>
                                        <span className="text-[10px] sm:text-[11px] text-neutral-500">Portofolio industri &amp; persiapan lomba</span>
                                    </div>
                                </div>
                                <div className="text-right">
                                    <span className="font-mono font-bold text-neutral-900 text-xs sm:text-sm">{stats.fastCount} Siswa</span>
                                    <span className="text-[10px] sm:text-[11px] text-neutral-400 font-mono block">({fastPercent}%)</span>
                                </div>
                            </div>

                            {/* Reguler */}
                            <div className="flex items-center justify-between text-xs py-1.5 border-b border-neutral-100">
                                <div className="flex items-center gap-2 sm:gap-2.5">
                                    <span className="w-2 sm:w-2.5 h-2 sm:h-2.5 rounded-full bg-neutral-800 shrink-0" />
                                    <div>
                                        <span className="font-bold text-neutral-900 block text-xs">Reguler</span>
                                        <span className="text-[10px] sm:text-[11px] text-neutral-500">Standar kompetensi kurikulum kejuruan</span>
                                    </div>
                                </div>
                                <div className="text-right">
                                    <span className="font-mono font-bold text-neutral-900 text-xs sm:text-sm">{stats.middleCount} Siswa</span>
                                    <span className="text-[10px] sm:text-[11px] text-neutral-400 font-mono block">({middlePercent}%)</span>
                                </div>
                            </div>

                            {/* Remedial */}
                            <div className="flex items-center justify-between text-xs py-1.5">
                                <div className="flex items-center gap-2 sm:gap-2.5">
                                    <span className="w-2 sm:w-2.5 h-2 sm:h-2.5 rounded-full bg-amber-500 shrink-0" />
                                    <div>
                                        <span className="font-bold text-neutral-900 block text-xs">Remedial</span>
                                        <span className="text-[10px] sm:text-[11px] text-neutral-500">Pendampingan khusus teori &amp; algoritma</span>
                                    </div>
                                </div>
                                <div className="text-right">
                                    <span className="font-mono font-bold text-neutral-900 text-xs sm:text-sm">{stats.slowCount} Siswa</span>
                                    <span className="text-[10px] sm:text-[11px] text-neutral-400 font-mono block">({slowPercent}%)</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="pt-2.5 mt-2.5 border-t border-neutral-100 flex items-center justify-between text-[10px] sm:text-[11px]">
                        {stats.unmappedCount > 0 ? (
                            <>
                                <span className="text-neutral-500">Belum dipetakan:</span>
                                <span className="font-bold text-[#D6001C] font-mono">
                                    {stats.unmappedCount} Siswa ({unmappedPercent}%)
                                </span>
                            </>
                        ) : (
                            <>
                                <span className="text-neutral-500">Status Pemetaan:</span>
                                <span className="font-semibold text-emerald-700 font-mono">100% Terpetakan</span>
                            </>
                        )}
                    </div>
                </div>

                {/* Right Panel (6 cols): Siklus Sesi KBM & Payroll */}
                <div className="lg:col-span-6 bg-white rounded-2xl border border-neutral-200/80 p-3.5 sm:p-5 shadow-2xs flex flex-col justify-between">
                    <div>
                        <div className="flex items-center justify-between pb-3 border-b border-neutral-100">
                            <div>
                                <h3 className="text-xs sm:text-sm font-bold text-neutral-900 tracking-tight">
                                    Siklus Sesi KBM &amp; Honorarium
                                </h3>
                                <p className="text-[10px] sm:text-xs text-neutral-500">
                                    Jadwal rutin mingguan DTP &amp; status verifikasi honor
                                </p>
                            </div>
                            <Link
                                href="/payroll"
                                className="text-[11px] sm:text-xs font-semibold text-neutral-600 hover:text-[#D6001C] inline-flex items-center gap-1 transition-colors"
                            >
                                <span>Payroll</span>
                                <ChevronRight className="w-3.5 h-3.5" />
                            </Link>
                        </div>

                        {/* 2 Clean Schedule Rows */}
                        <div className="space-y-2 sm:space-y-2.5 my-3.5">
                            {/* Sesi Rabu */}
                            <div className={clsx(
                                "p-2.5 sm:p-3 rounded-xl border transition-all flex items-center justify-between",
                                isWednesday
                                    ? "bg-neutral-50 border-neutral-900 ring-1 ring-neutral-900/10"
                                    : "bg-neutral-50/60 border-neutral-200/70"
                            )}>
                                <div className="flex items-center gap-2.5 sm:gap-3">
                                    <span className="text-[9px] sm:text-[10px] font-bold font-mono px-2 py-0.5 rounded bg-neutral-200/80 text-neutral-800 shrink-0">
                                        RABU
                                    </span>
                                    <div>
                                        <div className="text-xs font-bold text-neutral-900">
                                            Guru Internal — Teori &amp; Fondasi
                                        </div>
                                        <div className="text-[10px] sm:text-[11px] text-neutral-500 font-mono">
                                            07:30 - 15:30 WIB • {stats.internalMentors} Guru Pembina
                                        </div>
                                    </div>
                                </div>
                                {isWednesday && (
                                    <span className="inline-flex items-center gap-1 text-[9px] sm:text-[10px] font-bold text-[#D6001C] shrink-0 font-mono bg-red-50 border border-red-200/60 px-2 py-0.5 rounded-full">
                                        <span className="w-1.5 h-1.5 rounded-full bg-[#D6001C] animate-pulse" /> Hari Ini
                                    </span>
                                )}
                            </div>

                            {/* Sesi Kamis */}
                            <div className={clsx(
                                "p-2.5 sm:p-3 rounded-xl border transition-all flex items-center justify-between",
                                isThursday
                                    ? "bg-emerald-50/50 border-emerald-600/70 ring-1 ring-emerald-600/10"
                                    : "bg-neutral-50/60 border-neutral-200/70"
                            )}>
                                <div className="flex items-center gap-2.5 sm:gap-3">
                                    <span className="text-[9px] sm:text-[10px] font-bold font-mono px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 shrink-0">
                                        KAMIS
                                    </span>
                                    <div>
                                        <div className="text-xs font-bold text-neutral-900">
                                            Mentor Industri — Praktik Riil
                                        </div>
                                        <div className="text-[10px] sm:text-[11px] text-neutral-500 font-mono">
                                            07:30 - 15:30 WIB • {stats.industryMentors} Praktisi Industri
                                        </div>
                                    </div>
                                </div>
                                {isThursday && (
                                    <span className="inline-flex items-center gap-1 text-[9px] sm:text-[10px] font-bold text-emerald-700 shrink-0 font-mono bg-emerald-50 border border-emerald-200/60 px-2 py-0.5 rounded-full">
                                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" /> Hari Ini
                                    </span>
                                )}
                            </div>
                        </div>

                        {/* Honorarium Status Row */}
                        <div className="bg-neutral-50/80 rounded-xl p-2.5 sm:p-3 border border-neutral-200/70">
                            <div className="flex items-center justify-between mb-1.5">
                                <span className="text-[10px] sm:text-[11px] font-medium text-neutral-500">
                                    Total Alokasi Honor Praktisi
                                </span>
                                <span className="text-xs sm:text-sm font-bold font-mono text-neutral-900">
                                    {formatRupiah(stats.totalPayrollAmount)}
                                </span>
                            </div>
                            <div className="flex items-center gap-1.5 text-[9px] sm:text-[10px] font-mono text-neutral-600">
                                <span className="px-2 py-0.5 rounded-full bg-white border border-neutral-200">
                                    {stats.pendingPayrollCount} Menunggu
                                </span>
                                <span className="px-2 py-0.5 rounded-full bg-white border border-neutral-200">
                                    {stats.validatedPayrollCount} Tervalidasi
                                </span>
                                <span className="px-2 py-0.5 rounded-full bg-white border border-neutral-200 text-emerald-700 font-semibold">
                                    {stats.paidPayrollCount} Dibayar
                                </span>
                            </div>
                        </div>
                    </div>

                    <div className="pt-2.5 mt-2.5 border-t border-neutral-100 flex items-center justify-between text-[10px] sm:text-[11px] text-neutral-500">
                        <span>Siklus Pembinaan DTP</span>
                        <span className="font-bold text-neutral-800 font-mono">SMK Telkom Sidoarjo</span>
                    </div>
                </div>
            </div>

            {/* ── 4. SECTION 2: BIDANG KEAHLIAN & PINTASAN CEPAT / AKTIVITAS ── */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-6">
                {/* Master Table of Bidang Keahlian (8 cols) */}
                <div className="lg:col-span-8 bg-white rounded-2xl border border-neutral-200/80 shadow-2xs overflow-hidden flex flex-col justify-between">
                    <div>
                        {/* Toolbar Header */}
                        <div className="p-3.5 sm:p-5 border-b border-neutral-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex items-center gap-2">
                                <h2 className="text-xs sm:text-base font-bold text-neutral-900 tracking-tight">
                                    Bidang Keahlian DTP
                                </h2>
                                <span className="text-[10px] sm:text-[11px] font-mono px-2 py-0.5 rounded-full bg-neutral-100 text-neutral-700 border border-neutral-200/70 font-semibold">
                                    {filteredMatrix.length} Bidang
                                </span>
                            </div>

                            <div className="flex items-center gap-2">
                                {/* Search */}
                                <div className="relative flex-1 sm:flex-initial">
                                    <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                                    <input
                                        type="text"
                                        placeholder="Cari bidang / mentor..."
                                        value={searchQuery}
                                        onChange={(e) => setSearchQuery(e.target.value)}
                                        className="w-full sm:w-44 h-8 pl-8 pr-2.5 text-xs border border-neutral-200 rounded-xl bg-neutral-50/60 focus:bg-white focus:outline-hidden focus:border-[#D6001C] transition-all placeholder:text-neutral-400"
                                    />
                                </div>

                                <Link
                                    href="/planner"
                                    className="h-8 px-3 rounded-xl text-xs font-semibold bg-neutral-900 hover:bg-[#D6001C] text-white inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                                >
                                    <span>Kelola</span>
                                    <ArrowUpRight className="w-3 h-3" />
                                </Link>
                            </div>
                        </div>

                        {/* Filter pills */}
                        <div className="px-3.5 sm:px-5 py-2 bg-neutral-50/70 border-b border-neutral-100 flex items-center gap-1.5 overflow-x-auto">
                            <button
                                type="button"
                                onClick={() => setSelectedTab('all')}
                                className={clsx(
                                    "h-6 px-3 rounded-full text-[11px] font-semibold transition-all cursor-pointer shrink-0",
                                    selectedTab === 'all'
                                        ? "bg-neutral-900 text-white"
                                        : "text-neutral-600 hover:bg-neutral-200/70"
                                )}
                            >
                                Semua ({subjectMatrix.length})
                            </button>
                            <button
                                type="button"
                                onClick={() => setSelectedTab('with-students')}
                                className={clsx(
                                    "h-6 px-3 rounded-full text-[11px] font-semibold transition-all cursor-pointer shrink-0",
                                    selectedTab === 'with-students'
                                        ? "bg-neutral-900 text-white"
                                        : "text-neutral-600 hover:bg-neutral-200/70"
                                )}
                            >
                                Ada Siswa
                            </button>
                            <button
                                type="button"
                                onClick={() => setSelectedTab('ready')}
                                className={clsx(
                                    "h-6 px-3 rounded-full text-[11px] font-semibold transition-all cursor-pointer shrink-0",
                                    selectedTab === 'ready'
                                        ? "bg-neutral-900 text-white"
                                        : "text-neutral-600 hover:bg-neutral-200/70"
                                )}
                            >
                                Siap Pembelajaran
                            </button>
                        </div>

                        {/* Desktop Table View (hidden md:table) */}
                        <div className="hidden md:block overflow-x-auto">
                            {filteredMatrix.length === 0 ? (
                                <div className="py-12 text-center">
                                    <Layers className="w-7 h-7 text-neutral-300 mx-auto mb-2" />
                                    <p className="text-xs text-neutral-400">
                                        {searchQuery ? 'Tidak ada bidang yang cocok.' : 'Belum ada data bidang keahlian.'}
                                    </p>
                                </div>
                            ) : (
                                <table className="w-full text-left text-xs">
                                    <thead>
                                        <tr className="border-b border-neutral-100 bg-neutral-50/40 text-neutral-400 uppercase tracking-wider font-bold text-[10px] font-mono">
                                            <th className="px-4 py-3">Bidang Keahlian</th>
                                            <th className="px-3.5 py-3">Pengajar Pembina</th>
                                            <th className="px-3.5 py-3 text-center">Siswa</th>
                                            <th className="px-3.5 py-3 text-center">Modul</th>
                                            <th className="px-3.5 py-3 text-center">Status</th>
                                            <th className="px-4 py-3 text-right">Aksi</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-neutral-100">
                                        {filteredMatrix.map((row) => (
                                            <tr key={row.id} className="hover:bg-neutral-50/70 transition-colors">
                                                <td className="px-4 py-3">
                                                    <div className="font-bold text-neutral-900 text-xs sm:text-sm">{row.name}</div>
                                                    <div className="text-[11px] text-neutral-400 font-mono">{row.code}</div>
                                                </td>
                                                <td className="px-3.5 py-3">
                                                    <div className="text-neutral-800 font-medium text-xs truncate max-w-[170px]">
                                                        {row.mentorName}
                                                    </div>
                                                    {row.mentorRole && (
                                                        <span className="text-[10px] text-neutral-400 font-mono block">
                                                            Mentor {row.mentorRole}
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="px-3.5 py-3 text-center font-mono font-bold text-neutral-800 text-xs sm:text-sm">
                                                    {row.studentsCount}
                                                </td>
                                                <td className="px-3.5 py-3 text-center font-mono font-bold text-neutral-800 text-xs sm:text-sm">
                                                    {row.materialsCount}
                                                </td>
                                                <td className="px-3.5 py-3 text-center">
                                                    {row.completionStatus === 'ready' ? (
                                                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200/60 px-2 py-0.5 rounded-full">
                                                            <Check className="w-3 h-3 text-emerald-600" /> Siap
                                                        </span>
                                                    ) : row.completionStatus === 'needs_mentor' ? (
                                                        <span className="inline-flex text-[11px] font-bold text-red-700 bg-red-50 border border-red-200/60 px-2 py-0.5 rounded-full">
                                                            Butuh Mentor
                                                        </span>
                                                    ) : (
                                                        <span className="inline-flex text-[11px] font-bold text-neutral-600 bg-neutral-100 border border-neutral-200/60 px-2 py-0.5 rounded-full">
                                                            Aktif
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="px-4 py-3 text-right">
                                                    <Link
                                                        href={`/planner?subjectId=${row.id}`}
                                                        className="inline-flex items-center gap-1 text-xs font-semibold text-neutral-600 hover:text-[#D6001C] transition-colors"
                                                    >
                                                        Detail <ChevronRight className="w-3.5 h-3.5" />
                                                    </Link>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            )}
                        </div>

                        {/* Mobile Dense List (block md:hidden) */}
                        <div className="block md:hidden divide-y divide-neutral-100">
                            {filteredMatrix.length === 0 ? (
                                <div className="py-8 text-center text-xs text-neutral-400">
                                    {searchQuery ? 'Tidak ada bidang yang cocok.' : 'Belum ada data bidang.'}
                                </div>
                            ) : (
                                filteredMatrix.map((row) => (
                                    <Link
                                        key={row.id}
                                        href={`/planner?subjectId=${row.id}`}
                                        className="block p-3 hover:bg-neutral-50 active:bg-neutral-100/80 transition-colors"
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-1.5">
                                                    <span className="text-[9px] font-bold font-mono px-1.5 py-0.2 rounded bg-neutral-100 text-neutral-700">
                                                        {row.code}
                                                    </span>
                                                    <p className="font-bold text-neutral-900 text-xs truncate">
                                                        {row.name}
                                                    </p>
                                                </div>
                                                <p className="text-[10px] text-neutral-500 truncate mt-0.5">
                                                    {row.mentorName} {row.mentorRole ? `• ${row.mentorRole}` : ''}
                                                </p>
                                            </div>
                                            <div className="flex items-center gap-2 shrink-0">
                                                {row.completionStatus === 'ready' ? (
                                                    <span className="text-[9px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded-full">
                                                        Siap
                                                    </span>
                                                ) : row.completionStatus === 'needs_mentor' ? (
                                                    <span className="text-[9px] font-bold text-red-700 bg-red-50 px-1.5 py-0.5 rounded-full">
                                                        Butuh Mentor
                                                    </span>
                                                ) : (
                                                    <span className="text-[9px] font-bold text-neutral-600 bg-neutral-100 px-1.5 py-0.5 rounded-full">
                                                        Aktif
                                                    </span>
                                                )}
                                                <ChevronRight className="w-3.5 h-3.5 text-neutral-300" />
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-3 mt-1.5 pt-1.5 border-t border-neutral-100 text-[10px] text-neutral-500 font-mono">
                                            <span>{row.studentsCount} Siswa</span>
                                            <span>•</span>
                                            <span>{row.materialsCount} Modul Ajar</span>
                                        </div>
                                    </Link>
                                ))
                            )}
                        </div>
                    </div>

                    <div className="p-3 sm:p-4 bg-neutral-50/50 border-t border-neutral-100 flex items-center justify-between text-[10px] sm:text-[11px] text-neutral-500">
                        <span>Total {subjectMatrix.length} Bidang Keahlian</span>
                        <Link
                            href="/planner"
                            className="font-semibold text-neutral-700 hover:text-[#D6001C] inline-flex items-center gap-1 transition-colors"
                        >
                            <span>Buka Silabus &amp; Kurikulum</span>
                            <ChevronRight className="w-3 h-3" />
                        </Link>
                    </div>
                </div>

                {/* Right Column: Pintasan Cepat & Aktivitas Terkini (4 cols) */}
                <div className="lg:col-span-4 space-y-3.5 sm:space-y-4 flex flex-col justify-between">
                    {/* Pintasan Cepat */}
                    <div className="bg-white rounded-2xl border border-neutral-200/80 p-3.5 sm:p-4 shadow-2xs">
                        <h3 className="text-[10px] sm:text-xs font-bold text-neutral-900 uppercase tracking-wider mb-2.5 font-mono">
                            Pintasan Cepat
                        </h3>
                        <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
                            {[
                                { href: '/users', label: 'Kelola Akun', icon: UserPlus },
                                { href: '/planner', label: 'Master Bidang', icon: FolderPlus },
                                { href: '/payroll', label: 'Rekap Payroll', icon: FileSpreadsheet },
                                { href: '/materials', label: 'Modul Ajar', icon: BookOpen },
                                { href: '/students', label: 'Data Siswa', icon: Users },
                                { href: '/reports', label: 'Laporan DTP', icon: FileText },
                            ].map(({ href, label, icon: Icon }) => (
                                <Link
                                    key={href}
                                    href={href}
                                    className="p-2 sm:p-2.5 rounded-xl border border-neutral-100 hover:border-neutral-300 hover:bg-neutral-50/50 transition-all flex items-center gap-2 group cursor-pointer"
                                >
                                    <Icon className="w-3.5 h-3.5 text-neutral-500 group-hover:text-[#D6001C] transition-colors shrink-0" />
                                    <span className="text-[11px] sm:text-xs font-semibold text-neutral-700 group-hover:text-neutral-900 transition-colors truncate">
                                        {label}
                                    </span>
                                </Link>
                            ))}
                        </div>
                    </div>

                    {/* Log Aktivitas Terkini */}
                    <div className="bg-white rounded-2xl border border-neutral-200/80 p-3.5 sm:p-4 shadow-2xs flex-1 flex flex-col justify-between">
                        <div>
                            <div className="flex items-center justify-between mb-2.5">
                                <h3 className="text-[10px] sm:text-xs font-bold text-neutral-900 uppercase tracking-wider font-mono">
                                    Aktivitas Terkini
                                </h3>
                                <Link
                                    href="/jurnal/history"
                                    className="text-[10px] sm:text-[11px] font-semibold text-neutral-500 hover:text-[#D6001C] transition-colors"
                                >
                                    Semua
                                </Link>
                            </div>

                            {recentActivities.length === 0 ? (
                                <div className="py-6 text-center">
                                    <Clock className="w-5 h-5 text-neutral-300 mx-auto mb-1.5" />
                                    <p className="text-[11px] text-neutral-400">Belum ada aktivitas tercatat.</p>
                                </div>
                            ) : (
                                <div className="space-y-2.5">
                                    {recentActivities.slice(0, 4).map((act, i) => (
                                        <div key={i} className="flex items-start gap-2">
                                            <div className="w-6 h-6 rounded-full bg-neutral-100 border border-neutral-200 flex items-center justify-center font-mono font-bold text-[9px] text-neutral-700 shrink-0">
                                                {act.initials}
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <p className="text-[11px] font-semibold text-neutral-800 truncate leading-snug">
                                                    {act.name}
                                                </p>
                                                <p className="text-[9px] text-neutral-400 font-mono mt-0.5">
                                                    {act.time} • {act.subject}
                                                </p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        <div className="pt-3 border-t border-neutral-100 mt-3 flex items-center justify-between text-[10px] text-neutral-400 font-mono">
                            <span>Siklus: Rabu &amp; Kamis</span>
                            <span className="text-neutral-700 font-bold">SMK Telkom</span>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};
