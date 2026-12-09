'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import {
    ChevronLeft,
    ChevronRight,
    ChevronDown,
    Loader2,
    FileText,
    Plus,
    Activity,
    Download,
    Eye,
    X,
    BookOpen,
    ExternalLink,
    Check,
} from 'lucide-react';
import clsx from 'clsx';
import { useSidebar } from '@/components/SidebarContext';
import { materialService } from '@/services/materialService';
import { journalService } from '@/services/journalService';
import { subjectService } from '@/services/subjectService';
import { sesiBelajarService, SesiKelasStatus } from '@/services/sesiBelajarService';
import { authService } from '@/services/authService';
import { logbookService, LogbookEntryDTO } from '@/services/logbookService';
import { apiClient, authStorage, getStorageUrl } from '@/services/apiClient';
import { generateMonthOptions } from '@/utils/dateHelpers';
import { Material, JournalEntry, SubjectDTO } from '@/types';

const MONTH_NAMES_ID = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

const DAY_NAMES_SHORT = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

interface ScheduleAdjustment {
    id?: string;
    timeRange?: string;
    note?: string;
}

const SCHEDULE_ADJUSTMENTS_KEY = 'dtp_schedule_adjustments';

function loadScheduleAdjustments(): Record<string, ScheduleAdjustment> {
    if (typeof window === 'undefined') return {};
    try {
        const raw = localStorage.getItem(SCHEDULE_ADJUSTMENTS_KEY);
        if (!raw) return {};
        const parsed = JSON.parse(raw) as Record<string, ScheduleAdjustment>;
        return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
        return {};
    }
}

interface ScheduleSessionItem {
    id: string;
    num: number;
    isoDate: string;
    dayOfWeek: number; // 3 = Rabu, 4 = Kamis
    dayName: 'Rabu' | 'Kamis';
    formattedDate: string;
    timeRange: string;
    sessionType: 'Internal' | 'Industrial';
    topic: string;
    hasRealTopic: boolean;
    subjectId?: string;
    subject: string;
    mentor: string;
    hasMaterial: boolean;
    material: Material | null;
    materialId?: string;
    hasJournal: boolean;
    journalId?: string;
    hasStudentLogbook: boolean;
    studentLogbookStatus?: string;
    adjustment?: ScheduleAdjustment;
    status: 'active' | 'completed' | 'missed' | 'scheduled_ready' | 'scheduled_pending' | 'today_upcoming' | 'today_ready';
    statusLabel: string;
    statusDotColor: string;
    statusTextColor: string;
    isPast: boolean;
    isToday: boolean;
}

function formatClockRange(startStr?: string, endStr?: string): string {
    const parseClock = (raw?: string): string | null => {
        if (!raw) return null;
        const d = new Date(raw);
        if (isNaN(d.getTime())) return null;
        return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    };

    const startClock = parseClock(startStr);
    const endClock = parseClock(endStr);
    if (startClock && endClock) return `${startClock}–${endClock}`;
    if (startClock) return `Mulai ${startClock}`;
    return '13:00–15:30';
}

function getPreviewKind(url: string): 'image' | 'pdf' | 'external' {
    const clean = url.split('?')[0].toLowerCase();
    if (/\.(png|jpe?g|webp|gif|svg)$/.test(clean) || url.startsWith('data:image/')) {
        return 'image';
    }
    if (
        clean.includes('youtube.com') ||
        clean.includes('youtu.be') ||
        clean.includes('github.com') ||
        clean.includes('figma.com') ||
        clean.includes('drive.google.com') ||
        /\.(docx?|pptx?|xlsx?|zip|rar)$/.test(clean)
    ) {
        return 'external';
    }
    return 'pdf';
}

export default function SchedulePage() {
    const { userRole } = useSidebar();

    const [currentUser, setCurrentUser] = useState<(import('@/types').AppUserDTO & {
        bidang_kompetensi?: { nama_bidang?: string };
        bidang?: { nama_bidang?: string };
        siswa?: { bidang_id?: string | null };
    }) | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    // Filter Kalender
    const [selectedYear, setSelectedYear] = useState<number>(() => new Date().getFullYear());
    const [selectedMonth, setSelectedMonth] = useState<number>(() => new Date().getMonth());
    const [highlightedDateIso, setHighlightedDateIso] = useState<string>('');
    const [isMonthDropdownOpen, setIsMonthDropdownOpen] = useState(false);
    const mobilePickerRef = useRef<HTMLDivElement>(null);
    const desktopPickerRef = useRef<HTMLDivElement>(null);

    const monthOptions = useMemo(() => generateMonthOptions(12, 6), []);
    const activeMonthCode = `${selectedYear}-${String(selectedMonth + 1).padStart(2, '0')}`;

    useEffect(() => {
        if (!isMonthDropdownOpen) return;
        const handleOutside = (e: MouseEvent) => {
            const target = e.target as Node;
            const inMobile = mobilePickerRef.current?.contains(target);
            const inDesktop = desktopPickerRef.current?.contains(target);
            if (!inMobile && !inDesktop) {
                setIsMonthDropdownOpen(false);
            }
        };
        const handleEscape = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setIsMonthDropdownOpen(false);
        };
        document.addEventListener('mousedown', handleOutside);
        document.addEventListener('keydown', handleEscape);
        return () => {
            document.removeEventListener('mousedown', handleOutside);
            document.removeEventListener('keydown', handleEscape);
        };
    }, [isMonthDropdownOpen]);

    // Modal & Bottom Sheet States
    const [activeDetailSlot, setActiveDetailSlot] = useState<ScheduleSessionItem | null>(null);
    const [previewMaterial, setPreviewMaterial] = useState<Material | null>(null);
    const [previewAttachmentIdx, setPreviewAttachmentIdx] = useState(0);
    const [adjustments, setAdjustments] = useState<Record<string, ScheduleAdjustment>>(() => loadScheduleAdjustments());
    const [isEditingSchedule, setIsEditingSchedule] = useState(false);
    const [adjTimeRange, setAdjTimeRange] = useState('');
    const [adjNote, setAdjNote] = useState('');
    const [adjError, setAdjError] = useState<string | null>(null);

    // Filter Hari (Semua / Rabu / Kamis) & Bidang Admin
    const [selectedDayFilter, setSelectedDayFilter] = useState<3 | 4 | 'all'>('all');
    const [adminSelectedBidang, setAdminSelectedBidang] = useState<string>('all');

    // Data dari API
    const [materials, setMaterials] = useState<Material[]>([]);
    const [journals, setJournals] = useState<JournalEntry[]>([]);
    const [subjects, setSubjects] = useState<SubjectDTO[]>([]);
    const [logbooks, setLogbooks] = useState<LogbookEntryDTO[]>([]);
    const [todayStatus, setTodayStatus] = useState<SesiKelasStatus | null>(null);

    // Identifikasi Peran
    const isInternalTeacher = userRole === 'internal_mentor' || currentUser?.role === 'internal_mentor';
    const isIndustryMentor = userRole === 'industry_mentor' || currentUser?.role === 'industry_mentor';
    const isAdmin = userRole === 'admin' || currentUser?.role === 'admin';
    const isStudent = userRole === 'student' || currentUser?.role === 'student';

    const studentBidang = currentUser?.subject || currentUser?.bidang_kompetensi?.nama_bidang || currentUser?.bidang?.nama_bidang || '';

    const today = useMemo(() => new Date(), []);
    const todayIso = useMemo(() => today.toLocaleDateString('sv-SE'), [today]);

    // Muat data sesuai role (menghindari endpoint 403)
    useEffect(() => {
        let isMounted = true;
        const cachedUser = authStorage.getUser();
        const roleLower = String(cachedUser?.role || userRole || '').toLowerCase();
        const isMentorRole =
            roleLower === 'internal_mentor' ||
            roleLower === 'industry_mentor' ||
            roleLower === 'pengajar_internal' ||
            roleLower === 'pengajar_industri';
        const isStudentRole = roleLower === 'student' || roleLower === 'siswa';

        const fetchData = async () => {
            setIsLoading(true);
            try {
                const [userRes, matRes, jourRes, todayRes, lbRes, subRes] = await Promise.all([
                    authService.getCurrentUser().catch(() => cachedUser),
                    materialService.getAll().catch(() => [] as Material[]),
                    journalService.getAll().catch(() => [] as JournalEntry[]),
                    isMentorRole ? sesiBelajarService.statusHariIni().catch(() => null) : Promise.resolve(null),
                    isStudentRole ? logbookService.getAll().catch(() => [] as LogbookEntryDTO[]) : Promise.resolve([] as LogbookEntryDTO[]),
                    subjectService.getAll().catch(() => [] as SubjectDTO[]),
                ]);

                if (!isMounted) return;

                setCurrentUser(userRes || cachedUser);
                setMaterials(matRes || []);
                setJournals(jourRes || []);
                setTodayStatus(todayRes);
                setLogbooks(lbRes || []);
                setSubjects(subRes || []);

                if (process.env.NEXT_PUBLIC_API_URL) {
                    try {
                        const adjRes = await apiClient.get<{ data?: Array<Record<string, unknown>> }>('/jadwal-penyesuaian');
                        const adjRows = Array.isArray(adjRes?.data) ? adjRes.data : [];
                        if (adjRows.length > 0) {
                            const remoteMap: Record<string, ScheduleAdjustment> = {};
                            adjRows.forEach((row) => {
                                const tanggal = String(row.tanggal ?? '').split('T')[0];
                                const bidangId = String(row.bidang_id ?? 'all');
                                if (!tanggal) return;
                                remoteMap[`${tanggal}:${bidangId}`] = {
                                    id: row.id_penyesuaian ? String(row.id_penyesuaian) : undefined,
                                    timeRange: row.time_range ? String(row.time_range) : undefined,
                                    note: row.note ? String(row.note) : undefined,
                                };
                            });
                            setAdjustments((prev) => {
                                const merged = { ...prev, ...remoteMap };
                                if (typeof window !== 'undefined') {
                                    localStorage.setItem(SCHEDULE_ADJUSTMENTS_KEY, JSON.stringify(merged));
                                }
                                return merged;
                            });
                        }
                    } catch {
                        // fallback ke cache lokal
                    }
                }
            } finally {
                if (isMounted) setIsLoading(false);
            }
        };

        fetchData();
        return () => {
            isMounted = false;
        };
    }, [userRole]);

    // Hari Aktif KBM Berdasarkan Filter (Mendukung Lintas Hari Rabu & Kamis)
    const activeDaysToInclude = useMemo((): number[] => {
        if (selectedDayFilter === 3) return [3];
        if (selectedDayFilter === 4) return [4];
        return [3, 4];
    }, [selectedDayFilter]);

    // Resolusi Bidang yang Ditampilkan untuk Role Aktif
    const scopedSubjects = useMemo((): SubjectDTO[] => {
        const currentUid = String(currentUser?.id_user || currentUser?.id || '');
        const userBidangId = String(currentUser?.bidang_id || currentUser?.siswa?.bidang_id || '');

        if (isAdmin) {
            if (adminSelectedBidang !== 'all') {
                return subjects.filter((s) => String(s.id) === adminSelectedBidang);
            }
            return subjects;
        }

        if (userBidangId) {
            const byId = subjects.filter((s) => String(s.id) === userBidangId);
            if (byId.length > 0) return byId;
        }

        if (currentUid && (isInternalTeacher || isIndustryMentor)) {
            const byMentor = subjects.filter(
                (s) =>
                    String(s.mentorId || '') === currentUid ||
                    Boolean(s.pengajar?.some((p) => String(p.id_user || p.id || '') === currentUid))
            );
            if (byMentor.length > 0) return byMentor;
        }

        if (studentBidang) {
            const byName = subjects.filter((s) => s.name.toLowerCase() === studentBidang.toLowerCase());
            if (byName.length > 0) return byName;
        }

        return [];
    }, [isAdmin, adminSelectedBidang, subjects, currentUser, isInternalTeacher, isIndustryMentor, studentBidang]);

    // Navigasi Bulan
    const handlePrevMonth = () => {
        setHighlightedDateIso('');
        if (selectedMonth === 0) {
            setSelectedMonth(11);
            setSelectedYear((prev) => prev - 1);
        } else {
            setSelectedMonth((prev) => prev - 1);
        }
    };

    const handleNextMonth = () => {
        setHighlightedDateIso('');
        if (selectedMonth === 11) {
            setSelectedMonth(0);
            setSelectedYear((prev) => prev + 1);
        } else {
            setSelectedMonth((prev) => prev + 1);
        }
    };

    const handleResetCurrentMonth = () => {
        const now = new Date();
        setSelectedYear(now.getFullYear());
        setSelectedMonth(now.getMonth());
        setHighlightedDateIso('');
        setIsMonthDropdownOpen(false);
    };

    const handleSelectMonthCode = (code: string) => {
        const [yStr, mStr] = code.split('-');
        const y = Number(yStr);
        const m = Number(mStr);
        if (!Number.isNaN(y) && !Number.isNaN(m) && m >= 1 && m <= 12) {
            setSelectedYear(y);
            setSelectedMonth(m - 1);
            setHighlightedDateIso('');
        }
        setIsMonthDropdownOpen(false);
    };

    const isCurrentMonthActive = useMemo(() => {
        return selectedYear === today.getFullYear() && selectedMonth === today.getMonth();
    }, [selectedYear, selectedMonth, today]);

    // Kompilasi Seluruh Sesi Bulanan
    const monthlySlots = useMemo((): ScheduleSessionItem[] => {
        const slots: ScheduleSessionItem[] = [];
        const totalDays = new Date(selectedYear, selectedMonth + 1, 0).getDate();
        const currentUid = String(currentUser?.id_user || currentUser?.id || '');
        const userBidangId = String(currentUser?.bidang_id || currentUser?.siswa?.bidang_id || '');
        let slotCounter = 1;

        const targetBidangs: Array<SubjectDTO | null> =
            scopedSubjects.length > 0 ? scopedSubjects : [null];

        for (let d = 1; d <= totalDays; d++) {
            const dt = new Date(selectedYear, selectedMonth, d);
            const dayOfWeek = dt.getDay();
            if (!activeDaysToInclude.includes(dayOfWeek)) continue;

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
                year: 'numeric',
            });

            const isToday = isoDate === todayIso;
            const isPast = isoDate < todayIso;

            for (const sub of targetBidangs) {
                const targetBidangId = sub ? String(sub.id) : userBidangId;
                const targetBidangName = sub?.name || studentBidang || 'Bidang Keahlian DTP';

                const matchedMaterial = materials.find((m) => {
                    if (!m.date && !m.tanggal_sesi) return false;
                    const mDate = String(m.date || m.tanggal_sesi).split('T')[0];
                    if (mDate !== isoDate) return false;
                    const matchesDayType =
                        sessionType === 'Internal'
                            ? m.type === 'Internal' || m.dayOfWeek === 'Rabu'
                            : m.type === 'Industrial' || m.dayOfWeek === 'Kamis';
                    if (!matchesDayType) return false;
                    if (targetBidangId && m.bidang_id) {
                        return String(m.bidang_id) === targetBidangId;
                    }
                    return sub ? m.subject.toLowerCase() === sub.name.toLowerCase() : true;
                });

                const matchedJournal = journals.find((j) => {
                    if (!j.date) return false;
                    const jDate = String(j.date).split('T')[0];
                    if (jDate !== isoDate) return false;
                    if (targetBidangId && j.subjectId) {
                        return String(j.subjectId) === targetBidangId;
                    }
                    if (sub && j.subject) {
                        return j.subject.toLowerCase() === sub.name.toLowerCase();
                    }
                    if (matchedMaterial?.bidang_id && j.subjectId) {
                        return String(j.subjectId) === String(matchedMaterial.bidang_id);
                    }
                    return targetBidangs.length === 1;
                });

                const matchedLogbook = isStudent
                    ? logbooks.find((lb) => {
                          const lbDate = (lb.tanggal_kegiatan || lb.tanggal || '').split('T')[0];
                          if (lbDate !== isoDate) return false;
                          const lbExt = lb as LogbookEntryDTO & { student_id?: string | number; user_id?: string | number };
                          const lbUid = String(lb.siswa_id ?? lbExt.student_id ?? lbExt.user_id ?? '');
                          return !currentUid || !lbUid || lbUid === currentUid;
                      })
                    : undefined;

                const adjKey = `${isoDate}:${targetBidangId || 'all'}`;
                const slotAdj = adjustments[adjKey] || adjustments[`${isoDate}:all`];
                const subjectPengajar = sub?.pengajar || [];
                const masterInternalMentor = subjectPengajar.find(
                    (p) => p.role === 'pengajar_internal' || p.role === 'internal_mentor'
                )?.nama_lengkap;
                const masterIndustryMentor = subjectPengajar.find(
                    (p) => p.role === 'pengajar_industri' || p.role === 'industry_mentor'
                )?.nama_lengkap;
                const hasRealSlotActivity = Boolean(
                    matchedJournal || matchedMaterial || matchedLogbook || slotAdj
                );

                // Jika bidang belum memiliki Mentor Industri (dan pengguna bukan Mentor Industri),
                // jangan tampilkan slot kosong hari Kamis kecuali ada materi, jurnal, atau penyesuaian jadwal nyata.
                if (
                    sessionType === 'Industrial' &&
                    !masterIndustryMentor &&
                    !isIndustryMentor &&
                    !hasRealSlotActivity
                ) {
                    continue;
                }

                // Jika bidang sudah punya pengajar tetapi belum ada Guru Internal (Rabu),
                // lewati slot kosong hari Rabu kecuali ada data aktivitas nyata.
                if (
                    sessionType === 'Internal' &&
                    subjectPengajar.length > 0 &&
                    !masterInternalMentor &&
                    !isInternalTeacher &&
                    !hasRealSlotActivity
                ) {
                    continue;
                }

                const hasJournal = Boolean(matchedJournal);
                const hasMaterial = Boolean(matchedMaterial);
                const hasStudentLogbook = Boolean(matchedLogbook);
                const journalId = matchedJournal?.id || matchedJournal?.id_sesi;
                const materialId = matchedMaterial?.id;

                const hasRealTopic = Boolean(matchedJournal?.topic || matchedMaterial?.title);
                const topic = matchedJournal?.topic || matchedMaterial?.title || 'Belum ada materi';

                let mentor = matchedJournal?.mentorName || matchedMaterial?.teacherName;
                if (!mentor) {
                    if (isInternalTeacher && sessionType === 'Internal') {
                        mentor = currentUser?.nama_lengkap || currentUser?.name || masterInternalMentor || 'Guru Internal';
                    } else if (isIndustryMentor && sessionType === 'Industrial') {
                        mentor = currentUser?.nama_lengkap || currentUser?.name || masterIndustryMentor || 'Mentor Industri';
                    } else if (sessionType === 'Internal') {
                        mentor = masterInternalMentor || 'Guru Internal';
                    } else {
                        mentor = masterIndustryMentor || 'Mentor Industri';
                    }
                }

                let status: ScheduleSessionItem['status'] = 'scheduled_pending';
                let statusLabel = 'Menunggu';
                let statusDotColor = 'bg-amber-500';
                let statusTextColor = 'text-amber-700';

                if (isToday) {
                    const nowHour = today.getHours();
                    const nowMinute = today.getMinutes();
                    const beforeStart = nowHour < 7 || (nowHour === 7 && nowMinute < 30);

                    if (todayStatus?.is_active) {
                        status = 'active';
                        statusLabel = 'Berlangsung';
                        statusDotColor = 'bg-emerald-500 animate-pulse';
                        statusTextColor = 'text-emerald-700';
                    } else if (hasJournal || (isStudent && hasStudentLogbook)) {
                        status = 'completed';
                        statusLabel = 'Selesai';
                        statusDotColor = 'bg-emerald-500';
                        statusTextColor = 'text-emerald-700';
                    } else if (todayStatus?.can_check_in || hasMaterial) {
                        status = 'today_ready';
                        statusLabel = 'Siap';
                        statusDotColor = 'bg-blue-600';
                        statusTextColor = 'text-blue-700';
                    } else {
                        status = 'today_upcoming';
                        statusLabel = beforeStart ? '13:00' : 'Menunggu';
                        statusDotColor = 'bg-amber-500';
                        statusTextColor = 'text-amber-700';
                    }
                } else if (isPast) {
                    if (hasJournal || (isStudent && hasStudentLogbook)) {
                        status = 'completed';
                        statusLabel = 'Selesai';
                        statusDotColor = 'bg-emerald-500';
                        statusTextColor = 'text-emerald-700';
                    } else {
                        status = 'missed';
                        statusLabel = isStudent ? 'Terlewat' : 'Tanpa Jurnal';
                        statusDotColor = 'bg-neutral-400';
                        statusTextColor = 'text-neutral-500';
                    }
                } else if (hasMaterial) {
                    status = 'scheduled_ready';
                    statusLabel = 'Modul Siap';
                    statusDotColor = 'bg-blue-600';
                    statusTextColor = 'text-blue-700';
                }

                const timeRange = slotAdj?.timeRange || formatClockRange(matchedJournal?.waktu_mulai, matchedJournal?.waktu_selesai);

                slots.push({
                    id: String(journalId || materialId || `slot-${isoDate}-${dayOfWeek}-${targetBidangId || 'all'}`),
                    num: slotCounter++,
                    isoDate,
                    dayOfWeek,
                    dayName,
                    formattedDate,
                    timeRange,
                    sessionType,
                    topic,
                    hasRealTopic,
                    subjectId: targetBidangId || undefined,
                    subject: matchedJournal?.subject || matchedMaterial?.subject || targetBidangName,
                    mentor: mentor || 'Pengajar DTP',
                    hasMaterial,
                    material: matchedMaterial || null,
                    materialId: materialId ? String(materialId) : undefined,
                    hasJournal,
                    journalId: journalId ? String(journalId) : undefined,
                    hasStudentLogbook,
                    studentLogbookStatus: matchedLogbook?.status_capaian,
                    adjustment: slotAdj,
                    status,
                    statusLabel,
                    statusDotColor,
                    statusTextColor,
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
        scopedSubjects,
        materials,
        journals,
        logbooks,
        adjustments,
        today,
        todayIso,
        todayStatus,
        studentBidang,
        isInternalTeacher,
        isIndustryMentor,
        isStudent,
        currentUser,
    ]);

    // Daftar tanggal unik yang memiliki KBM di bulan terpilih (untuk Mobile Pill Selector)
    const kbmDateGroups = useMemo(() => {
        const map = new Map<
            string,
            {
                isoDate: string;
                dayNum: string;
                dayShort: string;
                isToday: boolean;
                dotColor: string;
                slots: ScheduleSessionItem[];
            }
        >();

        for (const slot of monthlySlots) {
            const existing = map.get(slot.isoDate);
            if (!existing) {
                map.set(slot.isoDate, {
                    isoDate: slot.isoDate,
                    dayNum: slot.isoDate.split('-')[2] || '01',
                    dayShort: slot.dayName.slice(0, 3),
                    isToday: slot.isToday,
                    dotColor: slot.statusDotColor,
                    slots: [slot],
                });
            } else {
                existing.slots.push(slot);
            }
        }
        return Array.from(map.values());
    }, [monthlySlots]);

    // Filter linimasa ketika pengguna mengetuk tanggal tertentu (opsional toggle)
    const hasIndustrySchedule = useMemo(() => {
        if (isIndustryMentor) return true;
        const hasAssignedIndustry = scopedSubjects.some((sub) =>
            (sub.pengajar || []).some(
                (p) => p.role === 'pengajar_industri' || p.role === 'industry_mentor'
            )
        );
        if (hasAssignedIndustry) return true;
        return monthlySlots.some((slot) => slot.dayOfWeek === 4);
    }, [isIndustryMentor, scopedSubjects, monthlySlots]);

    const dayFilterOptions = useMemo(() => {
        if (!hasIndustrySchedule) {
            return [{ key: 3 as const, label: 'Rabu (Internal)' }];
        }
        return [
            { key: 'all' as const, label: 'Semua (Rabu & Kamis)' },
            { key: 3 as const, label: 'Rabu (Internal)' },
            { key: 4 as const, label: 'Kamis (Industri)' },
        ];
    }, [hasIndustrySchedule]);

    const visibleSlots = useMemo(() => {
        if (!highlightedDateIso) return monthlySlots;
        const filtered = monthlySlots.filter((s) => s.isoDate === highlightedDateIso);
        return filtered.length > 0 ? filtered : monthlySlots;
    }, [monthlySlots, highlightedDateIso]);

    // Ringkasan Bulan
    const stats = useMemo(() => {
        const total = monthlySlots.length;
        const completed = monthlySlots.filter((s) => s.hasJournal || (isStudent && s.hasStudentLogbook)).length;
        const remaining = Math.max(0, total - completed);
        const readyMaterials = monthlySlots.filter((s) => s.hasMaterial).length;
        return { total, completed, remaining, readyMaterials };
    }, [monthlySlots, isStudent]);

    const handleOpenDetailSlot = (slot: ScheduleSessionItem) => {
        setActiveDetailSlot(slot);
        setIsEditingSchedule(false);
        setAdjTimeRange(slot.adjustment?.timeRange || slot.timeRange);
        setAdjNote(slot.adjustment?.note || '');
        setAdjError(null);
    };

    const handleSaveScheduleAdjustment = async (slot: ScheduleSessionItem) => {
        if (!adjTimeRange.trim() && !adjNote.trim()) {
            setAdjError('Isi minimal jam pengganti atau keterangan penyesuaian jadwal.');
            return;
        }
        setAdjError(null);
        const key = `${slot.isoDate}:${slot.subjectId || 'all'}`;
        let savedId = adjustments[key]?.id;
        if (process.env.NEXT_PUBLIC_API_URL && slot.subjectId) {
            try {
                const res = await apiClient.post<{ id_penyesuaian?: string }>('/jadwal-penyesuaian', {
                    bidang_id: slot.subjectId,
                    tanggal: slot.isoDate,
                    time_range: adjTimeRange.trim() || null,
                    note: adjNote.trim() || null,
                });
                savedId = res?.data?.id_penyesuaian || savedId;
            } catch {
                // fallback ke cache lokal
            }
        }
        const next: Record<string, ScheduleAdjustment> = {
            ...adjustments,
            [key]: {
                id: savedId,
                timeRange: adjTimeRange.trim() || undefined,
                note: adjNote.trim() || undefined,
            },
        };
        setAdjustments(next);
        if (typeof window !== 'undefined') {
            localStorage.setItem(SCHEDULE_ADJUSTMENTS_KEY, JSON.stringify(next));
        }
        setIsEditingSchedule(false);
        setActiveDetailSlot((prev) =>
            prev
                ? {
                      ...prev,
                      timeRange: adjTimeRange.trim() || prev.timeRange,
                      adjustment: next[key],
                  }
                : null
        );
    };

    const handleClearScheduleAdjustment = async (slot: ScheduleSessionItem) => {
        const key = `${slot.isoDate}:${slot.subjectId || 'all'}`;
        const existingId = adjustments[key]?.id;
        if (process.env.NEXT_PUBLIC_API_URL && existingId) {
            try {
                await apiClient.delete(`/jadwal-penyesuaian/${existingId}`);
            } catch {
                // abaikan jika gagal
            }
        }
        const next = { ...adjustments };
        delete next[key];
        setAdjustments(next);
        if (typeof window !== 'undefined') {
            localStorage.setItem(SCHEDULE_ADJUSTMENTS_KEY, JSON.stringify(next));
        }
        setIsEditingSchedule(false);
        setActiveDetailSlot(null);
    };

    // Pengajar bidang aktif (untuk non-admin / single bidang)
    const activeBidangTeachers = useMemo(() => {
        if (scopedSubjects.length !== 1) return null;
        const matched = scopedSubjects[0];
        const pengajar = matched.pengajar || [];
        return {
            bidangName: matched.name,
            internal: pengajar.find((p) => p.role === 'pengajar_internal' || p.role === 'internal_mentor')?.nama_lengkap || null,
            industry: pengajar.find((p) => p.role === 'pengajar_industri' || p.role === 'industry_mentor')?.nama_lengkap || null,
        };
    }, [scopedSubjects]);

    const showBidangTag = isAdmin && adminSelectedBidang === 'all' && scopedSubjects.length > 1;

    const handleToggleDateFilter = (iso: string) => {
        setHighlightedDateIso((prev) => (prev === iso ? '' : iso));
    };

    const renderMonthStepper = (align: 'left' | 'right', containerRef: React.RefObject<HTMLDivElement | null>) => (
        <div ref={containerRef} className="relative inline-flex items-center">
            <div className="inline-flex items-center bg-white border border-neutral-200 rounded-xl p-0.5 shadow-2xs h-11 sm:h-9">
                <button
                    type="button"
                    onClick={handlePrevMonth}
                    className="w-9 h-9 sm:w-7 sm:h-7 text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer flex items-center justify-center"
                    title="Bulan sebelumnya"
                >
                    <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                    type="button"
                    onClick={() => setIsMonthDropdownOpen((prev) => !prev)}
                    className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 min-w-[136px] h-8 sm:h-7 rounded-lg text-[13px] sm:text-xs font-bold text-neutral-800 font-mono hover:bg-neutral-50 transition-colors cursor-pointer"
                    title="Pilih bulan langsung"
                >
                    <span className="truncate">
                        {MONTH_NAMES_ID[selectedMonth]} {selectedYear}
                    </span>
                    <ChevronDown
                        className={clsx(
                            'w-3.5 h-3.5 text-neutral-500 transition-transform shrink-0',
                            isMonthDropdownOpen && 'rotate-180'
                        )}
                    />
                </button>
                <button
                    type="button"
                    onClick={handleNextMonth}
                    className="w-9 h-9 sm:w-7 sm:h-7 text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer flex items-center justify-center"
                    title="Bulan berikutnya"
                >
                    <ChevronRight className="w-4 h-4" />
                </button>
            </div>

            {isMonthDropdownOpen && (
                <div
                    className={clsx(
                        'absolute top-full mt-1.5 z-40 w-56 max-h-64 overflow-y-auto rounded-xl bg-white border border-neutral-200 shadow-lg py-1 animate-in fade-in duration-100',
                        align === 'left' ? 'left-0' : 'right-0'
                    )}
                >
                    {monthOptions.map((opt) => {
                        const isSelected = opt.code === activeMonthCode;
                        return (
                            <button
                                key={opt.code}
                                type="button"
                                onClick={() => handleSelectMonthCode(opt.code)}
                                className={clsx(
                                    'w-full px-3 py-2 text-left text-xs font-medium flex items-center justify-between gap-2 transition-colors cursor-pointer',
                                    isSelected
                                        ? 'bg-neutral-100 text-neutral-900 font-bold'
                                        : 'text-neutral-700 hover:bg-neutral-50'
                                )}
                            >
                                <span className="truncate font-mono">{opt.label}</span>
                                <span className="flex items-center gap-1.5 shrink-0">
                                    {opt.isCurrent && (
                                        <span className="text-[11px] font-semibold text-[#D6001C]">
                                            Kini
                                        </span>
                                    )}
                                    {isSelected && <Check className="w-3.5 h-3.5 text-neutral-900" />}
                                </span>
                            </button>
                        );
                    })}
                </div>
            )}
        </div>
    );

    if (isLoading) {
        return (
            <div className="w-full max-w-[1680px] mx-auto py-24 flex flex-col items-center justify-center gap-3">
                <Loader2 className="w-8 h-8 text-[#D6001C] animate-spin" />
                <p className="text-sm text-neutral-500 font-medium">Memuat jadwal KBM...</p>
            </div>
        );
    }

    return (
        <div className="w-full max-w-[1680px] mx-auto space-y-4 sm:space-y-5 pb-24 sm:pb-16">
            {/* ── 1. HEADER & NAVIGASI BULAN ── */}
            <div className="pt-1">
                {/* Mobile Header Bar (Unified Month Stepper Dropdown) */}
                <div className="flex sm:hidden items-center justify-between gap-2 pb-2.5 border-b border-neutral-200/80">
                    {renderMonthStepper('left', mobilePickerRef)}

                    {!isCurrentMonthActive ? (
                        <button
                            type="button"
                            onClick={handleResetCurrentMonth}
                            className="h-9 px-2.5 rounded-lg text-xs font-bold text-[#D6001C] hover:bg-neutral-100 transition-colors cursor-pointer shrink-0"
                        >
                            Bulan Ini
                        </button>
                    ) : (
                        <span className="text-xs font-mono font-medium text-neutral-500 shrink-0">
                            {stats.total} Pertemuan
                        </span>
                    )}
                </div>

                {/* Desktop & Tablet Topbar */}
                <div className="hidden sm:flex flex-row items-center justify-between gap-4 py-2 border-b border-neutral-200/80">
                    <div className="flex items-center gap-2.5 flex-wrap min-w-0">
                        <h1 className="text-xl sm:text-2xl font-extrabold text-neutral-900 tracking-tight">
                            {isStudent ? 'Jadwal Saya' : 'Jadwal Mengajar & KBM'}
                        </h1>
                        {!isStudent && (
                            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-lg bg-neutral-100 text-neutral-700 shrink-0">
                                {isInternalTeacher && 'Pengajar Internal (Rabu)'}
                                {isIndustryMentor && 'Mentor Industri (Kamis)'}
                                {isAdmin && 'Monitoring Semua Bidang'}
                            </span>
                        )}
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                        {!isCurrentMonthActive && (
                            <button
                                type="button"
                                onClick={handleResetCurrentMonth}
                                className="px-2.5 h-9 rounded-lg text-xs font-bold text-[#D6001C] hover:bg-neutral-100 transition-colors cursor-pointer"
                            >
                                Bulan Ini
                            </button>
                        )}
                        {renderMonthStepper('right', desktopPickerRef)}
                    </div>
                </div>
            </div>

            {/* ── FILTER LINTAS HARI (Semua / Rabu / Kamis + Bidang Admin) ── */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-1">
                <div className="inline-flex items-center bg-neutral-100 p-1 rounded-xl gap-1 overflow-x-auto">
                    {dayFilterOptions.map((item) => {
                        const isSelected = !hasIndustrySchedule ? item.key === 3 : selectedDayFilter === item.key;
                        return (
                            <button
                                key={String(item.key)}
                                type="button"
                                onClick={() => setSelectedDayFilter(item.key)}
                                className={clsx(
                                    'min-h-[38px] sm:min-h-[34px] px-3 py-2 sm:py-1.5 rounded-lg text-[13px] sm:text-xs font-bold transition-all cursor-pointer whitespace-nowrap',
                                    isSelected
                                        ? 'bg-neutral-900 text-white shadow-2xs'
                                        : 'text-neutral-600 hover:text-neutral-900'
                                )}
                            >
                                {item.label}
                            </button>
                        );
                    })}
                </div>

                {isAdmin && subjects.length > 0 && (
                    <select
                        value={adminSelectedBidang}
                        onChange={(e) => setAdminSelectedBidang(e.target.value)}
                        aria-label="Filter Bidang Kompetensi"
                        className="w-full sm:w-auto h-10 sm:h-9 px-3 rounded-xl border border-neutral-200 bg-white text-base sm:text-xs font-semibold text-neutral-800 focus:outline-none focus:border-neutral-900 cursor-pointer"
                    >
                        <option value="all">Semua Bidang ({subjects.length})</option>
                        {subjects.map((sub) => (
                            <option key={sub.id} value={String(sub.id)}>
                                {sub.name}
                            </option>
                        ))}
                    </select>
                )}
            </div>

            {/* ── 2. MOBILE & TABLET VIEW (0px–1023px): FLAT AGENDA LIST ── */}
            <div className="block lg:hidden space-y-3">
                {/* Strip Ringkas Progres Flat */}
                <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-neutral-50/70 border border-neutral-200/80 text-xs">
                    <div className="flex items-center gap-2 min-w-0 flex-wrap">
                        <span className="font-bold text-emerald-700 font-mono whitespace-nowrap">
                            {stats.completed} Selesai
                        </span>
                        <span className="text-neutral-300">·</span>
                        <span className="font-semibold text-neutral-700 font-mono whitespace-nowrap">
                            {stats.remaining} Belum
                        </span>
                        <span className="text-neutral-300">·</span>
                        <span className="text-neutral-600 font-mono whitespace-nowrap">
                            {stats.readyMaterials} Modul
                        </span>
                    </div>
                    {highlightedDateIso ? (
                        <button
                            type="button"
                            onClick={() => setHighlightedDateIso('')}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-neutral-200 text-xs font-semibold text-neutral-700 cursor-pointer"
                        >
                            <span>{highlightedDateIso}</span>
                            <X className="w-3.5 h-3.5" />
                        </button>
                    ) : activeBidangTeachers ? (
                        <span className="text-xs font-medium text-neutral-600 truncate">
                            {activeBidangTeachers.bidangName}
                        </span>
                    ) : null}
                </div>

                {/* Daftar Agenda Flat */}
                <div className="divide-y divide-neutral-200/80 border-t border-b border-neutral-200/80 bg-white">
                    {visibleSlots.length === 0 ? (
                        <div className="py-12 text-center text-sm text-neutral-500">
                            Tidak ada jadwal sesi pada bulan ini.
                        </div>
                    ) : (
                        visibleSlots.map((slot) => {
                            const dayNum = slot.isoDate.split('-')[2] || '01';
                            return (
                                <div
                                    key={slot.id}
                                    onClick={() => handleOpenDetailSlot(slot)}
                                    className="flex items-center gap-3.5 min-h-[88px] py-4.5 sm:py-5 px-1 sm:px-2.5 transition-colors active:bg-neutral-50 hover:bg-neutral-50/60 cursor-pointer"
                                >
                                    {/* Kolom Tanggal */}
                                    <div className="w-11 sm:w-12 text-center shrink-0">
                                        <span
                                            className={clsx(
                                                'text-lg sm:text-xl font-black font-mono block leading-none',
                                                slot.isToday ? 'text-[#D6001C]' : 'text-neutral-900'
                                            )}
                                        >
                                            {dayNum}
                                        </span>
                                        <span className="text-[11px] font-bold text-neutral-500 uppercase tracking-wide block mt-1">
                                            {slot.dayName.slice(0, 3)}
                                        </span>
                                    </div>

                                    {/* Garis Status Vertikal */}
                                    <div
                                        className={clsx(
                                            'w-[3px] self-stretch rounded-full shrink-0 my-0.5',
                                            slot.isToday
                                                ? 'bg-[#D6001C]'
                                                : slot.status === 'completed'
                                                ? 'bg-emerald-500'
                                                : slot.status === 'scheduled_ready' || slot.status === 'today_ready'
                                                ? 'bg-blue-500'
                                                : 'bg-neutral-200'
                                        )}
                                    />

                                    {/* Isi Agenda */}
                                    <div className="flex-1 min-w-0 space-y-1.5">
                                        <span className="text-xs font-mono text-neutral-500 block truncate">
                                            Sesi {String(slot.num).padStart(2, '0')} · {slot.timeRange}
                                        </span>

                                        <h3
                                            className={clsx(
                                                'text-[15px] sm:text-base leading-snug line-clamp-2',
                                                slot.hasRealTopic ? 'font-bold text-neutral-900' : 'font-medium text-neutral-400'
                                            )}
                                        >
                                            {slot.topic}
                                        </h3>

                                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-neutral-500">
                                            {showBidangTag && (
                                                <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-neutral-100 text-neutral-700">
                                                    {slot.subject}
                                                </span>
                                            )}
                                            {slot.hasRealTopic && (
                                                <>
                                                    <span className="truncate font-medium text-neutral-700">{slot.mentor}</span>
                                                    <span className="text-neutral-300">·</span>
                                                </>
                                            )}
                                            {slot.adjustment && (
                                                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-white border border-amber-300 text-amber-700 text-[11px] font-semibold">
                                                    Penyesuaian Jadwal{slot.adjustment.note ? `: ${slot.adjustment.note}` : ''}
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    {/* Sisi Kanan: Status sejajar horizontal dengan tombol > */}
                                    <div className="flex items-center gap-1.5 shrink-0">
                                        <span
                                            className={clsx(
                                                'text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap',
                                                slot.statusTextColor
                                            )}
                                        >
                                            <span className={clsx('w-1.5 h-1.5 rounded-full shrink-0', slot.statusDotColor)} />
                                            {slot.statusLabel}
                                        </span>
                                        <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>

                {/* Tim Pengajar Bidang (Tablet & Mobile Ringkas) */}
                {activeBidangTeachers && (activeBidangTeachers.internal || activeBidangTeachers.industry) && (
                    <div className="px-3.5 py-3 rounded-xl bg-neutral-50/70 border border-neutral-200/80 space-y-1.5 text-xs">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 block">
                            Tim Pengajar {activeBidangTeachers.bidangName}
                        </span>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                            {activeBidangTeachers.internal && (
                                <div className="flex items-center justify-between sm:justify-start gap-2">
                                    <span className="text-neutral-500">Internal (Rabu):</span>
                                    <span className="font-semibold text-neutral-900 truncate">{activeBidangTeachers.internal}</span>
                                </div>
                            )}
                            {activeBidangTeachers.industry && (
                                <div className="flex items-center justify-between sm:justify-start gap-2">
                                    <span className="text-neutral-500">Industri (Kamis):</span>
                                    <span className="font-semibold text-neutral-900 truncate">{activeBidangTeachers.industry}</span>
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>

            {/* ── 3. DESKTOP DUAL-PANE VIEW (lg+: LINIMASA 8 KOLOM + KALENDER 4 KOLOM) ── */}
            <div className="hidden lg:grid lg:grid-cols-12 gap-6 items-start">
                {/* Sisi Kiri (8 Kolom): Ringkasan Flat & Linimasa */}
                <div className="col-span-8 space-y-4">
                    {/* Bar Ringkasan Flat Bersih */}
                    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-neutral-50/60 border border-neutral-200/80 text-[13px]">
                        <div className="flex flex-wrap items-center gap-4">
                            <div className="flex items-center gap-1.5">
                                <span className="font-mono font-bold text-emerald-700">{stats.completed}</span>
                                <span className="text-neutral-500 text-xs">Terlaksana</span>
                            </div>
                            <div className="h-3.5 w-px bg-neutral-200" />
                            <div className="flex items-center gap-1.5">
                                <span className="font-mono font-bold text-neutral-900">{stats.remaining}</span>
                                <span className="text-neutral-500 text-xs">Belum Terlaksana</span>
                            </div>
                            <div className="h-3.5 w-px bg-neutral-200" />
                            <div className="flex items-center gap-1.5">
                                <span className="font-mono font-bold text-neutral-900">{stats.readyMaterials}</span>
                                <span className="text-xs font-medium text-neutral-500">Modul Siap</span>
                            </div>
                            {activeBidangTeachers && (
                                <>
                                    <div className="h-3.5 w-px bg-neutral-200" />
                                    <span className="text-xs font-semibold text-neutral-800">
                                        {activeBidangTeachers.bidangName}
                                    </span>
                                </>
                            )}
                        </div>

                        {highlightedDateIso && (
                            <button
                                type="button"
                                onClick={() => setHighlightedDateIso('')}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-neutral-200 hover:bg-neutral-100 text-xs font-semibold text-neutral-700 cursor-pointer"
                            >
                                <span>Filter: {highlightedDateIso}</span>
                                <X className="w-3.5 h-3.5" />
                            </button>
                        )}
                    </div>

                    {/* Linimasa Sesi Praktikum */}
                    <div className="bg-white rounded-2xl border border-neutral-200/80 overflow-hidden">
                        <div className="px-5 py-3 border-b border-neutral-200/80 bg-neutral-50/60 flex items-center justify-between">
                            <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-700">
                                Linimasa Sesi Praktikum
                            </h2>
                            <span className="text-xs text-neutral-500 font-mono">
                                {visibleSlots.length} Pertemuan
                            </span>
                        </div>

                        {visibleSlots.length === 0 ? (
                            <div className="p-12 text-center text-sm text-neutral-500">
                                Tidak ada jadwal sesi praktikum pada periode/filter ini.
                            </div>
                        ) : (
                            <div className="divide-y divide-neutral-200/70">
                                {visibleSlots.map((slot) => (
                                    <div
                                        key={slot.id}
                                        id={`slot-${slot.id}`}
                                        className="relative px-4 xl:px-5 py-4 flex flex-col xl:grid xl:grid-cols-[minmax(0,1fr)_120px_auto] xl:items-center gap-3 xl:gap-4 transition-colors hover:bg-neutral-50/60"
                                    >
                                        {slot.isToday && (
                                            <span className="absolute left-0 top-3 bottom-3 w-[3px] rounded-r-full bg-[#D6001C]" />
                                        )}

                                        {/* Kiri: Kotak Tanggal + Judul & 1 Baris Metadata */}
                                        <div className="flex items-start gap-4 min-w-0">
                                            <div
                                                className={clsx(
                                                    'w-12 h-12 rounded-xl flex flex-col items-center justify-center shrink-0 border text-center font-mono',
                                                    slot.isToday
                                                        ? 'bg-[#D6001C] text-white border-[#D6001C]'
                                                        : 'bg-neutral-50 text-neutral-900 border-neutral-200/80'
                                                )}
                                            >
                                                <span className="text-lg font-extrabold leading-none">
                                                    {slot.isoDate.split('-')[2]}
                                                </span>
                                                <span className="text-[11px] font-bold uppercase tracking-wide block mt-0.5 opacity-85">
                                                    {slot.dayName.slice(0, 3)}
                                                </span>
                                            </div>

                                            <div className="min-w-0 space-y-1 flex-1 pt-0.5">
                                                <div className="flex flex-wrap items-center gap-2 min-w-0">
                                                    <h3
                                                        className={clsx(
                                                            'text-[15px] leading-snug line-clamp-2 min-w-0',
                                                            slot.hasRealTopic
                                                                ? 'font-bold text-neutral-900'
                                                                : 'font-medium text-neutral-400'
                                                        )}
                                                    >
                                                        {slot.topic}
                                                    </h3>
                                                    {showBidangTag && (
                                                        <span className="inline-block whitespace-nowrap text-[11px] font-semibold px-2 py-0.5 rounded bg-neutral-100 text-neutral-700 shrink-0">
                                                            {slot.subject}
                                                        </span>
                                                    )}
                                                    {slot.adjustment && (
                                                        <span className="inline-block whitespace-nowrap text-[11px] font-semibold px-2 py-0.5 rounded-full bg-white border border-amber-300 text-amber-700 shrink-0">
                                                            Penyesuaian Jadwal
                                                        </span>
                                                    )}
                                                </div>

                                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-neutral-600">
                                                    <span className="font-mono font-semibold text-neutral-700">
                                                        Sesi {String(slot.num).padStart(2, '0')}
                                                    </span>
                                                    <span className="text-neutral-300">·</span>
                                                    <span className="font-mono text-neutral-500">
                                                        {slot.timeRange}
                                                    </span>
                                                    {slot.hasRealTopic && (
                                                        <>
                                                            <span className="text-neutral-300">·</span>
                                                            <span className="text-neutral-700 font-medium truncate max-w-[200px]">
                                                                {slot.mentor}
                                                            </span>
                                                        </>
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        {/* Tengah: Kolom Status Lurus Vertikal */}
                                        <div className="flex items-center pl-16 xl:pl-0">
                                            <span className={clsx('text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap', slot.statusTextColor)}>
                                                <span className={clsx('w-1.5 h-1.5 rounded-full shrink-0', slot.statusDotColor)} />
                                                {slot.statusLabel}
                                            </span>
                                        </div>

                                        {/* Kanan: Aksi Kontekstual */}
                                        <div className="shrink-0 flex flex-wrap items-center justify-end gap-2 pl-16 xl:pl-0">
                                            {slot.hasJournal && slot.journalId && !isStudent && (
                                                <Link
                                                    href={`/jurnal/history/${slot.journalId}`}
                                                    className="h-9 px-3 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-700 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                                                >
                                                    <FileText className="w-3.5 h-3.5 text-neutral-400" />
                                                    <span>Jurnal</span>
                                                </Link>
                                            )}

                                            {slot.hasMaterial && slot.material && (
                                                <button
                                                    type="button"
                                                    onClick={() => setPreviewMaterial(slot.material)}
                                                    className="h-9 px-3 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-700 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                                                >
                                                    <Eye className="w-3.5 h-3.5 text-neutral-400" />
                                                    <span>Modul</span>
                                                </button>
                                            )}

                                            {slot.isToday ? (
                                                <Link
                                                    href={isStudent ? '/logbook' : isAdmin ? '/jurnal/history' : `/jurnal?date=${slot.isoDate}`}
                                                    className="h-9 px-3.5 rounded-xl bg-[#D6001C] hover:bg-[#B50018] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                                                >
                                                    <Activity className="w-3.5 h-3.5" />
                                                    <span>{isStudent ? 'Buka Logbook' : isAdmin ? 'Pantau' : 'Masuk Sesi'}</span>
                                                </Link>
                                            ) : !slot.hasJournal && !isStudent && !isAdmin ? (
                                                <div className="flex items-center gap-1.5">
                                                    <Link
                                                        href={`/jurnal?date=${slot.isoDate}`}
                                                        className="h-9 px-3 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-800 text-xs font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                                                    >
                                                        <FileText className="w-3.5 h-3.5 text-neutral-500" />
                                                        <span>Isi Jurnal</span>
                                                    </Link>
                                                    {!slot.hasMaterial && !slot.isPast && (
                                                        <Link
                                                            href={`/materials?date=${slot.isoDate}`}
                                                            className="h-9 px-3 rounded-xl text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 text-xs font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                                                        >
                                                            <Plus className="w-3.5 h-3.5" />
                                                            <span>Modul</span>
                                                        </Link>
                                                    )}
                                                </div>
                                            ) : null}
                                            <button
                                                type="button"
                                                onClick={() => handleOpenDetailSlot(slot)}
                                                className="h-9 px-2.5 rounded-xl text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 text-xs font-semibold inline-flex items-center cursor-pointer"
                                                title="Detail & Penyesuaian Jadwal"
                                            >
                                                Detail
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>

                {/* Sisi Kanan (4 Kolom Sticky): Kalender & Pengajar Bidang Terintegrasi */}
                <div className="col-span-4 lg:sticky lg:top-6">
                    <div className="p-3 xl:p-4 rounded-2xl bg-white border border-neutral-200/80 space-y-4">
                        <div className="space-y-3">
                            <div className="flex items-center justify-between pb-2.5 border-b border-neutral-100">
                                <span className="text-[13px] font-bold text-neutral-900">
                                    Kalender Sesi
                                </span>
                                <span className="text-xs font-mono text-neutral-500">
                                    {selectedDayFilter === 3
                                        ? 'Setiap Rabu'
                                        : selectedDayFilter === 4
                                          ? 'Setiap Kamis'
                                          : isStudent
                                            ? 'Rabu & Kamis'
                                            : 'Klik tanggal KBM'}
                                </span>
                            </div>

                            <div className="grid grid-cols-7 text-center text-[11px] font-bold text-neutral-500 font-mono">
                                {DAY_NAMES_SHORT.map((day) => (
                                    <div key={day} className="py-1">
                                        {day}
                                    </div>
                                ))}
                            </div>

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
                                                const yyyy = dt.getFullYear();
                                                const mm = String(dt.getMonth() + 1).padStart(2, '0');
                                                const dd = String(dayNum).padStart(2, '0');
                                                const iso = `${yyyy}-${mm}-${dd}`;
                                                const isToday = iso === todayIso;
                                                const matchingGroup = kbmDateGroups.find((g) => g.isoDate === iso);
                                                const hasKbm = Boolean(matchingGroup);
                                                const isSelected = highlightedDateIso === iso;

                                                return (
                                                    <button
                                                        key={dayNum}
                                                        type="button"
                                                        disabled={!hasKbm}
                                                        onClick={() => hasKbm && handleToggleDateFilter(iso)}
                                                        className={clsx(
                                                            'py-1 text-xs font-mono flex flex-col items-center justify-center rounded-lg transition-colors',
                                                            hasKbm ? 'cursor-pointer hover:bg-neutral-100 text-neutral-900 font-semibold' : 'cursor-default text-neutral-400',
                                                            isSelected && 'bg-neutral-900 text-white hover:bg-neutral-800',
                                                            isToday && !isSelected && 'font-extrabold text-[#D6001C]'
                                                        )}
                                                    >
                                                        <span
                                                            className={clsx(
                                                                'w-6 h-6 xl:w-7 xl:h-7 flex items-center justify-center rounded-full',
                                                                isToday && !isSelected ? 'bg-[#D6001C] text-white' : ''
                                                            )}
                                                        >
                                                            {dayNum}
                                                        </span>
                                                        {matchingGroup && (
                                                            <span
                                                                className={clsx(
                                                                    'w-1.5 h-1.5 rounded-full mt-0.5',
                                                                    isSelected ? 'bg-white' : matchingGroup.dotColor
                                                                )}
                                                            />
                                                        )}
                                                    </button>
                                                );
                                            })}
                                        </>
                                    );
                                })()}
                            </div>

                            {/* Legenda Ringkas di Footer Kalender */}
                            <div className="pt-2.5 border-t border-neutral-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-600">
                                <span className="inline-flex items-center gap-1.5">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> Selesai
                                </span>
                                <span className="inline-flex items-center gap-1.5">
                                    <span className="w-1.5 h-1.5 rounded-full bg-blue-600" /> Modul Siap
                                </span>
                                <span className="inline-flex items-center gap-1.5">
                                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500" /> Menunggu
                                </span>
                                <span className="inline-flex items-center gap-1.5">
                                    <span className="w-1.5 h-1.5 rounded-full bg-neutral-400" /> {isStudent ? 'Terlewat' : 'Tanpa Jurnal'}
                                </span>
                            </div>
                        </div>

                        {/* Tim Pengajar Bidang Terintegrasi */}
                        {activeBidangTeachers && (activeBidangTeachers.internal || activeBidangTeachers.industry) && (
                            <div className="pt-3.5 border-t border-neutral-100 space-y-2 text-xs">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 block">
                                    Tim Pengajar Bidang
                                </span>
                                {activeBidangTeachers.internal && (
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-neutral-500 shrink-0">Guru Internal (Rabu)</span>
                                        <span className="font-semibold text-neutral-900 truncate">{activeBidangTeachers.internal}</span>
                                    </div>
                                )}
                                {activeBidangTeachers.industry && (
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-neutral-500 shrink-0">Mentor Industri (Kamis)</span>
                                        <span className="font-semibold text-neutral-900 truncate">{activeBidangTeachers.industry}</span>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* ── MODAL: PRATINJAU MODUL PEMBELAJARAN ── */}
            {previewMaterial && (() => {
                const attachmentList =
                    previewMaterial.lampiran && previewMaterial.lampiran.length > 0
                        ? previewMaterial.lampiran
                        : previewMaterial.contentUrl && previewMaterial.contentUrl !== '#'
                        ? [
                              {
                                  nama_lampiran: previewMaterial.title || 'Lampiran',
                                  tipe_lampiran: previewMaterial.contentType || 'file_berkas',
                                  file_path_url: previewMaterial.contentUrl,
                              },
                          ]
                        : [];
                const safeIdx =
                    previewAttachmentIdx >= 0 && previewAttachmentIdx < attachmentList.length
                        ? previewAttachmentIdx
                        : 0;
                const activeItem = attachmentList[safeIdx];
                const resolvedUrl = activeItem?.file_path_url ? getStorageUrl(activeItem.file_path_url) : '';
                const previewKind = resolvedUrl ? getPreviewKind(resolvedUrl) : 'external';

                return (
                    <div
                        className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
                        onClick={() => {
                            setPreviewMaterial(null);
                            setPreviewAttachmentIdx(0);
                        }}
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
                                    <p className="text-xs text-neutral-500 truncate mt-0.5">
                                        {previewMaterial.teacherName} — {previewMaterial.subject}
                                    </p>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                    {previewMaterial.id && (
                                        <Link
                                            href={`/materials/${previewMaterial.id}`}
                                            className="h-9 px-3 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-800 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                                        >
                                            <BookOpen className="w-3.5 h-3.5 text-neutral-500" />
                                            <span className="hidden sm:inline">Detail Materi</span>
                                        </Link>
                                    )}
                                    {resolvedUrl && (
                                        <>
                                            <a
                                                href={resolvedUrl}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="h-9 px-3 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-800 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                                            >
                                                <ExternalLink className="w-3.5 h-3.5" />
                                                <span className="hidden sm:inline">Buka Tab Baru</span>
                                            </a>
                                            <a
                                                href={resolvedUrl}
                                                download
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="h-9 px-3 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                                            >
                                                <Download className="w-3.5 h-3.5" />
                                                <span className="hidden sm:inline">Unduh</span>
                                            </a>
                                        </>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setPreviewMaterial(null);
                                            setPreviewAttachmentIdx(0);
                                        }}
                                        className="w-9 h-9 rounded-xl text-neutral-500 hover:text-neutral-900 hover:bg-neutral-200 flex items-center justify-center transition-colors cursor-pointer"
                                        title="Tutup"
                                    >
                                        <X className="w-4 h-4" />
                                    </button>
                                </div>
                            </div>

                            {attachmentList.length > 1 && (
                                <div className="px-4 py-2 border-b border-neutral-200 bg-white flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                                    {attachmentList.map((att, idx) => (
                                        <button
                                            key={att.id_lampiran || `sched-att-${idx}`}
                                            type="button"
                                            onClick={() => setPreviewAttachmentIdx(idx)}
                                            className={clsx(
                                                'px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap border transition-colors cursor-pointer shrink-0',
                                                idx === safeIdx
                                                    ? 'bg-neutral-900 text-white border-neutral-900'
                                                    : 'bg-neutral-50 text-neutral-700 border-neutral-200 hover:bg-neutral-100'
                                            )}
                                        >
                                            {idx + 1}. {att.nama_lampiran || `Lampiran ${idx + 1}`}
                                        </button>
                                    ))}
                                </div>
                            )}

                            <div className="flex-1 bg-neutral-100 p-3 sm:p-4 min-h-[360px] flex items-center justify-center overflow-auto">
                                {!resolvedUrl ? (
                                    <div className="text-center p-8 space-y-2">
                                        <FileText className="w-8 h-8 text-neutral-400 mx-auto" />
                                        <p className="text-sm text-neutral-600">Dokumen modul belum terlampir.</p>
                                    </div>
                                ) : previewKind === 'image' ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                        src={resolvedUrl}
                                        alt={previewMaterial.title}
                                        className="max-w-full max-h-[65vh] rounded-lg border border-neutral-200 bg-white object-contain"
                                    />
                                ) : previewKind === 'external' ? (
                                    <div className="bg-white rounded-2xl border border-neutral-200 p-6 sm:p-8 text-center max-w-md space-y-3 shadow-2xs">
                                        <FileText className="w-9 h-9 text-neutral-500 mx-auto" />
                                        <div className="space-y-1">
                                            <p className="text-sm sm:text-base font-bold text-neutral-900">Materi Tautan / Dokumen Eksternal</p>
                                            <p className="text-xs text-neutral-500 break-all">{resolvedUrl}</p>
                                        </div>
                                        <a
                                            href={resolvedUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-neutral-900 hover:bg-black text-white text-xs font-bold transition-colors"
                                        >
                                            <ExternalLink className="w-3.5 h-3.5" />
                                            <span>Buka Materi Sekarang</span>
                                        </a>
                                    </div>
                                ) : (
                                    <iframe
                                        src={resolvedUrl}
                                        className="w-full h-full min-h-[360px] sm:min-h-[500px] rounded-lg border border-neutral-300 bg-white"
                                        title="Pratinjau Modul"
                                    />
                                )}
                            </div>
                        </div>
                    </div>
                );
            })()}

            {/* ── DETAIL & PENYESUAIAN SESI (RESPONSIF MOBILE, TABLET & DESKTOP) ── */}
            {activeDetailSlot && (
                <div
                    className="fixed inset-0 z-50 bg-black/60 backdrop-blur-2xs flex items-center justify-center p-3.5 sm:p-4 animate-in fade-in duration-200 overflow-hidden"
                    onClick={() => setActiveDetailSlot(null)}
                >
                    <div
                        className="w-full max-w-[calc(100vw-1.75rem)] sm:max-w-lg mx-auto bg-white rounded-2xl p-4 sm:p-5 space-y-4 max-h-[86vh] overflow-y-auto overflow-x-hidden touch-pan-y overscroll-x-none shadow-2xl animate-in zoom-in-95 duration-200 border border-neutral-200"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-start justify-between gap-3 border-b border-neutral-100 pb-3.5">
                            <div className="space-y-1.5 min-w-0">
                                <div className="flex items-center gap-2.5 flex-wrap">
                                    <span className="text-xs font-mono font-bold text-neutral-500">
                                        Sesi {String(activeDetailSlot.num).padStart(2, '0')}
                                    </span>
                                    <span className={clsx('text-xs font-semibold inline-flex items-center gap-1.5', activeDetailSlot.statusTextColor)}>
                                        <span className={clsx('w-1.5 h-1.5 rounded-full shrink-0', activeDetailSlot.statusDotColor)} />
                                        {activeDetailSlot.statusLabel}
                                    </span>
                                </div>
                                <h3 className={clsx('text-base sm:text-lg font-extrabold leading-snug', activeDetailSlot.hasRealTopic ? 'text-neutral-900' : 'text-neutral-500 italic')}>
                                    {activeDetailSlot.topic}
                                </h3>
                                <p className="text-[13px] text-neutral-600">
                                    {activeDetailSlot.formattedDate} · {activeDetailSlot.timeRange}
                                </p>
                            </div>

                            <button
                                type="button"
                                onClick={() => setActiveDetailSlot(null)}
                                className="w-9 h-9 rounded-full text-neutral-500 hover:text-neutral-900 bg-neutral-100 flex items-center justify-center cursor-pointer shrink-0"
                                aria-label="Tutup detail sesi"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <div className="divide-y divide-neutral-100 border-y border-neutral-100 text-[13px]">
                            <div className="flex items-center justify-between gap-4 py-3">
                                <span className="text-neutral-500 shrink-0">Bidang</span>
                                <span className="font-semibold text-neutral-900 text-right">{activeDetailSlot.subject}</span>
                            </div>
                            <div className="flex items-center justify-between gap-4 py-3">
                                <span className="text-neutral-500 shrink-0">Pengajar</span>
                                <span className="font-semibold text-neutral-900 text-right">{activeDetailSlot.mentor}</span>
                            </div>
                            {activeDetailSlot.adjustment?.note && (
                                <div className="flex items-center justify-between gap-4 py-3">
                                    <span className="text-neutral-500 shrink-0">Penyesuaian</span>
                                    <span className="font-semibold text-amber-700 text-right">{activeDetailSlot.adjustment.note}</span>
                                </div>
                            )}
                        </div>

                        {isAdmin && isEditingSchedule && (
                            <div className="p-3.5 bg-neutral-50 rounded-xl border border-neutral-200 space-y-2.5 text-xs">
                                <p className="font-bold text-neutral-800">Ubah / Catat Penyesuaian Jadwal</p>
                                {adjError && (
                                    <p role="alert" className="text-[11px] font-medium text-[#D6001C] bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5">
                                        {adjError}
                                    </p>
                                )}
                                <input
                                    type="text"
                                    placeholder="Jam (cth: 09:00 - 15:00 WIB)"
                                    value={adjTimeRange}
                                    onChange={(e) => {
                                        setAdjTimeRange(e.target.value);
                                        if (adjError) setAdjError(null);
                                    }}
                                    className="w-full h-10 sm:h-9 px-3 rounded-lg border border-neutral-300 bg-white text-base sm:text-xs font-mono"
                                />
                                <input
                                    type="text"
                                    placeholder="Keterangan penyesuaian (opsional)..."
                                    value={adjNote}
                                    onChange={(e) => {
                                        setAdjNote(e.target.value);
                                        if (adjError) setAdjError(null);
                                    }}
                                    className="w-full h-10 sm:h-9 px-3 rounded-lg border border-neutral-300 bg-white text-base sm:text-xs"
                                />
                                <div className="flex items-center gap-2 pt-1">
                                    <button
                                        type="button"
                                        onClick={() => handleSaveScheduleAdjustment(activeDetailSlot)}
                                        className="flex-1 h-10 sm:h-9 rounded-lg bg-neutral-900 text-white text-xs font-bold cursor-pointer"
                                    >
                                        Simpan Perubahan
                                    </button>
                                    {activeDetailSlot.adjustment && (
                                        <button
                                            type="button"
                                            onClick={() => handleClearScheduleAdjustment(activeDetailSlot)}
                                            className="h-10 sm:h-9 px-3 rounded-lg border border-red-300 bg-white text-[#D6001C] text-xs font-semibold cursor-pointer"
                                        >
                                            Reset
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => setIsEditingSchedule(false)}
                                        className="h-10 sm:h-9 px-3 rounded-lg bg-neutral-200 text-neutral-700 text-xs font-semibold cursor-pointer"
                                    >
                                        Batal
                                    </button>
                                </div>
                            </div>
                        )}

                        <div className="pt-1 space-y-2.5">
                            {activeDetailSlot.isToday ? (
                                <Link
                                    href={isStudent ? '/logbook' : isAdmin ? '/jurnal/history' : `/jurnal?date=${activeDetailSlot.isoDate}`}
                                    className="w-full h-11 rounded-xl bg-[#D6001C] active:scale-[0.99] text-white text-[13px] font-bold inline-flex items-center justify-center gap-2 shadow-xs"
                                >
                                    <Activity className="w-4 h-4" />
                                    <span>{isStudent ? 'Buka Sesi & Isi Logbook' : isAdmin ? 'Pantau Jurnal Kelas' : 'Masuk Kelas Presensi'}</span>
                                </Link>
                            ) : !activeDetailSlot.hasJournal && !isStudent && !isAdmin ? (
                                <Link
                                    href={`/jurnal?date=${activeDetailSlot.isoDate}`}
                                    className="w-full h-11 rounded-xl bg-neutral-900 active:scale-[0.99] text-white text-[13px] font-bold inline-flex items-center justify-center gap-2 shadow-xs"
                                >
                                    <FileText className="w-4 h-4" />
                                    <span>Buka &amp; Isi Jurnal Sesi Ini</span>
                                </Link>
                            ) : null}

                            {isAdmin && !isEditingSchedule && (
                                <button
                                    type="button"
                                    onClick={() => setIsEditingSchedule(true)}
                                    className="w-full h-10 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-700 text-[13px] font-semibold cursor-pointer"
                                >
                                    Sesuaikan Jadwal Sesi
                                </button>
                            )}

                            {activeDetailSlot.hasJournal && activeDetailSlot.journalId && !isStudent && (
                                <Link
                                    href={`/jurnal/history/${activeDetailSlot.journalId}`}
                                    className="w-full h-11 rounded-xl bg-neutral-900 active:scale-[0.99] text-white text-[13px] font-bold inline-flex items-center justify-center gap-2 shadow-xs"
                                >
                                    <FileText className="w-4 h-4" />
                                    <span>Lihat Detail Jurnal</span>
                                </Link>
                            )}

                            {!activeDetailSlot.isToday && isStudent && activeDetailSlot.isPast && (
                                <Link
                                    href="/logbook"
                                    className="w-full h-11 rounded-xl bg-neutral-900 active:scale-[0.99] text-white text-[13px] font-bold inline-flex items-center justify-center gap-2 shadow-xs"
                                >
                                    <BookOpen className="w-4 h-4" />
                                    <span>Lihat Catatan Logbook</span>
                                </Link>
                            )}

                            {activeDetailSlot.hasMaterial && activeDetailSlot.material && (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setPreviewMaterial(activeDetailSlot.material);
                                            setActiveDetailSlot(null);
                                        }}
                                        className="w-full h-11 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-800 text-[13px] font-bold inline-flex items-center justify-center gap-2 shadow-2xs cursor-pointer"
                                    >
                                        <Eye className="w-4 h-4 text-neutral-500" />
                                        <span>Pratinjau Modul</span>
                                    </button>
                                    {activeDetailSlot.materialId && (
                                        <Link
                                            href={`/materials/${activeDetailSlot.materialId}`}
                                            className="w-full h-11 rounded-xl bg-neutral-100 hover:bg-neutral-200 border border-neutral-200 text-neutral-800 text-[13px] font-bold inline-flex items-center justify-center gap-2"
                                        >
                                            <BookOpen className="w-4 h-4 text-neutral-600" />
                                            <span>Buka Halaman Materi</span>
                                        </Link>
                                    )}
                                </div>
                            )}

                            {!activeDetailSlot.hasMaterial && !isStudent && !activeDetailSlot.isPast && (
                                <Link
                                    href={`/materials?date=${activeDetailSlot.isoDate}`}
                                    className="w-full h-11 rounded-xl border border-[#D6001C]/40 bg-white text-[#D6001C] text-[13px] font-bold inline-flex items-center justify-center gap-2"
                                >
                                    <Plus className="w-4 h-4" />
                                    <span>Unggah Modul Sesi</span>
                                </Link>
                            )}

                            <button
                                type="button"
                                onClick={() => setActiveDetailSlot(null)}
                                className="w-full h-10 rounded-xl text-neutral-500 text-[13px] font-semibold hover:bg-neutral-100 transition-colors cursor-pointer"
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
