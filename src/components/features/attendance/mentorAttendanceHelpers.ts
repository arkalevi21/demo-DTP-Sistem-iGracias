import type { AppUserDTO, JournalEntry, PayrollItem } from '@/types';
import { apiClient } from '@/services/apiClient';
import { matchesMentorBidang } from '@/components/dashboard/mentor/mentorDashboardHelpers';

export type MentorAttStatus = 'hadir' | 'izin' | 'sakit' | 'alfa';

export interface ManualMentorAttendanceLog {
    id: string;
    mentorId: string;
    mentorName: string;
    role: 'internal_mentor' | 'industry_mentor';
    bidangName: string;
    dateIso: string;
    status: MentorAttStatus;
    note?: string;
    createdAt: string;
}

export interface MentorSessionRecord {
    id: string;
    dateIso: string;
    status: MentorAttStatus;
    topic: string;
    source: 'jurnal' | 'manual';
    validated?: boolean;
}

export interface MentorAttendanceRow {
    mentorId: string;
    mentorName: string;
    role: 'internal_mentor' | 'industry_mentor';
    roleLabel: string;
    scheduleDay: 'Rabu' | 'Kamis';
    bidangName: string;
    hadirCount: number;
    izinCount: number;
    sakitCount: number;
    alfaCount: number;
    journalSessionsCount: number;
    payrollSessionsCount: number;
    payrollStatus: 'paid' | 'validated' | 'pending' | null;
    tarifPerSesi: number;
    estimatedHonor: number;
    sessions: MentorSessionRecord[];
}

export interface MentorAttendanceAggregate {
    rows: MentorAttendanceRow[];
    totalMentors: number;
    internalMentorsCount: number;
    industryMentorsCount: number;
    totalHadirSessions: number;
    internalHadirSessions: number;
    industryHadirSessions: number;
    payrollLinkedSessions: number;
}

const STORAGE_KEY = 'dtp_mentor_attendance_logs';

export function getManualMentorAttendanceLogs(): ManualMentorAttendanceLog[] {
    if (typeof window === 'undefined') return [];
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        const parsed: unknown = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? (parsed as ManualMentorAttendanceLog[]) : [];
    } catch {
        return [];
    }
}

export function saveManualMentorAttendanceLog(
    entry: Omit<ManualMentorAttendanceLog, 'id' | 'createdAt'>
): ManualMentorAttendanceLog[] {
    const list = getManualMentorAttendanceLogs();
    const deduped = list.filter(
        (item) => !(item.mentorId === entry.mentorId && item.dateIso === entry.dateIso)
    );
    const created: ManualMentorAttendanceLog = {
        ...entry,
        id: `m-att-${entry.mentorId}-${entry.dateIso}-${Date.now()}`,
        createdAt: new Date().toISOString(),
    };
    const next = [created, ...deduped];
    if (typeof window !== 'undefined') {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        } catch {
            // abaikan quota error
        }
    }
    return next;
}

export function removeManualMentorAttendanceLog(id: string): ManualMentorAttendanceLog[] {
    const list = getManualMentorAttendanceLogs();
    const next = list.filter((item) => item.id !== id);
    if (typeof window !== 'undefined') {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        } catch {
            // abaikan
        }
    }
    return next;
}

export async function fetchManualMentorAttendanceLogs(): Promise<ManualMentorAttendanceLog[]> {
    if (!process.env.NEXT_PUBLIC_API_URL) return getManualMentorAttendanceLogs();
    try {
        const res = await apiClient.get<unknown>('/presensi-pengajar');
        const list = Array.isArray(res)
            ? res
            : res && typeof res === 'object' && Array.isArray((res as Record<string, unknown>).data)
              ? ((res as Record<string, unknown>).data as Record<string, unknown>[])
              : [];
        const mapped: ManualMentorAttendanceLog[] = list.map((r) => {
            const p = (r.pengajar as Record<string, unknown> | undefined) ?? {};
            const b = (r.bidang as Record<string, unknown> | undefined) ?? {};
            const rawRole = String(p.role ?? '');
            const rawStatus = String(r.status_kehadiran ?? 'hadir');
            return {
                id: String(r.id_presensi_pengajar ?? r.id ?? ''),
                mentorId: String(r.pengajar_id ?? p.id_user ?? ''),
                mentorName: String(p.nama_lengkap ?? 'Pengajar DTP'),
                role: rawRole === 'pengajar_industri' || rawRole === 'industry_mentor' ? 'industry_mentor' : 'internal_mentor',
                bidangName: String(b.nama_bidang ?? 'Bidang DTP'),
                dateIso: String(r.tanggal ?? '').split('T')[0],
                status: (rawStatus === 'alfa' ? 'alpa' : rawStatus) as MentorAttStatus,
                note: r.catatan ? String(r.catatan) : undefined,
                createdAt: String(r.created_at ?? new Date().toISOString()),
            };
        });
        if (typeof window !== 'undefined') {
            try {
                localStorage.setItem(STORAGE_KEY, JSON.stringify(mapped));
            } catch {
                // abaikan
            }
        }
        return mapped;
    } catch {
        return getManualMentorAttendanceLogs();
    }
}

export async function syncManualMentorAttendanceLog(
    entry: Omit<ManualMentorAttendanceLog, 'id' | 'createdAt'>
): Promise<ManualMentorAttendanceLog[]> {
    const localNext = saveManualMentorAttendanceLog(entry);
    if (!process.env.NEXT_PUBLIC_API_URL) return localNext;
    try {
        await apiClient.post('/presensi-pengajar', {
            pengajar_id: entry.mentorId,
            tanggal: entry.dateIso,
            status_kehadiran: entry.status,
            catatan: entry.note || null,
        });
        return await fetchManualMentorAttendanceLogs();
    } catch {
        return localNext;
    }
}

function matchesMonthOrSemester(
    rawDate: string | undefined,
    periodMode: 'monthly' | 'semester',
    monthCode: string,
    semesterMode: 'ganjil' | 'genap' | 'all' = 'all'
): boolean {
    if (!rawDate) return false;
    const iso = String(rawDate).split('T')[0];
    if (periodMode === 'monthly') {
        return iso.startsWith(monthCode);
    }
    if (semesterMode === 'all') return true;
    const m = Number(iso.slice(5, 7));
    if (!m) return true;
    return semesterMode === 'ganjil' ? m >= 7 : m <= 6;
}

/**
 * Menyusun rekap kehadiran Guru Internal & Mentor Industri beserta keterhubungannya ke Honor (/payroll).
 */
export function buildMentorAttendanceRecords(params: {
    users: AppUserDTO[];
    journals: JournalEntry[];
    payrolls: PayrollItem[];
    manualLogs: ManualMentorAttendanceLog[];
    periodMode: 'monthly' | 'semester';
    monthCode: string;
    selectedBidangName?: string;
}): MentorAttendanceAggregate {
    const {
        users,
        journals,
        payrolls,
        manualLogs,
        periodMode,
        monthCode,
        selectedBidangName,
    } = params;

    const mentorUsers = users.filter((u) => {
        const st = String(u.status || '').toLowerCase();
        if (st === 'inactive' || st === 'nonaktif') return false;
        const isMentor = u.role === 'internal_mentor' || u.role === 'industry_mentor';
        if (!isMentor) return false;
        if (selectedBidangName && selectedBidangName !== 'Semua Bidang') {
            return matchesMentorBidang(u.bidang_id, u.subject, null, selectedBidangName);
        }
        return true;
    });

    const rows: MentorAttendanceRow[] = mentorUsers.map((u) => {
        const uid = String(u.id_user || u.id || '');
        const uName = u.nama_lengkap || u.name || 'Pengajar DTP';
        const role: 'internal_mentor' | 'industry_mentor' =
            u.role === 'industry_mentor' ? 'industry_mentor' : 'internal_mentor';
        const bidangName = u.subject || 'Bidang DTP';
        const tarifPerSesi = Number(u.tarif_per_sesi ?? 0);

        const mentorJournals = journals.filter((j) => {
            const rawDate = j.waktu_mulai || j.date;
            if (!matchesMonthOrSemester(rawDate, periodMode, monthCode)) return false;
            const sameMentor =
                (j.mentorId && uid && String(j.mentorId) === uid) ||
                (j.mentorName && j.mentorName.trim().toLowerCase() === uName.trim().toLowerCase());
            return Boolean(sameMentor);
        });

        const mentorManuals = manualLogs.filter(
            (m) =>
                m.mentorId === uid &&
                matchesMonthOrSemester(m.dateIso, periodMode, monthCode)
        );

        const sessionMap = new Map<string, MentorSessionRecord>();
        mentorJournals.forEach((j) => {
            const iso = String(j.waktu_mulai || j.date || '').split('T')[0];
            if (!iso) return;
            sessionMap.set(iso, {
                id: `j-${j.id}`,
                dateIso: iso,
                status: 'hadir',
                topic: j.topic || 'Sesi KBM',
                source: 'jurnal',
                validated: j.status_validasi === 'disetujui',
            });
        });

        mentorManuals.forEach((m) => {
            sessionMap.set(m.dateIso, {
                id: m.id,
                dateIso: m.dateIso,
                status: m.status,
                topic: m.note || `Input Manual (${m.status.toUpperCase()})`,
                source: 'manual',
            });
        });

        const sessions = Array.from(sessionMap.values()).sort((a, b) =>
            b.dateIso.localeCompare(a.dateIso)
        );
        const hadirCount = sessions.filter((s) => s.status === 'hadir').length;
        const izinCount = sessions.filter((s) => s.status === 'izin').length;
        const sakitCount = sessions.filter((s) => s.status === 'sakit').length;
        const alfaCount = sessions.filter((s) => s.status === 'alfa').length;

        // Keterhubungan ke payroll (khusus Mentor Industri)
        let payrollSessionsCount = 0;
        let payrollStatus: MentorAttendanceRow['payrollStatus'] = null;
        if (role === 'industry_mentor') {
            const matchingPayrolls = payrolls.filter((p) => {
                const sameMentor =
                    (p.mentorId && uid && String(p.mentorId) === uid) ||
                    (p.mentor && p.mentor.trim().toLowerCase() === uName.trim().toLowerCase());
                if (!sameMentor) return false;
                if (periodMode === 'monthly' && p.periode_bulan) {
                    return String(p.periode_bulan).startsWith(monthCode);
                }
                return true;
            });

            if (matchingPayrolls.length > 0) {
                payrollSessionsCount = matchingPayrolls.reduce(
                    (acc, p) => acc + Number(p.sessions || 0),
                    0
                );
                const rawSt = String(matchingPayrolls[0].status || 'pending').toLowerCase();
                payrollStatus =
                    rawSt === 'paid' || rawSt === 'dibayar'
                        ? 'paid'
                        : rawSt === 'validated'
                          ? 'validated'
                          : 'pending';
            } else {
                payrollSessionsCount = hadirCount;
            }
        }

        const effectivePayrollCount =
            role === 'industry_mentor' ? Math.max(payrollSessionsCount, hadirCount) : 0;

        return {
            mentorId: uid,
            mentorName: uName,
            role,
            roleLabel: role === 'industry_mentor' ? 'Mentor Industri' : 'Guru Internal',
            scheduleDay: role === 'industry_mentor' ? 'Kamis' : 'Rabu',
            bidangName,
            hadirCount,
            izinCount,
            sakitCount,
            alfaCount,
            journalSessionsCount: mentorJournals.length,
            payrollSessionsCount: effectivePayrollCount,
            payrollStatus,
            tarifPerSesi,
            estimatedHonor: effectivePayrollCount * tarifPerSesi,
            sessions,
        };
    });

    const internalRows = rows.filter((r) => r.role === 'internal_mentor');
    const industryRows = rows.filter((r) => r.role === 'industry_mentor');

    return {
        rows: rows.sort((a, b) => b.hadirCount - a.hadirCount || a.mentorName.localeCompare(b.mentorName)),
        totalMentors: rows.length,
        internalMentorsCount: internalRows.length,
        industryMentorsCount: industryRows.length,
        totalHadirSessions: rows.reduce((acc, r) => acc + r.hadirCount, 0),
        internalHadirSessions: internalRows.reduce((acc, r) => acc + r.hadirCount, 0),
        industryHadirSessions: industryRows.reduce((acc, r) => acc + r.hadirCount, 0),
        payrollLinkedSessions: industryRows.reduce((acc, r) => acc + r.payrollSessionsCount, 0),
    };
}
