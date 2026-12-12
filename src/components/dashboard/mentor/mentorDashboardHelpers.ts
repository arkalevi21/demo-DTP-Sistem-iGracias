import type { JournalEntry, Material, Student } from '@/types';

export const MONTH_NAMES_ID = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

export interface TeachingSlot {
    dateIso: string;
    dayNum: string;
    formattedDate: string;
    slotNum: number;
    material: Material | null;
    journal: JournalEntry | null;
    isCompleted: boolean;
    isToday: boolean;
}

export interface ComprehensionSummary {
    hasRealData: boolean;
    tuntasCount: number;
    needHelpCount: number;
    totalEvaluated: number;
    summaryLabel: string;
}

export interface PrioritizedStudentItem {
    student: Student;
    priority: 'attention' | 'middle' | 'fast';
    reason: string;
}

/**
 * Memastikan data materi, jurnal, atau siswa benar-benar milik bidang mentor yang bersangkutan.
 */
export function matchesMentorBidang(
    itemBidangId?: string | number | null,
    itemSubject?: string | null,
    mentorBidangId?: string | number | null,
    mentorBidangName?: string | null
): boolean {
    if (mentorBidangId && itemBidangId) {
        return String(itemBidangId) === String(mentorBidangId);
    }
    if (mentorBidangName && itemSubject) {
        return itemSubject.trim().toLowerCase() === mentorBidangName.trim().toLowerCase();
    }
    return !mentorBidangId && !mentorBidangName;
}

/**
 * Menghasilkan daftar slot pertemuan (Rabu = 3, Kamis = 4) pada bulan aktif dengan filter bidang yang ketat.
 */
export function getMonthlyWeekdaySlots(params: {
    year: number;
    month: number;
    targetWeekday: 3 | 4;
    todayIso: string;
    materials: Material[];
    journals: JournalEntry[];
    mentorBidangId?: string | number | null;
    mentorBidangName?: string | null;
}): TeachingSlot[] {
    const {
        year,
        month,
        targetWeekday,
        todayIso,
        materials,
        journals,
        mentorBidangId,
        mentorBidangName,
    } = params;

    const slots: TeachingSlot[] = [];
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    let slotCounter = 1;

    const scopedMaterials = materials.filter((m) =>
        matchesMentorBidang(m.bidang_id, m.subject, mentorBidangId, mentorBidangName)
    );
    const scopedJournals = journals.filter((j) =>
        matchesMentorBidang(j.subjectId, j.subject, mentorBidangId, mentorBidangName)
    );

    for (let d = 1; d <= daysInMonth; d++) {
        const dateObj = new Date(year, month, d);
        if (dateObj.getDay() === targetWeekday) {
            const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
            const matchedMaterial =
                scopedMaterials.find((m) => {
                    const mDate = String(m.date || '').split('T')[0];
                    const sDate = String(m.tanggal_sesi || '').split('T')[0];
                    return mDate === iso || sDate === iso;
                }) || null;
            const matchedJournal =
                scopedJournals.find((j) => {
                    const jDate = j.date ? String(j.date).split('T')[0] : j.waktu_mulai ? String(j.waktu_mulai).split('T')[0] : '';
                    const rawSesiDate = (j as JournalEntry & { tanggal_sesi?: string }).tanggal_sesi;
                    const sesiDate = rawSesiDate ? String(rawSesiDate).split('T')[0] : '';
                    return jDate === iso || sesiDate === iso;
                }) || null;

            const isCompleted = matchedJournal
                ? matchedJournal.status_sesi === 'selesai' || Boolean(matchedJournal.waktu_selesai)
                : false;

            slots.push({
                dateIso: iso,
                dayNum: String(d).padStart(2, '0'),
                formattedDate: `${d} ${MONTH_NAMES_ID[month]} ${year}`,
                slotNum: slotCounter++,
                material: matchedMaterial,
                journal: matchedJournal,
                isCompleted,
                isToday: iso === todayIso,
            });
        }
    }

    return slots;
}

/**
 * Menghitung ketuntasan belajar kelas dari asesmen jurnal, catatan siswa, dan pemetaan talenta.
 */
export function computeClassComprehension(
    journals: JournalEntry[],
    mentorStudents: Student[],
    mentorBidangId?: string | number | null,
    mentorBidangName?: string | null,
    mentorUserId?: string | null
): ComprehensionSummary {
    const evals: { tuntas: boolean; needHelp: boolean }[] = [];

    journals.forEach((j) => {
        const isOwnJournal =
            (mentorUserId && j.mentorId && String(j.mentorId) === String(mentorUserId)) ||
            matchesMentorBidang(j.subjectId, j.subject, mentorBidangId, mentorBidangName);

        if (isOwnJournal) {
            (j.evaluations || []).forEach((e) => {
                const c = e.capaian_kompetensi || '';
                const f = e.flag || '';
                const needHelp = f === 'red' || c === 'pendampingan' || Boolean(e.is_perlu_recovery);
                const tuntas = f === 'green' || c === 'tercapai' || Boolean(e.is_kandidat_lomba);
                evals.push({ tuntas, needHelp });
            });
        }
    });

    if (evals.length > 0) {
        const tuntasCount = evals.filter((e) => e.tuntas).length;
        const needHelpCount = evals.filter((e) => e.needHelp).length;
        return {
            hasRealData: true,
            tuntasCount,
            needHelpCount,
            totalEvaluated: evals.length,
            summaryLabel: `${tuntasCount}/${evals.length} tuntas`,
        };
    }

    if (mentorStudents.length > 0) {
        const mapped = mentorStudents.filter(
            (s) => s.kategori_mapping && s.kategori_mapping !== 'belum_dipetakan'
        );
        if (mapped.length > 0) {
            const tuntasCount = mapped.filter((s) => s.kategori_mapping === 'fast' || s.kategori_mapping === 'middle').length;
            const needHelpCount = mapped.filter((s) => s.kategori_mapping === 'slow').length;
            return {
                hasRealData: true,
                tuntasCount,
                needHelpCount,
                totalEvaluated: mapped.length,
                summaryLabel: `${tuntasCount}/${mapped.length} sesuai target`,
            };
        }
    }

    return {
        hasRealData: false,
        tuntasCount: 0,
        needHelpCount: 0,
        totalEvaluated: 0,
        summaryLabel: 'Belum dinilai',
    };
}

/**
 * Mengurutkan siswa bimbingan berdasarkan prioritas pendampingan (kehadiran rendah, kendala logbook/jurnal, atau kategori slow).
 */
export function prioritizeStudentsForMentor(students: Student[]): PrioritizedStudentItem[] {
    const items: PrioritizedStudentItem[] = students.map((student) => {
        const redJournal = student.journal?.red || 0;
        const redLogbook = student.logbook?.red || 0;
        const attendanceLow = typeof student.attendance === 'number' && student.attendance < 85;
        const isSlow = student.kategori_mapping === 'slow';
        const isFast = student.kategori_mapping === 'fast';

        if (isSlow || redJournal > 0 || redLogbook > 0 || attendanceLow) {
            const reasons: string[] = [];
            if (attendanceLow) reasons.push(`Hadir ${student.attendance}%`);
            if (redLogbook > 0) reasons.push(`${redLogbook} logbook kendala`);
            if (redJournal > 0) reasons.push(`${redJournal} sesi perlu arahan`);
            if (reasons.length === 0) reasons.push('Perlu bimbingan');

            return {
                student,
                priority: 'attention',
                reason: reasons[0],
            };
        }

        if (isFast) {
            return {
                student,
                priority: 'fast',
                reason: 'Siap lanjut',
            };
        }

        if (!student.kategori_mapping || student.kategori_mapping === 'belum_dipetakan') {
            return {
                student,
                priority: 'middle',
                reason: 'Belum dinilai',
            };
        }

        return {
            student,
            priority: 'middle',
            reason: 'Sesuai target',
        };
    });

    const rank: Record<PrioritizedStudentItem['priority'], number> = {
        attention: 0,
        middle: 1,
        fast: 2,
    };

    const severityScore = (s: Student): number => {
        let score = 0;
        if (s.kategori_mapping === 'slow') score += 3;
        if (typeof s.attendance === 'number' && s.attendance < 85) score += 2;
        score += (s.logbook?.red || 0) + (s.journal?.red || 0);
        return score;
    };

    return items.sort((a, b) => {
        const diff = rank[a.priority] - rank[b.priority];
        if (diff !== 0) return diff;
        if (a.priority === 'attention') {
            return severityScore(b.student) - severityScore(a.student);
        }
        return 0;
    });
}

export function formatSessionTime(timeStr?: string): string {
    if (!timeStr) return '13:00 WIB';
    try {
        const d = new Date(timeStr);
        if (!isNaN(d.getTime())) {
            return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WIB';
        }
        return timeStr.includes('WIB') ? timeStr : `${timeStr} WIB`;
    } catch {
        return '13:00 WIB';
    }
}

export function getJournalWeekday(journal: JournalEntry): number | null {
    const raw = journal.date || (journal.waktu_mulai ? String(journal.waktu_mulai).split('T')[0] : '');
    if (!raw) return null;
    try {
        const datePart = String(raw).split('T')[0];
        const parts = datePart.split('-');
        if (parts.length === 3) {
            const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
            return isNaN(d.getTime()) ? null : d.getDay();
        }
        const d = new Date(raw);
        return isNaN(d.getTime()) ? null : d.getDay();
    } catch {
        return null;
    }
}

export function formatJournalDateId(journal?: JournalEntry | null): string {
    if (!journal) return '';
    const raw = journal.waktu_mulai || journal.date;
    if (!raw) return 'Sesi terakhir';
    try {
        const d = new Date(raw);
        if (isNaN(d.getTime())) return String(raw);
        return d.toLocaleDateString('id-ID', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            year: 'numeric',
        });
    } catch {
        return String(raw);
    }
}

/**
 * Mencari jurnal pertemuan partner lintas hari (Rabu <-> Kamis) paling terbaru pada bidang yang sama.
 * Memprioritaskan sesi selesai yang sudah memiliki catatan/rekomendasi serta peran partner yang eksplisit.
 */
export function findLatestPartnerJournal(params: {
    journals: JournalEntry[];
    isIndustryMentor: boolean;
    mentorBidangId?: string | number | null;
    mentorBidangName?: string | null;
    currentUserId?: string | null;
}): JournalEntry | null {
    const { journals, isIndustryMentor, mentorBidangId, mentorBidangName, currentUserId } = params;
    const partnerTargetDay = isIndustryMentor ? 3 : 4;
    const expectedPartnerRoles = isIndustryMentor
        ? ['pengajar_internal', 'internal_mentor']
        : ['pengajar_industri', 'industry_mentor'];
    const sameSideRoles = isIndustryMentor
        ? ['pengajar_industri', 'industry_mentor']
        : ['pengajar_internal', 'internal_mentor'];

    const scoped = journals.filter((j) => {
        if (!matchesMentorBidang(j.subjectId, j.subject, mentorBidangId, mentorBidangName)) {
            return false;
        }
        const isCompleted = j.status_sesi ? j.status_sesi === 'selesai' || Boolean(j.waktu_selesai) : true;
        const hasMeaningfulContent = Boolean(
            j.ringkasan_jurnal?.trim() ||
                j.notes?.trim() ||
                j.rekomendasi_berikutnya?.trim() ||
                (j.evaluations && j.evaluations.length > 0)
        );
        return isCompleted && hasMeaningfulContent;
    });

    const sortByLatest = (a: JournalEntry, b: JournalEntry) => {
        const da = new Date(a.waktu_mulai || a.date || 0).getTime();
        const db = new Date(b.waktu_mulai || b.date || 0).getTime();
        return db - da;
    };

    const isDifferentUser = (j: JournalEntry) =>
        !currentUserId || !j.mentorId || String(j.mentorId) !== String(currentUserId);

    const exactRoleMatches = scoped
        .filter((j) => {
            const role = (j.mentorRole || '').trim().toLowerCase();
            return Boolean(role && expectedPartnerRoles.includes(role) && isDifferentUser(j));
        })
        .sort(sortByLatest);

    if (exactRoleMatches.length > 0) return exactRoleMatches[0];

    const exactPartnerDay = scoped
        .filter((j) => {
            const role = (j.mentorRole || '').trim().toLowerCase();
            if (role && sameSideRoles.includes(role)) return false;
            const wd = getJournalWeekday(j);
            return wd === partnerTargetDay && isDifferentUser(j);
        })
        .sort(sortByLatest);

    if (exactPartnerDay.length > 0) return exactPartnerDay[0];

    const fallbackOtherUser = scoped
        .filter((j) => {
            const role = (j.mentorRole || '').trim().toLowerCase();
            if (role && sameSideRoles.includes(role)) return false;
            return Boolean(currentUserId && j.mentorId && String(j.mentorId) !== String(currentUserId));
        })
        .sort(sortByLatest);

    return fallbackOtherUser[0] || null;
}

export interface MentorAttendanceSummary {
    avgPercent: number | null;
    lowCount: number;
    measuredCount: number;
    totalCount: number;
}

export interface MentorTodoItem {
    id: string;
    label: string;
    detail: string;
    href: string;
    severity: 'urgent' | 'warning' | 'info';
}

/**
 * Menghitung ringkasan agregat tingkat kehadiran siswa binaan dalam satu bidang.
 */
export function computeMentorAttendanceSummary(students: Student[]): MentorAttendanceSummary {
    const measured = students.filter((s) => typeof s.attendance === 'number' && !Number.isNaN(s.attendance));
    const avgPercent =
        measured.length > 0
            ? Math.round(measured.reduce((acc, s) => acc + (s.attendance as number), 0) / measured.length)
            : null;
    const lowCount = measured.filter((s) => (s.attendance as number) < 75).length;
    return {
        avgPercent,
        lowCount,
        measuredCount: measured.length,
        totalCount: students.length,
    };
}

/**
 * Menyusun daftar To Do List pengajar (jurnal belum terisi, materi belum siap, siswa perlu perhatian).
 */
export function buildMentorTodoItems(params: {
    slots: TeachingSlot[];
    todayIso: string;
    isTeachingDay: boolean;
    isSessionCompletedToday: boolean;
    lowAttendanceCount: number;
    attentionCount: number;
}): MentorTodoItem[] {
    const {
        slots,
        todayIso,
        isTeachingDay,
        isSessionCompletedToday,
        lowAttendanceCount,
        attentionCount,
    } = params;

    const items: MentorTodoItem[] = [];

    if (isTeachingDay && !isSessionCompletedToday) {
        items.push({
            id: 'today-journal',
            label: 'Isi Jurnal & Presensi Hari Ini',
            detail: 'Rekam sesi & presensi',
            href: `/jurnal?date=${todayIso}`,
            severity: 'urgent',
        });
    }

    const unfilledPast = slots.filter((s) => s.dateIso < todayIso && !s.isCompleted);
    if (unfilledPast.length > 0) {
        items.push({
            id: 'missing-past-journals',
            label: `${unfilledPast.length} Sesi Belum Ada Jurnal`,
            detail: 'Lengkapi jurnal pertemuan',
            href: `/jurnal?date=${unfilledPast[0].dateIso}`,
            severity: 'warning',
        });
    }

    const missingMaterials = slots.filter((s) => s.dateIso >= todayIso && !s.material);
    if (missingMaterials.length > 0) {
        items.push({
            id: 'missing-materials',
            label: `${missingMaterials.length} Sesi Belum Ada Materi`,
            detail: 'Unggah modul sesi',
            href: `/materials?date=${missingMaterials[0].dateIso}`,
            severity: 'warning',
        });
    }

    if (lowAttendanceCount > 0) {
        items.push({
            id: 'low-attendance',
            label: `${lowAttendanceCount} Siswa Kehadiran <75%`,
            detail: 'Cek rekap & koreksi',
            href: '/attendance',
            severity: 'warning',
        });
    }

    if (attentionCount > 0) {
        items.push({
            id: 'attention-students',
            label: `${attentionCount} Siswa Perlu Pendampingan`,
            detail: 'Tindak lanjuti siswa',
            href: '/students',
            severity: 'info',
        });
    }

    return items;
}
