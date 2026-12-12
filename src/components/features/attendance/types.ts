import { generateAcademicMonths, getDefaultCurrentMonthIndex } from '@/utils/dateHelpers';

export type AttendanceStatus = 'hadir' | 'izin' | 'sakit' | 'alpa';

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
    id_presensi?: string;
    sesi_id: string;
    sesi_ke: number;
    tanggal: string;
    judul_materi: string;
    status: AttendanceStatus | null;
    catatan?: string | null;
    is_terlambat?: boolean;
    menit_terlambat?: number;
    status_koreksi?: string | null;
    alasan_koreksi?: string | null;
    tanggapan_koreksi?: string | null;
}

export interface CumulativeAttendanceStats {
    percent: number | null;
    totalSessionsConducted: number;
    hadir: number;
    izin: number;
    sakit: number;
    alpa: number;
}

export interface FormattedStudentAttendance {
    id: string;
    name: string;
    class: string;
    subject: string;
    bidang_id?: string | null;
    identifier?: string;
    avatar: string;
    overallAttendance?: number | null;
    monthlyStatuses: Record<string, (AttendanceStatus | null)[]>;
    stats: { hadir: number; izin: number; sakit: number; alpa: number };
    totalSessionsConducted: number;
    percent: number | null;
    rawSessions?: RawSessionDetail[];
    cumulativeStats?: CumulativeAttendanceStats;
}

export interface TimelineSessionItem {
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
}

export interface StatusConfig {
    label: string;
    dotClass: string;
    symbol: string;
    symbolClass: string;
}

export function isPendingCorrectionSession(statusKoreksi?: string | null): boolean {
    const s = String(statusKoreksi || '').toLowerCase();
    return s === 'diajukan' || s === 'menunggu';
}

export const STATUS_CONFIG: Record<string, StatusConfig> = {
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
        symbolClass: 'text-blue-700 bg-white border border-blue-300 font-bold',
    },
    sakit: {
        label: 'Sakit',
        dotClass: 'bg-amber-500',
        symbol: 'S',
        symbolClass: 'text-amber-700 bg-white border border-amber-300 font-bold',
    },
    alpa: {
        label: 'Alpa',
        dotClass: 'bg-red-500',
        symbol: 'A',
        symbolClass: 'text-[#D6001C] bg-white border border-red-300 font-bold',
    },
    unrecorded: {
        label: 'Belum Terlaksana',
        dotClass: 'bg-neutral-300',
        symbol: '—',
        symbolClass: 'text-neutral-400 bg-neutral-50 font-normal',
    },
};

export const getStatusConfig = (status: AttendanceStatus | null | undefined): StatusConfig => {
    if (!status) return STATUS_CONFIG.unrecorded;
    return STATUS_CONFIG[status] || STATUS_CONFIG.unrecorded;
};
