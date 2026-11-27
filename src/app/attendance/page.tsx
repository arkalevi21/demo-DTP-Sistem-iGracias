'use client';

import { useState, useEffect, useRef, useMemo } from 'react';
import {
    Search,
    CheckCircle2,
    CalendarDays,
    Download,
    CheckSquare,
    X,
    UserCheck,
    Loader2,
    ChevronRight,
    ChevronLeft,
    ChevronDown,
    Check,
    Eye,
    Info,
    SlidersHorizontal,
    ArrowLeft,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import clsx from 'clsx';
import { useSidebar } from '@/components/SidebarContext';
import { attendanceService } from '@/services/attendanceService';
import { studentService } from '@/services/studentService';
import { subjectService } from '@/services/subjectService';
import { authService, authStorage } from '@/services/authService';
import { EmptyState } from '@/components/ui/EmptyState';
import { getSafeAvatarUrl } from '@/utils/imageHelper';
import { AppUserDTO, SubjectDTO } from '@/types/api';
import { asRecord, extractArray, optStr, RawRecord, str } from '@/utils/apiHelpers';
import { generateAcademicMonths, getDefaultCurrentMonthIndex } from '@/utils/dateHelpers';

type AttendanceStatus = 'hadir' | 'izin' | 'sakit' | 'alpa';

export interface AcademicSession {
    id: string;
    sessionNumber: number;
    title: string;
    weekLabel: string;
    shortDate: string;
    fullDate: string;
}

export interface AcademicMonth {
    key: string;         // '2026-03'
    name: string;        // 'Maret'
    year: number;        // 2026
    label: string;       // 'November 2026'
    isCurrent?: boolean;
    sessions: AcademicSession[];
}

export const ACADEMIC_MONTHS: AcademicMonth[] = generateAcademicMonths(14, 2).map((m) => ({
    key: m.code,
    name: m.name,
    year: m.year,
    label: m.label,
    isCurrent: m.isCurrent,
    sessions: m.sessions,
}));

export const getDefaultAcademicMonthIndex = (): number => getDefaultCurrentMonthIndex(ACADEMIC_MONTHS);

export interface RawSessionDetail {
    sesi_id: string;
    sesi_ke: number;
    tanggal: string;
    judul_materi: string;
    status: AttendanceStatus | null;
    catatan?: string | null;
}

interface FormattedStudentAttendance {
    id: string;
    name: string;
    class: string;
    subject: string;
    bidang_id?: string | null;
    identifier?: string;
    avatar: string;
    overallAttendance?: number | null;
    monthlyStatuses: Record<string, (AttendanceStatus | null)[]>; // key: '2026-03' -> array of 4 statuses (null = belum ada jurnal)
    stats: { hadir: number; izin: number; sakit: number; alpa: number };
    totalSessionsConducted: number;
    percent: number | null; // null jika belum ada sesi terlaksana
    rawSessions?: RawSessionDetail[];
    cumulativeStats?: {
        percent: number | null;
        totalSessionsConducted: number;
        hadir: number;
        izin: number;
        sakit: number;
        alpa: number;
    };
}

function formatIndonesianDate(dateStr?: string | null): string {
    if (!dateStr) return '—';
    try {
        const parts = dateStr.split('-');
        if (parts.length === 3) {
            const year = parseInt(parts[0], 10);
            const month = parseInt(parts[1], 10) - 1;
            const day = parseInt(parts[2], 10);
            const d = new Date(year, month, day);
            const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
            const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
            const dayName = days[d.getDay()];
            const monthName = months[month];
            return `${dayName}, ${day} ${monthName} ${year}`;
        }
        return dateStr;
    } catch {
        return dateStr;
    }
}

interface StatusConfig {
    label: string;
    dotClass: string;
    symbol: string;
    symbolClass: string;
}

const STATUS_CONFIG: Record<string, StatusConfig> = {
    hadir: {
        label: 'Hadir',
        dotClass: 'bg-emerald-500',
        symbol: 'H',
        symbolClass: 'text-neutral-800 bg-neutral-100 font-semibold',
    },
    izin: {
        label: 'Izin',
        dotClass: 'bg-blue-500',
        symbol: 'I',
        symbolClass: 'text-blue-700 bg-blue-50 font-bold',
    },
    sakit: {
        label: 'Sakit',
        dotClass: 'bg-amber-500',
        symbol: 'S',
        symbolClass: 'text-amber-700 bg-amber-50 font-bold',
    },
    alpa: {
        label: 'Alpa',
        dotClass: 'bg-red-500',
        symbol: 'A',
        symbolClass: 'text-red-700 bg-red-50 font-bold',
    },
    unrecorded: {
        label: 'Belum Terlaksana',
        dotClass: 'bg-neutral-300',
        symbol: '—',
        symbolClass: 'text-neutral-300 bg-neutral-50/70 font-normal',
    },
};

const getStatusConfig = (status: AttendanceStatus | null | undefined): StatusConfig => {
    if (!status) return STATUS_CONFIG.unrecorded;
    return STATUS_CONFIG[status] || STATUS_CONFIG.unrecorded;
};

export default function AttendancePage() {
    const { userRole } = useSidebar();
    const cachedUser = typeof window !== 'undefined' ? authStorage.getUser() : null;
    const isStudent = userRole === 'student' || cachedUser?.role === 'student';
    const roleStr = String(cachedUser?.role || userRole || '').toLowerCase();
    const isAdmin = roleStr === 'admin' || roleStr === 'super_admin' || roleStr === 'superadmin' || userRole === 'admin';
    const isTeacher = !isAdmin && (
        roleStr === 'internal_mentor' ||
        roleStr === 'industry_mentor' ||
        roleStr === 'pengajar_internal' ||
        roleStr === 'pengajar_industri' ||
        roleStr === 'guru' ||
        userRole === 'internal_mentor' ||
        userRole === 'industry_mentor'
    );

    const [students, setStudents] = useState<FormattedStudentAttendance[]>([]);
    const [subjects, setSubjects] = useState<SubjectDTO[]>([]);
    const [currentUser, setCurrentUser] = useState<(AppUserDTO & {
        bidang_kompetensi?: { nama_bidang?: string };
        bidang?: { nama_bidang?: string };
    }) | null>(cachedUser);
    const [isLoading, setIsLoading] = useState(true);
    const [sesiTerlaksanaCount, setSesiTerlaksanaCount] = useState(0);
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedBidang, setSelectedBidang] = useState('Semua Bidang');
    const [selectedMonthIndex, setSelectedMonthIndex] = useState(getDefaultAcademicMonthIndex);
    const [statusFilter, setStatusFilter] = useState<'all' | 'high' | 'mid' | 'low'>('all');
    const [toastMessage, setToastMessage] = useState<string | null>(null);
    const [selectedStudentDetail, setSelectedStudentDetail] = useState<FormattedStudentAttendance | null>(null);

    // Dropdowns
    const [isBidangDropdownOpen, setIsBidangDropdownOpen] = useState(false);
    const [isMonthDropdownOpen, setIsMonthDropdownOpen] = useState(false);
    const [isStatusDropdownOpen, setIsStatusDropdownOpen] = useState(false);
    const bidangDropdownRef = useRef<HTMLDivElement>(null);
    const monthDropdownRef = useRef<HTMLDivElement>(null);
    const statusDropdownRef = useRef<HTMLDivElement>(null);

    const activeMonth = ACADEMIC_MONTHS[selectedMonthIndex] || ACADEMIC_MONTHS[getDefaultAcademicMonthIndex()];
    const activeSessions = activeMonth.sessions;
    const totalSessionsInMonth = activeSessions.length;

    // Deteksi bidang keahlian ajar untuk pengajar
    const teacherBidang = useMemo(() => {
        if (isAdmin) return null;

        const userBidangId = currentUser?.bidang_id ? String(currentUser.bidang_id) : '';
        const userBidangName = (
            currentUser?.bidang_kompetensi?.nama_bidang ||
            currentUser?.bidang?.nama_bidang ||
            currentUser?.subject ||
            ''
        );

        if (userBidangId && subjects.length > 0) {
            const found = subjects.find(
                (s) => String(s.id) === userBidangId || s.name.toLowerCase() === userBidangName.toLowerCase()
            );
            if (found) return found;
        }

        if (userBidangName && subjects.length > 0) {
            const found = subjects.find(
                (s) => s.name.toLowerCase() === userBidangName.toLowerCase()
            );
            if (found) return found;
        }

        if (userBidangName) {
            return {
                id: userBidangId || '1',
                name: userBidangName,
                code: 'DTP',
            };
        }

        return subjects[0] || { id: '1', name: 'Jaringan Akses', code: 'DTP' };
    }, [currentUser, subjects, isAdmin]);

    // Kunci otomatis bidang presensi untuk pengajar
    useEffect(() => {
        if (!isAdmin && teacherBidang) {
            setSelectedBidang(teacherBidang.name);
        }
    }, [teacherBidang, isAdmin]);

    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (bidangDropdownRef.current && !bidangDropdownRef.current.contains(event.target as Node)) {
                setIsBidangDropdownOpen(false);
            }
            if (monthDropdownRef.current && !monthDropdownRef.current.contains(event.target as Node)) {
                setIsMonthDropdownOpen(false);
            }
            if (statusDropdownRef.current && !statusDropdownRef.current.contains(event.target as Node)) {
                setIsStatusDropdownOpen(false);
            }
        }
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const showToast = (msg: string) => {
        setToastMessage(msg);
        setTimeout(() => setToastMessage(null), 3000);
    };

    useEffect(() => {
        let isMounted = true;

        const fetchAttendanceData = async () => {
            setIsLoading(true);

            const cached = typeof window !== 'undefined' ? authStorage.getUser() : null;
            const currentIsStudent = userRole === 'student' || cached?.role === 'student';

            // ==============================================================
            // STUDENT FETCH: Langsung panggil /presensi & profil diri sendiri
            // Mencegah error 403 Forbidden dari /users atau /sesi-kelas/daftar-siswa
            // ==============================================================
            if (currentIsStudent) {
                try {
                    const [rekapMonthRes, rekapCumulativeRes, currentUserRes] = await Promise.all([
                        attendanceService.getRekapPresensi({ bulan: activeMonth.key }).catch(() => null),
                        attendanceService.getRekapPresensi().catch(() => null),
                        authService.getCurrentUser().catch(() => cached),
                    ]);

                    if (!isMounted) return;

                    const user = currentUserRes || cached;
                    const currentUserId = String(user?.id_user || user?.id || '');
                    const currentUsername = String(user?.username || user?.identifier || '');

                    const monthData = extractArray(rekapMonthRes);
                    const cumulativeData = extractArray(rekapCumulativeRes);

                    // Cari data presensi siswa yang bersesuaian dengan akun login
                    const myMonthRecord = monthData.find((b) =>
                        str(b.id) === currentUserId ||
                        (Boolean(b.identifier) && str(b.identifier).toLowerCase() === currentUsername.toLowerCase())
                    ) || monthData[0] || null;

                    const myCumulativeRecord = cumulativeData.find((b) =>
                        str(b.id) === currentUserId ||
                        (Boolean(b.identifier) && str(b.identifier).toLowerCase() === currentUsername.toLowerCase())
                    ) || cumulativeData[0] || null;

                    const monthStats = asRecord(myMonthRecord?.stats);
                    const cumStats = asRecord(myCumulativeRecord?.stats);
                    const studentName = optStr(myMonthRecord?.name) || user?.nama_lengkap || user?.name || 'Siswa DTP';
                    const studentIdentifier = optStr(myMonthRecord?.identifier) || user?.username || '-';
                    const studentClass = optStr(myMonthRecord?.class) || user?.class || user?.kelas || 'XI DTP';
                    const studentSubject = optStr(myMonthRecord?.subject) || user?.subject || user?.bidang_kompetensi?.nama_bidang || 'Belum Memilih Bidang';
                    const studentAvatar = optStr(myMonthRecord?.avatar) || user?.foto_profil || user?.avatar || studentName;
                    const studentBidangId = optStr(myMonthRecord?.bidang_id) || user?.bidang_id || null;

                    // Statistik Bulan Aktif
                    const hadir = Number(monthStats.hadir ?? 0);
                    const izin = Number(monthStats.izin ?? 0);
                    const sakit = Number(monthStats.sakit ?? 0);
                    const alpa = Number(monthStats.alpa ?? 0);
                    const monthPercent = myMonthRecord?.percent !== null && myMonthRecord?.percent !== undefined
                        ? Number(myMonthRecord.percent)
                        : null;
                    const monthSessionsArr = Array.isArray(myMonthRecord?.sessions) ? myMonthRecord.sessions : [];
                    const totalMonthSessions = monthSessionsArr.length;

                    // Statistik Kumulatif Semester
                    const cumHadir = Number(cumStats.hadir ?? hadir);
                    const cumIzin = Number(cumStats.izin ?? izin);
                    const cumSakit = Number(cumStats.sakit ?? sakit);
                    const cumAlpa = Number(cumStats.alpa ?? alpa);
                    const cumPercent = myCumulativeRecord?.percent !== null && myCumulativeRecord?.percent !== undefined
                        ? Number(myCumulativeRecord.percent)
                        : monthPercent;
                    const cumSessionsArr = Array.isArray(myCumulativeRecord?.sessions) ? myCumulativeRecord.sessions : [];
                    const totalCumSessions = cumSessionsArr.length || totalMonthSessions;

                    // Sesi Riil dari database backend untuk bulan ini
                    const rawSessions: RawSessionDetail[] = monthSessionsArr.map((rawSes, idx: number) => {
                        const ses = asRecord(rawSes);
                        const sesStatus = optStr(ses.status);
                        return {
                            sesi_id: optStr(ses.sesi_id) || `s-${idx}`,
                            sesi_ke: Number(ses.sesi_ke || idx + 1),
                            tanggal: str(ses.tanggal),
                            judul_materi: optStr(ses.judul_materi) || 'Sesi Pembelajaran DTP',
                            status: (sesStatus === 'alfa' ? 'alpa' : sesStatus ?? null) as AttendanceStatus | null,
                            catatan: optStr(ses.catatan) ?? null,
                        };
                    });

                    const formattedStudent: FormattedStudentAttendance = {
                        id: currentUserId || 'me',
                        name: studentName,
                        class: studentClass,
                        subject: studentSubject,
                        bidang_id: studentBidangId,
                        identifier: studentIdentifier,
                        avatar: studentAvatar,
                        stats: { hadir, izin, sakit, alpa },
                        percent: monthPercent,
                        totalSessionsConducted: totalMonthSessions,
                        monthlyStatuses: {
                            [activeMonth.key]: rawSessions.slice(0, 4).map(s => s.status),
                        },
                        rawSessions,
                        cumulativeStats: {
                            percent: cumPercent,
                            totalSessionsConducted: totalCumSessions,
                            hadir: cumHadir,
                            izin: cumIzin,
                            sakit: cumSakit,
                            alpa: cumAlpa,
                        },
                    };

                    setStudents([formattedStudent]);
                    setSesiTerlaksanaCount(totalMonthSessions);
                } catch (err) {
                    console.error('Error fetching student attendance:', err);
                    const user = cached;
                    const fallbackStudent: FormattedStudentAttendance = {
                        id: String(user?.id_user || user?.id || 'me'),
                        name: user?.nama_lengkap || user?.name || 'Siswa DTP',
                        class: user?.class || user?.kelas || 'XI DTP',
                        subject: user?.subject || 'Belum Memilih Bidang',
                        bidang_id: user?.bidang_id || null,
                        identifier: user?.username || '-',
                        avatar: user?.foto_profil || user?.avatar || '',
                        stats: { hadir: 0, izin: 0, sakit: 0, alpa: 0 },
                        percent: null,
                        totalSessionsConducted: 0,
                        monthlyStatuses: { [activeMonth.key]: [null, null, null, null] },
                        rawSessions: [],
                        cumulativeStats: {
                            percent: null,
                            totalSessionsConducted: 0,
                            hadir: 0,
                            izin: 0,
                            sakit: 0,
                            alpa: 0,
                        },
                    };
                    setStudents([fallbackStudent]);
                } finally {
                    if (isMounted) setIsLoading(false);
                }
                return;
            }

            // ==============================================================
            // TEACHER / ADMIN FETCH: Rekap seluruh siswa dari database
            // ==============================================================
            try {
                const [rekapRes, rawStudents, rawSubjects, meUser] = await Promise.all([
                    attendanceService.getRekapPresensi({ bulan: activeMonth.key }).catch(() => null),
                    studentService.getAll().catch(() => []),
                    subjectService.getAll().catch(() => []),
                    authService.getCurrentUser().catch(() => cached),
                ]);

                if (!isMounted) return;

                if (meUser) setCurrentUser(meUser);
                setSubjects(rawSubjects);

                const backendData = extractArray(rekapRes);
                const totalSesi = Number((rekapRes as RawRecord | null)?.total_sesi_terlaksana ?? 0);
                setSesiTerlaksanaCount(totalSesi);

                const onlyStudents = rawStudents.filter((s) => s.role === 'student' || (s.role as string) === 'siswa');
                const formatted: FormattedStudentAttendance[] = onlyStudents.map((s) => {
                    const backendStudent = backendData.find((b) => str(b.id) === str(s.id) || str(b.id) === str(s.id_user)) || null;
                    const backendStats = asRecord(backendStudent?.stats);
                    const backendSessions = Array.isArray(backendStudent?.sessions) ? backendStudent.sessions : [];

                    let hadir = 0;
                    let izin = 0;
                    let sakit = 0;
                    let alpa = 0;
                    let percent: number | null = null;
                    let totalSessionsConducted = 0;
                    const currentList: (AttendanceStatus | null)[] = [null, null, null, null];

                    if (backendStudent && backendSessions.length > 0) {
                        totalSessionsConducted = backendSessions.length;
                        hadir = Number(backendStats.hadir ?? 0);
                        izin = Number(backendStats.izin ?? 0);
                        sakit = Number(backendStats.sakit ?? 0);
                        alpa = Number(backendStats.alpa ?? 0);
                        percent = backendStudent.percent !== null && backendStudent.percent !== undefined
                            ? Number(backendStudent.percent)
                            : null;

                        backendSessions.forEach((rawSes, idx: number) => {
                            if (idx < 4) {
                                const ses = asRecord(rawSes);
                                currentList[idx] = optStr(ses.status) as AttendanceStatus;
                            }
                        });
                    }

                    const monthlyStatuses: Record<string, (AttendanceStatus | null)[]> = {
                        [activeMonth.key]: currentList,
                    };

                    return {
                        id: s.id,
                        name: s.nama_lengkap || s.name,
                        class: s.class || 'XI DTP',
                        subject: s.subject || 'Belum Memilih Bidang',
                        bidang_id: s.bidang_id || null,
                        identifier: s.identifier || s.username || '-',
                        avatar: s.foto_profil || s.avatar || s.name,
                        overallAttendance: s.attendance,
                        monthlyStatuses,
                        stats: { hadir, izin, sakit, alpa },
                        totalSessionsConducted,
                        percent,
                    };
                });

                setStudents(formatted);
            } catch {
                if (isMounted) setStudents([]);
            } finally {
                if (isMounted) setIsLoading(false);
            }
        };

        fetchAttendanceData();

        return () => {
            isMounted = false;
        };
    }, [activeMonth.key, userRole]);

    // Filter logic: Berdasarkan Bidang Keahlian, Pencarian, & Status Kehadiran
    const filtered = useMemo(() => {
        const query = searchQuery.toLowerCase().trim();
        return students.filter(s => {
            const matchSearch =
                !query ||
                s.name.toLowerCase().includes(query) ||
                s.subject.toLowerCase().includes(query) ||
                s.class.toLowerCase().includes(query) ||
                (s.identifier && s.identifier.toLowerCase().includes(query));

            const matchBidang = (!isAdmin && teacherBidang)
                ? (
                    (teacherBidang.id && String(s.bidang_id) === String(teacherBidang.id)) ||
                    s.subject.toLowerCase() === teacherBidang.name.toLowerCase()
                )
                : (
                    selectedBidang === 'Semua Bidang' ||
                    s.subject.toLowerCase() === selectedBidang.toLowerCase() ||
                    s.bidang_id === selectedBidang
                );

            const matchStatus =
                statusFilter === 'all' ? true :
                    s.percent === null ? false :
                        statusFilter === 'high' ? s.percent >= 90 :
                            statusFilter === 'mid' ? s.percent >= 75 && s.percent < 90 :
                                s.percent < 75;

            return matchSearch && matchBidang && matchStatus;
        });
    }, [students, searchQuery, selectedBidang, statusFilter, isAdmin, teacherBidang]);

    // Executive Metrics: Bersumber dari sesi riil yang sudah terlaksana
    const totalStudentsCount = filtered.length;
    const studentsWithSessions = useMemo(() => filtered.filter(s => s.percent !== null), [filtered]);

    const avgAttendanceRate = useMemo(() => {
        if (studentsWithSessions.length === 0) return null;
        const sum = studentsWithSessions.reduce((acc, s) => acc + (s.percent ?? 0), 0);
        return Math.round(sum / studentsWithSessions.length);
    }, [studentsWithSessions]);

    const highAttendanceCount = useMemo(() => filtered.filter(s => s.percent !== null && s.percent >= 90).length, [filtered]);
    const criticalAttendanceCount = useMemo(() => filtered.filter(s => s.percent !== null && s.percent < 75).length, [filtered]);

    // Bidang Attendance Health Breakdown
    const bidangStats = useMemo(() => {
        const map: Record<string, { count: number; totalPercent: number; countEvaluated: number }> = {};
        students.forEach(s => {
            const b = s.subject || 'Lainnya';
            if (!map[b]) map[b] = { count: 0, totalPercent: 0, countEvaluated: 0 };
            map[b].count += 1;
            if (s.percent !== null) {
                map[b].totalPercent += s.percent;
                map[b].countEvaluated += 1;
            }
        });
        return Object.entries(map).map(([name, data]) => ({
            name,
            count: data.count,
            avg: data.countEvaluated > 0 ? Math.round(data.totalPercent / data.countEvaluated) : null,
        }));
    }, [students]);

    // Export CSV
    const handleExportCSV = () => {
        const headers = ['Nama Siswa', 'Nomor Induk', 'Bidang Keahlian', 'Kelas', 'Periode Bulan', 'Sesi 1', 'Sesi 2', 'Sesi 3', 'Sesi 4', 'Hadir', 'Izin', 'Sakit', 'Alpa', 'Persentase'];
        const rows = filtered.map(s => {
            const currentList = s.monthlyStatuses[activeMonth.key] || [null, null, null, null];
            return [
                `"${s.name}"`,
                `"${s.identifier || '-'}"`,
                `"${s.subject}"`,
                s.class,
                `"${activeMonth.label}"`,
                currentList[0] || '-',
                currentList[1] || '-',
                currentList[2] || '-',
                currentList[3] || '-',
                s.stats.hadir,
                s.stats.izin,
                s.stats.sakit,
                s.stats.alpa,
                s.percent !== null ? `${s.percent}%` : '-'
            ];
        });

        const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
        const encodedUri = encodeURI(csvContent);
        const link = document.createElement('a');
        link.setAttribute('href', encodedUri);
        link.setAttribute('download', `rekap_presensi_dtp_${activeMonth.key}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);

        showToast(`Rekap absensi periode ${activeMonth.label} berhasil diunduh (.CSV)`);
    };

    if (isLoading) {
        return (
            <div className="w-full py-24 flex flex-col items-center justify-center gap-3">
                <Loader2 className="w-6 h-6 text-neutral-400 animate-spin" />
                <p className="text-xs text-neutral-500 font-medium">Memuat data presensi dari jurnal pengajar...</p>
            </div>
        );
    }

    // =========================================================================
    // STUDENT VIEW: Native Feel, Flat & Bersumber dari Jurnal Riil
    // =========================================================================
    if (isStudent) {
        const me = students[0];
        if (!me) {
            return (
                <div className="w-full max-w-5xl mx-auto py-12">
                    <EmptyState
                        icon={CalendarDays}
                        title="Data Siswa Belum Ditemukan"
                        description="Data profil Anda belum terpetakan di sistem. Silakan hubungi koordinator DTP."
                    />
                </div>
            );
        }

        const cumStats = me.cumulativeStats || {
            percent: me.percent,
            totalSessionsConducted: me.totalSessionsConducted,
            hadir: me.stats.hadir,
            izin: me.stats.izin,
            sakit: me.stats.sakit,
            alpa: me.stats.alpa,
        };
        const hasCumEvaluated = cumStats.percent !== null && cumStats.totalSessionsConducted > 0;
        const isCumEligible = hasCumEvaluated && (cumStats.percent ?? 0) >= 85;

        // Hari jadwal siswa: 3 untuk Rabu, 4 untuk Kamis
        let studentDay = 3;
        if (me.rawSessions && me.rawSessions.length > 0) {
            try {
                const firstD = new Date(me.rawSessions[0].tanggal);
                if (!isNaN(firstD.getTime())) {
                    studentDay = firstD.getDay();
                }
            } catch {}
        } else if (typeof window !== 'undefined') {
            const saved = localStorage.getItem('dtp_student_schedule_day');
            if (saved === 'Kamis') studentDay = 4;
            else if (saved === 'Rabu') studentDay = 3;
        }

        // Kalkulasi tanggal sesi dalam bulan aktif
        const [yStr, mStr] = activeMonth.key.split('-');
        const year = parseInt(yStr, 10);
        const month = parseInt(mStr, 10) - 1;
        const monthDates: string[] = [];
        const d = new Date(year, month, 1);
        while (d.getMonth() === month) {
            if (d.getDay() === studentDay) {
                const mm = String(month + 1).padStart(2, '0');
                const dd = String(d.getDate()).padStart(2, '0');
                monthDates.push(`${year}-${mm}-${dd}`);
            }
            d.setDate(d.getDate() + 1);
        }

        // Susun daftar 4 sesi dalam bulan aktif secara konsisten (S1, S2, S3, S4)
        const recorded = me.rawSessions || [];
        const totalSessionsCount = Math.max(4, recorded.length);
        const timelineSessions: {
            id: string;
            sessionNumber: number;
            title: string;
            dateStr: string;
            formattedDate: string;
            status: AttendanceStatus | null;
            catatan?: string | null;
            isRecorded: boolean;
        }[] = [];

        for (let sessionNum = 1; sessionNum <= totalSessionsCount; sessionNum++) {
            const idx = sessionNum - 1;
            // Cari sesi riil dari backend untuk sesi_ke ini
            const rec = recorded.find(r => r.sesi_ke === sessionNum) || recorded[idx];

            if (rec) {
                timelineSessions.push({
                    id: rec.sesi_id || `rec-${sessionNum}`,
                    sessionNumber: sessionNum,
                    title: rec.judul_materi || `Sesi ${sessionNum}`,
                    dateStr: rec.tanggal,
                    formattedDate: formatIndonesianDate(rec.tanggal),
                    status: rec.status,
                    catatan: rec.catatan,
                    isRecorded: true,
                });
            } else {
                // Tentukan tanggal slot yang belum terlaksana
                let slotDate = '';
                if (recorded.length > 0) {
                    const lastRec = recorded[recorded.length - 1];
                    const lastDate = new Date(lastRec.tanggal);
                    const gap = sessionNum - (lastRec.sesi_ke || recorded.length);
                    if (gap > 0 && !isNaN(lastDate.getTime())) {
                        const projected = new Date(lastDate);
                        projected.setDate(projected.getDate() + (gap * 7));
                        const yyyy = projected.getFullYear();
                        const mm = String(projected.getMonth() + 1).padStart(2, '0');
                        const dd = String(projected.getDate()).padStart(2, '0');
                        slotDate = `${yyyy}-${mm}-${dd}`;
                    }
                }

                if (!slotDate) {
                    slotDate = monthDates[idx] || `${activeMonth.key}-${String(sessionNum * 7).padStart(2, '0')}`;
                }

                timelineSessions.push({
                    id: `slot-${sessionNum}`,
                    sessionNumber: sessionNum,
                    title: 'Sesi Pembelajaran DTP',
                    dateStr: slotDate,
                    formattedDate: formatIndonesianDate(slotDate),
                    status: null,
                    catatan: null,
                    isRecorded: false,
                });
            }
        }

        return (
            <div className="w-full max-w-[1680px] mx-auto space-y-4 sm:space-y-6 pb-20 sm:pb-16">
                {/* -- 1. UNIFIED APP HEADER (DESKTOP & MOBILE) -- */}
                <div className="pt-1">
                    {/* Mobile Native Topbar (Back button hanya di mobile) */}
                    <div className="flex sm:hidden items-center justify-between min-h-[44px] gap-2 pb-1.5 border-b border-neutral-100">
                        <Link
                            href="/"
                            className="w-9 h-9 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-neutral-700 flex items-center justify-center transition-colors active:scale-95 shrink-0"
                            title="Kembali"
                        >
                            <ArrowLeft className="w-4.5 h-4.5" />
                        </Link>

                        <div className="flex-1 min-w-0 text-center">
                            <h1 className="text-base font-extrabold text-neutral-900 tracking-tight truncate">
                                Presensi Saya
                            </h1>
                            <p className="text-[11px] font-medium text-neutral-500 truncate">
                                {activeMonth.label}
                            </p>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                            <button
                                type="button"
                                disabled={selectedMonthIndex === 0}
                                onClick={() => setSelectedMonthIndex(prev => Math.max(0, prev - 1))}
                                className="w-8 h-8 rounded-lg bg-neutral-50 hover:bg-neutral-100 text-neutral-700 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-30"
                                title="Bulan sebelumnya"
                            >
                                <ChevronLeft className="w-4 h-4" />
                            </button>
                            <button
                                type="button"
                                disabled={selectedMonthIndex === ACADEMIC_MONTHS.length - 1}
                                onClick={() => setSelectedMonthIndex(prev => Math.min(ACADEMIC_MONTHS.length - 1, prev + 1))}
                                className="w-8 h-8 rounded-lg bg-neutral-50 hover:bg-neutral-100 text-neutral-700 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-30"
                                title="Bulan berikutnya"
                            >
                                <ChevronRight className="w-4 h-4" />
                            </button>
                        </div>
                    </div>

                    {/* Desktop Topbar (Tanpa tombol back, tata letak & spacing persis Jadwal Saya) */}
                    <div className="hidden sm:flex flex-row items-center justify-between gap-4 py-2 border-b border-neutral-200/80">
                        <div>
                            <h1 className="text-2xl sm:text-3xl font-extrabold text-neutral-900 tracking-tight">
                                Presensi Saya
                            </h1>
                            <p className="text-xs text-neutral-500 mt-0.5">
                                Rekapitulasi kehadiran dan agenda sesi pembelajaran DTP
                            </p>
                        </div>

                        {/* Month Picker Controls */}
                        <div className="flex items-center gap-2">
                            <div className="inline-flex items-center bg-white border border-neutral-200 rounded-xl p-0.5 shadow-2xs h-9">
                                <button
                                    type="button"
                                    disabled={selectedMonthIndex === 0}
                                    onClick={() => setSelectedMonthIndex(prev => Math.max(0, prev - 1))}
                                    className="p-1.5 text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer disabled:opacity-30"
                                    title="Bulan sebelumnya"
                                >
                                    <ChevronLeft className="w-4 h-4" />
                                </button>
                                <span className="text-xs font-semibold text-neutral-800 px-3 min-w-[110px] text-center font-mono">
                                    {activeMonth.label}
                                </span>
                                <button
                                    type="button"
                                    disabled={selectedMonthIndex === ACADEMIC_MONTHS.length - 1}
                                    onClick={() => setSelectedMonthIndex(prev => Math.min(ACADEMIC_MONTHS.length - 1, prev + 1))}
                                    className="p-1.5 text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer disabled:opacity-30"
                                    title="Bulan berikutnya"
                                >
                                    <ChevronRight className="w-4 h-4" />
                                </button>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Profile Glance & Cumulative Standing */}
                <div className="space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-center gap-3">
                            <div className="relative h-12 w-12 rounded-full overflow-hidden shrink-0 border border-neutral-200 bg-neutral-100">
                                <Image
                                    src={getSafeAvatarUrl(me.avatar, me.name)}
                                    alt={me.name}
                                    fill
                                    unoptimized
                                    className="object-cover"
                                />
                            </div>
                            <div className="min-w-0">
                                <h2 className="text-base font-bold text-neutral-900 truncate">{me.name}</h2>
                                <p className="text-xs text-neutral-500 font-mono mt-0.5 truncate">
                                    {me.class} • {me.identifier} • <span className="text-neutral-700 font-semibold">{me.subject}</span>
                                </p>
                            </div>
                        </div>

                        {/* Cumulative Standing (Semester) */}
                        <div className="flex sm:flex-col sm:items-end justify-between items-baseline gap-1 pt-2 sm:pt-0 border-t sm:border-t-0 border-neutral-100">
                            <div className="flex items-baseline gap-2">
                                <span className={clsx(
                                    'text-2xl sm:text-3xl font-black font-mono tracking-tight',
                                    !hasCumEvaluated ? 'text-neutral-400' : isCumEligible ? 'text-neutral-900' : 'text-[#D6001C]'
                                )}>
                                    {hasCumEvaluated ? `${cumStats.percent}%` : '—'}
                                </span>
                                <span className="text-xs text-neutral-400 font-mono">
                                    {cumStats.totalSessionsConducted > 0 ? `${cumStats.hadir}/${cumStats.totalSessionsConducted} Sesi Hadir` : 'Belum Ada Sesi'}
                                </span>
                            </div>
                            <p className="text-[11px] font-semibold text-neutral-600">
                                {!hasCumEvaluated
                                    ? 'Belum ada sesi terlaksana di semester ini'
                                    : isCumEligible
                                        ? 'Memenuhi Standar Kelulusan (≥85%)'
                                        : 'Di Bawah Standar Kelulusan (Target ≥85%)'}
                            </p>
                        </div>
                    </div>

                    {/* Flat 4-Column Metric Strip (Bulan Aktif) */}
                    <div className="border-y border-neutral-200/80 py-3 grid grid-cols-4 divide-x divide-neutral-200 text-center select-none bg-neutral-50/40 rounded-lg sm:rounded-none">
                        <div>
                            <span className="text-lg sm:text-xl font-bold font-mono text-neutral-900 block">{me.stats.hadir}</span>
                            <span className="text-[11px] text-neutral-500 font-medium">Hadir</span>
                        </div>
                        <div>
                            <span className="text-lg sm:text-xl font-bold font-mono text-blue-700 block">{me.stats.izin}</span>
                            <span className="text-[11px] text-neutral-500 font-medium">Izin</span>
                        </div>
                        <div>
                            <span className="text-lg sm:text-xl font-bold font-mono text-amber-700 block">{me.stats.sakit}</span>
                            <span className="text-[11px] text-neutral-500 font-medium">Sakit</span>
                        </div>
                        <div>
                            <span className="text-lg sm:text-xl font-bold font-mono text-red-700 block">{me.stats.alpa}</span>
                            <span className="text-[11px] text-neutral-500 font-medium">Alpa</span>
                        </div>
                    </div>
                </div>

                {/* Sesi Pembelajaran List (Native App Feel, No Floating Cards) */}
                <div className="space-y-2 pt-2">
                    <div className="flex items-center justify-between pb-1">
                        <h3 className="text-xs font-bold text-neutral-500 uppercase tracking-wider">
                            Agenda Sesi {activeMonth.label}
                        </h3>
                        <span className="text-xs font-mono text-neutral-500">
                            {me.totalSessionsConducted} dari {timelineSessions.length} Sesi Terlaksana
                        </span>
                    </div>

                    {me.totalSessionsConducted === 0 && (
                        <div className="flex items-center gap-2.5 py-2.5 px-3 bg-neutral-50 border border-neutral-200/80 rounded-lg text-xs text-neutral-600">
                            <Info className="w-4 h-4 text-neutral-500 shrink-0" />
                            <span>
                                Belum ada sesi yang terlaksana di bulan <strong>{activeMonth.label}</strong>. Sesi akan otomatis berstatus Hadir/Izin/Sakit/Alpa saat guru mengisi jurnal.
                            </span>
                        </div>
                    )}

                    <div className="divide-y divide-neutral-100 border-t border-b border-neutral-200/80">
                        {timelineSessions.map((item) => {
                            const cfg = getStatusConfig(item.status);
                            return (
                                <div
                                    key={item.id}
                                    className="py-3 sm:py-3.5 flex items-start sm:items-center justify-between gap-3 hover:bg-neutral-50/50 transition-colors"
                                >
                                    <div className="flex items-start sm:items-center gap-3 min-w-0">
                                        <span className="w-8 h-8 rounded-lg bg-neutral-100 text-neutral-700 font-mono text-xs font-bold flex items-center justify-center shrink-0 border border-neutral-200/60 mt-0.5 sm:mt-0">
                                            S{item.sessionNumber}
                                        </span>
                                        <div className="min-w-0">
                                            <p className="text-xs sm:text-sm font-semibold text-neutral-900 truncate">
                                                {item.title}
                                            </p>
                                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-neutral-500 font-mono mt-0.5">
                                                <span>{item.formattedDate}</span>
                                                <span>•</span>
                                                <span>08:00 - 15:00 WIB</span>
                                                {item.catatan && (
                                                    <>
                                                        <span>•</span>
                                                        <span className="text-neutral-700 italic font-sans font-normal truncate max-w-[200px] sm:max-w-xs" title={item.catatan}>
                                                            {item.catatan}
                                                        </span>
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    {/* Status Pill: Subtle neutral container with colored dot */}
                                    <div className="shrink-0 pt-0.5 sm:pt-0">
                                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-neutral-50 text-neutral-700 border border-neutral-200/80">
                                            <span className={clsx('w-1.5 h-1.5 rounded-full shrink-0', cfg.dotClass)} />
                                            <span>{cfg.label}</span>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            </div>
        );
    }

    // =========================================================================
    // ADMIN / KOORDINATOR / MENTOR VIEW: Data Riil Jurnal Pengajar
    // =========================================================================
    return (
        <div className="w-full max-w-[1680px] mx-auto space-y-3 sm:space-y-4 pb-16">
            {toastMessage && (
                <div className="fixed bottom-6 right-6 z-50 bg-neutral-900 text-white px-4 py-2.5 rounded-lg shadow-xl flex items-center gap-2.5 border border-neutral-800 text-xs">
                    <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                    <span className="font-medium">{toastMessage}</span>
                </div>
            )}

            {/* HEADER: Clean, Flat & Integrated */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4 pt-0.5 sm:pt-1">
                <div>
                    <h1 className="text-2xl sm:text-3xl font-extrabold text-neutral-900 tracking-tight">
                        Rekapitulasi Presensi DTP
                    </h1>
                    <p className="text-xs text-neutral-500 mt-1">
                        Kehadiran bersumber dari pengisian Quick Journal guru pengajar • 1 Siswa = 1 Bidang
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {/* Flat Month Selector */}
                    <div className="relative shrink-0" ref={monthDropdownRef}>
                        <div className="flex items-center border border-neutral-200 rounded-lg p-0.5 bg-neutral-50/50">
                            <button
                                type="button"
                                disabled={selectedMonthIndex === 0}
                                onClick={() => setSelectedMonthIndex(prev => Math.max(0, prev - 1))}
                                className="p-1.5 hover:bg-neutral-200/60 disabled:opacity-30 rounded-md transition-colors cursor-pointer"
                                title="Bulan Sebelumnya"
                            >
                                <ChevronLeft className="h-3.5 w-3.5 text-neutral-600" />
                            </button>

                            <button
                                type="button"
                                onClick={() => setIsMonthDropdownOpen(prev => !prev)}
                                className="px-2.5 py-1 text-xs font-semibold font-mono text-neutral-800 hover:text-black flex items-center gap-1.5 cursor-pointer"
                            >
                                <span>{activeMonth.label}</span>
                                <ChevronDown className={clsx('w-3 h-3 text-neutral-400 transition-transform duration-150', isMonthDropdownOpen && 'rotate-180')} />
                            </button>

                            <button
                                type="button"
                                disabled={selectedMonthIndex === ACADEMIC_MONTHS.length - 1}
                                onClick={() => setSelectedMonthIndex(prev => Math.min(ACADEMIC_MONTHS.length - 1, prev + 1))}
                                className="p-1.5 hover:bg-neutral-200/60 disabled:opacity-30 rounded-md transition-colors cursor-pointer"
                                title="Bulan Berikutnya"
                            >
                                <ChevronRight className="h-3.5 w-3.5 text-neutral-600" />
                            </button>
                        </div>

                        {/* Month Picker Dropdown */}
                        {isMonthDropdownOpen && (
                            <div className="absolute right-0 top-full mt-1.5 w-56 max-h-72 overflow-y-auto bg-white border border-neutral-200 rounded-lg shadow-lg py-1 z-40">
                                <div className="px-3 py-1.5 text-[10px] font-semibold text-neutral-400 uppercase tracking-wider border-b border-neutral-100">
                                    Pilih Bulan Akademik
                                </div>
                                {ACADEMIC_MONTHS.map((m, idx) => {
                                    const isSelected = selectedMonthIndex === idx;
                                    return (
                                        <button
                                            key={m.key}
                                            type="button"
                                            onClick={() => {
                                                setSelectedMonthIndex(idx);
                                                setIsMonthDropdownOpen(false);
                                            }}
                                            className={clsx(
                                                'w-full px-3 py-2 text-left text-xs flex items-center justify-between hover:bg-neutral-50 transition-colors cursor-pointer',
                                                isSelected ? 'text-neutral-900 font-bold bg-neutral-100' : 'text-neutral-700'
                                            )}
                                        >
                                            <div className="flex items-center gap-2">
                                                <span>{m.label}</span>
                                                {m.isCurrent && (
                                                    <span className="text-[9px] font-mono font-semibold px-1 py-0.5 rounded bg-neutral-200/70 text-neutral-700">
                                                        Bulan Ini
                                                    </span>
                                                )}
                                            </div>
                                            {isSelected && <Check className="w-3.5 h-3.5 text-neutral-900 shrink-0" />}
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* Quick Journal (Hanya Tampil untuk Guru / Mentor, Bukan Super Admin) & Export CSV */}
                    {isTeacher && (
                        <Link
                            href="/jurnal"
                            className="inline-flex items-center gap-1.5 h-8 px-3 bg-neutral-900 hover:bg-black text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                        >
                            <CheckSquare className="h-3.5 w-3.5" />
                            <span>Isi Quick Journal</span>
                        </Link>
                    )}

                    <button
                        type="button"
                        onClick={handleExportCSV}
                        className="inline-flex items-center gap-1.5 h-8 px-3 border border-neutral-200 hover:bg-neutral-50 text-xs font-semibold text-neutral-700 rounded-lg transition-colors cursor-pointer"
                        title="Unduh Rekapitulasi Presensi (.CSV)"
                    >
                        <Download className="h-3.5 w-3.5 text-neutral-500" />
                        <span className="hidden sm:inline">Export CSV</span>
                    </button>
                </div>
            </div>

            {/* Informative Note: Sumber Data dari Quick Journal */}
            {sesiTerlaksanaCount === 0 && (
                <div className="flex items-center gap-2.5 py-2.5 px-3.5 bg-neutral-50 border border-neutral-200/80 rounded-lg text-xs text-neutral-600">
                    <Info className="w-4 h-4 text-neutral-500 shrink-0" />
                    <span>
                        Belum ada sesi pembelajaran yang tuntas diisi jurnalnya untuk bulan <strong>{activeMonth.label}</strong>. Status sesi bertanda strip (<strong className="font-mono">—</strong>) dan akan terisi otomatis saat guru internal / industri mengakhiri sesi di menu <strong>Quick Journal</strong>.
                    </span>
                </div>
            )}

            {/* ============================================================== */}
            {/* FLAT EXECUTIVE METRIC STRIP: Single-Row 4-Column Compact Strip (NON-CLICKABLE, DARKER TEXT) */}
            {/* ============================================================== */}
            <div className="-mx-4 sm:-mx-6 lg:-mx-7 2xl:-mx-9 px-4 sm:px-6 lg:px-7 2xl:px-9 border-t border-b border-neutral-200/80 bg-white py-2.5 sm:py-3.5 mt-1.5 sm:mt-2 mb-0 select-none">
                <div className="grid grid-cols-4 divide-x divide-neutral-200 text-left">
                    {/* Metric 1: Rata-Rata Kehadiran */}
                    <div className="px-1 sm:px-4 first:pl-0">
                        <span className="text-[9px] sm:text-[11px] font-bold text-neutral-800 uppercase tracking-wider block truncate">
                            Rata Kehadiran
                        </span>
                        <div className="flex items-baseline gap-1 sm:gap-2 mt-0.5 sm:mt-1">
                            <span className="text-sm sm:text-2xl font-black font-mono text-neutral-900 tracking-tight">
                                {avgAttendanceRate !== null ? `${avgAttendanceRate}%` : '—'}
                            </span>
                        </div>
                        <p className="text-[9px] sm:text-[11px] text-neutral-600 truncate mt-0.5">
                            {avgAttendanceRate === null ? 'Belum Ada' : avgAttendanceRate >= 85 ? 'Target ≥85%' : 'Bimbingan'}
                        </p>
                    </div>

                    {/* Metric 2: Total Siswa */}
                    <div className="px-1 sm:px-4">
                        <span className="text-[9px] sm:text-[11px] font-bold text-neutral-800 uppercase tracking-wider block truncate">
                            Total Siswa
                        </span>
                        <div className="flex items-baseline gap-1 sm:gap-2 mt-0.5 sm:mt-1">
                            <span className="text-sm sm:text-2xl font-black font-mono text-neutral-900 tracking-tight">
                                {totalStudentsCount}
                            </span>
                            <span className="text-[10px] text-neutral-500 font-medium hidden sm:inline">Siswa</span>
                        </div>
                        <p className="text-[9px] sm:text-[11px] text-neutral-600 truncate mt-0.5">
                            {subjects.length || 1} Bidang DTP
                        </p>
                    </div>

                    {/* Metric 3: Disiplin Prima */}
                    <div className="px-1 sm:px-4">
                        <span className="text-[9px] sm:text-[11px] font-bold text-neutral-800 uppercase tracking-wider block truncate">
                            Prima (≥90%)
                        </span>
                        <div className="flex items-baseline gap-1 sm:gap-2 mt-0.5 sm:mt-1">
                            <span className="text-sm sm:text-2xl font-black font-mono text-neutral-900 tracking-tight">
                                {highAttendanceCount}
                            </span>
                            <span className="text-[10px] text-neutral-500 font-medium hidden sm:inline">Siswa</span>
                        </div>
                        <p className="text-[9px] sm:text-[11px] text-neutral-600 truncate mt-0.5">
                            Disiplin
                        </p>
                    </div>

                    {/* Metric 4: Perlu Perhatian */}
                    <div className="px-1 sm:px-4 last:pr-0">
                        <span className="text-[9px] sm:text-[11px] font-bold text-neutral-800 uppercase tracking-wider block truncate">
                            Kritis (&lt;75%)
                        </span>
                        <div className="flex items-baseline gap-1 sm:gap-2 mt-0.5 sm:mt-1">
                            <span className={clsx(
                                "text-sm sm:text-2xl font-black font-mono tracking-tight",
                                criticalAttendanceCount > 0 ? "text-[#D6001C]" : "text-neutral-900"
                            )}>
                                {criticalAttendanceCount}
                            </span>
                            <span className="text-[10px] text-neutral-500 font-medium hidden sm:inline">Siswa</span>
                        </div>
                        <p className="text-[9px] sm:text-[11px] text-neutral-600 truncate mt-0.5">
                            {criticalAttendanceCount > 0 ? 'Perlu Wali' : 'Nihil'}
                        </p>
                    </div>
                </div>
            </div>

            {/* -- SEARCH & FILTER BAR: Sejajar, Ringkas, Hemat Ruang & Modern -- */}
            <div className="-mx-4 sm:-mx-6 lg:-mx-7 2xl:-mx-9 px-4 sm:px-6 lg:px-7 2xl:px-9 border-b border-neutral-200/80 bg-white py-2 sm:py-2.5 flex items-center justify-between gap-2 sm:gap-2.5 !mt-0">
                {/* Left: Input Pencarian */}
                <div className="relative flex-1 min-w-0 flex items-center">
                    <Search className="h-3.5 w-3.5 text-neutral-400 shrink-0 pointer-events-none" />
                    <input
                        type="text"
                        placeholder="Cari nama, NIS, atau kelas..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full h-8 pl-2.5 pr-2 text-xs bg-transparent border-0 focus:outline-none text-neutral-900 placeholder:text-neutral-400"
                    />
                    {searchQuery && (
                        <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            className="p-1 text-neutral-400 hover:text-neutral-700 rounded-full cursor-pointer shrink-0"
                            title="Hapus pencarian"
                        >
                            <X className="h-3 w-3" />
                        </button>
                    )}
                </div>

                {/* Right: Filter Buttons (Sejajar dengan kolom search) */}
                <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                    {/* Filter 1: Bidang Keahlian (Dropdown untuk Admin, Terkunci untuk Pengajar) */}
                    {isAdmin ? (
                        <div className="relative shrink-0" ref={bidangDropdownRef}>
                            <button
                                type="button"
                                onClick={() => {
                                    setIsBidangDropdownOpen((prev) => !prev);
                                    setIsStatusDropdownOpen(false);
                                }}
                                className={clsx(
                                    "h-8 px-2 sm:px-3 rounded-lg border text-xs font-semibold flex items-center gap-1 sm:gap-1.5 transition-colors cursor-pointer",
                                    selectedBidang !== 'Semua Bidang'
                                        ? "bg-neutral-900 text-white border-neutral-900"
                                        : "bg-white text-neutral-700 border-neutral-200/90 hover:bg-neutral-50 hover:text-black"
                                )}
                            >
                                <span className="truncate max-w-[70px] sm:max-w-[130px]">
                                    {selectedBidang === 'Semua Bidang' ? 'Bidang' : selectedBidang}
                                </span>
                                <ChevronDown className={clsx(
                                    "h-3 w-3 transition-transform duration-150",
                                    isBidangDropdownOpen && "rotate-180",
                                    selectedBidang !== 'Semua Bidang' ? "text-white/80" : "text-neutral-400"
                                )} />
                            </button>

                            {isBidangDropdownOpen && (
                                <div className="absolute right-0 sm:right-auto sm:left-0 top-full mt-1.5 w-56 bg-white border border-neutral-200 rounded-xl shadow-lg py-1 z-40 animate-in fade-in zoom-in-95 duration-100">
                                    <div className="px-3 py-1.5 text-[10px] font-semibold text-neutral-400 uppercase tracking-wider border-b border-neutral-100">
                                        Filter Bidang Keahlian
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setSelectedBidang('Semua Bidang');
                                            setIsBidangDropdownOpen(false);
                                        }}
                                        className={clsx(
                                            "w-full px-3 py-2 text-left text-xs flex items-center justify-between hover:bg-neutral-50 transition-colors cursor-pointer",
                                            selectedBidang === 'Semua Bidang' ? "text-[#D6001C] font-semibold bg-red-50/40" : "text-neutral-700"
                                        )}
                                    >
                                        <span>Semua Bidang</span>
                                        <span className="text-[10px] font-mono text-neutral-400">({students.length})</span>
                                    </button>
                                    {bidangStats.map((bs) => (
                                        <button
                                            key={bs.name}
                                            type="button"
                                            onClick={() => {
                                                setSelectedBidang(bs.name);
                                                setIsBidangDropdownOpen(false);
                                            }}
                                            className={clsx(
                                                "w-full px-3 py-2 text-left text-xs flex items-center justify-between hover:bg-neutral-50 transition-colors cursor-pointer",
                                                selectedBidang === bs.name ? "text-[#D6001C] font-semibold bg-red-50/40" : "text-neutral-700"
                                            )}
                                        >
                                            <span className="truncate pr-2">{bs.name}</span>
                                            <span className="text-[10px] font-mono text-neutral-400 shrink-0">({bs.count})</span>
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="h-8 px-2.5 sm:px-3 rounded-lg border border-red-200/80 bg-red-50 text-[#D6001C] text-xs font-semibold flex items-center gap-1.5 shrink-0 select-none">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#D6001C]" />
                            <span className="truncate max-w-[130px] sm:max-w-none">
                                Bidang: {teacherBidang?.name || 'Jaringan Akses'}
                            </span>
                        </div>
                    )}

                    {/* Filter 2: Status Disiplin Dropdown */}
                    <div className="relative shrink-0" ref={statusDropdownRef}>
                        <button
                            type="button"
                            onClick={() => {
                                setIsStatusDropdownOpen((prev) => !prev);
                                setIsBidangDropdownOpen(false);
                            }}
                            className={clsx(
                                "h-8 px-2 sm:px-3 rounded-lg border text-xs font-semibold flex items-center gap-1 sm:gap-1.5 transition-colors cursor-pointer",
                                statusFilter !== 'all'
                                    ? "bg-neutral-900 text-white border-neutral-900"
                                    : "bg-white text-neutral-700 border-neutral-200/90 hover:bg-neutral-50 hover:text-black"
                            )}
                        >
                            <SlidersHorizontal className={clsx("h-3.5 w-3.5", statusFilter !== 'all' ? "text-white" : "text-neutral-500")} />
                            <span className="truncate max-w-[65px] sm:max-w-none">
                                {statusFilter === 'all'
                                    ? 'Status'
                                    : statusFilter === 'high'
                                    ? '≥90%'
                                    : statusFilter === 'mid'
                                    ? '75-89%'
                                    : '<75%'}
                            </span>
                            <ChevronDown className={clsx(
                                "h-3 w-3 transition-transform duration-150",
                                isStatusDropdownOpen && "rotate-180",
                                statusFilter !== 'all' ? "text-white/80" : "text-neutral-400"
                            )} />
                        </button>

                        {isStatusDropdownOpen && (
                            <div className="absolute right-0 top-full mt-1.5 w-56 bg-white border border-neutral-200 rounded-xl shadow-lg py-1 z-40 animate-in fade-in zoom-in-95 duration-100">
                                <div className="px-3 py-1.5 text-[10px] font-semibold text-neutral-400 uppercase tracking-wider border-b border-neutral-100">
                                    Filter Disiplin Kehadiran
                                </div>
                                {[
                                    { key: 'all' as const, label: 'Semua Status', count: students.length },
                                    { key: 'high' as const, label: '≥90% Prima (Disiplin)', count: highAttendanceCount },
                                    { key: 'mid' as const, label: '75-89% Cukup (Standar)', count: students.filter(s => s.percent !== null && s.percent >= 75 && s.percent < 90).length },
                                    { key: 'low' as const, label: '<75% Kritis (Perhatian)', count: criticalAttendanceCount },
                                ].map((tab) => {
                                    const isSelected = statusFilter === tab.key;
                                    return (
                                        <button
                                            key={tab.key}
                                            type="button"
                                            onClick={() => {
                                                setStatusFilter(tab.key);
                                                setIsStatusDropdownOpen(false);
                                            }}
                                            className={clsx(
                                                "w-full px-3 py-2 text-left text-xs flex items-center justify-between hover:bg-neutral-50 transition-colors cursor-pointer",
                                                isSelected ? "text-[#D6001C] font-semibold bg-red-50/40" : "text-neutral-700"
                                            )}
                                        >
                                            <span className="truncate">{tab.label}</span>
                                            <span className={clsx(
                                                "font-mono text-[10px] px-1.5 py-0.2 rounded font-bold shrink-0 ml-2",
                                                isSelected ? "bg-[#D6001C] text-white" : "bg-neutral-100 text-neutral-600"
                                            )}>
                                                {tab.count}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* ============================================================== */}
            {/* FLAT ATTENDANCE DATA TABLE (NO CARD WRAPPER)                   */}
            {/* ============================================================== */}
            {filtered.length === 0 ? (
                <EmptyState
                    icon={UserCheck}
                    title="Tidak Ada Data Siswa"
                    description="Belum ada data siswa yang cocok dengan filter bidang atau kriteria status yang dipilih."
                />
            ) : (
                <>
                    {/* MOBILE VIEW: Dense Single-Row List (Edge-to-Edge) */}
                    <div className="block md:hidden divide-y divide-neutral-100 border-b border-neutral-200/80 bg-white -mx-4 sm:-mx-6 lg:-mx-7 2xl:-mx-9 !mt-0">
                        {filtered.map(student => (
                            <div
                                key={student.id}
                                onClick={() => setSelectedStudentDetail(student)}
                                className="flex items-center justify-between py-2.5 px-4 sm:px-6 hover:bg-neutral-50 active:bg-neutral-100/80 transition-colors gap-2.5 cursor-pointer"
                            >
                                <div className="flex items-center gap-2.5 min-w-0">
                                    <div className="relative h-8 w-8 rounded-full overflow-hidden bg-neutral-100 shrink-0 border border-neutral-200">
                                        <Image
                                            src={getSafeAvatarUrl(student.avatar, student.name)}
                                            alt={student.name}
                                            fill
                                            unoptimized
                                            className="object-cover"
                                        />
                                    </div>
                                    <div className="min-w-0">
                                        <p className="font-bold text-neutral-900 text-xs truncate">
                                            {student.name}
                                        </p>
                                        <p className="text-[11px] text-neutral-500 font-mono truncate mt-0.5">
                                            {student.class} • <span className="text-neutral-700">{student.subject}</span>
                                        </p>
                                    </div>
                                </div>

                                <div className="text-right shrink-0 flex items-center gap-2">
                                    <div>
                                        <span className={clsx(
                                            'font-mono text-xs font-bold block',
                                            student.percent === null ? 'text-neutral-400' : student.percent >= 90 ? 'text-emerald-700' : student.percent >= 75 ? 'text-neutral-900' : 'text-[#D6001C]'
                                        )}>
                                            {student.percent !== null ? `${student.percent}%` : '—'}
                                        </span>
                                        <span className="text-[10px] font-mono text-neutral-400 block mt-0.5">
                                            {student.stats.hadir}/{student.totalSessionsConducted > 0 ? student.totalSessionsConducted : totalSessionsInMonth} Hadir
                                        </span>
                                    </div>
                                    <ChevronRight className="h-3.5 w-3.5 text-neutral-300 shrink-0" />
                                </div>
                            </div>
                        ))}
                    </div>

                    {/* DESKTOP VIEW: High-Precision Enterprise Matrix Table (Edge-to-Edge without boxed card) */}
                    <div className="hidden md:block -mx-4 sm:-mx-6 lg:-mx-7 2xl:-mx-9 overflow-x-auto border-b border-neutral-200/80 bg-white !mt-0">
                        <table className="w-full text-left border-collapse text-xs">
                            <thead>
                                <tr className="border-b border-neutral-200 text-neutral-400 text-[11px] uppercase tracking-wider font-semibold bg-neutral-50/40">
                                    <th className="py-3 pl-4 sm:pl-6 lg:pl-7 2xl:pl-9 pr-3 min-w-[220px]">Siswa Talenta DTP</th>
                                    <th className="py-3 px-3 min-w-[160px]">Bidang Keahlian</th>
                                    {activeSessions.map((s) => (
                                        <th key={s.id} className="text-center py-3 px-2 min-w-[60px]">
                                            <span className="font-mono text-neutral-800 font-semibold block">{s.title}</span>
                                            <span className="text-neutral-400 text-[10px] font-mono font-normal">{s.shortDate}</span>
                                        </th>
                                    ))}
                                    <th className="text-center py-3 px-3 min-w-[80px]">Hadir</th>
                                    <th className="text-left py-3 px-3 min-w-[120px]">Disiplin</th>
                                    <th className="text-center py-3 pr-4 sm:pr-6 lg:pr-7 2xl:pr-9 pl-3 min-w-[50px]">Aksi</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-neutral-100">
                                {filtered.map(student => {
                                    const currentList = student.monthlyStatuses[activeMonth.key] || [null, null, null, null];
                                    return (
                                        <tr key={student.id} className="hover:bg-neutral-50/70 transition-colors group">
                                            {/* Nama Siswa & Identitas */}
                                            <td className="py-3 pl-4 sm:pl-6 lg:pl-7 2xl:pl-9 pr-3 align-middle">
                                                <div className="flex items-center gap-2.5">
                                                    <Image
                                                        src={getSafeAvatarUrl(student.avatar, student.name)}
                                                        alt={student.name}
                                                        width={32}
                                                        height={32}
                                                        unoptimized
                                                        className="w-8 h-8 rounded-full shrink-0 object-cover border border-neutral-200"
                                                    />
                                                    <div className="min-w-0">
                                                        <span className="text-xs font-semibold text-neutral-900 group-hover:text-black transition-colors truncate block">
                                                            {student.name}
                                                        </span>
                                                        <span className="text-[11px] text-neutral-400 font-mono">
                                                            {student.class} • {student.identifier}
                                                        </span>
                                                    </div>
                                                </div>
                                            </td>

                                            {/* 1 Siswa = 1 Bidang Keahlian */}
                                            <td className="py-3 px-3 align-middle">
                                                <span className="text-xs text-neutral-700 truncate block max-w-[170px]" title={student.subject}>
                                                    {student.subject}
                                                </span>
                                            </td>

                                            {/* Sesi 1 s/d Sesi 4 untuk Bulan Aktif (STRIP JIKA BELUM TERLAKSANA) */}
                                            {activeSessions.map((_, i) => {
                                                const status = currentList[i];
                                                const cfg = getStatusConfig(status);
                                                return (
                                                    <td key={i} className="py-3 px-2 text-center align-middle">
                                                        <span
                                                            title={status ? `${activeSessions[i].title}: ${cfg.label}` : `${activeSessions[i].title}: Belum diisi jurnal oleh guru`}
                                                            className={clsx(
                                                                'inline-flex items-center justify-center w-6 h-6 rounded font-mono text-xs select-none',
                                                                cfg.symbolClass
                                                            )}
                                                        >
                                                            {cfg.symbol}
                                                        </span>
                                                    </td>
                                                );
                                            })}

                                            {/* Rekap Sesi Hadir */}
                                            <td className="py-3 px-3 text-center align-middle font-mono text-xs font-semibold text-neutral-900">
                                                {student.totalSessionsConducted > 0 ? (
                                                    <span>{student.stats.hadir}/{student.totalSessionsConducted}</span>
                                                ) : (
                                                    <span className="text-neutral-400 font-normal">0/{totalSessionsInMonth}</span>
                                                )}
                                            </td>

                                            {/* Disiplin Progress & Percentage */}
                                            <td className="py-3 px-3 align-middle">
                                                {student.percent !== null ? (
                                                    <div className="w-full max-w-[110px] space-y-1">
                                                        <div className="flex items-center justify-between text-xs font-mono">
                                                            <span className={clsx('font-bold', student.percent >= 85 ? 'text-neutral-900' : 'text-[#D6001C]')}>
                                                                {student.percent}%
                                                            </span>
                                                            <span className="text-[10px] text-neutral-400">
                                                                {student.percent >= 85 ? 'Siap' : 'Kritis'}
                                                            </span>
                                                        </div>
                                                        <div className="w-full h-1 rounded-full bg-neutral-100 overflow-hidden">
                                                            <div
                                                                className={clsx(
                                                                    'h-full rounded-full transition-all duration-300',
                                                                    student.percent >= 90 ? 'bg-emerald-500' : student.percent >= 75 ? 'bg-neutral-800' : 'bg-red-500'
                                                                )}
                                                                style={{ width: `${Math.min(100, Math.max(8, student.percent))}%` }}
                                                            />
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <div className="text-[11px] text-neutral-400 font-mono">
                                                        Belum ada sesi
                                                    </div>
                                                )}
                                            </td>

                                            {/* Aksi Detail Drawer */}
                                            <td className="py-3 pr-4 sm:pr-6 lg:pr-7 2xl:pr-9 pl-3 text-center align-middle">
                                                <button
                                                    type="button"
                                                    onClick={() => setSelectedStudentDetail(student)}
                                                    className="p-1.5 rounded hover:bg-neutral-100 text-neutral-400 hover:text-neutral-900 transition-colors cursor-pointer"
                                                    title="Lihat Rincian Presensi Siswa"
                                                >
                                                    <Eye className="w-4 h-4" />
                                                </button>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </>
            )}

            {/* ============================================================== */}
            {/* SLIDE-OVER DRAWER: CLEAN, FLAT & TYPOGRAPHIC                   */}
            {/* ============================================================== */}
            {selectedStudentDetail && (
                <div
                    onClick={() => setSelectedStudentDetail(null)}
                    className="fixed inset-0 z-50 overflow-hidden bg-black/40 backdrop-blur-xs flex justify-end animate-in fade-in duration-150 cursor-pointer"
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        className="w-full max-w-md bg-white h-full shadow-xl flex flex-col justify-between border-l border-neutral-200 animate-in slide-in-from-right duration-200 cursor-default"
                    >
                        {/* Drawer Header */}
                        <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between">
                            <div>
                                <h3 className="text-sm font-bold text-neutral-900">Detail Presensi Siswa</h3>
                                <p className="text-[11px] text-neutral-400 font-mono">Periode {activeMonth.label}</p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setSelectedStudentDetail(null)}
                                className="p-1 rounded-md hover:bg-neutral-100 text-neutral-400 hover:text-neutral-700 transition-colors cursor-pointer"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        {/* Drawer Content */}
                        <div className="px-5 py-6 overflow-y-auto space-y-6 flex-1">
                            {/* Profile Section */}
                            <div className="flex items-center gap-3">
                                <div className="relative h-11 w-11 rounded-full overflow-hidden shrink-0 border border-neutral-200">
                                    <Image
                                        src={getSafeAvatarUrl(selectedStudentDetail.avatar, selectedStudentDetail.name)}
                                        alt=""
                                        fill
                                        unoptimized
                                        className="object-cover"
                                    />
                                </div>
                                <div className="min-w-0">
                                    <h4 className="text-sm font-bold text-neutral-900 truncate">{selectedStudentDetail.name}</h4>
                                    <p className="text-xs text-neutral-500 font-mono mt-0.5">
                                        {selectedStudentDetail.class} • {selectedStudentDetail.identifier}
                                    </p>
                                    <p className="text-xs text-neutral-700 font-medium mt-0.5">
                                        Bidang: {selectedStudentDetail.subject}
                                    </p>
                                </div>
                            </div>

                            {/* Qualification Status */}
                            <div className="py-3.5 border-y border-neutral-200 flex items-center justify-between text-xs">
                                <div>
                                    <span className="text-[10px] font-semibold uppercase tracking-wider text-neutral-400 block">
                                        Status Kualifikasi DTP
                                    </span>
                                    <span className={clsx('font-semibold block mt-0.5', selectedStudentDetail.percent === null ? 'text-neutral-500' : selectedStudentDetail.percent >= 85 ? 'text-neutral-900' : 'text-[#D6001C]')}>
                                        {selectedStudentDetail.percent === null
                                            ? 'Belum Ada Sesi Terlaksana'
                                            : selectedStudentDetail.percent >= 85
                                                ? 'Memenuhi Standar Kelulusan'
                                                : 'Di Bawah Standar Kelulusan'
                                        }
                                    </span>
                                    <span className="text-[11px] text-neutral-400 mt-0.5 block">
                                        {selectedStudentDetail.percent === null
                                            ? 'Kehadiran dihitung otomatis saat guru mengisi Quick Journal di setiap sesi.'
                                            : selectedStudentDetail.percent >= 85
                                                ? 'Kehadiran telah memenuhi ambang batas minimal DTP (≥85%).'
                                                : 'Kehadiran di bawah 85%. Perlu pemantauan wali kelas & guru.'
                                        }
                                    </span>
                                </div>
                                <div className="text-right shrink-0 pl-3">
                                    <span className={clsx('font-mono font-bold text-xl block', selectedStudentDetail.percent === null ? 'text-neutral-400' : selectedStudentDetail.percent >= 85 ? 'text-neutral-900' : 'text-[#D6001C]')}>
                                        {selectedStudentDetail.percent !== null ? `${selectedStudentDetail.percent}%` : '—'}
                                    </span>
                                    <span className="text-[10px] text-neutral-400 font-mono">
                                        {selectedStudentDetail.totalSessionsConducted} Sesi
                                    </span>
                                </div>
                            </div>

                            {/* Flat 4-Column Metric Strip */}
                            <div>
                                <span className="text-[10px] font-semibold uppercase tracking-wider text-neutral-400 block mb-2">
                                    Rekap Sesi Kehadiran (Riil)
                                </span>
                                <div className="grid grid-cols-4 divide-x divide-neutral-200 border-y border-neutral-200 py-3 text-center">
                                    <div>
                                        <p className="text-lg font-bold font-mono text-neutral-900">{selectedStudentDetail.stats.hadir}</p>
                                        <p className="text-[10px] text-neutral-400 font-medium">Hadir</p>
                                    </div>
                                    <div>
                                        <p className="text-lg font-bold font-mono text-blue-700">{selectedStudentDetail.stats.izin}</p>
                                        <p className="text-[10px] text-neutral-400 font-medium">Izin</p>
                                    </div>
                                    <div>
                                        <p className="text-lg font-bold font-mono text-amber-700">{selectedStudentDetail.stats.sakit}</p>
                                        <p className="text-[10px] text-neutral-400 font-medium">Sakit</p>
                                    </div>
                                    <div>
                                        <p className="text-lg font-bold font-mono text-red-700">{selectedStudentDetail.stats.alpa}</p>
                                        <p className="text-[10px] text-neutral-400 font-medium">Alpa</p>
                                    </div>
                                </div>
                            </div>

                            {/* Session Detail List */}
                            <div>
                                <h5 className="text-[10px] font-semibold text-neutral-400 uppercase tracking-wider mb-2">
                                    Agenda Sesi {activeMonth.label}
                                </h5>
                                <div className="divide-y divide-neutral-100 border-t border-b border-neutral-200">
                                    {activeSessions.map((s, idx) => {
                                        const currentList = selectedStudentDetail.monthlyStatuses[activeMonth.key] || [null, null, null, null];
                                        const status = currentList[idx];
                                        const cfg = getStatusConfig(status);
                                        return (
                                            <div key={s.id} className="py-2.5 flex items-center justify-between text-xs">
                                                <div>
                                                    <span className="font-semibold text-neutral-900 block">{s.title} • {s.weekLabel}</span>
                                                    <span className="text-[11px] text-neutral-400 font-mono">{s.shortDate} • 08:00 - 15:00 WIB</span>
                                                </div>
                                                {/* Clean Dot + Text */}
                                                <div className="flex items-center gap-1.5 text-xs font-medium text-neutral-700 shrink-0">
                                                    <span className={clsx('w-1.5 h-1.5 rounded-full', cfg.dotClass)} />
                                                    <span className={clsx(!status && 'text-neutral-400')}>{cfg.label}</span>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>

                        {/* Drawer Footer */}
                        <div className="px-5 py-3.5 border-t border-neutral-200 flex items-center justify-between">
                            <span className="text-[11px] text-neutral-400 font-mono">DTP SMK Telkom Sidoarjo</span>
                            <button
                                type="button"
                                onClick={() => setSelectedStudentDetail(null)}
                                className="px-3.5 py-1.5 bg-neutral-900 hover:bg-black text-white text-xs font-semibold rounded-md transition-colors cursor-pointer"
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
