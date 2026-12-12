import type { AppUserDTO, JournalEntry, PayrollItem } from '@/types';
import { matchesMentorBidang } from '@/components/dashboard/mentor/mentorDashboardHelpers';

export interface MentorSessionRecord {
    id: string;
    dateIso: string;
    topic: string;
    source: 'jurnal';
}

export interface MentorAttendanceRow {
    mentorId: string;
    mentorName: string;
    role: 'internal_mentor' | 'industry_mentor';
    roleLabel: string;
    scheduleDay: 'Rabu' | 'Kamis';
    bidangName: string;
    hadirCount: number;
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
 * Menyusun rekap kehadiran Guru Internal & Mentor Industri otomatis dari sesi_kelas selesai (Jurnal KBM)
 * beserta keterhubungannya ke Honor (/payroll).
 */
export function buildMentorAttendanceRecords(params: {
    users: AppUserDTO[];
    journals: JournalEntry[];
    payrolls: PayrollItem[];
    periodMode: 'monthly' | 'semester';
    monthCode: string;
    selectedBidangName?: string;
}): MentorAttendanceAggregate {
    const {
        users,
        journals,
        payrolls,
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
            // Kehadiran pengajar otomatis dihitung hanya dari sesi KBM yang sudah diakhiri (status_sesi === 'selesai')
            if (j.status_sesi && j.status_sesi !== 'selesai') return false;
            const rawDate = j.waktu_mulai || j.date;
            if (!matchesMonthOrSemester(rawDate, periodMode, monthCode)) return false;
            const sameMentor =
                (j.mentorId && uid && String(j.mentorId) === uid) ||
                (j.mentorName && j.mentorName.trim().toLowerCase() === uName.trim().toLowerCase());
            return Boolean(sameMentor);
        });

        const sessionMap = new Map<string, MentorSessionRecord>();
        mentorJournals.forEach((j) => {
            const iso = String(j.waktu_mulai || j.date || '').split('T')[0];
            if (!iso) return;
            sessionMap.set(iso, {
                id: `j-${j.id}`,
                dateIso: iso,
                topic: j.topic || 'Sesi KBM',
                source: 'jurnal',
            });
        });

        const sessions = Array.from(sessionMap.values()).sort((a, b) =>
            b.dateIso.localeCompare(a.dateIso)
        );
        const hadirCount = sessions.length;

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
