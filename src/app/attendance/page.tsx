'use client';

import { useState, useEffect, useRef, useMemo } from 'react';
import {
    Search,
    CalendarDays,
    Download,
    CheckSquare,
    X,
    Loader2,
    ChevronRight,
    ChevronLeft,
    ChevronDown,
    Check,
    SlidersHorizontal,
} from 'lucide-react';
import Link from 'next/link';
import clsx from 'clsx';
import { useSidebar } from '@/components/SidebarContext';
import { attendanceService } from '@/services/attendanceService';
import { studentService } from '@/services/studentService';
import { subjectService } from '@/services/subjectService';
import { userService } from '@/services/userService';
import { journalService } from '@/services/journalService';
import { payrollService } from '@/services/payrollService';
import { authService, authStorage } from '@/services/authService';
import { EmptyState } from '@/components/ui/EmptyState';
import { Toast, FormNotice } from '@/components/ui/Toast';
import { AppUserDTO, SubjectDTO } from '@/types/api';
import { JournalEntry, PayrollItem } from '@/types';
import { asRecord, extractArray, optStr, str } from '@/utils/apiHelpers';
import { getCurrentSemesterLabel } from '@/utils/dateHelpers';
import { downloadCsv } from '@/utils/csvExport';
import { downloadExcel } from '@/utils/excelExport';
import { groupBidangExportSections } from '@/utils/dtpDocxExports';
import { downloadJurnalDocx } from '@/utils/dtpWordExport';
import {
    ACADEMIC_MONTHS,
    AttendanceStatus,
    FormattedStudentAttendance,
    RawSessionDetail,
    TimelineSessionItem,
    getDefaultAcademicMonthIndex,
    getStatusConfig,
    isPendingCorrectionSession,
} from '@/components/features/attendance/types';
import { AttendanceStudentView } from '@/components/features/attendance/AttendanceStudentView';
import { AttendanceRekapTable } from '@/components/features/attendance/AttendanceRekapTable';
import { AttendanceDetailDrawer } from '@/components/features/attendance/AttendanceDetailDrawer';
import { MentorAttendanceSection } from '@/components/features/attendance/MentorAttendanceSection';
import { buildMentorAttendanceRecords } from '@/components/features/attendance/mentorAttendanceHelpers';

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
    const [studentCumSessions, setStudentCumSessions] = useState<RawSessionDetail[]>([]);
    const [subjects, setSubjects] = useState<SubjectDTO[]>([]);
    const [allUsers, setAllUsers] = useState<AppUserDTO[]>([]);
    const [allJournals, setAllJournals] = useState<JournalEntry[]>([]);
    const [allPayrolls, setAllPayrolls] = useState<PayrollItem[]>([]);
    const [viewSection, setViewSection] = useState<'siswa' | 'pengajar'>(() => {
        if (typeof window !== 'undefined') {
            const view = new URLSearchParams(window.location.search).get('view');
            if (view === 'pengajar') return 'pengajar';
        }
        return 'siswa';
    });
    const [currentUser, setCurrentUser] = useState<(AppUserDTO & {
        bidang_kompetensi?: { nama_bidang?: string };
        bidang?: { nama_bidang?: string };
    }) | null>(cachedUser);
    const [isLoading, setIsLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedBidang, setSelectedBidang] = useState('Semua Bidang');
    const [rekapPeriod, setRekapPeriod] = useState<'monthly' | 'semester'>('monthly');
    const [selectedMonthIndex, setSelectedMonthIndex] = useState(getDefaultAcademicMonthIndex);
    const [statusFilter, setStatusFilter] = useState<'all' | 'high' | 'mid' | 'low' | 'koreksi'>('all');
    const [quickChoiceByPresensiId, setQuickChoiceByPresensiId] = useState<Record<string, 'hadir' | 'izin' | 'sakit' | 'alfa'>>({});
    const [quickSubmittingId, setQuickSubmittingId] = useState<string | null>(null);
    const semesterLabel = useMemo(() => getCurrentSemesterLabel(), []);
    const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
    const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [selectedStudentDetail, setSelectedStudentDetail] = useState<FormattedStudentAttendance | null>(null);
    const [reloadNonce, setReloadNonce] = useState(0);

    const [isBidangDropdownOpen, setIsBidangDropdownOpen] = useState(false);
    const [isMonthDropdownOpen, setIsMonthDropdownOpen] = useState(false);
    const [isStatusDropdownOpen, setIsStatusDropdownOpen] = useState(false);
    const bidangDropdownRef = useRef<HTMLDivElement>(null);
    const monthDropdownRef = useRef<HTMLDivElement>(null);
    const statusDropdownRef = useRef<HTMLDivElement>(null);

    const activeMonth = ACADEMIC_MONTHS[selectedMonthIndex] || ACADEMIC_MONTHS[getDefaultAcademicMonthIndex()];
    const activeSessions = activeMonth.sessions;
    const totalSessionsInMonth = activeSessions.length;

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

        return subjects[0] || null;
    }, [currentUser, subjects, isAdmin]);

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

    const showToast = (msg: string, type: 'success' | 'error' = 'success') => {
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        setToast({ message: msg, type });
        toastTimerRef.current = setTimeout(() => setToast(null), 3500);
    };

    useEffect(() => {
        return () => {
            if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        };
    }, []);

    useEffect(() => {
        let isMounted = true;

        const fetchAttendanceData = async () => {
            setIsLoading(true);
            setLoadError(null);

            const cached = typeof window !== 'undefined' ? authStorage.getUser() : null;
            const currentIsStudent = userRole === 'student' || cached?.role === 'student';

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

                    const myMonthRecord = monthData.find((b) =>
                        str(b.id) === currentUserId ||
                        (Boolean(b.identifier) && str(b.identifier).toLowerCase() === currentUsername.toLowerCase())
                    ) || null;

                    const myCumulativeRecord = cumulativeData.find((b) =>
                        str(b.id) === currentUserId ||
                        (Boolean(b.identifier) && str(b.identifier).toLowerCase() === currentUsername.toLowerCase())
                    ) || null;

                    const monthStats = asRecord(myMonthRecord?.stats);
                    const cumStats = asRecord(myCumulativeRecord?.stats);
                    const studentName = optStr(myMonthRecord?.name) || user?.nama_lengkap || user?.name || 'Siswa DTP';
                    const studentIdentifier = optStr(myMonthRecord?.identifier) || user?.username || '-';
                    const studentClass = optStr(myMonthRecord?.class) || user?.class || user?.kelas || 'XI DTP';
                    const studentSubject = optStr(myMonthRecord?.subject) || user?.subject || user?.bidang_kompetensi?.nama_bidang || 'Belum Memilih Bidang';
                    const studentAvatar = optStr(myMonthRecord?.avatar) || user?.foto_profil || user?.avatar || studentName;
                    const studentBidangId = optStr(myMonthRecord?.bidang_id) || user?.bidang_id || null;

                    const hadir = Number(monthStats.hadir ?? 0);
                    const izin = Number(monthStats.izin ?? 0);
                    const sakit = Number(monthStats.sakit ?? 0);
                    const alpa = Number(monthStats.alpa ?? 0);
                    const monthPercent = myMonthRecord?.percent !== null && myMonthRecord?.percent !== undefined
                        ? Number(myMonthRecord.percent)
                        : null;
                    const monthSessionsArr = Array.isArray(myMonthRecord?.sessions) ? myMonthRecord.sessions : [];
                    const totalMonthSessions = monthSessionsArr.length;

                    const cumHadir = Number(cumStats.hadir ?? hadir);
                    const cumIzin = Number(cumStats.izin ?? izin);
                    const cumSakit = Number(cumStats.sakit ?? sakit);
                    const cumAlpa = Number(cumStats.alpa ?? alpa);
                    const cumPercent = myCumulativeRecord?.percent !== null && myCumulativeRecord?.percent !== undefined
                        ? Number(myCumulativeRecord.percent)
                        : monthPercent;
                    const cumSessionsArr = Array.isArray(myCumulativeRecord?.sessions) ? myCumulativeRecord.sessions : [];
                    const totalCumSessions = cumSessionsArr.length || totalMonthSessions;
                    const mappedCumSessions: RawSessionDetail[] = (cumSessionsArr.length > 0 ? cumSessionsArr : monthSessionsArr).map(
                        (rawSes, idx: number) => {
                            const ses = asRecord(rawSes);
                            const sesStatus = optStr(ses.status);
                            return {
                                id_presensi: optStr(ses.id_presensi) || undefined,
                                sesi_id: optStr(ses.sesi_id) || `cum-${idx}`,
                                sesi_ke: Number(ses.sesi_ke || idx + 1),
                                tanggal: str(ses.tanggal),
                                judul_materi: optStr(ses.judul_materi) || 'Sesi Pembelajaran DTP',
                                status: (sesStatus === 'alfa' ? 'alpa' : sesStatus ?? null) as AttendanceStatus | null,
                                catatan: optStr(ses.catatan) ?? null,
                                is_terlambat: Boolean(ses.is_terlambat),
                                menit_terlambat:
                                    ses.menit_terlambat !== undefined && ses.menit_terlambat !== null
                                        ? Number(ses.menit_terlambat)
                                        : 0,
                                status_koreksi: optStr(ses.status_koreksi) ?? null,
                                alasan_koreksi: optStr(ses.alasan_koreksi) ?? null,
                                tanggapan_koreksi: optStr(ses.tanggapan_koreksi) ?? null,
                            };
                        }
                    );
                    setStudentCumSessions(mappedCumSessions);

                    const rawSessions: RawSessionDetail[] = monthSessionsArr.map((rawSes, idx: number) => {
                        const ses = asRecord(rawSes);
                        const sesStatus = optStr(ses.status);
                        return {
                            id_presensi: optStr(ses.id_presensi) || undefined,
                            sesi_id: optStr(ses.sesi_id) || `s-${idx}`,
                            sesi_ke: Number(ses.sesi_ke || idx + 1),
                            tanggal: str(ses.tanggal),
                            judul_materi: optStr(ses.judul_materi) || 'Sesi Pembelajaran DTP',
                            status: (sesStatus === 'alfa' ? 'alpa' : sesStatus ?? null) as AttendanceStatus | null,
                            catatan: optStr(ses.catatan) ?? null,
                            is_terlambat: Boolean(ses.is_terlambat),
                            menit_terlambat: ses.menit_terlambat !== undefined && ses.menit_terlambat !== null ? Number(ses.menit_terlambat) : 0,
                            status_koreksi: optStr(ses.status_koreksi) ?? null,
                            alasan_koreksi: optStr(ses.alasan_koreksi) ?? null,
                            tanggapan_koreksi: optStr(ses.tanggapan_koreksi) ?? null,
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

            try {
                const rekapPromise =
                    rekapPeriod === 'semester'
                        ? attendanceService.getRekapPresensi().catch(() => null)
                        : attendanceService.getRekapPresensi({ bulan: activeMonth.key }).catch(() => null);

                const canViewUsers = isAdmin;
                const canViewPayroll =
                    isAdmin || roleStr === 'industry_mentor' || roleStr === 'pengajar_industri';

                const [rekapRes, rawStudents, rawSubjects, meUser, usersList, journalsList, payrollsList] = await Promise.all([
                    rekapPromise,
                    studentService.getAll().catch(() => []),
                    subjectService.getAll().catch(() => []),
                    authService.getCurrentUser().catch(() => cached),
                    canViewUsers ? userService.getAll().catch(() => [] as AppUserDTO[]) : Promise.resolve([] as AppUserDTO[]),
                    journalService.getAll().catch(() => [] as JournalEntry[]),
                    canViewPayroll ? payrollService.getPayrollList().catch(() => [] as PayrollItem[]) : Promise.resolve([] as PayrollItem[]),
                ]);

                if (!isMounted) return;

                if (meUser) setCurrentUser(meUser);
                setSubjects(rawSubjects);
                if (!canViewUsers && meUser) {
                    setAllUsers([meUser]);
                } else {
                    setAllUsers(usersList || []);
                }
                setAllJournals(journalsList || []);
                setAllPayrolls(payrollsList || []);

                const backendData = extractArray(rekapRes);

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
                    const mappedRawSessions: RawSessionDetail[] = [];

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
                            const ses = asRecord(rawSes);
                            const rawSt = (optStr(ses.status) || '').toLowerCase();
                            const normSt = (rawSt === 'alfa' ? 'alpa' : rawSt || null) as AttendanceStatus | null;
                            if (idx < 4) {
                                currentList[idx] = normSt;
                            }
                            mappedRawSessions.push({
                                id_presensi: optStr(ses.id_presensi) || undefined,
                                sesi_id: optStr(ses.sesi_id) || `s-${idx}`,
                                sesi_ke: Number(ses.sesi_ke || idx + 1),
                                tanggal: str(ses.tanggal),
                                judul_materi: optStr(ses.judul_materi) || 'Sesi Pembelajaran DTP',
                                status: normSt,
                                catatan: optStr(ses.catatan) ?? null,
                                is_terlambat: Boolean(ses.is_terlambat),
                                menit_terlambat: ses.menit_terlambat !== undefined && ses.menit_terlambat !== null ? Number(ses.menit_terlambat) : 0,
                                status_koreksi: optStr(ses.status_koreksi) ?? null,
                                alasan_koreksi: optStr(ses.alasan_koreksi) ?? null,
                                tanggapan_koreksi: optStr(ses.tanggapan_koreksi) ?? null,
                            });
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
                        rawSessions: mappedRawSessions,
                        stats: { hadir, izin, sakit, alpa },
                        totalSessionsConducted,
                        percent,
                    };
                });

                setStudents(formatted);
            } catch (err) {
                console.error('Gagal memuat data presensi:', err);
                if (isMounted) {
                    setStudents([]);
                    setLoadError('Gagal memuat data presensi dari server. Periksa koneksi lalu coba muat ulang.');
                }
            } finally {
                if (isMounted) setIsLoading(false);
            }
        };

        fetchAttendanceData();

        return () => {
            isMounted = false;
        };
    }, [activeMonth.key, rekapPeriod, userRole, isAdmin, roleStr, reloadNonce]);

    const handleStudentSubmitCorrection = async (presensiId: string, alasanKoreksi: string) => {
        try {
            const ok = await attendanceService.submitCorrection(presensiId, alasanKoreksi);
            if (ok) {
                showToast('Pengajuan koreksi presensi berhasil dikirim', 'success');
                setReloadNonce((n) => n + 1);
            } else {
                showToast('Gagal mengirim pengajuan koreksi presensi', 'error');
            }
            return ok;
        } catch (err) {
            showToast(
                err instanceof Error && err.message
                    ? err.message
                    : 'Gagal mengirim pengajuan koreksi presensi',
                'error'
            );
            return false;
        }
    };

    const handleRespondCorrection = async (
        presensiId: string,
        payload: {
            status_koreksi: 'disetujui' | 'ditolak';
            status_kehadiran?: 'hadir' | 'izin' | 'sakit' | 'alfa';
            tanggapan_koreksi?: string;
        }
    ) => {
        try {
            const ok = await attendanceService.respondCorrection(presensiId, payload);
            if (ok) {
                showToast(
                    payload.status_koreksi === 'disetujui'
                        ? 'Koreksi presensi disetujui'
                        : 'Koreksi presensi ditolak',
                    'success'
                );
                setSelectedStudentDetail(null);
                if (statusFilter === 'koreksi' && pendingCorrectionItems.length <= 1) {
                    setStatusFilter('all');
                }
                setReloadNonce((n) => n + 1);
            } else {
                showToast('Gagal memproses koreksi presensi', 'error');
            }
            return ok;
        } catch (err) {
            showToast(
                err instanceof Error && err.message
                    ? err.message
                    : 'Gagal memproses koreksi presensi',
                'error'
            );
            return false;
        }
    };

    const bidangScopedStudents = useMemo(() => {
        return students.filter((s) => {
            if (!isAdmin && teacherBidang) {
                return (
                    (teacherBidang.id && String(s.bidang_id) === String(teacherBidang.id)) ||
                    s.subject.toLowerCase() === teacherBidang.name.toLowerCase()
                );
            }
            return (
                selectedBidang === 'Semua Bidang' ||
                s.subject.toLowerCase() === selectedBidang.toLowerCase() ||
                s.bidang_id === selectedBidang
            );
        });
    }, [students, selectedBidang, isAdmin, teacherBidang]);

    const pendingCorrectionItems = useMemo(() => {
        const items: Array<{ student: FormattedStudentAttendance; session: RawSessionDetail }> = [];
        bidangScopedStudents.forEach((student) => {
            (student.rawSessions || []).forEach((session) => {
                if (isPendingCorrectionSession(session.status_koreksi)) {
                    items.push({ student, session });
                }
            });
        });
        return items;
    }, [bidangScopedStudents]);

    const pendingCorrectionStudentCount = useMemo(
        () =>
            bidangScopedStudents.filter((s) =>
                (s.rawSessions || []).some((r) => isPendingCorrectionSession(r.status_koreksi))
            ).length,
        [bidangScopedStudents]
    );

    const filtered = useMemo(() => {
        const query = searchQuery.toLowerCase().trim();
        return bidangScopedStudents.filter(s => {
            const matchSearch =
                !query ||
                s.name.toLowerCase().includes(query) ||
                s.subject.toLowerCase().includes(query) ||
                s.class.toLowerCase().includes(query) ||
                (s.identifier && s.identifier.toLowerCase().includes(query));

            const matchStatus =
                statusFilter === 'all' ? true :
                statusFilter === 'koreksi'
                    ? (s.rawSessions || []).some((r) => isPendingCorrectionSession(r.status_koreksi))
                    : s.percent === null ? false :
                        statusFilter === 'high' ? s.percent >= 90 :
                            statusFilter === 'mid' ? s.percent >= 75 && s.percent < 90 :
                                s.percent < 75;

            return matchSearch && matchStatus;
        });
    }, [bidangScopedStudents, searchQuery, statusFilter]);

    const totalStudentsCount = filtered.length;
    const studentsWithSessions = useMemo(() => filtered.filter(s => s.percent !== null), [filtered]);

    const avgAttendanceRate = useMemo(() => {
        if (studentsWithSessions.length === 0) return null;
        const sum = studentsWithSessions.reduce((acc, s) => acc + (s.percent ?? 0), 0);
        return Math.round(sum / studentsWithSessions.length);
    }, [studentsWithSessions]);

    const highAttendanceCount = useMemo(() => filtered.filter(s => s.percent !== null && s.percent >= 90).length, [filtered]);
    const criticalAttendanceCount = useMemo(() => filtered.filter(s => s.percent !== null && s.percent < 75).length, [filtered]);

    const mentorAttendanceAggregate = useMemo(
        () =>
            buildMentorAttendanceRecords({
                users: allUsers,
                journals: allJournals,
                payrolls: allPayrolls,
                periodMode: rekapPeriod,
                monthCode: activeMonth.key,
                selectedBidangName: selectedBidang,
            }),
        [allUsers, allJournals, allPayrolls, rekapPeriod, activeMonth.key, selectedBidang]
    );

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

    const buildAttendanceExportPayload = () => {
        const isSemester = rekapPeriod === 'semester';
        const headers = isSemester
            ? ['Nama Siswa', 'Nomor Induk', 'Bidang Keahlian', 'Kelas', 'Periode', 'Total Sesi', 'Hadir', 'Izin', 'Sakit', 'Alpa', 'Persentase']
            : ['Nama Siswa', 'Nomor Induk', 'Bidang Keahlian', 'Kelas', 'Periode Bulan', 'Sesi 1', 'Sesi 2', 'Sesi 3', 'Sesi 4', 'Hadir', 'Izin', 'Sakit', 'Alpa', 'Persentase'];

        const rows = filtered.map(s => {
            if (isSemester) {
                return [
                    s.name,
                    s.identifier || '-',
                    s.subject,
                    s.class,
                    `Kumulatif ${semesterLabel}`,
                    s.totalSessionsConducted,
                    s.stats.hadir,
                    s.stats.izin,
                    s.stats.sakit,
                    s.stats.alpa,
                    s.percent !== null ? `${s.percent}%` : '-',
                ];
            }
            const currentList = s.monthlyStatuses[activeMonth.key] || [null, null, null, null];
            return [
                s.name,
                s.identifier || '-',
                s.subject,
                s.class,
                activeMonth.label,
                currentList[0] || '-',
                currentList[1] || '-',
                currentList[2] || '-',
                currentList[3] || '-',
                s.stats.hadir,
                s.stats.izin,
                s.stats.sakit,
                s.stats.alpa,
                s.percent !== null ? `${s.percent}%` : '-',
            ];
        });

        const baseName = isSemester
            ? 'rekap_presensi_dtp_semester'
            : `rekap_presensi_dtp_${activeMonth.key}`;
        const periodText = isSemester ? `kumulatif ${semesterLabel}` : `periode ${activeMonth.label}`;
        return { headers, rows, baseName, periodText };
    };

    const handleExportCSV = () => {
        const { headers, rows, baseName, periodText } = buildAttendanceExportPayload();
        downloadCsv(`${baseName}.csv`, headers, rows);
        showToast(`Rekap absensi ${periodText} berhasil diunduh (.CSV)`);
    };

    const handleExportExcel = async () => {
        const { headers, rows, baseName, periodText } = buildAttendanceExportPayload();
        await downloadExcel(`${baseName}.xlsx`, headers, rows, 'Rekap Presensi');
        showToast(`Rekap absensi ${periodText} berhasil diunduh (.XLSX)`);
    };

    const handleExportJurnalDocx = async () => {
        const isSemester = rekapPeriod === 'semester';
        const periodJournals = isSemester
            ? allJournals
            : allJournals.filter((j) => {
                  const raw = String(j.waktu_mulai || j.date || '');
                  return raw.startsWith(activeMonth.key);
              });

        const scopedJournals =
            selectedBidang === 'Semua Bidang'
                ? periodJournals
                : periodJournals.filter(
                      (j) => (j.subject || '').toLowerCase() === selectedBidang.toLowerCase()
                  );

        const scopedSubjects =
            selectedBidang === 'Semua Bidang'
                ? subjects
                : subjects.filter((s) => s.name.toLowerCase() === selectedBidang.toLowerCase());

        const sections = groupBidangExportSections({
            subjects: scopedSubjects,
            journals: scopedJournals.length > 0 ? scopedJournals : allJournals,
        });
        if (sections.length === 0) {
            showToast('Belum ada data sesi untuk diunduh ke format Word', 'error');
            return;
        }

        const baseName = isSemester ? 'jurnal_hadir_dtp_semester' : `jurnal_hadir_dtp_${activeMonth.key}`;
        const periodeLabel = isSemester ? semesterLabel : activeMonth.label;
        await downloadJurnalDocx(`${baseName}.docx`, { sections, periodeLabel });
        showToast(`Daftar Hadir & Jurnal ${periodeLabel} berhasil diunduh (.DOCX)`);
    };

    if (isLoading) {
        return (
            <div className="w-full py-24 flex flex-col items-center justify-center gap-3">
                <Loader2 className="w-6 h-6 text-neutral-400 animate-spin" />
                <p className="text-xs text-neutral-500 font-medium">Memuat data kehadiran...</p>
            </div>
        );
    }

    if (isStudent) {
        const me = students[0];
        if (!me) {
            return (
                <div className="w-full max-w-5xl mx-auto py-12">
                    <EmptyState
                        icon={CalendarDays}
                        title="Data Siswa Tidak Ditemukan"
                        description="Hubungi koordinator DTP untuk pemetaan profil."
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

        let studentDay = 3;
        if (me.rawSessions && me.rawSessions.length > 0) {
            try {
                const firstD = new Date(me.rawSessions[0].tanggal);
                if (!isNaN(firstD.getTime())) {
                    studentDay = firstD.getDay();
                }
            } catch {}
        }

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

        const recorded = me.rawSessions || [];
        const totalSessionsCount = Math.max(4, recorded.length);
        const timelineSessions: {
            id: string;
            id_presensi?: string;
            sessionNumber: number;
            title: string;
            dateStr: string;
            formattedDate: string;
            status: AttendanceStatus | null;
            catatan?: string | null;
            is_terlambat?: boolean;
            menit_terlambat?: number;
            status_koreksi?: string | null;
            alasan_koreksi?: string | null;
            tanggapan_koreksi?: string | null;
            isRecorded: boolean;
        }[] = [];

        const hasExplicitSessionNum = recorded.some((r) => typeof r.sesi_ke === 'number' && r.sesi_ke > 0);
        const [yrStr, moStr] = activeMonth.key.split('-');
        const daysInActiveMonth = new Date(Number(yrStr) || 2026, Number(moStr) || 1, 0).getDate();

        for (let sessionNum = 1; sessionNum <= totalSessionsCount; sessionNum++) {
            const idx = sessionNum - 1;
            const rec = hasExplicitSessionNum
                ? recorded.find((r) => r.sesi_ke === sessionNum)
                : recorded[idx];

            if (rec) {
                timelineSessions.push({
                    id: rec.sesi_id || `rec-${sessionNum}`,
                    id_presensi: rec.id_presensi,
                    sessionNumber: sessionNum,
                    title: rec.judul_materi || `Sesi ${sessionNum}`,
                    dateStr: rec.tanggal,
                    formattedDate: formatIndonesianDate(rec.tanggal),
                    status: rec.status,
                    catatan: rec.catatan,
                    is_terlambat: rec.is_terlambat,
                    menit_terlambat: rec.menit_terlambat,
                    status_koreksi: rec.status_koreksi,
                    alasan_koreksi: rec.alasan_koreksi,
                    tanggapan_koreksi: rec.tanggapan_koreksi,
                    isRecorded: true,
                });
            } else {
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
                    const clampedDay = Math.min(daysInActiveMonth, sessionNum * 7);
                    slotDate = monthDates[idx] || `${activeMonth.key}-${String(clampedDay).padStart(2, '0')}`;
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

        const semesterTimelineSessions: TimelineSessionItem[] = studentCumSessions
            .slice()
            .sort((a, b) => (b.tanggal || '').localeCompare(a.tanggal || ''))
            .map((rec, idx) => ({
                id: rec.sesi_id || `sem-${idx}`,
                id_presensi: rec.id_presensi,
                sessionNumber: rec.sesi_ke || idx + 1,
                title: rec.judul_materi || `Sesi Pembelajaran DTP`,
                dateStr: rec.tanggal,
                formattedDate: formatIndonesianDate(rec.tanggal),
                status: rec.status,
                catatan: rec.catatan,
                is_terlambat: rec.is_terlambat,
                menit_terlambat: rec.menit_terlambat,
                status_koreksi: rec.status_koreksi,
                alasan_koreksi: rec.alasan_koreksi,
                tanggapan_koreksi: rec.tanggapan_koreksi,
                isRecorded: true,
            }));

        return (
            <>
                <Toast
                    message={toast?.message ?? null}
                    variant={toast?.type}
                    onClose={() => setToast(null)}
                />
                <AttendanceStudentView
                    me={me}
                    activeMonth={activeMonth}
                    selectedMonthIndex={selectedMonthIndex}
                    onPrevMonth={() => setSelectedMonthIndex((prev) => Math.max(0, prev - 1))}
                    onNextMonth={() => setSelectedMonthIndex((prev) => Math.min(ACADEMIC_MONTHS.length - 1, prev + 1))}
                    onSelectMonthIndex={(idx) => setSelectedMonthIndex(idx)}
                    cumStats={cumStats}
                    hasCumEvaluated={hasCumEvaluated}
                    isCumEligible={isCumEligible}
                    timelineSessions={timelineSessions}
                    semesterSessions={semesterTimelineSessions}
                    onSubmitCorrection={handleStudentSubmitCorrection}
                />
            </>
        );
    }

    return (
        <div className="w-full max-w-[1680px] mx-auto space-y-3 md:space-y-4 pb-12">
            <Toast
                message={toast?.message ?? null}
                variant={toast?.type}
                onClose={() => setToast(null)}
            />
            {loadError && (
                <FormNotice
                    variant="error"
                    onClose={() => setLoadError(null)}
                    action={
                        <button
                            type="button"
                            onClick={() => setReloadNonce((n) => n + 1)}
                            className="text-xs font-bold text-[#D6001C] hover:underline cursor-pointer"
                        >
                            Muat Ulang
                        </button>
                    }
                >
                    {loadError}
                </FormNotice>
            )}

            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5 xl:gap-4 pt-0 sm:pt-0.5">
                <div className="hidden md:block lg:hidden shrink-0">
                    <h1 className="text-xl sm:text-2xl font-extrabold text-neutral-900 tracking-tight whitespace-nowrap">
                        Rekap Presensi DTP
                    </h1>
                </div>

                <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center lg:justify-between gap-2 w-full">
                    <div className="flex items-center justify-between gap-2 w-full sm:w-auto shrink-0">
                        <div className="inline-flex items-center p-0.5 bg-neutral-100 border border-neutral-200 rounded-lg">
                            <button
                                type="button"
                                onClick={() => setRekapPeriod('monthly')}
                                className={clsx(
                                    'px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer whitespace-nowrap',
                                    rekapPeriod === 'monthly'
                                        ? 'bg-white text-neutral-900 shadow-2xs font-bold'
                                        : 'text-neutral-500 hover:text-neutral-900'
                                )}
                            >
                                Bulanan
                            </button>
                            <button
                                type="button"
                                onClick={() => setRekapPeriod('semester')}
                                title="Kumulatif Semester"
                                className={clsx(
                                    'px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer whitespace-nowrap',
                                    rekapPeriod === 'semester'
                                        ? 'bg-white text-neutral-900 shadow-2xs font-bold'
                                        : 'text-neutral-500 hover:text-neutral-900'
                                )}
                            >
                                Semester
                            </button>
                        </div>

                        <div className="sm:hidden inline-flex items-center gap-1 shrink-0">
                            <button
                                type="button"
                                onClick={handleExportJurnalDocx}
                                className="inline-flex items-center gap-1 h-8 px-2.5 bg-white border border-neutral-300 hover:bg-neutral-50 text-xs font-semibold text-neutral-900 rounded-lg transition-colors cursor-pointer"
                                title="Unduh Daftar Hadir & Jurnal (.DOCX)"
                            >
                                <Download className="h-3.5 w-3.5 text-[#D6001C]" />
                                <span>.docx</span>
                            </button>
                            <button
                                type="button"
                                onClick={handleExportExcel}
                                className="inline-flex items-center gap-1 h-8 px-2.5 bg-white border border-neutral-200 hover:bg-neutral-50 text-xs font-semibold text-neutral-800 rounded-lg transition-colors cursor-pointer"
                                title="Unduh Rekap Presensi (.XLSX)"
                            >
                                <Download className="h-3.5 w-3.5 text-neutral-600" />
                                <span>.xlsx</span>
                            </button>
                            <button
                                type="button"
                                onClick={handleExportCSV}
                                className="inline-flex items-center gap-1 h-8 px-2 bg-white border border-neutral-200 hover:bg-neutral-50 text-xs font-semibold text-neutral-600 rounded-lg transition-colors cursor-pointer"
                                title="Unduh Rekap Presensi (.CSV)"
                            >
                                <span>.csv</span>
                            </button>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
                        {rekapPeriod === 'monthly' ? (
                            <div className="relative min-w-0 flex-1 sm:flex-initial" ref={monthDropdownRef}>
                                <div className="flex items-center justify-between border border-neutral-200 rounded-lg p-0.5 bg-neutral-50/50">
                                    <button
                                        type="button"
                                        disabled={selectedMonthIndex === 0}
                                        onClick={() => setSelectedMonthIndex(prev => Math.max(0, prev - 1))}
                                        className="w-9 h-9 sm:w-7 sm:h-7 flex items-center justify-center hover:bg-neutral-200/60 disabled:opacity-30 rounded-md transition-colors cursor-pointer shrink-0"
                                        title="Bulan Sebelumnya"
                                    >
                                        <ChevronLeft className="h-3.5 w-3.5 text-neutral-600" />
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => setIsMonthDropdownOpen(prev => !prev)}
                                        className="min-w-0 flex-1 justify-center px-2 py-1 text-xs font-semibold font-mono text-neutral-800 hover:text-black flex items-center gap-1 cursor-pointer"
                                    >
                                        <span className="truncate">{activeMonth.label}</span>
                                        <ChevronDown className={clsx('w-3 h-3 text-neutral-400 transition-transform duration-150 shrink-0', isMonthDropdownOpen && 'rotate-180')} />
                                    </button>

                                    <button
                                        type="button"
                                        disabled={selectedMonthIndex === ACADEMIC_MONTHS.length - 1}
                                        onClick={() => setSelectedMonthIndex(prev => Math.min(ACADEMIC_MONTHS.length - 1, prev + 1))}
                                        className="w-9 h-9 sm:w-7 sm:h-7 flex items-center justify-center hover:bg-neutral-200/60 disabled:opacity-30 rounded-md transition-colors cursor-pointer shrink-0"
                                        title="Bulan Berikutnya"
                                    >
                                        <ChevronRight className="h-3.5 w-3.5 text-neutral-600" />
                                    </button>
                                </div>

                                {isMonthDropdownOpen && (
                                    <div className="absolute left-0 sm:left-auto sm:right-0 top-full mt-1.5 w-56 max-h-72 overflow-y-auto bg-white border border-neutral-200 rounded-lg shadow-lg py-1 z-40">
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
                                                            <span className="text-[11px] font-mono font-semibold px-1.5 py-0.5 rounded bg-neutral-200/70 text-neutral-700">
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
                        ) : (
                            <span className="inline-flex items-center justify-center flex-1 sm:flex-initial h-8 px-2.5 rounded-lg border border-neutral-200 bg-neutral-50 text-xs font-mono font-semibold text-neutral-700">
                                {semesterLabel}
                            </span>
                        )}

                        {isTeacher && (
                            <Link
                                href="/jurnal"
                                className="inline-flex items-center justify-center gap-1.5 h-8 px-3 bg-neutral-900 hover:bg-black text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                            >
                                <CheckSquare className="h-3.5 w-3.5" />
                                <span>Buka Jurnal</span>
                            </Link>
                        )}

                        <button
                            type="button"
                            onClick={handleExportJurnalDocx}
                            className="hidden sm:inline-flex items-center gap-1.5 h-8 px-2.5 border border-neutral-300 bg-white hover:border-neutral-900 text-xs font-semibold text-neutral-900 rounded-lg transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                            title="Unduh Daftar Hadir & Jurnal Format Word (.DOCX)"
                        >
                            <Download className="h-3.5 w-3.5 text-[#D6001C]" />
                            <span>Unduh .docx</span>
                        </button>

                        <button
                            type="button"
                            onClick={handleExportExcel}
                            className="hidden sm:inline-flex items-center gap-1.5 h-8 px-2.5 border border-neutral-200 hover:bg-neutral-50 text-xs font-semibold text-neutral-800 rounded-lg transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                            title="Unduh Rekapitulasi Presensi (.XLSX)"
                        >
                            <Download className="h-3.5 w-3.5 text-neutral-600" />
                            <span>.xlsx</span>
                        </button>

                        <button
                            type="button"
                            onClick={handleExportCSV}
                            className="hidden sm:inline-flex items-center gap-1.5 h-8 px-2.5 border border-neutral-200 hover:bg-neutral-50 text-xs font-semibold text-neutral-600 rounded-lg transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                            title="Unduh Rekapitulasi Presensi (.CSV)"
                        >
                            <span>.csv</span>
                        </button>
                    </div>
                </div>
            </div>

            <div className="-mx-3.5 sm:-mx-6 md:mx-0 bg-white border-y md:border border-neutral-200/90 md:rounded-2xl md:shadow-2xs overflow-hidden mt-1.5 sm:mt-2 md:mt-0">
                <div className="px-0 border-b border-neutral-200/80 bg-white flex items-center overflow-x-auto no-scrollbar">
                <button
                    type="button"
                    onClick={() => setViewSection('siswa')}
                    className={clsx(
                        'flex-1 sm:flex-initial min-h-[42px] px-4 sm:px-5 py-2.5 text-xs font-semibold relative transition-colors cursor-pointer whitespace-nowrap',
                        viewSection === 'siswa'
                            ? 'text-neutral-900 font-bold after:absolute after:bottom-0 after:left-0 after:right-0 after:h-0.5 after:bg-[#D6001C]'
                            : 'text-neutral-500 hover:text-neutral-900'
                    )}
                >
                    Presensi Siswa ({students.length})
                </button>
                <button
                    type="button"
                    onClick={() => setViewSection('pengajar')}
                    className={clsx(
                        'flex-1 sm:flex-initial min-h-[42px] px-4 sm:px-5 py-2.5 text-xs font-semibold relative transition-colors cursor-pointer whitespace-nowrap',
                        viewSection === 'pengajar'
                            ? 'text-neutral-900 font-bold after:absolute after:bottom-0 after:left-0 after:right-0 after:h-0.5 after:bg-[#D6001C]'
                            : 'text-neutral-500 hover:text-neutral-900'
                    )}
                >
                    Presensi Pengajar ({mentorAttendanceAggregate.totalMentors})
                </button>
            </div>

            {viewSection === 'pengajar' ? (
                <MentorAttendanceSection
                    aggregate={mentorAttendanceAggregate}
                    periodLabel={rekapPeriod === 'semester' ? semesterLabel : activeMonth.label}
                />
            ) : (
                <>
            <div className="px-3.5 sm:px-5 border-b border-neutral-200/80 bg-white py-2 sm:py-3.5 select-none">
                <div className="grid grid-cols-4 divide-x divide-neutral-200 text-left">
                    <div className="px-1.5 sm:px-4 first:pl-0 min-w-0">
                        <span className="text-[10px] sm:text-[11px] font-bold text-neutral-700 uppercase tracking-wider block truncate">
                            <span className="sm:hidden">Hadir</span>
                            <span className="hidden sm:inline">Rata Kehadiran</span>
                        </span>
                        <div className="flex items-baseline gap-1 sm:gap-2 mt-0.5 sm:mt-1">
                            <span className="text-base sm:text-2xl font-black font-mono text-neutral-900 tracking-tight">
                                {avgAttendanceRate !== null ? `${avgAttendanceRate}%` : '—'}
                            </span>
                        </div>
                        <p className="hidden sm:block text-[11px] text-neutral-600 truncate mt-0.5">
                            {avgAttendanceRate === null ? 'Belum Ada' : avgAttendanceRate >= 85 ? 'Target ≥85%' : 'Bimbingan'}
                        </p>
                    </div>

                    <div className="px-1.5 sm:px-4 min-w-0">
                        <span className="text-[10px] sm:text-[11px] font-bold text-neutral-700 uppercase tracking-wider block truncate">
                            <span className="sm:hidden">Siswa</span>
                            <span className="hidden sm:inline">Total Siswa</span>
                        </span>
                        <div className="flex items-baseline gap-1 sm:gap-2 mt-0.5 sm:mt-1">
                            <span className="text-base sm:text-2xl font-black font-mono text-neutral-900 tracking-tight">
                                {totalStudentsCount}
                            </span>
                        </div>
                        <p className="hidden sm:block text-[11px] text-neutral-600 truncate mt-0.5">
                            {subjects.length || 1} Bidang DTP
                        </p>
                    </div>

                    <div className="px-1.5 sm:px-4 min-w-0">
                        <span className="text-[10px] sm:text-[11px] font-bold text-neutral-700 uppercase tracking-wider block truncate">
                            <span className="sm:hidden">Prima</span>
                            <span className="hidden sm:inline">Prima (≥90%)</span>
                        </span>
                        <div className="flex items-baseline gap-1 sm:gap-2 mt-0.5 sm:mt-1">
                            <span className="text-base sm:text-2xl font-black font-mono text-neutral-900 tracking-tight">
                                {highAttendanceCount}
                            </span>
                        </div>
                    </div>

                    <div className="px-1.5 sm:px-4 last:pr-0 min-w-0">
                        <span className="text-[10px] sm:text-[11px] font-bold text-neutral-700 uppercase tracking-wider block truncate">
                            <span className="sm:hidden">Kritis</span>
                            <span className="hidden sm:inline">Kritis (&lt;75%)</span>
                        </span>
                        <div className="flex items-baseline gap-1 sm:gap-2 mt-0.5 sm:mt-1">
                            <span className={clsx(
                                "text-base sm:text-2xl font-black font-mono tracking-tight",
                                criticalAttendanceCount > 0 ? "text-[#D6001C]" : "text-neutral-900"
                            )}>
                                {criticalAttendanceCount}
                            </span>
                        </div>
                        {criticalAttendanceCount > 0 && (
                            <p className="hidden sm:block text-[11px] text-neutral-600 truncate mt-0.5">
                                Perlu Wali
                            </p>
                        )}
                    </div>
                </div>
            </div>

            <div className="px-3.5 sm:px-5 border-b border-neutral-200/80 bg-white py-2 sm:py-2.5 flex items-center justify-between gap-2 sm:gap-2.5">
                <div className="relative flex-1 min-w-0 flex items-center">
                    <Search className="h-3.5 w-3.5 text-neutral-400 shrink-0 pointer-events-none" />
                    <input
                        type="text"
                        placeholder="Cari nama, NIS, atau kelas..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full h-9 sm:h-8 pl-2.5 pr-2 text-base sm:text-xs bg-transparent border-0 focus:outline-none text-neutral-900 placeholder:text-neutral-400"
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

                <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                    {isAdmin && (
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
                                            selectedBidang === 'Semua Bidang' ? "text-[#D6001C] font-semibold bg-neutral-100" : "text-neutral-700"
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
                                                selectedBidang === bs.name ? "text-[#D6001C] font-semibold bg-neutral-100" : "text-neutral-700"
                                            )}
                                        >
                                            <span className="truncate pr-2">{bs.name}</span>
                                            <span className="text-[10px] font-mono text-neutral-400 shrink-0">({bs.count})</span>
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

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
                                    : statusFilter === 'koreksi'
                                    ? 'Koreksi'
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
                                    { key: 'all' as const, label: 'Semua Status', count: bidangScopedStudents.length },
                                    ...(pendingCorrectionStudentCount > 0
                                        ? [{ key: 'koreksi' as const, label: 'Ajuan Koreksi', count: pendingCorrectionStudentCount }]
                                        : []),
                                    { key: 'high' as const, label: '≥90% Prima (Disiplin)', count: highAttendanceCount },
                                    { key: 'mid' as const, label: '75-89% Cukup (Standar)', count: bidangScopedStudents.filter(s => s.percent !== null && s.percent >= 75 && s.percent < 90).length },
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
                                                isSelected ? "text-[#D6001C] font-semibold bg-neutral-100" : "text-neutral-700"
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

            {(pendingCorrectionItems.length > 0 || criticalAttendanceCount > 0) && (
                <div className="px-3.5 sm:px-5 py-2.5 border-b border-neutral-200/80 bg-neutral-50/70 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs text-neutral-900">
                        <span className="w-2 h-2 rounded-full bg-[#D6001C] shrink-0" />
                        <span className="font-bold">Perlu Tindakan</span>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                        {pendingCorrectionItems.length > 0 && (
                            <button
                                type="button"
                                onClick={() =>
                                    setStatusFilter((prev) => (prev === 'koreksi' ? 'all' : 'koreksi'))
                                }
                                className={clsx(
                                    'h-8 px-2.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer inline-flex items-center gap-1.5',
                                    statusFilter === 'koreksi'
                                        ? 'bg-neutral-900 text-white border-neutral-900'
                                        : 'bg-white text-neutral-800 border-neutral-200 hover:bg-neutral-100'
                                )}
                            >
                                <span>Ajuan Koreksi</span>
                                <span className={clsx(
                                    'font-mono text-[11px] font-bold px-1.5 rounded',
                                    statusFilter === 'koreksi' ? 'bg-white/20 text-white' : 'bg-[#D6001C] text-white'
                                )}>
                                    {pendingCorrectionItems.length}
                                </span>
                            </button>
                        )}
                        {criticalAttendanceCount > 0 && (
                            <button
                                type="button"
                                onClick={() =>
                                    setStatusFilter((prev) => (prev === 'low' ? 'all' : 'low'))
                                }
                                className={clsx(
                                    'h-8 px-2.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer inline-flex items-center gap-1.5',
                                    statusFilter === 'low'
                                        ? 'bg-[#D6001C] text-white border-[#D6001C]'
                                        : 'bg-white text-neutral-800 border-neutral-200 hover:bg-neutral-100'
                                )}
                            >
                                <span>Kehadiran &lt;75%</span>
                                <span className={clsx(
                                    'font-mono text-[11px] font-bold px-1.5 rounded',
                                    statusFilter === 'low' ? 'bg-white/20 text-white' : 'bg-neutral-100 text-[#D6001C]'
                                )}>
                                    {criticalAttendanceCount}
                                </span>
                            </button>
                        )}
                    </div>
                </div>
            )}

            {pendingCorrectionItems.length > 0 && (
                <div className="border-b border-neutral-200/80 bg-white">
                    <div className="divide-y divide-neutral-200/70 max-h-72 overflow-y-auto bg-white">
                        {pendingCorrectionItems.map(({ student, session }, idx) => {
                            const pId = session.id_presensi || '';
                            const currentStatusCfg = getStatusConfig(session.status);
                            const chosenSt = (pId && quickChoiceByPresensiId[pId]) || 'hadir';
                            const isBusy = Boolean(pId && quickSubmittingId === pId);
                            return (
                                <div
                                    key={pId || `${student.id}-${session.sesi_id}-${idx}`}
                                    className="px-3.5 sm:px-6 lg:px-7 2xl:px-9 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 text-xs"
                                >
                                    <div className="min-w-0 space-y-0.5">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span className="font-bold text-neutral-900">{student.name}</span>
                                            <span className="text-[11px] font-mono text-neutral-500">
                                                {student.class} &bull; {student.subject}
                                            </span>
                                            <span className="text-[11px] text-neutral-500">
                                                &middot; Saat ini: <strong className="text-neutral-800">{currentStatusCfg.label}</strong>
                                            </span>
                                        </div>
                                        <p className="text-[11px] text-neutral-600">
                                            <span className="font-semibold text-neutral-800">
                                                {session.judul_materi}
                                            </span>{' '}
                                            <span className="font-mono text-neutral-500">({session.tanggal})</span>
                                            {session.alasan_koreksi && (
                                                <>
                                                    {' — '}
                                                    <span className="text-neutral-800">
                                                        &ldquo;{session.alasan_koreksi}&rdquo;
                                                    </span>
                                                </>
                                            )}
                                        </p>
                                    </div>

                                    <div className="flex flex-col sm:flex-row sm:items-center gap-2 shrink-0">
                                        {pId && (
                                            <div className="flex items-center gap-1.5 flex-wrap">
                                                <div className="inline-flex items-center p-0.5 bg-neutral-100 border border-neutral-200 rounded-lg">
                                                    {(
                                                        [
                                                            { key: 'hadir' as const, label: 'Hadir' },
                                                            { key: 'izin' as const, label: 'Izin' },
                                                            { key: 'sakit' as const, label: 'Sakit' },
                                                            { key: 'alfa' as const, label: 'Alpa' },
                                                        ]
                                                    ).map((opt) => (
                                                        <button
                                                            key={opt.key}
                                                            type="button"
                                                            onClick={() =>
                                                                setQuickChoiceByPresensiId((prev) => ({
                                                                    ...prev,
                                                                    [pId]: opt.key,
                                                                }))
                                                            }
                                                            className={clsx(
                                                                'h-7 px-2 rounded-md text-[11px] font-semibold transition-colors cursor-pointer',
                                                                chosenSt === opt.key
                                                                    ? 'bg-white text-neutral-900 shadow-2xs font-bold'
                                                                    : 'text-neutral-600 hover:text-neutral-900'
                                                            )}
                                                        >
                                                            {opt.label}
                                                        </button>
                                                    ))}
                                                </div>
                                                <div className="flex items-center gap-1.5 flex-1 sm:flex-initial">
                                                    <button
                                                        type="button"
                                                        disabled={isBusy}
                                                        onClick={async () => {
                                                            setQuickSubmittingId(pId);
                                                            try {
                                                                await handleRespondCorrection(pId, {
                                                                    status_koreksi: 'disetujui',
                                                                    status_kehadiran: chosenSt,
                                                                });
                                                            } finally {
                                                                setQuickSubmittingId(null);
                                                            }
                                                        }}
                                                        className="flex-1 sm:flex-initial h-8 px-3 rounded-lg bg-neutral-900 hover:bg-black text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                                                    >
                                                        Setujui
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={isBusy}
                                                        onClick={async () => {
                                                            setQuickSubmittingId(pId);
                                                            try {
                                                                await handleRespondCorrection(pId, {
                                                                    status_koreksi: 'ditolak',
                                                                });
                                                            } finally {
                                                                setQuickSubmittingId(null);
                                                            }
                                                        }}
                                                        className="h-8 px-2.5 rounded-lg bg-white hover:bg-neutral-50 text-neutral-700 hover:text-[#D6001C] border border-neutral-200 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                                                    >
                                                        Tolak
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setSelectedStudentDetail(student)}
                                                        className="h-8 px-2.5 rounded-lg bg-white hover:bg-neutral-100 text-neutral-700 border border-neutral-200 text-xs font-semibold transition-colors cursor-pointer"
                                                    >
                                                        Detail
                                                    </button>
                                                </div>
                                            </div>
                                        )}
                                        {!pId && (
                                            <button
                                                type="button"
                                                onClick={() => setSelectedStudentDetail(student)}
                                                className="h-8 px-2.5 rounded-lg bg-white hover:bg-neutral-100 text-neutral-700 border border-neutral-200 text-xs font-semibold transition-colors cursor-pointer self-start"
                                            >
                                                Detail
                                            </button>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            <AttendanceRekapTable
                filtered={filtered}
                activeMonth={activeMonth}
                activeSessions={activeSessions}
                totalSessionsInMonth={totalSessionsInMonth}
                periodMode={rekapPeriod}
                onSelectStudent={setSelectedStudentDetail}
            />
                </>
            )}
            </div>

            <AttendanceDetailDrawer
                student={selectedStudentDetail}
                activeMonth={activeMonth}
                activeSessions={activeSessions}
                canRespondCorrection={isAdmin || isTeacher}
                onRespondCorrection={handleRespondCorrection}
                onClose={() => setSelectedStudentDetail(null)}
            />
        </div>
    );
}
