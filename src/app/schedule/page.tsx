'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import {
    ChevronLeft,
    ChevronRight,
    Loader2,
    FileText,
    Plus,
    Activity,
    ArrowLeft,
    Download,
    Eye,
    X,
    BookOpen
} from 'lucide-react';
import clsx from 'clsx';
import { useSidebar } from '@/components/SidebarContext';
import { materialService } from '@/services/materialService';
import { journalService } from '@/services/journalService';
import { sesiBelajarService, SesiKelasStatus } from '@/services/sesiBelajarService';
import { authService } from '@/services/authService';
import { logbookService, LogbookEntryDTO } from '@/services/logbookService';
import { getStorageUrl } from '@/services/apiClient';
import { Material, JournalEntry } from '@/types';

const MONTH_NAMES_ID = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

const DAY_NAMES_SHORT = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

interface ScheduleSessionItem {
    id: string | number;
    num: number;
    isoDate: string;
    dayOfWeek: number; // 3 = Rabu, 4 = Kamis
    dayName: 'Rabu' | 'Kamis';
    formattedDate: string;
    timeRange: string;
    room: string;
    sessionType: 'Internal' | 'Industrial';
    topic: string;
    hasRealTopic: boolean;
    subject: string;
    mentor: string;
    hasMaterial: boolean;
    material?: Material | null;
    materialId?: string | number;
    hasJournal: boolean;
    journalId?: string | number;
    hasStudentLogbook: boolean;
    studentLogbookStatus?: string;
    status: 'active' | 'completed' | 'scheduled_ready' | 'scheduled_pending' | 'today_upcoming' | 'today_ready';
    statusLabel: string;
    statusDotColor: string;
    isPast: boolean;
    isToday: boolean;
}

export default function SchedulePage() {
    const { userRole } = useSidebar();

    // Data Akun Pengguna Aktif
    const [currentUser, setCurrentUser] = useState<(import('@/types').AppUserDTO & {
        bidang_kompetensi?: { nama_bidang?: string };
        bidang?: { nama_bidang?: string };
        siswa?: { bidang_id?: string | null };
    }) | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    // Filter Kalender: Bulan & Tahun
    const [selectedYear, setSelectedYear] = useState<number>(() => new Date().getFullYear());
    const [selectedMonth, setSelectedMonth] = useState<number>(() => new Date().getMonth());
    const [selectedDateIso, setSelectedDateIso] = useState<string>('');

    // Modal & Sheet States
    const [activeDetailSlot, setActiveDetailSlot] = useState<ScheduleSessionItem | null>(null);
    const [previewMaterial, setPreviewMaterial] = useState<Material | null>(null);

    // Filter Khusus Admin (3 = Rabu, 4 = Kamis, 'all' = Semua)
    const [adminSelectedDay, setAdminSelectedDay] = useState<3 | 4 | 'all'>(3);

    // State Koleksi Data Riil
    const [materials, setMaterials] = useState<Material[]>([]);
    const [journals, setJournals] = useState<JournalEntry[]>([]);
    const [logbooks, setLogbooks] = useState<LogbookEntryDTO[]>([]);
    const [todayStatus, setTodayStatus] = useState<SesiKelasStatus | null>(null);

    const dateStripRef = useRef<HTMLDivElement>(null);

    // Identifikasi Peran
    const isInternalTeacher = userRole === 'internal_mentor' || currentUser?.role === 'internal_mentor';
    const isIndustryMentor = userRole === 'industry_mentor' || currentUser?.role === 'industry_mentor';
    const isAdmin = userRole === 'admin' || currentUser?.role === 'admin';
    const isStudent = userRole === 'student' || currentUser?.role === 'student';

    const studentBidang = currentUser?.subject || currentUser?.bidang_kompetensi?.nama_bidang || currentUser?.bidang?.nama_bidang || '';

    // Tanggal Hari Ini (ISO sv-SE: YYYY-MM-DD)
    const today = useMemo(() => new Date(), []);
    const todayIso = useMemo(() => today.toLocaleDateString('sv-SE'), [today]);

    // Deteksi Otomatis Jadwal Siswa (Rabu / Kamis)
    const studentScheduleDay = useMemo((): 'Rabu' | 'Kamis' => {
        if (!isStudent) return 'Rabu';
        if (typeof window !== 'undefined') {
            const saved = localStorage.getItem('dtp_student_schedule_day');
            if (saved === 'Rabu' || saved === 'Kamis') return saved;
        }
        if (currentUser) {
            const rawDay = (currentUser.jadwal_hari || currentUser.teaching_day || currentUser.tipe_sesi || '').toLowerCase();
            if (rawDay.includes('kamis') || rawDay.includes('industri')) return 'Kamis';
            if (rawDay.includes('rabu') || rawDay.includes('internal')) return 'Rabu';
        }
        if (materials.length > 0) {
            const bidangId = currentUser?.bidang_id || currentUser?.siswa?.bidang_id;
            const studentMats = bidangId ? materials.filter(m => m.bidang_id === bidangId) : materials;
            const thuCount = studentMats.filter(m => m.dayOfWeek === 'Kamis' || m.type === 'Industrial').length;
            const wedCount = studentMats.filter(m => m.dayOfWeek === 'Rabu' || m.type === 'Internal').length;
            if (thuCount > wedCount) return 'Kamis';
        }
        return 'Rabu';
    }, [isStudent, currentUser, materials]);

    // Hari Aktif KBM Berdasarkan Peran
    const activeDaysToInclude = useMemo((): number[] => {
        if (isInternalTeacher) return [3];
        if (isIndustryMentor) return [4];
        if (isAdmin) {
            if (adminSelectedDay === 3) return [3];
            if (adminSelectedDay === 4) return [4];
            return [3, 4];
        }
        if (isStudent) {
            return studentScheduleDay === 'Kamis' ? [4] : [3];
        }
        return [3, 4];
    }, [isInternalTeacher, isIndustryMentor, isAdmin, isStudent, adminSelectedDay, studentScheduleDay]);

    // Muat data terpadu dari backend
    useEffect(() => {
        let isMounted = true;

        const fetchData = async () => {
            setIsLoading(true);
            try {
                const [userRes, matRes, jourRes, todayRes, lbRes] = await Promise.all([
                    authService.getCurrentUser().catch(() => null),
                    materialService.getAll().catch(() => [] as Material[]),
                    journalService.getAll().catch(() => [] as JournalEntry[]),
                    sesiBelajarService.statusHariIni().catch(() => null),
                    logbookService.getAll().catch(() => [] as LogbookEntryDTO[]),
                ]);

                if (!isMounted) return;

                setCurrentUser(userRes);
                setMaterials(matRes || []);
                setJournals(jourRes || []);
                setTodayStatus(todayRes);
                setLogbooks(lbRes || []);
            } finally {
                if (isMounted) setIsLoading(false);
            }
        };

        fetchData();
        return () => {
            isMounted = false;
        };
    }, []);

    // Navigasi Bulan
    const handlePrevMonth = () => {
        if (selectedMonth === 0) {
            setSelectedMonth(11);
            setSelectedYear(prev => prev - 1);
        } else {
            setSelectedMonth(prev => prev - 1);
        }
    };

    const handleNextMonth = () => {
        if (selectedMonth === 11) {
            setSelectedMonth(0);
            setSelectedYear(prev => prev + 1);
        } else {
            setSelectedMonth(prev => prev + 1);
        }
    };

    const handleResetCurrentMonth = () => {
        const now = new Date();
        setSelectedYear(now.getFullYear());
        setSelectedMonth(now.getMonth());
        setSelectedDateIso(now.toLocaleDateString('sv-SE'));
    };

    const isCurrentMonthActive = useMemo(() => {
        return selectedYear === today.getFullYear() && selectedMonth === today.getMonth();
    }, [selectedYear, selectedMonth, today]);

    // Modul Relevan Berdasarkan Peran & Bidang
    const relevantMaterials = useMemo(() => {
        let list = materials;
        if (isInternalTeacher) {
            list = list.filter(m => m.type === 'Internal' || m.dayOfWeek === 'Rabu');
        } else if (isIndustryMentor) {
            list = list.filter(m => m.type === 'Industrial' || m.dayOfWeek === 'Kamis');
        } else if (isStudent) {
            const bidangId = currentUser?.bidang_id || currentUser?.siswa?.bidang_id;
            if (bidangId) list = list.filter(m => m.bidang_id === bidangId);
            list = list.filter(m => (studentScheduleDay === 'Rabu' ? (m.type === 'Internal' || m.dayOfWeek === 'Rabu') : (m.type === 'Industrial' || m.dayOfWeek === 'Kamis')));
        }
        return list;
    }, [materials, isInternalTeacher, isIndustryMentor, isStudent, currentUser, studentScheduleDay]);

    // Kompilasi Seluruh Sesi Bulanan
    const monthlySlots = useMemo((): ScheduleSessionItem[] => {
        const slots: ScheduleSessionItem[] = [];
        const totalDays = new Date(selectedYear, selectedMonth + 1, 0).getDate();
        let slotCounter = 1;

        for (let d = 1; d <= totalDays; d++) {
            const dt = new Date(selectedYear, selectedMonth, d);
            const dayOfWeek = dt.getDay(); // 0 = Min, 3 = Rab, 4 = Kam

            if (activeDaysToInclude.includes(dayOfWeek)) {
                const yyyy = dt.getFullYear();
                const mm = String(dt.getMonth() + 1).padStart(2, '0');
                const dd = String(dt.getDate()).padStart(2, '0');
                const isoDate = `${yyyy}-${mm}-${dd}`;
                const dayName: 'Rabu' | 'Kamis' = dayOfWeek === 3 ? 'Rabu' : 'Kamis';
                const sessionType: 'Internal' | 'Industrial' = dayOfWeek === 3 ? 'Internal' : 'Industrial';

                const formattedDate = dt.toLocaleDateString('id-ID', {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric'
                });

                // Cek jurnal pengajar di backend
                const matchedJournal = journals.find(j => {
                    if (!j.date) return false;
                    const jDate = String(j.date).split('T')[0];
                    return jDate === isoDate;
                });

                // Cek modul pembelajaran di backend
                const matchedMaterial = relevantMaterials.find(m => {
                    if (!m.date && !m.tanggal_sesi) return false;
                    const mDate = String(m.date || m.tanggal_sesi).split('T')[0];
                    return mDate === isoDate;
                });

                // Cek pengisian logbook mandiri siswa
                const matchedLogbook = logbooks.find(lb => {
                    const lbDate = (lb.tanggal_kegiatan || lb.tanggal || '').split('T')[0];
                    return lbDate === isoDate;
                });

                const hasJournal = Boolean(matchedJournal);
                const hasMaterial = Boolean(matchedMaterial);
                const hasStudentLogbook = Boolean(matchedLogbook);
                const journalId = matchedJournal?.id || matchedJournal?.id_sesi;
                const materialId = matchedMaterial?.id;

                const hasRealTopic = Boolean(matchedJournal?.topic || matchedMaterial?.title);
                const topic = matchedJournal?.topic || matchedMaterial?.title || 'Praktikum Sesi Lab DTP';

                const subject = matchedJournal?.subject || matchedMaterial?.subject || studentBidang || (sessionType === 'Internal' ? 'Teknik Jaringan Akses' : 'Praktik Industri Mitra');

                let mentor = matchedJournal?.mentorName || matchedMaterial?.teacherName;
                if (!mentor) {
                    if (isInternalTeacher) {
                        mentor = currentUser?.nama_lengkap || currentUser?.name || 'Pengajar Internal DTP';
                    } else if (isIndustryMentor) {
                        mentor = currentUser?.nama_lengkap || currentUser?.name || 'Mentor Industri DTP';
                    } else {
                        mentor = sessionType === 'Internal' ? 'Pengajar Internal DTP' : 'Mentor Industri Mitra';
                    }
                }
                const finalMentor = mentor || 'Instruktur DTP Telkom';

                const isToday = isoDate === todayIso;
                const isPast = isoDate < todayIso;

                let status: ScheduleSessionItem['status'] = 'scheduled_pending';
                let statusLabel = 'Menunggu Modul';
                let statusDotColor = 'bg-amber-500';

                if (isToday) {
                    if (todayStatus?.is_active) {
                        status = 'active';
                        statusLabel = 'Sedang Berlangsung';
                        statusDotColor = 'bg-emerald-500 animate-pulse';
                    } else if (hasStudentLogbook) {
                        status = 'completed';
                        statusLabel = 'Logbook Terisi';
                        statusDotColor = 'bg-emerald-600';
                    } else if (todayStatus?.can_check_in || hasMaterial) {
                        status = 'today_ready';
                        statusLabel = 'Hari Ini • Sesi Siap';
                        statusDotColor = 'bg-blue-600';
                    } else {
                        status = 'today_upcoming';
                        statusLabel = 'Hari Ini • Buka 07:30';
                        statusDotColor = 'bg-amber-500';
                    }
                } else if (isPast) {
                    // Status sesi telah lewat: Menggunakan style netral seperti "Menunggu Modul", dengan dot hijau
                    status = 'completed';
                    statusLabel = isStudent && hasStudentLogbook
                        ? 'Tuntas Dikerjakan'
                        : hasJournal
                        ? 'Selesai Diajarkan'
                        : 'Sesi Telah Lewat';
                    statusDotColor = 'bg-emerald-500';
                } else {
                    if (hasMaterial) {
                        status = 'scheduled_ready';
                        statusLabel = 'Modul Tersedia';
                        statusDotColor = 'bg-blue-600';
                    } else {
                        status = 'scheduled_pending';
                        statusLabel = 'Menunggu Modul';
                        statusDotColor = 'bg-amber-500';
                    }
                }

                slots.push({
                    id: journalId || materialId || `slot-${isoDate}-${dayOfWeek}`,
                    num: slotCounter++,
                    isoDate,
                    dayOfWeek,
                    dayName,
                    formattedDate,
                    timeRange: '07:30 - 15:30 WIB',
                    room: 'Lab DTP',
                    sessionType,
                    topic,
                    hasRealTopic,
                    subject,
                    mentor: finalMentor,
                    hasMaterial,
                    material: matchedMaterial || null,
                    materialId,
                    hasJournal,
                    journalId,
                    hasStudentLogbook,
                    studentLogbookStatus: matchedLogbook?.status_capaian,
                    status,
                    statusLabel,
                    statusDotColor,
                    isPast,
                    isToday,
                });
            }
        }

        return slots;
    }, [
        selectedYear,
        selectedMonth,
        activeDaysToInclude,
        journals,
        relevantMaterials,
        logbooks,
        todayIso,
        todayStatus,
        studentBidang,
        isInternalTeacher,
        isIndustryMentor,
        isStudent,
        currentUser
    ]);

    // Sesi Fokus Terdekat (Smart Anchor)
    const nearestSession = useMemo(() => {
        const active = monthlySlots.find(s => s.status === 'active');
        if (active) return active;

        const todaySlot = monthlySlots.find(s => s.isoDate === todayIso);
        if (todaySlot) return todaySlot;

        const upcoming = monthlySlots.find(s => s.isoDate > todayIso);
        if (upcoming) return upcoming;

        return monthlySlots[0] || null;
    }, [monthlySlots, todayIso]);

    // Hitung Mundur Menuju Sesi Terdekat
    const countdownInfo = useMemo(() => {
        if (!nearestSession) return null;
        if (nearestSession.isToday) return { label: 'Hari Ini', isUrgent: true };

        const targetDate = new Date(nearestSession.isoDate);
        const diffDays = Math.ceil((targetDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

        if (diffDays === 1) return { label: 'Besok', isUrgent: true };
        if (diffDays > 1) return { label: `${diffDays} hari lagi`, isUrgent: false };
        return { label: 'Telah lewat', isUrgent: false };
    }, [nearestSession, today]);

    // Tanggal-tanggal di Bulan Terpilih untuk Strip Horizontal Mobile
    const monthCalendarDays = useMemo(() => {
        const totalDays = new Date(selectedYear, selectedMonth + 1, 0).getDate();
        const days = [];
        for (let d = 1; d <= totalDays; d++) {
            const dt = new Date(selectedYear, selectedMonth, d);
            const dow = dt.getDay();
            const yyyy = dt.getFullYear();
            const mm = String(dt.getMonth() + 1).padStart(2, '0');
            const dd = String(d).padStart(2, '0');
            const iso = `${yyyy}-${mm}-${dd}`;
            const hasKbm = activeDaysToInclude.includes(dow);
            days.push({
                dayNum: d,
                dow,
                dowName: DAY_NAMES_SHORT[dow],
                iso,
                isToday: iso === todayIso,
                hasKbm,
                slot: hasKbm ? monthlySlots.find(s => s.isoDate === iso) : undefined,
            });
        }
        return days;
    }, [selectedYear, selectedMonth, activeDaysToInclude, todayIso, monthlySlots]);

    // Statistik Ringkas Bulanan
    const stats = useMemo(() => {
        const total = monthlySlots.length;
        const completed = monthlySlots.filter(s => s.isPast || s.status === 'completed').length;
        const readyMaterials = monthlySlots.filter(s => s.hasMaterial).length;
        return { total, completed, readyMaterials };
    }, [monthlySlots]);

    // Scroll otomatis strip horizontal ke tanggal hari ini
    useEffect(() => {
        if (dateStripRef.current && isCurrentMonthActive) {
            const todayElement = dateStripRef.current.querySelector('[data-is-today="true"]');
            if (todayElement) {
                todayElement.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
            }
        }
    }, [isCurrentMonthActive]);

    if (isLoading) {
        return (
            <div className="w-full max-w-[1680px] mx-auto py-24 flex flex-col items-center justify-center gap-3">
                <Loader2 className="w-8 h-8 text-[#D6001C] animate-spin" />
                <p className="text-sm text-neutral-500 font-medium">Memuat jadwal KBM...</p>
            </div>
        );
    }

    return (
        <div className="w-full max-w-[1680px] mx-auto space-y-4 sm:space-y-6 pb-20 sm:pb-16">
            {/* ── 1. UNIFIED APP HEADER (DESKTOP & MOBILE) ── */}
            <div className="pt-1">
                {/* Mobile Native Topbar */}
                <div className="flex sm:hidden items-center justify-between min-h-[44px] gap-2 pb-1.5 border-b border-neutral-100">
                    {isStudent && (
                        <Link
                            href="/"
                            className="w-9 h-9 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-neutral-700 flex items-center justify-center transition-colors active:scale-95 shrink-0"
                            title="Kembali"
                        >
                            <ArrowLeft className="w-4.5 h-4.5" />
                        </Link>
                    )}

                    <div className={clsx("flex-1 min-w-0", isStudent ? "text-center" : "text-left")}>
                        <h1 className="text-base font-extrabold text-neutral-900 tracking-tight truncate">
                            Jadwal KBM DTP
                        </h1>
                        <p className="text-[11px] font-medium text-neutral-500 truncate">
                            {MONTH_NAMES_ID[selectedMonth]} {selectedYear}
                        </p>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                        <button
                            type="button"
                            onClick={handlePrevMonth}
                            className="w-8 h-8 rounded-lg bg-neutral-50 hover:bg-neutral-100 text-neutral-700 flex items-center justify-center transition-colors cursor-pointer"
                            title="Bulan sebelumnya"
                        >
                            <ChevronLeft className="w-4 h-4" />
                        </button>
                        <button
                            type="button"
                            onClick={handleNextMonth}
                            className="w-8 h-8 rounded-lg bg-neutral-50 hover:bg-neutral-100 text-neutral-700 flex items-center justify-center transition-colors cursor-pointer"
                            title="Bulan berikutnya"
                        >
                            <ChevronRight className="w-4 h-4" />
                        </button>
                    </div>
                </div>

                {/* Desktop Topbar */}
                <div className="hidden sm:flex flex-row items-center justify-between gap-4 py-2 border-b border-neutral-200/80">
                    <div className="flex items-center gap-3">
                        <h1 className="text-2xl sm:text-3xl font-extrabold text-neutral-900 tracking-tight">
                            Jadwal KBM Praktikum
                        </h1>
                        {!isStudent && (
                            <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-neutral-100 text-neutral-700 border border-neutral-200/80">
                                {isInternalTeacher && 'Pengajar Internal • Jadwal Rabu'}
                                {isIndustryMentor && 'Mentor Industri • Jadwal Kamis'}
                                {isAdmin && 'Monitoring KBM DTP'}
                            </span>
                        )}
                    </div>

                    {/* Month Picker Controls */}
                    <div className="flex items-center gap-2">
                        <div className="inline-flex items-center bg-white border border-neutral-200 rounded-xl p-0.5 shadow-2xs h-9">
                            <button
                                type="button"
                                onClick={handlePrevMonth}
                                className="p-1.5 text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer"
                                title="Bulan sebelumnya"
                            >
                                <ChevronLeft className="w-4 h-4" />
                            </button>
                            <span className="px-3 text-xs font-bold text-neutral-800 font-mono whitespace-nowrap min-w-[130px] text-center">
                                {MONTH_NAMES_ID[selectedMonth]} {selectedYear}
                            </span>
                            <button
                                type="button"
                                onClick={handleNextMonth}
                                className="p-1.5 text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer"
                                title="Bulan berikutnya"
                            >
                                <ChevronRight className="w-4 h-4" />
                            </button>
                        </div>

                        {!isCurrentMonthActive && (
                            <button
                                type="button"
                                onClick={handleResetCurrentMonth}
                                className="px-3 h-9 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-xs font-bold text-neutral-700 shadow-2xs transition-colors cursor-pointer"
                            >
                                Bulan Ini
                            </button>
                        )}
                    </div>
                </div>
            </div>

            {/* Filter Hari Khusus Admin */}
            {isAdmin && (
                <div className="flex items-center gap-2 border-b border-neutral-100 pb-2 overflow-x-auto no-scrollbar">
                    <span className="text-xs font-semibold text-neutral-500 mr-1 shrink-0">Tampilkan Jadwal:</span>
                    <button
                        type="button"
                        onClick={() => setAdminSelectedDay(3)}
                        className={clsx(
                            'px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer shrink-0',
                            adminSelectedDay === 3 ? 'bg-neutral-900 text-white shadow-2xs' : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
                        )}
                    >
                        Sesi Rabu (Internal)
                    </button>
                    <button
                        type="button"
                        onClick={() => setAdminSelectedDay(4)}
                        className={clsx(
                            'px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer shrink-0',
                            adminSelectedDay === 4 ? 'bg-neutral-900 text-white shadow-2xs' : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
                        )}
                    >
                        Sesi Kamis (Industri)
                    </button>
                    <button
                        type="button"
                        onClick={() => setAdminSelectedDay('all')}
                        className={clsx(
                            'px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer shrink-0',
                            adminSelectedDay === 'all' ? 'bg-neutral-900 text-white shadow-2xs' : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
                        )}
                    >
                        Semua Sesi
                    </button>
                </div>
            )}

            {/* ── 2. MOBILE NATIVE VIEW: DATE STRIP & CONTINUOUS LIST ── */}
            <div className="block sm:hidden space-y-3">
                {/* Horizontal Native Date Strip */}
                <div
                    ref={dateStripRef}
                    className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1 px-0.5 border-b border-neutral-100"
                >
                    {monthCalendarDays.map((d) => {
                        const isSelected = selectedDateIso === d.iso;
                        return (
                            <button
                                key={d.iso}
                                type="button"
                                data-is-today={d.isToday ? 'true' : undefined}
                                onClick={() => {
                                    setSelectedDateIso(d.iso);
                                    if (d.slot) {
                                        setActiveDetailSlot(d.slot);
                                    }
                                }}
                                className={clsx(
                                    "flex flex-col items-center justify-center min-w-[42px] py-2 rounded-xl transition-all cursor-pointer relative shrink-0",
                                    d.isToday
                                        ? "bg-neutral-900 text-white"
                                        : isSelected
                                        ? "bg-neutral-200/80 text-neutral-900 font-bold"
                                        : "hover:bg-neutral-100 text-neutral-700"
                                )}
                            >
                                <span className={clsx(
                                    "text-[10px] font-medium uppercase tracking-tight",
                                    d.isToday ? "text-neutral-300" : "text-neutral-400"
                                )}>
                                    {d.dowName}
                                </span>
                                <span className="text-sm font-bold font-mono mt-0.5">
                                    {d.dayNum}
                                </span>

                                {/* KBM Dot Indicator */}
                                {d.hasKbm && (
                                    <span className={clsx(
                                        "w-1 h-1 rounded-full mt-1",
                                        d.isToday ? "bg-[#D6001C]" : "bg-neutral-900"
                                    )} />
                                )}
                            </button>
                        );
                    })}
                </div>

                {/* Sesi Terdekat Glance Bar (Minimalist Banner Native) */}
                {nearestSession && (
                    <div
                        onClick={() => setActiveDetailSlot(nearestSession)}
                        className="px-3.5 py-2.5 rounded-xl bg-neutral-50 border border-neutral-200 flex items-center justify-between gap-3 cursor-pointer active:bg-neutral-100 transition-colors"
                    >
                        <div className="min-w-0 flex items-center gap-2.5">
                            <span className="w-2 h-2 rounded-full bg-[#D6001C] shrink-0" />
                            <div className="truncate">
                                <span className="text-[11px] font-bold text-neutral-900 mr-2 truncate">
                                    {nearestSession.isToday ? 'Sesi Hari Ini' : `Sesi ${nearestSession.dayName}`}:
                                </span>
                                <span className="text-[11px] text-neutral-600 truncate">
                                    {nearestSession.topic}
                                </span>
                            </div>
                        </div>

                        <span className="text-[10px] font-mono font-bold text-[#D6001C] shrink-0 bg-white px-2 py-0.5 rounded border border-neutral-200">
                            {countdownInfo?.label}
                        </span>
                    </div>
                )}

                {/* Continuous Native List View (Non-Card Grouped Agenda) */}
                <div className="divide-y divide-neutral-100 border-t border-b border-neutral-100">
                    {monthlySlots.length === 0 ? (
                        <div className="py-12 text-center text-xs text-neutral-400">
                            Tidak ada jadwal sesi KBM pada bulan ini.
                        </div>
                    ) : (
                        monthlySlots.map((slot) => {
                            const dateParts = slot.isoDate.split('-');
                            const dayNum = dateParts[2] || '01';

                            return (
                                <div
                                    key={slot.id}
                                    onClick={() => setActiveDetailSlot(slot)}
                                    className={clsx(
                                        "flex items-center gap-3.5 py-3 px-1 transition-colors active:bg-neutral-50 cursor-pointer",
                                        slot.isToday ? "bg-red-50/20" : ""
                                    )}
                                >
                                    {/* Date Column (Left Anchor) */}
                                    <div className="w-10 text-center shrink-0">
                                        <span className={clsx(
                                            "text-lg font-black font-mono block leading-none",
                                            slot.isToday ? "text-[#D6001C]" : "text-neutral-900"
                                        )}>
                                            {dayNum}
                                        </span>
                                        <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-tight block mt-0.5">
                                            {slot.dayName.slice(0, 3)}
                                        </span>
                                    </div>

                                    {/* Vertical Hairline Bar */}
                                    <div className={clsx(
                                        "w-0.5 h-10 rounded-full shrink-0",
                                        slot.isToday
                                            ? "bg-[#D6001C]"
                                            : slot.status === 'completed'
                                            ? "bg-emerald-500"
                                            : "bg-neutral-200"
                                    )} />

                                    {/* Information Body */}
                                    <div className="flex-1 min-w-0 space-y-0.5">
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                            <span className="text-[10px] font-mono font-bold text-neutral-400">
                                                Sesi {String(slot.num).padStart(2, '0')}
                                            </span>
                                            <span className="text-neutral-300">•</span>
                                            <span className="text-[10px] font-mono text-neutral-500">
                                                07:30 - 15:30 WIB
                                            </span>
                                            {/* Status Badge: Tampilan netral untuk Sesi Telah Lewat dengan dot hijau */}
                                            <span className={clsx(
                                                "ml-auto text-[10px] font-semibold px-2 py-0.5 rounded-full border inline-flex items-center gap-1",
                                                slot.isToday
                                                    ? "bg-red-50 text-[#D6001C] border-red-200 font-bold"
                                                    : "bg-neutral-50 text-neutral-700 border-neutral-200"
                                            )}>
                                                <span className={clsx('w-1.5 h-1.5 rounded-full shrink-0', slot.statusDotColor)} />
                                                <span>{slot.statusLabel}</span>
                                            </span>
                                        </div>

                                        <h3 className="text-xs font-bold text-neutral-900 leading-snug truncate">
                                            {slot.topic}
                                        </h3>

                                        <p className="text-[11px] text-neutral-500 truncate">
                                            {slot.mentor} • {slot.room}
                                        </p>
                                    </div>

                                    {/* Chevron Right */}
                                    <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
                                </div>
                            );
                        })
                    )}
                </div>
            </div>

            {/* ── 3. DESKTOP DUAL-PANE VIEW (AGENDA KIRI 65% + KALENDER KANAN 35%) ── */}
            <div className="hidden sm:grid grid-cols-12 gap-5 items-start">
                {/* ── SISI KIRI (8 KOLOM / 65%): AGENDA LINIMASA SESI TERSTRUKTUR ── */}
                <div className="col-span-8 space-y-4">
                    {/* Ringkasan Strip Sesi */}
                    <div className="flex items-center justify-between p-3.5 rounded-2xl bg-white border border-neutral-200/90 shadow-2xs text-xs">
                        <div className="flex items-center gap-4">
                            <div className="flex items-center gap-1.5">
                                <span className="font-bold text-neutral-400 uppercase text-[10px] tracking-wider">Total:</span>
                                <span className="font-mono font-bold text-neutral-900">{stats.total} Sesi</span>
                            </div>
                            <span className="text-neutral-200">•</span>
                            <div className="flex items-center gap-1.5">
                                <span className="font-bold text-neutral-400 uppercase text-[10px] tracking-wider">Selesai:</span>
                                <span className="font-mono font-bold text-emerald-700">{stats.completed} Pertemuan</span>
                            </div>
                            <span className="text-neutral-200">•</span>
                            <div className="flex items-center gap-1.5">
                                <span className="font-bold text-neutral-400 uppercase text-[10px] tracking-wider">Modul Siap:</span>
                                <span className="font-mono font-bold text-neutral-800">{stats.readyMaterials} Modul</span>
                            </div>
                        </div>

                        <div className="flex items-center gap-3 text-[11px] text-neutral-500 font-medium">
                            <span className="flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full bg-emerald-500" /> Selesai
                            </span>
                            <span className="flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full bg-blue-500" /> Modul Siap
                            </span>
                            <span className="flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full bg-amber-500" /> Menunggu Modul
                            </span>
                        </div>
                    </div>

                    {/* Linimasa Sesi Terstruktur */}
                    <div className="bg-white rounded-2xl border border-neutral-200/90 shadow-2xs overflow-hidden">
                        <div className="px-5 py-3 border-b border-neutral-100 bg-neutral-50/70 flex items-center justify-between">
                            <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-700 font-mono">
                                Linimasa Sesi Praktikum
                            </h2>
                            <span className="text-[11px] text-neutral-500 font-mono">
                                {monthlySlots.length} Pertemuan
                            </span>
                        </div>

                        {monthlySlots.length === 0 ? (
                            <div className="p-12 text-center text-xs text-neutral-400">
                                Tidak ada jadwal sesi praktikum pada bulan ini.
                            </div>
                        ) : (
                            <div className="divide-y divide-neutral-100">
                                {monthlySlots.map((slot) => {
                                    return (
                                        <div
                                            key={slot.id}
                                            className={clsx(
                                                "p-4 flex items-center justify-between gap-4 transition-colors hover:bg-neutral-50/60",
                                                slot.isToday ? "bg-red-50/20" : ""
                                            )}
                                        >
                                            {/* Sisi Kiri: Tanggal & Sesi */}
                                            <div className="flex items-start gap-4 min-w-0 flex-1">
                                                <div className={clsx(
                                                    "w-12 h-12 rounded-xl flex flex-col items-center justify-center shrink-0 border text-center font-mono",
                                                    slot.isToday
                                                        ? "bg-neutral-900 text-white border-neutral-900 shadow-2xs"
                                                        : "bg-neutral-50 text-neutral-800 border-neutral-200/80"
                                                )}>
                                                    <span className="text-base font-extrabold leading-none">
                                                        {slot.isoDate.split('-')[2]}
                                                    </span>
                                                    <span className="text-[9px] font-bold uppercase tracking-tight block mt-0.5 opacity-80">
                                                        {slot.dayName.slice(0, 3)}
                                                    </span>
                                                </div>

                                                <div className="min-w-0 space-y-1">
                                                    <div className="flex items-center gap-2 flex-wrap">
                                                        <span className="text-xs font-bold font-mono text-neutral-500">
                                                            Sesi {String(slot.num).padStart(2, '0')}
                                                        </span>
                                                        <span className="text-neutral-300">•</span>
                                                        <span className="text-xs font-mono text-neutral-500">
                                                            07:30 - 15:30 WIB
                                                        </span>
                                                        {/* Status Badge: Tampilan netral untuk Sesi Telah Lewat dengan dot hijau */}
                                                        <span className={clsx(
                                                            "text-[10px] font-semibold px-2 py-0.5 rounded-full border inline-flex items-center gap-1",
                                                            slot.isToday
                                                                ? "bg-red-50 text-[#D6001C] border-red-200 font-bold"
                                                                : "bg-neutral-50 text-neutral-700 border-neutral-200"
                                                        )}>
                                                            <span className={clsx('w-1.5 h-1.5 rounded-full shrink-0', slot.statusDotColor)} />
                                                            <span>{slot.statusLabel}</span>
                                                        </span>
                                                    </div>

                                                    <h3 className="text-sm font-bold text-neutral-900 leading-snug truncate">
                                                        {slot.topic}
                                                    </h3>

                                                    <div className="flex items-center gap-2 text-xs text-neutral-500">
                                                        <span className="font-semibold text-neutral-800">{slot.mentor}</span>
                                                        <span>•</span>
                                                        <span>{slot.room}</span>
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Sisi Kanan: Aksi Cepat Kontekstual */}
                                            <div className="shrink-0 flex items-center gap-2">
                                                {slot.isToday ? (
                                                    <Link
                                                        href={isStudent ? '/logbook' : '/jurnal'}
                                                        className="h-8.5 px-3.5 rounded-xl bg-[#D6001C] hover:bg-[#B50018] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
                                                    >
                                                        <Activity className="w-3.5 h-3.5" />
                                                        <span>{isStudent ? 'Buka Logbook' : 'Masuk Sesi Kelas'}</span>
                                                    </Link>
                                                ) : slot.hasMaterial ? (
                                                    <button
                                                        type="button"
                                                        onClick={() => setPreviewMaterial(slot.material || null)}
                                                        className="h-8.5 px-3 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-800 text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
                                                    >
                                                        <Eye className="w-3.5 h-3.5 text-neutral-500" />
                                                        <span>Pratinjau Modul</span>
                                                    </button>
                                                ) : !isStudent ? (
                                                    <Link
                                                        href={`/materials?date=${slot.isoDate}`}
                                                        className="h-8.5 px-3 rounded-xl border border-[#D6001C]/30 bg-white hover:bg-neutral-50 text-[#D6001C] text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
                                                    >
                                                        <Plus className="w-3.5 h-3.5" />
                                                        <span>Unggah Modul</span>
                                                    </Link>
                                                ) : (
                                                    <span className="text-xs text-neutral-400 font-mono">
                                                        Modul disiapkan
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>

                {/* ── SISI KANAN (4 KOLOM / 35%): MINI CALENDAR WIDGET & FOCUS CARD ── */}
                <div className="col-span-4 space-y-4">
                    {/* Kartu Sesi Terdekat (Smart Focus Hero) */}
                    {nearestSession && (
                        <div className="p-4 sm:p-5 rounded-2xl bg-neutral-900 text-white shadow-xs space-y-3 border border-neutral-800">
                            <div className="flex items-center justify-between">
                                <span className="text-[10px] font-mono uppercase font-bold tracking-widest text-[#D6001C] bg-white/10 px-2 py-0.5 rounded">
                                    {nearestSession.isToday ? 'SESI HARI INI' : 'SESI BERIKUTNYA'}
                                </span>
                                <span className="text-xs font-mono text-white/70">
                                    {countdownInfo?.label}
                                </span>
                            </div>

                            <div className="space-y-1">
                                <h3 className="text-base font-extrabold text-white leading-snug">
                                    {nearestSession.topic}
                                </h3>
                                <p className="text-xs text-white/70">
                                    {nearestSession.formattedDate} • {nearestSession.mentor} • {nearestSession.room}
                                </p>
                            </div>

                            <div className="pt-1">
                                {isStudent ? (
                                    <Link
                                        href="/logbook"
                                        className="w-full h-9 rounded-xl bg-[#D6001C] hover:bg-[#B50018] text-white text-xs font-bold inline-flex items-center justify-center gap-2 shadow-2xs transition-colors cursor-pointer"
                                    >
                                        <Activity className="w-3.5 h-3.5" />
                                        <span>Buka Sesi &amp; Logbook</span>
                                    </Link>
                                ) : (
                                    <Link
                                        href="/jurnal"
                                        className="w-full h-9 rounded-xl bg-[#D6001C] hover:bg-[#B50018] text-white text-xs font-bold inline-flex items-center justify-center gap-2 shadow-2xs transition-colors cursor-pointer"
                                    >
                                        <Activity className="w-3.5 h-3.5" />
                                        <span>Buka Kelas Hari Ini</span>
                                    </Link>
                                )}
                            </div>
                        </div>
                    )}

                    {/* Mini Calendar Widget Desktop */}
                    <div className="p-4 rounded-2xl bg-white border border-neutral-200/90 shadow-2xs space-y-3">
                        <div className="flex items-center justify-between pb-2 border-b border-neutral-100">
                            <span className="text-xs font-bold text-neutral-800">
                                Kalender Sesi
                            </span>
                            <span className="text-[11px] font-mono text-neutral-400">
                                {isStudent ? `Setiap ${studentScheduleDay}` : 'KBM DTP'}
                            </span>
                        </div>

                        {/* 7-Day Header */}
                        <div className="grid grid-cols-7 text-center text-[10px] font-bold text-neutral-400 font-mono">
                            {DAY_NAMES_SHORT.map((day) => (
                                <div key={day} className="py-1">
                                    {day}
                                </div>
                            ))}
                        </div>

                        {/* Grid Matrix Tanggal */}
                        <div className="grid grid-cols-7 text-center gap-y-1">
                            {(() => {
                                const firstDay = new Date(selectedYear, selectedMonth, 1).getDay();
                                const daysInMonth = new Date(selectedYear, selectedMonth + 1, 0).getDate();
                                const blanks = Array.from({ length: firstDay });
                                const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);

                                return (
                                    <>
                                        {blanks.map((_, i) => (
                                            <div key={`blank-${i}`} className="py-1 text-transparent text-xs">
                                                -
                                            </div>
                                        ))}
                                        {days.map((dayNum) => {
                                            const dt = new Date(selectedYear, selectedMonth, dayNum);
                                            const dow = dt.getDay();
                                            const yyyy = dt.getFullYear();
                                            const mm = String(dt.getMonth() + 1).padStart(2, '0');
                                            const dd = String(dayNum).padStart(2, '0');
                                            const iso = `${yyyy}-${mm}-${dd}`;
                                            const isToday = iso === todayIso;
                                            const hasKbm = activeDaysToInclude.includes(dow);

                                            return (
                                                <div
                                                    key={dayNum}
                                                    className={clsx(
                                                        "py-1 text-xs font-mono flex flex-col items-center justify-center relative",
                                                        isToday
                                                            ? "font-extrabold text-[#D6001C]"
                                                            : hasKbm
                                                            ? "font-bold text-neutral-900"
                                                            : "text-neutral-500"
                                                    )}
                                                >
                                                    <span className={clsx(
                                                        "w-6 h-6 flex items-center justify-center rounded-full",
                                                        isToday ? "bg-[#D6001C] text-white" : ""
                                                    )}>
                                                        {dayNum}
                                                    </span>
                                                    {hasKbm && !isToday && (
                                                        <span className="w-1 h-1 rounded-full bg-neutral-900 mt-0.5" />
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </>
                                );
                            })()}
                        </div>
                    </div>
                </div>
            </div>

            {/* ── MODAL: PRATINJAU MODUL PEMBELAJARAN ── */}
            {previewMaterial && (
                <div
                    className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
                    onClick={() => setPreviewMaterial(null)}
                >
                    <div
                        className="bg-white rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl border border-neutral-200 animate-in fade-in zoom-in-95 duration-150"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="p-4 border-b border-neutral-200 flex items-center justify-between gap-3 bg-neutral-50/80">
                            <div className="min-w-0">
                                <h3 className="text-sm sm:text-base font-bold text-neutral-900 truncate">
                                    {previewMaterial.title}
                                </h3>
                                <p className="text-[11px] text-neutral-500">
                                    {previewMaterial.teacherName} • {previewMaterial.subject}
                                </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                                {previewMaterial.contentUrl && (
                                    <a
                                        href={getStorageUrl(previewMaterial.contentUrl)}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="h-8 px-3 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                                    >
                                        <Download className="w-3.5 h-3.5" />
                                        <span className="hidden sm:inline">Unduh Modul</span>
                                    </a>
                                )}
                                <button
                                    type="button"
                                    onClick={() => setPreviewMaterial(null)}
                                    className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 hover:bg-neutral-200 transition-colors cursor-pointer"
                                    title="Tutup"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>
                        </div>

                        <div className="flex-1 bg-neutral-100 p-2 sm:p-4 min-h-[400px] flex items-center justify-center overflow-auto">
                            {previewMaterial.contentUrl ? (
                                <iframe
                                    src={getStorageUrl(previewMaterial.contentUrl)}
                                    className="w-full h-full min-h-[500px] rounded-lg border border-neutral-300 bg-white"
                                    title="Pratinjau Modul"
                                />
                            ) : (
                                <div className="text-center p-8 space-y-2">
                                    <FileText className="w-8 h-8 text-neutral-400 mx-auto" />
                                    <p className="text-xs text-neutral-600">Dokumen modul belum terlampir.</p>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* ── BOTTOM SHEET DETAIL SESI (MOBILE NATIVE FEEL) ── */}
            {activeDetailSlot && (
                <div
                    className="fixed inset-0 z-50 bg-black/60 backdrop-blur-2xs flex items-end sm:hidden animate-in fade-in duration-200"
                    onClick={() => setActiveDetailSlot(null)}
                >
                    <div
                        className="w-full bg-white rounded-t-3xl p-5 space-y-4 max-h-[85vh] overflow-y-auto shadow-2xl animate-in slide-in-from-bottom duration-250 border-t border-neutral-200"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Pull Bar Handle */}
                        <div className="w-12 h-1.5 bg-neutral-200 rounded-full mx-auto" />

                        {/* Header Detail Sesi */}
                        <div className="flex items-start justify-between gap-3 border-b border-neutral-100 pb-3">
                            <div className="space-y-0.5 min-w-0">
                                <div className="flex items-center gap-2">
                                    <span className="text-xs font-mono font-bold text-neutral-500">
                                        Sesi {String(activeDetailSlot.num).padStart(2, '0')}
                                    </span>
                                    {/* Status Badge: Tampilan netral untuk Sesi Telah Lewat dengan dot hijau */}
                                    <span className={clsx(
                                        "text-[10px] font-semibold px-2 py-0.5 rounded-full border inline-flex items-center gap-1",
                                        activeDetailSlot.isToday
                                            ? "bg-red-50 text-[#D6001C] border-red-200 font-bold"
                                            : "bg-neutral-50 text-neutral-700 border-neutral-200"
                                    )}>
                                        <span className={clsx('w-1.5 h-1.5 rounded-full shrink-0', activeDetailSlot.statusDotColor)} />
                                        <span>{activeDetailSlot.statusLabel}</span>
                                    </span>
                                </div>
                                <h3 className="text-base font-extrabold text-neutral-900 leading-snug">
                                    {activeDetailSlot.topic}
                                </h3>
                                <p className="text-xs text-neutral-500">
                                    {activeDetailSlot.formattedDate} • 07:30 - 15:30 WIB
                                </p>
                            </div>

                            <button
                                type="button"
                                onClick={() => setActiveDetailSlot(null)}
                                className="p-1.5 rounded-full text-neutral-400 hover:text-neutral-700 bg-neutral-100 cursor-pointer shrink-0"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        {/* Metadata Ringkas */}
                        <div className="space-y-2 text-xs">
                            <div className="flex items-center justify-between p-2.5 rounded-xl bg-neutral-50 border border-neutral-100">
                                <span className="text-neutral-500">Pengajar:</span>
                                <span className="font-bold text-neutral-900">{activeDetailSlot.mentor}</span>
                            </div>
                            <div className="flex items-center justify-between p-2.5 rounded-xl bg-neutral-50 border border-neutral-100">
                                <span className="text-neutral-500">Ruangan:</span>
                                <span className="font-medium text-neutral-800">{activeDetailSlot.room}</span>
                            </div>
                        </div>

                        {/* Tombol Aksi Langsung */}
                        <div className="pt-2 space-y-2">
                            {activeDetailSlot.isToday ? (
                                <Link
                                    href={isStudent ? '/logbook' : '/jurnal'}
                                    className="w-full h-11 rounded-xl bg-[#D6001C] active:scale-[0.99] text-white text-xs font-bold inline-flex items-center justify-center gap-2 shadow-xs cursor-pointer"
                                >
                                    <Activity className="w-4 h-4" />
                                    <span>{isStudent ? 'Buka Sesi & Isi Logbook' : 'Masuk Kelas Presensi'}</span>
                                </Link>
                            ) : isStudent && activeDetailSlot.isPast ? (
                                <Link
                                    href="/logbook"
                                    className="w-full h-10 rounded-xl bg-neutral-900 active:scale-[0.99] text-white text-xs font-bold inline-flex items-center justify-center gap-2 shadow-xs cursor-pointer"
                                >
                                    <BookOpen className="w-4 h-4" />
                                    <span>Lihat Catatan Logbook</span>
                                </Link>
                            ) : null}

                            {activeDetailSlot.hasMaterial && activeDetailSlot.material && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setPreviewMaterial(activeDetailSlot.material || null);
                                        setActiveDetailSlot(null);
                                    }}
                                    className="w-full h-10 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-800 text-xs font-bold inline-flex items-center justify-center gap-2 shadow-2xs cursor-pointer"
                                >
                                    <Eye className="w-4 h-4 text-neutral-500" />
                                    <span>Pratinjau Modul Materi</span>
                                </button>
                            )}

                            <button
                                type="button"
                                onClick={() => setActiveDetailSlot(null)}
                                className="w-full h-9 rounded-xl text-neutral-500 text-xs font-semibold hover:bg-neutral-100 transition-colors cursor-pointer"
                            >
                                Tutup
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
