'use client';

import { useState, useEffect, useRef } from 'react';
import {
    Search,
    TrendingUp,
    AlertTriangle,
    Clock,
    CheckCircle2,
    Loader2,
    Users,
    ChevronRight,
    ChevronDown,
    Check,
    SlidersHorizontal,
    X,
} from 'lucide-react';
import clsx from 'clsx';
import Link from 'next/link';
import Image from 'next/image';
import { studentService } from '@/services/studentService';
import { analyzeStudent, StudentAnalysis } from '@/utils/studentLogic';
import { Student } from '@/types';
import { EmptyState } from '@/components/ui/EmptyState';
import { getSafeAvatarUrl } from '@/utils/imageHelper';
import { authStorage } from '@/services/authService';
import { useSidebar } from '@/components/SidebarContext';

export default function StudentMappingPage() {
    const { userRole } = useSidebar();
    const [students, setStudents] = useState<(Student & StudentAnalysis)[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [filter, setFilter] = useState<'All' | 'Fast' | 'Middle' | 'Slow'>('All');
    const [search, setSearch] = useState('');
    const [isFilterDropdownOpen, setIsFilterDropdownOpen] = useState(false);
    const filterDropdownRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (filterDropdownRef.current && !filterDropdownRef.current.contains(event.target as Node)) {
                setIsFilterDropdownOpen(false);
            }
        }
        document.addEventListener('mousedown', handleClickOutside);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, []);

    useEffect(() => {
        let isMounted = true;
        const currentUser = authStorage.getUser();
        studentService.getAll().then((raw) => {
            if (isMounted) {
                // Pastikan hanya role siswa yang masuk ke dalam pemetaan talenta
                let onlyStudents = raw.filter((s) => {
                    const roleStr = String(s.role || '').toLowerCase();
                    return roleStr === 'student' || roleStr === 'siswa';
                });
                const currentRoleStr = String(currentUser?.role || '');
                const isIndustry = userRole === 'industry_mentor' || currentRoleStr === 'pengajar_industri';
                const isInternal = userRole === 'internal_mentor' || currentRoleStr === 'pengajar_internal';

                if (isIndustry) {
                    onlyStudents = onlyStudents.filter((s) => (s.subject && s.subject.toLowerCase().includes('fiber')) || s.bidang_id === '01a1b2a9-cf99-713a-a3f6-7f64765b1ac4' || (currentUser?.bidang_id && s.bidang_id === currentUser.bidang_id));
                } else if (isInternal) {
                    onlyStudents = onlyStudents.filter((s) => (s.subject && s.subject.toLowerCase().includes('jaringan')) || s.bidang_id === '01a1c62b-44b5-72bb-90ec-71ded955a6ce' || (currentUser?.bidang_id && s.bidang_id === currentUser.bidang_id));
                } else if (currentUser && currentUser.bidang_id && (currentRoleStr === 'mentor' || currentRoleStr === 'pengajar_internal' || currentRoleStr === 'pengajar_industri')) {
                    onlyStudents = onlyStudents.filter((s) => s.bidang_id === currentUser.bidang_id);
                }
                const analyzed = onlyStudents.map((student) => {
                    const analysis = analyzeStudent(student);
                    return { ...student, ...analysis };
                });
                setStudents(analyzed);
                setIsLoading(false);
            }
        });
        return () => {
            isMounted = false;
        };
    }, [userRole]);

    // Filter Logic
    const filteredStudents = students.filter((student) => {
        const matchesFilter =
            filter === 'All'
                ? true
                : (student.category || '').toLowerCase() === filter.toLowerCase();

        const matchesSearch =
            student.name.toLowerCase().includes(search.toLowerCase()) ||
            (student.class || '').toLowerCase().includes(search.toLowerCase()) ||
            (student.subject || '').toLowerCase().includes(search.toLowerCase());
        return matchesFilter && matchesSearch;
    });

    // Stats Calculation
    const counts = {
        All: students.length,
        Fast: students.filter((s) => s.category === 'Fast').length,
        Middle: students.filter((s) => s.category === 'Middle').length,
        Slow: students.filter((s) => s.category === 'Slow').length,
    };

    if (isLoading) {
        return (
            <div className="w-full max-w-[1680px] mx-auto py-24 flex flex-col items-center justify-center gap-3">
                <Loader2 className="w-7 h-7 text-[#D6001C] animate-spin" />
                <p className="text-xs text-neutral-500 font-medium">Memuat data pemetaan siswa DTP...</p>
            </div>
        );
    }

    return (
        <div className="w-full space-y-3 sm:space-y-4 pb-12">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 pt-1">
                <div>
                    <div className="flex items-center gap-2">
                        <h1 className="text-2xl sm:text-3xl font-extrabold text-neutral-900 tracking-tight">
                            Pemetaan Talenta Siswa DTP
                        </h1>
                        <span className="text-[10px] sm:text-[11px] font-bold px-2 py-0.5 rounded-full bg-neutral-100 text-neutral-600 font-mono shrink-0">
                            {counts.All} Siswa
                        </span>
                    </div>
                    <p className="text-xs text-neutral-500 mt-0.5 line-clamp-1 sm:line-clamp-none">
                        Analisis klasifikasi kecepatan belajar, keaktifan jurnal, dan kesiapan industri siswa SMK Telkom Sidoarjo
                    </p>
                </div>
            </div>

            {/* QUICK STATS METRIC STRIP: COMPACT 4-COL HORIZONTAL STRIP (NO LEFT-RIGHT GAP, NON-CLICKABLE, DARKER TEXT) */}
            <div className="-mx-4 sm:-mx-6 lg:-mx-7 2xl:-mx-9 px-4 sm:px-6 lg:px-7 2xl:px-9 border-t border-b border-neutral-200/80 bg-white py-2.5 sm:py-3.5 mt-1.5 sm:mt-2 mb-0 select-none">
                <div className="grid grid-cols-4 divide-x divide-neutral-200">
                    {/* Item 1: Total Siswa */}
                    <div className="px-2 sm:px-4 first:pl-0 text-left">
                        <div className="flex items-center justify-between">
                            <span className="text-[10px] sm:text-[11px] font-bold text-neutral-800 uppercase tracking-wider block truncate">
                                Total
                            </span>
                            <Users className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-neutral-600 shrink-0 hidden sm:block" />
                        </div>
                        <div className="mt-0.5 sm:mt-1 flex items-baseline gap-1">
                            <span className="text-base sm:text-2xl lg:text-3xl font-bold font-mono text-neutral-900 tracking-tight">
                                {counts.All}
                            </span>
                            <span className="text-[10px] sm:text-xs text-neutral-700 font-medium">Siswa</span>
                        </div>
                        <p className="hidden sm:block text-[11px] text-neutral-600 mt-0.5">
                            Peserta aktif kelas XI DTP
                        </p>
                    </div>

                    {/* Item 2: Fast Learner */}
                    <div className="px-2 sm:px-4 text-left">
                        <div className="flex items-center justify-between">
                            <span className="text-[10px] sm:text-[11px] font-bold text-neutral-800 uppercase tracking-wider block truncate">
                                Fast
                            </span>
                            <TrendingUp className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-neutral-600 shrink-0 hidden sm:block" />
                        </div>
                        <div className="mt-0.5 sm:mt-1 flex items-baseline gap-1">
                            <span className="text-base sm:text-2xl lg:text-3xl font-bold font-mono text-neutral-900 tracking-tight">
                                {counts.Fast}
                            </span>
                            <span className="text-[10px] sm:text-xs text-neutral-700 font-medium">Siswa</span>
                        </div>
                        <p className="hidden sm:block text-[11px] text-neutral-600 mt-0.5">
                            Portofolio tuntas &amp; siap industri
                        </p>
                    </div>

                    {/* Item 3: Middle Learner */}
                    <div className="px-2 sm:px-4 text-left">
                        <div className="flex items-center justify-between">
                            <span className="text-[10px] sm:text-[11px] font-bold text-neutral-800 uppercase tracking-wider block truncate">
                                Reguler
                            </span>
                            <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-neutral-600 shrink-0 hidden sm:block" />
                        </div>
                        <div className="mt-0.5 sm:mt-1 flex items-baseline gap-1">
                            <span className="text-base sm:text-2xl lg:text-3xl font-bold font-mono text-neutral-900 tracking-tight">
                                {counts.Middle}
                            </span>
                            <span className="text-[10px] sm:text-xs text-neutral-700 font-medium">Siswa</span>
                        </div>
                        <p className="hidden sm:block text-[11px] text-neutral-600 mt-0.5">
                            Sesuai standar target kurikulum
                        </p>
                    </div>

                    {/* Item 4: Slow Learner */}
                    <div className="px-2 sm:px-4 last:pr-0 text-left">
                        <div className="flex items-center justify-between">
                            <span className="text-[10px] sm:text-[11px] font-bold text-neutral-800 uppercase tracking-wider block truncate">
                                Remedial
                            </span>
                            <AlertTriangle className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-neutral-600 shrink-0 hidden sm:block" />
                        </div>
                        <div className="mt-0.5 sm:mt-1 flex items-baseline gap-1">
                            <span className="text-base sm:text-2xl lg:text-3xl font-bold font-mono text-neutral-900 tracking-tight">
                                {counts.Slow}
                            </span>
                            <span className="text-[10px] sm:text-xs text-neutral-700 font-medium">Siswa</span>
                        </div>
                        <p className="hidden sm:block text-[11px] text-neutral-600 mt-0.5">
                            Perlu penguatan &amp; asistensi mentor
                        </p>
                    </div>
                </div>
            </div>

            {/* SEARCH & FILTER TOOLBAR: FLUSH EDGE-TO-EDGE */}
            <div className="-mx-4 sm:-mx-6 lg:-mx-7 2xl:-mx-9 px-4 sm:px-6 lg:px-7 2xl:px-9 border-b border-neutral-200/80 bg-white py-2 sm:py-2.5 flex items-center justify-between gap-3 !mt-0">
                {/* Kolom Search: Luas & Lapang (Flex-1) */}
                <div className="relative flex-1 flex items-center min-w-0">
                    <Search className="h-3.5 w-3.5 text-neutral-400 shrink-0 pointer-events-none" />
                    <input
                        type="text"
                        placeholder="Cari siswa, NIS, atau kelas..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        className="w-full h-8 pl-2.5 pr-2 text-xs bg-transparent border-0 focus:outline-none text-neutral-900 placeholder:text-neutral-400"
                    />
                    {search && (
                        <button
                            type="button"
                            onClick={() => setSearch('')}
                            className="p-1 text-neutral-400 hover:text-neutral-700 rounded-full cursor-pointer shrink-0"
                            title="Hapus pencarian"
                        >
                            <X className="h-3 w-3" />
                        </button>
                    )}
                </div>

                {/* Filter Dropdown: Ringkas, Hemat Ruang & Modern */}
                <div className="relative shrink-0" ref={filterDropdownRef}>
                    <button
                        type="button"
                        onClick={() => setIsFilterDropdownOpen((prev) => !prev)}
                        className={clsx(
                            'h-8 px-2.5 sm:px-3 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer',
                            filter !== 'All'
                                ? 'bg-neutral-900 text-white border-neutral-900'
                                : 'bg-white text-neutral-700 border-neutral-200/90 hover:bg-neutral-50 hover:text-black'
                        )}
                    >
                        <SlidersHorizontal className={clsx('h-3.5 w-3.5', filter !== 'All' ? 'text-white' : 'text-neutral-500')} />
                        <span className="truncate max-w-[90px] sm:max-w-none">
                            {filter === 'All' ? 'Semua' : filter === 'Fast' ? 'Fast' : filter === 'Middle' ? 'Middle' : 'Slow'}
                        </span>
                        <span className={clsx(
                            'font-mono text-[10px] px-1 py-0.2 rounded font-bold',
                            filter !== 'All' ? 'bg-white/20 text-white' : 'bg-neutral-100 text-neutral-600'
                        )}>
                            {counts[filter]}
                        </span>
                        <ChevronDown className={clsx('h-3 w-3 transition-transform duration-150', isFilterDropdownOpen && 'rotate-180', filter !== 'All' ? 'text-white/80' : 'text-neutral-400')} />
                    </button>

                    {isFilterDropdownOpen && (
                        <div className="absolute right-0 top-full mt-1.5 w-56 bg-white border border-neutral-200 rounded-xl shadow-lg py-1 z-40 animate-in fade-in zoom-in-95 duration-100">
                            <div className="px-3 py-1.5 text-[10px] font-semibold text-neutral-400 uppercase tracking-wider border-b border-neutral-100">
                                Filter Kategori Talenta
                            </div>
                            {(['All', 'Fast', 'Middle', 'Slow'] as const).map((tab) => {
                                const isSelected = filter === tab;
                                const label =
                                    tab === 'All'
                                        ? 'Semua Siswa'
                                        : tab === 'Fast'
                                        ? 'Fast (Siap Industri)'
                                        : tab === 'Middle'
                                        ? 'Reguler (Middle)'
                                        : 'Remedial (Slow)';
                                const dotColor =
                                    tab === 'Fast'
                                        ? 'bg-[#D6001C]'
                                        : tab === 'Middle'
                                        ? 'bg-neutral-700'
                                        : tab === 'Slow'
                                        ? 'bg-amber-500'
                                        : 'bg-neutral-400';

                                return (
                                    <button
                                        key={tab}
                                        type="button"
                                        onClick={() => {
                                            setFilter(tab);
                                            setIsFilterDropdownOpen(false);
                                        }}
                                        className={clsx(
                                            'w-full px-3 py-2 text-left text-xs flex items-center justify-between hover:bg-neutral-50 transition-colors cursor-pointer',
                                            isSelected ? 'text-neutral-900 font-bold bg-neutral-50' : 'text-neutral-700'
                                        )}
                                    >
                                        <div className="flex items-center gap-2 truncate">
                                            <span className={clsx('w-2 h-2 rounded-full shrink-0', dotColor)} />
                                            <span className="truncate">{label}</span>
                                        </div>
                                        <div className="flex items-center gap-1.5 shrink-0">
                                            <span className="font-mono text-[10px] text-neutral-400 font-semibold">
                                                {counts[tab]}
                                            </span>
                                            {isSelected && <Check className="w-3.5 h-3.5 text-neutral-900" />}
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>
            </div>

            {/* Students Content */}
            {filteredStudents.length === 0 ? (
                <EmptyState
                    icon={Users}
                    title="Tidak Ada Data Siswa"
                    description="Belum ada data siswa yang cocok dengan filter atau pencarian Anda."
                />
            ) : (
                <>
                    {/* Mobile Dense Single-Row List (block md:hidden) */}
                    <div className="block md:hidden divide-y divide-neutral-100 border-b border-neutral-200/80 bg-white -mx-4 sm:-mx-6 lg:-mx-7 2xl:-mx-9 !mt-0">
                        {filteredStudents.map((student) => (
                            <Link
                                key={student.id}
                                href={`/students/${student.id}`}
                                className="block py-2.5 px-4 sm:px-6 hover:bg-neutral-50 active:bg-neutral-100/80 transition-colors"
                            >
                                <div className="flex items-center justify-between gap-2.5">
                                    {/* Left: Avatar with Status Dot + Identity */}
                                    <div className="flex items-center gap-2.5 min-w-0">
                                    <div className="relative shrink-0">
                                        <Image
                                            src={getSafeAvatarUrl(student.foto_profil || student.avatar, student.name)}
                                            alt={student.name}
                                            width={32}
                                            height={32}
                                            unoptimized
                                            className="w-8 h-8 rounded-full object-cover border border-neutral-200"
                                        />
                                        {/* Category dot indicator */}
                                        <span
                                            className={clsx(
                                                "absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-white",
                                                student.category === 'Fast'
                                                    ? "bg-[#D6001C]"
                                                    : student.category === 'Middle'
                                                    ? "bg-neutral-800"
                                                    : "bg-amber-500"
                                            )}
                                            title={student.category || 'Belum dipetakan'}
                                        />
                                    </div>

                                    <div className="min-w-0">
                                        <div className="flex items-center gap-1.5">
                                            <p className="font-bold text-neutral-900 text-xs sm:text-sm truncate max-w-[155px] xs:max-w-[200px]">
                                                {student.name}
                                            </p>
                                            {student.isReadyToHire && (
                                                <span className="text-[9px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded shrink-0">
                                                    Siap
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-[10px] text-neutral-500 font-mono truncate mt-0.5">
                                            {student.class || 'XI DTP'} • {student.subject || 'DTP'} • Hadir {student.attendance !== null && student.attendance !== undefined ? `${student.attendance}%` : '—'}
                                        </p>
                                    </div>
                                </div>

                                {/* Right: Score + Arrow */}
                                <div className="flex items-center gap-2 shrink-0 text-right">
                                    <div className="flex items-baseline gap-1 font-mono">
                                        <span className="text-xs font-black text-neutral-900">{student.avgScore || '-'}</span>
                                        <span className="text-[9px] text-neutral-400">Nilai</span>
                                    </div>
                                    <ChevronRight className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                                </div>
                            </div>

                            {/* Mobile Dual Metrics Row: Logbook Siswa & Asesmen KBM */}
                            <div className="flex items-center gap-2 mt-2 pt-2 border-t border-neutral-100 flex-wrap">
                                <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-neutral-50 border border-neutral-200/80 text-[10px] font-mono">
                                    <span className="text-neutral-500 font-sans font-medium text-[9px]">Logbook Siswa:</span>
                                    <span className="text-emerald-700 font-bold">{student.logbook?.green ?? student.journal?.green ?? 0}H</span>
                                    <span className="text-neutral-300">/</span>
                                    <span className="text-amber-600 font-bold">{student.logbook?.yellow ?? student.journal?.yellow ?? 0}K</span>
                                    <span className="text-neutral-300">/</span>
                                    <span className="text-[#D6001C] font-bold">{student.logbook?.red ?? student.journal?.red ?? 0}M</span>
                                </div>
                                <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-neutral-50 border border-neutral-200/80 text-[10px] font-mono">
                                    <span className="text-neutral-500 font-sans font-medium text-[9px]">Asesmen KBM:</span>
                                    <span className="text-emerald-700 font-bold">{student.assessment?.tercapai ?? 0}T</span>
                                    <span className="text-neutral-300">/</span>
                                    <span className="text-neutral-600 font-bold">{student.assessment?.proses ?? 0}P</span>
                                    <span className="text-neutral-300">/</span>
                                    <span className="text-[#D6001C] font-bold">{student.assessment?.pendampingan ?? 0}P</span>
                                </div>
                            </div>
                        </Link>
                        ))}
                    </div>

                    {/* Desktop Table View (hidden md:block) */}
                    <div className="hidden md:block -mx-4 sm:-mx-6 lg:-mx-7 2xl:-mx-9 overflow-x-auto border-b border-neutral-200/80 bg-white !mt-0">
                        <table className="w-full text-left border-collapse text-xs">
                            <thead>
                                <tr className="border-b border-neutral-200 text-neutral-500 text-xs uppercase tracking-wider font-bold bg-neutral-50/70">
                                    <th className="py-3.5 lg:py-4 pl-4 sm:pl-6 lg:pl-7 2xl:pl-9 pr-3.5">Siswa</th>
                                    <th className="py-3.5 lg:py-4 px-3 lg:px-4">Kategori Talenta</th>
                                    <th className="py-3.5 lg:py-4 px-3 lg:px-4 text-center">Presensi</th>
                                    <th className="py-3.5 lg:py-4 px-3 lg:px-4 text-center">
                                        <div>
                                            <span>Logbook Siswa</span>
                                            <span className="block text-[10px] text-neutral-400 font-normal font-mono uppercase tracking-normal">H / K / M</span>
                                        </div>
                                    </th>
                                    <th className="py-3.5 lg:py-4 px-3 lg:px-4 text-center">
                                        <div>
                                            <span>Asesmen KBM</span>
                                            <span className="block text-[10px] text-neutral-400 font-normal font-mono uppercase tracking-normal">T / P / P</span>
                                        </div>
                                    </th>
                                    <th className="py-3.5 lg:py-4 px-3 lg:px-4 text-center">Nilai Rata-rata</th>
                                    <th className="py-3.5 lg:py-4 px-3 lg:px-4 text-center">Project</th>
                                    <th className="py-3.5 lg:py-4 px-3 lg:px-4 text-center">Kesiapan Industri</th>
                                    <th className="py-3.5 lg:py-4 pr-4 sm:pr-6 lg:pr-7 2xl:pr-9 pl-3.5 text-right">Aksi</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-neutral-200/70">
                                {filteredStudents.map((student) => (
                                    <tr key={student.id} className="hover:bg-neutral-50/80 transition-colors">
                                        <td className="py-3.5 lg:py-4.5 pl-4 sm:pl-6 lg:pl-7 2xl:pl-9 pr-3.5">
                                            <div className="flex items-center gap-3">
                                                <Image
                                                    src={getSafeAvatarUrl(student.foto_profil || student.avatar, student.name)}
                                                    alt={student.name}
                                                    width={40}
                                                    height={40}
                                                    unoptimized
                                                    className="w-9 h-9 lg:w-10 lg:h-10 rounded-full shrink-0 object-cover border border-neutral-200 shadow-2xs"
                                                />
                                                <div className="min-w-0">
                                                    <p className="font-bold text-neutral-900 text-sm lg:text-[15px] truncate">{student.name}</p>
                                                    <p className="text-xs text-neutral-400 font-mono mt-0.5">
                                                        {student.class || 'XI DTP'} • {student.subject || 'DTP Keahlian'}
                                                    </p>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="py-3.5 lg:py-4.5 px-3 lg:px-4">
                                            {student.category === 'Fast' && (
                                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-[#D6001C] text-white">
                                                    Fast Learner
                                                </span>
                                            )}
                                            {student.category === 'Middle' && (
                                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-neutral-800 text-white">
                                                    Middle Learner
                                                </span>
                                            )}
                                            {student.category === 'Slow' && (
                                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-neutral-200 text-neutral-800">
                                                    Pendampingan
                                                </span>
                                            )}
                                            {!student.category && (
                                                <span className="text-xs text-neutral-400 font-mono">Belum dipetakan</span>
                                            )}
                                        </td>
                                        <td className="py-3.5 lg:py-4.5 px-3 lg:px-4 text-center font-mono font-bold text-sm lg:text-base">
                                            {student.attendance !== null && student.attendance !== undefined ? (
                                                <span
                                                    className={clsx(
                                                        student.attendance >= 90
                                                            ? 'text-neutral-900'
                                                            : student.attendance >= 75
                                                            ? 'text-neutral-700'
                                                            : 'text-[#D6001C]'
                                                    )}
                                                >
                                                    {student.attendance}%
                                                </span>
                                            ) : (
                                                <span className="text-neutral-400 font-normal text-xs font-mono">—</span>
                                            )}
                                        </td>
                                        {/* 1. Logbook Mandiri Siswa (H / K / M) */}
                                        <td className="py-3.5 lg:py-4.5 px-3 lg:px-4 text-center">
                                            <div className="flex items-center justify-center gap-1.5 text-xs lg:text-sm font-mono font-semibold" title="Logbook Mandiri Siswa: Hijau / Kuning / Merah">
                                                <span className="text-emerald-700 font-bold">{student.logbook?.green ?? student.journal?.green ?? 0}</span>
                                                <span className="text-neutral-300">/</span>
                                                <span className="text-amber-600 font-bold">{student.logbook?.yellow ?? student.journal?.yellow ?? 0}</span>
                                                <span className="text-neutral-300">/</span>
                                                <span className="text-[#D6001C] font-bold">{student.logbook?.red ?? student.journal?.red ?? 0}</span>
                                            </div>
                                        </td>
                                        {/* 2. Asesmen KBM Pengajar (T / P / P) */}
                                        <td className="py-3.5 lg:py-4.5 px-3 lg:px-4 text-center">
                                            <div className="flex items-center justify-center gap-1.5 text-xs lg:text-sm font-mono font-semibold" title="Asesmen KBM Pengajar: Tercapai / Proses / Pendampingan">
                                                <span className="text-emerald-700 font-bold">{student.assessment?.tercapai ?? 0}</span>
                                                <span className="text-neutral-300">/</span>
                                                <span className="text-neutral-600 font-bold">{student.assessment?.proses ?? 0}</span>
                                                <span className="text-neutral-300">/</span>
                                                <span className="text-[#D6001C] font-bold">{student.assessment?.pendampingan ?? 0}</span>
                                            </div>
                                        </td>
                                        <td className="py-3.5 lg:py-4.5 px-3 lg:px-4 text-center font-mono font-bold text-sm lg:text-base text-neutral-800">
                                            {student.avgScore || '-'}
                                        </td>
                                        <td className="py-3.5 lg:py-4.5 px-3 lg:px-4 text-center font-mono font-bold text-sm lg:text-base text-neutral-800">
                                            {student.projectCount || 0}
                                        </td>
                                        <td className="py-3.5 lg:py-4.5 px-3 lg:px-4 text-center">
                                            {student.isReadyToHire ? (
                                                <span className="inline-flex items-center gap-1 text-xs font-bold text-neutral-800 bg-neutral-100 border border-neutral-200 px-2.5 py-1 rounded-full">
                                                    <CheckCircle2 className="w-3.5 h-3.5 text-neutral-600" /> Siap Industri
                                                </span>
                                            ) : (
                                                <span className="text-xs font-mono text-neutral-400">Dalam Proses</span>
                                            )}
                                        </td>
                                        <td className="py-3.5 lg:py-4.5 pr-4 sm:pr-6 lg:pr-7 2xl:pr-9 pl-3.5 text-right">
                                            <Link
                                                href={`/students/${student.id}`}
                                                className="inline-flex items-center gap-1 text-xs lg:text-sm font-semibold text-neutral-600 hover:text-[#D6001C] transition-colors"
                                            >
                                                Detail <ChevronRight className="w-4 h-4" />
                                            </Link>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </>
            )}
        </div>
    );
}
