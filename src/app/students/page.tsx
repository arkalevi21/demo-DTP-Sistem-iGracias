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
import { subjectService } from '@/services/subjectService';
import { analyzeStudent, StudentAnalysis } from '@/utils/studentLogic';
import { Student } from '@/types';
import { SubjectDTO } from '@/types/api';
import { EmptyState } from '@/components/ui/EmptyState';
import { getSafeAvatarUrl, shouldBypassImageOptimization } from '@/utils/imageHelper';
import { authService, authStorage } from '@/services/authService';
import { useSidebar } from '@/components/SidebarContext';

const STUDENTS_PAGE_SIZE = 24;

export default function StudentMappingPage() {
    const { userRole } = useSidebar();
    const [students, setStudents] = useState<(Student & StudentAnalysis)[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [filter, setFilter] = useState<'All' | 'Fast' | 'Middle' | 'Slow'>('All');
    const [search, setSearch] = useState('');
    const [pagination, setPagination] = useState<{ key: string; limit: number }>({
        key: '',
        limit: STUDENTS_PAGE_SIZE,
    });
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
        const cachedUser = authStorage.getUser();
        const isMentorRole = userRole === 'industry_mentor' || userRole === 'internal_mentor';

        Promise.all([
            studentService.getAll().catch(() => [] as Student[]),
            isMentorRole ? subjectService.getAll().catch(() => [] as SubjectDTO[]) : Promise.resolve([] as SubjectDTO[]),
            isMentorRole && !cachedUser?.bidang_id
                ? authService.getCurrentUser().catch(() => cachedUser)
                : Promise.resolve(cachedUser),
        ]).then(([raw, subjects, resolvedUser]) => {
            if (!isMounted) return;
            const currentUser = resolvedUser || cachedUser;

            // Pastikan hanya role siswa yang masuk ke dalam pemetaan talenta
            let onlyStudents = raw.filter((s) => {
                const roleStr = String(s.role || '').toLowerCase();
                return roleStr === 'student' || roleStr === 'siswa';
            });

            if (isMentorRole) {
                const mentorBidangIds = new Set<string>();
                const mentorSubjectNames = new Set<string>();
                const userId = String(currentUser?.id_user || currentUser?.id || '');
                const username = String(currentUser?.username || '').toLowerCase();

                if (currentUser?.bidang_id) mentorBidangIds.add(String(currentUser.bidang_id));
                if (currentUser?.bidang?.id_bidang) mentorBidangIds.add(String(currentUser.bidang.id_bidang));
                if (currentUser?.bidang_kompetensi?.id_bidang) mentorBidangIds.add(String(currentUser.bidang_kompetensi.id_bidang));
                if (currentUser?.subject) mentorSubjectNames.add(currentUser.subject.toLowerCase());
                if (currentUser?.bidang?.nama_bidang) mentorSubjectNames.add(currentUser.bidang.nama_bidang.toLowerCase());
                if (currentUser?.bidang_kompetensi?.nama_bidang) {
                    mentorSubjectNames.add(currentUser.bidang_kompetensi.nama_bidang.toLowerCase());
                }

                for (const sub of subjects) {
                    const isAssignedMentor =
                        (userId && String(sub.mentorId || '') === userId) ||
                        Boolean(
                            sub.pengajar?.some(
                                (p) =>
                                    (userId && (String(p.id_user || '') === userId || String(p.id || '') === userId)) ||
                                    (username && String(p.username || '').toLowerCase() === username)
                            )
                        );
                    if (isAssignedMentor) {
                        mentorBidangIds.add(String(sub.id));
                        if (sub.name) mentorSubjectNames.add(sub.name.toLowerCase());
                    }
                }

                onlyStudents = onlyStudents.filter((s) => {
                    const sBidangId = s.bidang_id ? String(s.bidang_id) : '';
                    const sSubject = String(s.subject || '').toLowerCase();
                    return (
                        (sBidangId && mentorBidangIds.has(sBidangId)) ||
                        (sSubject && mentorSubjectNames.has(sSubject))
                    );
                });
            }

            const analyzed = onlyStudents.map((student) => {
                const analysis = analyzeStudent(student);
                return { ...student, ...analysis };
            });
            setStudents(analyzed);
            setIsLoading(false);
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

        const q = search.toLowerCase();
        const matchesSearch =
            student.name.toLowerCase().includes(q) ||
            (student.class || '').toLowerCase().includes(q) ||
            (student.subject || '').toLowerCase().includes(q) ||
            (student.identifier || '').toLowerCase().includes(q) ||
            (student.username || '').toLowerCase().includes(q);
        return matchesFilter && matchesSearch;
    });

    const filterKey = `${filter}:${search}:${filteredStudents.length}`;
    const visibleLimit = pagination.key === filterKey ? pagination.limit : STUDENTS_PAGE_SIZE;
    const visibleStudents = filteredStudents.slice(0, visibleLimit);
    const remainingStudents = Math.max(0, filteredStudents.length - visibleStudents.length);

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
            {/* Header (disembunyikan di mobile Admin & Pengajar karena tampil di app bar) */}
            <div className={clsx('flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 pt-1', userRole !== 'student' && 'hidden md:flex')}>
                <div>
                    <div className="flex items-center gap-2">
                        <h1 className="text-xl sm:text-3xl font-extrabold text-neutral-900 tracking-tight">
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

            {/* QUICK STATS METRIC STRIP: COMPACT 4-COL HORIZONTAL STRIP (0px gap dengan header di mobile Admin) */}
            <div className={clsx(
                '-mx-3.5 sm:-mx-6 lg:-mx-7 2xl:-mx-9 px-3.5 sm:px-6 lg:px-7 2xl:px-9 border-b border-neutral-200/80 bg-white py-2.5 sm:py-3.5 mb-0 select-none',
                userRole !== 'student' ? '-mt-3.5 sm:-mt-6 md:mt-2 border-t-0 md:border-t' : 'mt-1.5 sm:mt-2 border-t'
            )}>
                <div className="grid grid-cols-4 divide-x divide-neutral-200">
                    {/* Item 1: Total Siswa */}
                    <div className="px-1.5 sm:px-4 first:pl-0 text-left min-w-0">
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
                            <span className="hidden sm:inline text-xs text-neutral-700 font-medium">Siswa</span>
                        </div>
                        <p className="hidden sm:block text-[11px] text-neutral-600 mt-0.5">
                            Peserta aktif DTP
                        </p>
                    </div>

                    {/* Item 2: Advanced */}
                    <div className="px-1.5 sm:px-4 text-left min-w-0">
                        <div className="flex items-center justify-between">
                            <span className="text-[10px] sm:text-[11px] font-bold text-neutral-800 uppercase tracking-wider block truncate">
                                <span className="sm:hidden">Melampaui</span>
                                <span className="hidden sm:inline">Melampaui Target</span>
                            </span>
                            <TrendingUp className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-neutral-600 shrink-0 hidden sm:block" />
                        </div>
                        <div className="mt-0.5 sm:mt-1 flex items-baseline gap-1">
                            <span className="text-base sm:text-2xl lg:text-3xl font-bold font-mono text-neutral-900 tracking-tight">
                                {counts.Fast}
                            </span>
                            <span className="hidden sm:inline text-xs text-neutral-700 font-medium">Siswa</span>
                        </div>
                        <p className="hidden sm:block text-[11px] text-neutral-600 mt-0.5">
                            Portofolio tuntas &amp; siap kerja
                        </p>
                    </div>

                    {/* Item 3: On Track */}
                    <div className="px-1.5 sm:px-4 text-left min-w-0">
                        <div className="flex items-center justify-between">
                            <span className="text-[10px] sm:text-[11px] font-bold text-neutral-800 uppercase tracking-wider block truncate">
                                <span className="sm:hidden">Sesuai</span>
                                <span className="hidden sm:inline">Sesuai Target</span>
                            </span>
                            <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-neutral-600 shrink-0 hidden sm:block" />
                        </div>
                        <div className="mt-0.5 sm:mt-1 flex items-baseline gap-1">
                            <span className="text-base sm:text-2xl lg:text-3xl font-bold font-mono text-neutral-900 tracking-tight">
                                {counts.Middle}
                            </span>
                            <span className="hidden sm:inline text-xs text-neutral-700 font-medium">Siswa</span>
                        </div>
                        <p className="hidden sm:block text-[11px] text-neutral-600 mt-0.5">
                            Mengikuti target pembelajaran
                        </p>
                    </div>

                    {/* Item 4: Needs Support */}
                    <div className="px-1.5 sm:px-4 last:pr-0 text-left min-w-0">
                        <div className="flex items-center justify-between">
                            <span className="text-[10px] sm:text-[11px] font-bold text-neutral-800 uppercase tracking-wider block truncate">
                                <span className="sm:hidden">Bimbingan</span>
                                <span className="hidden sm:inline">Perlu Pendampingan</span>
                            </span>
                            <AlertTriangle className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-neutral-600 shrink-0 hidden sm:block" />
                        </div>
                        <div className="mt-0.5 sm:mt-1 flex items-baseline gap-1">
                            <span className="text-base sm:text-2xl lg:text-3xl font-bold font-mono text-neutral-900 tracking-tight">
                                {counts.Slow}
                            </span>
                            <span className="hidden sm:inline text-xs text-neutral-700 font-medium">Siswa</span>
                        </div>
                        <p className="hidden sm:block text-[11px] text-neutral-600 mt-0.5">
                            Perlu bimbingan khusus
                        </p>
                    </div>
                </div>
            </div>

            {/* SEARCH & FILTER TOOLBAR: FLUSH EDGE-TO-EDGE */}
            <div className="-mx-3.5 sm:-mx-6 lg:-mx-7 2xl:-mx-9 px-3.5 sm:px-6 lg:px-7 2xl:px-9 border-b border-neutral-200/80 bg-white py-2 sm:py-2.5 flex items-center justify-between gap-3 !mt-0">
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
                        <span className="truncate max-w-[110px] sm:max-w-none">
                            {filter === 'All' ? 'Semua' : filter === 'Fast' ? 'Melampaui Target' : filter === 'Middle' ? 'Sesuai Target' : 'Perlu Pendampingan'}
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
                        <div className="absolute right-0 top-full mt-1.5 w-60 bg-white border border-neutral-200 rounded-xl shadow-lg py-1 z-40 animate-in fade-in zoom-in-95 duration-100">
                            <div className="px-3 py-1.5 text-[10px] font-semibold text-neutral-400 uppercase tracking-wider border-b border-neutral-100">
                                Filter Kategori Siswa
                            </div>
                            {(['All', 'Fast', 'Middle', 'Slow'] as const).map((tab) => {
                                const isSelected = filter === tab;
                                const label =
                                    tab === 'All'
                                        ? 'Semua Siswa'
                                        : tab === 'Fast'
                                        ? 'Melampaui Target (Siap Kerja)'
                                        : tab === 'Middle'
                                        ? 'Sesuai Target'
                                        : 'Perlu Pendampingan';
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
                    {/* Mobile & Tablet Dense Single-Row List (block lg:hidden) */}
                    <div className="block lg:hidden divide-y divide-neutral-100 border-b border-neutral-200/80 bg-white -mx-3.5 sm:-mx-6 lg:-mx-7 2xl:-mx-9 !mt-0">
                        {visibleStudents.map((student) => {
                            const avatarSrc = getSafeAvatarUrl(student.foto_profil || student.avatar, student.name);
                            return (
                            <Link
                                key={student.id}
                                href={`/students/${student.id}`}
                                className="block py-2.5 px-3.5 sm:px-6 hover:bg-neutral-50 active:bg-neutral-100/80 transition-colors"
                            >
                                <div className="flex items-center justify-between gap-2.5">
                                    {/* Left: Avatar with Status Dot + Identity */}
                                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                    <div className="relative shrink-0">
                                        <Image
                                            src={avatarSrc}
                                            alt={student.name}
                                            width={32}
                                            height={32}
                                            loading="lazy"
                                            unoptimized={shouldBypassImageOptimization(avatarSrc)}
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
                                                    : student.category === 'Slow'
                                                    ? "bg-amber-500"
                                                    : "bg-neutral-400"
                                            )}
                                            title={
                                                student.category === 'Fast'
                                                    ? 'Melampaui Target'
                                                    : student.category === 'Middle'
                                                    ? 'Sesuai Target'
                                                    : student.category === 'Slow'
                                                    ? 'Perlu Pendampingan'
                                                    : 'Belum Dinilai'
                                            }
                                        />
                                    </div>

                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-1.5 min-w-0">
                                            <p className="font-bold text-neutral-900 text-xs sm:text-sm truncate min-w-0">
                                                {student.name}
                                            </p>
                                            {student.isReadyToHire && (
                                                <span className="text-[10px] font-semibold text-emerald-700 bg-white border border-emerald-300 px-1.5 py-0.5 rounded shrink-0">
                                                    Siap
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-[10px] text-neutral-500 font-mono truncate mt-0.5">
                                            {student.class || 'XI DTP'} • {student.subject || 'DTP'} • Hadir {student.attendance !== null && student.attendance !== undefined ? `${student.attendance}%` : '—'}
                                        </p>
                                    </div>
                                </div>

                                {/* Right: Project Count + Arrow */}
                                <div className="flex items-center gap-2 shrink-0 text-right">
                                    <div className="flex items-baseline gap-1 font-mono">
                                        <span className="text-xs font-black text-neutral-900">{student.projectCount || 0}</span>
                                        <span className="text-[10px] text-neutral-400">Karya</span>
                                    </div>
                                    <ChevronRight className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                                </div>
                            </div>

                            {/* Mobile Dual Metrics Row: Logbook Siswa & Asesmen KBM */}
                            <div className="flex items-center gap-2 mt-2 pt-2 border-t border-neutral-100 flex-wrap">
                                <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-neutral-50 border border-neutral-200/80 text-[10px] font-mono">
                                    <span className="text-neutral-500 font-sans font-medium text-[10px]">Logbook:</span>
                                    <span className="text-emerald-700 font-bold">{student.logbook?.green ?? student.journal?.green ?? 0}H</span>
                                    <span className="text-neutral-300">/</span>
                                    <span className="text-amber-600 font-bold">{student.logbook?.yellow ?? student.journal?.yellow ?? 0}K</span>
                                    <span className="text-neutral-300">/</span>
                                    <span className="text-[#D6001C] font-bold">{student.logbook?.red ?? student.journal?.red ?? 0}M</span>
                                </div>
                                <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-neutral-50 border border-neutral-200/80 text-[10px] font-mono">
                                    <span className="text-neutral-500 font-sans font-medium text-[10px]">Asesmen:</span>
                                    <span className="text-emerald-700 font-bold">{student.assessment?.tercapai ?? 0}T</span>
                                    <span className="text-neutral-300">/</span>
                                    <span className="text-neutral-600 font-bold">{student.assessment?.proses ?? 0}P</span>
                                    <span className="text-neutral-300">/</span>
                                    <span className="text-[#D6001C] font-bold">{student.assessment?.pendampingan ?? 0}P</span>
                                </div>
                            </div>
                        </Link>
                            );
                        })}
                    </div>

                    {/* Desktop Table View (hidden lg:block) */}
                    <div className="hidden lg:block -mx-3.5 sm:-mx-6 lg:-mx-7 2xl:-mx-9 overflow-x-auto border-b border-neutral-200/80 bg-white !mt-0">
                        <table className="w-full min-w-[960px] text-left border-collapse text-xs">
                            <thead>
                                <tr className="border-b border-neutral-200 text-neutral-500 text-[11px] uppercase tracking-wider font-bold bg-neutral-50/70 whitespace-nowrap">
                                    <th className="py-3.5 pl-4 sm:pl-6 lg:pl-7 2xl:pl-9 pr-3.5 min-w-[210px] align-middle leading-none">Siswa</th>
                                    <th className="py-3.5 px-3 lg:px-4 align-middle leading-none">Kategori Talenta</th>
                                    <th className="py-3.5 px-3 lg:px-4 text-center align-middle leading-none">Presensi</th>
                                    <th className="py-3.5 px-3 lg:px-4 text-center align-middle leading-none">Logbook (H/K/M)</th>
                                    <th className="py-3.5 px-3 lg:px-4 text-center align-middle leading-none">Asesmen (T/P/P)</th>
                                    <th className="py-3.5 px-3 lg:px-4 text-center align-middle leading-none">Project</th>
                                    <th className="py-3.5 px-3 lg:px-4 text-center align-middle leading-none">Kesiapan</th>
                                    <th className="py-3.5 pr-4 sm:pr-6 lg:pr-7 2xl:pr-9 pl-3.5 text-right align-middle leading-none">Aksi</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-neutral-200/70">
                                {visibleStudents.map((student) => {
                                    const avatarSrc = getSafeAvatarUrl(student.foto_profil || student.avatar, student.name);
                                    return (
                                    <tr key={student.id} className="hover:bg-neutral-50/80 transition-colors">
                                        <td className="py-3.5 lg:py-4.5 pl-4 sm:pl-6 lg:pl-7 2xl:pl-9 pr-3.5">
                                            <div className="flex items-center gap-3">
                                                <Image
                                                    src={avatarSrc}
                                                    alt={student.name}
                                                    width={40}
                                                    height={40}
                                                    loading="lazy"
                                                    unoptimized={shouldBypassImageOptimization(avatarSrc)}
                                                    className="w-9 h-9 lg:w-10 lg:h-10 rounded-full shrink-0 object-cover border border-neutral-200 shadow-2xs"
                                                />
                                                <div className="min-w-0">
                                                    <p className="font-bold text-neutral-900 text-sm lg:text-[15px] truncate">{student.name}</p>
                                                    <p className="text-xs text-neutral-500 font-mono mt-0.5">
                                                        {student.class || 'XI DTP'} • {student.subject || 'DTP Keahlian'}
                                                    </p>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="py-3.5 lg:py-4.5 px-3 lg:px-4 whitespace-nowrap">
                                            {student.category === 'Fast' && (
                                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-[#D6001C] text-white whitespace-nowrap shrink-0">
                                                    Melampaui Target
                                                </span>
                                            )}
                                            {student.category === 'Middle' && (
                                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-neutral-800 text-white whitespace-nowrap shrink-0">
                                                    Sesuai Target
                                                </span>
                                            )}
                                            {student.category === 'Slow' && (
                                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-white text-[#D6001C] border border-red-300 whitespace-nowrap shrink-0">
                                                    Perlu Pendampingan
                                                </span>
                                            )}
                                            {(!student.category || student.category === 'belum_dipetakan') && (
                                                <span className="text-xs text-neutral-500 font-mono whitespace-nowrap">Belum Dinilai</span>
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
                                                <span className="text-neutral-500 font-normal text-xs font-mono">—</span>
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
                                            {student.projectCount || 0}
                                        </td>
                                        <td className="py-3.5 lg:py-4.5 px-3 lg:px-4 text-center whitespace-nowrap">
                                            {student.isReadyToHire ? (
                                                <span className="inline-flex items-center gap-1 text-xs font-bold text-neutral-800 bg-white border border-neutral-300 px-2.5 py-1 rounded-full whitespace-nowrap shrink-0">
                                                    <CheckCircle2 className="w-3.5 h-3.5 text-neutral-600 shrink-0" /> Siap Industri
                                                </span>
                                            ) : (
                                                <span className="text-xs font-mono text-neutral-500 whitespace-nowrap">Dalam Proses</span>
                                            )}
                                        </td>
                                        <td className="py-3.5 lg:py-4.5 pr-4 sm:pr-6 lg:pr-7 2xl:pr-9 pl-3.5 text-right whitespace-nowrap">
                                            <Link
                                                href={`/students/${student.id}`}
                                                className="inline-flex items-center gap-1 text-xs lg:text-sm font-semibold text-neutral-600 hover:text-[#D6001C] transition-colors whitespace-nowrap"
                                            >
                                                Detail <ChevronRight className="w-4 h-4 shrink-0" />
                                            </Link>
                                        </td>
                                    </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>

                    {remainingStudents > 0 && (
                        <div className="flex items-center justify-center pt-3">
                            <button
                                type="button"
                                onClick={() =>
                                    setPagination({
                                        key: filterKey,
                                        limit: visibleLimit + STUDENTS_PAGE_SIZE,
                                    })
                                }
                                className="h-9 px-4 rounded-xl bg-white border border-neutral-300 hover:border-neutral-900 text-xs font-semibold text-neutral-800 shadow-2xs transition-colors cursor-pointer"
                            >
                                Tampilkan Lebih Banyak ({remainingStudents} siswa tersisa)
                            </button>
                        </div>
                    )}
                </>
            )}
        </div>
    );
}
