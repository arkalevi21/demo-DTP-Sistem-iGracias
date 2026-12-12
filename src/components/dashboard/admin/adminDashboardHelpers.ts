import type {
    AppUserDTO,
    Competition,
    JournalEntry,
    Material,
    PayrollItem,
    Student,
    SubjectDTO,
} from '@/types';
import type { KlaimPrestasiDTO } from '@/services/competitionService';

export interface AdminBidangRow {
    id: string;
    code: string;
    name: string;
    description?: string;
    internalMentorName: string | null;
    industryMentorName: string | null;
    studentsCount: number;
    fastCount: number;
    middleCount: number;
    slowCount: number;
    unmappedCount: number;
    materialsCount: number;
    journalsCount: number;
    avgAttendance: number | null;
    status: 'ready' | 'needs_mentor' | 'needs_material' | 'needs_students' | 'active';
}

export interface AdminTodoItem {
    id: string;
    title: string;
    description: string;
    count: number;
    severity: 'urgent' | 'warning' | 'info';
    href: string;
    ctaLabel: string;
}

export interface AdminAgendaItem {
    id: string;
    kind: 'session' | 'competition';
    badge: string;
    title: string;
    subtitle: string;
    dateLabel: string;
    href: string;
}

export interface JournalMonthSummary {
    totalAll: number;
    totalMonth: number;
    wednesdayCount: number;
    thursdayCount: number;
}

export interface MissingJournalSessionItem {
    bidangName: string;
    dateIso: string;
    materialTitle: string;
    trackLabel: 'Rabu • Internal' | 'Kamis • Industri';
}

/**
 * Mendeteksi sesi materi terjadwal yang tanggalnya sudah lewat namun belum memiliki jurnal mengajar.
 */
export function findMissingJournalSessions(params: {
    materials: Material[];
    journals: JournalEntry[];
    todayIso: string;
}): MissingJournalSessionItem[] {
    const { materials, journals, todayIso } = params;
    const seen = new Set<string>();
    const missing: MissingJournalSessionItem[] = [];

    materials.forEach((m) => {
        const matDate = String(m.date || m.tanggal_sesi || '').split('T')[0];
        if (!matDate || !/^\d{4}-\d{2}-\d{2}$/.test(matDate) || matDate >= todayIso) {
            return;
        }

        const bidangKey = String(m.bidang_id || m.subject || 'dtp').trim().toLowerCase();
        const dedupKey = `${bidangKey}:${matDate}`;
        if (seen.has(dedupKey)) return;

        const hasMatchingJournal = journals.some((j) => {
            const jDate = String(j.date || j.waktu_mulai || '').split('T')[0];
            const sameMateri = Boolean(m.id && j.materi_id && String(j.materi_id) === String(m.id));
            const sameSubject =
                (m.bidang_id && j.subjectId && String(m.bidang_id) === String(j.subjectId)) ||
                (m.subject && j.subject && m.subject.trim().toLowerCase() === j.subject.trim().toLowerCase());
            return sameMateri || (jDate === matDate && sameSubject);
        });

        if (!hasMatchingJournal) {
            seen.add(dedupKey);
            const isIndustry = m.type === 'Industrial' || m.dayOfWeek === 'Kamis';
            missing.push({
                bidangName: m.subject || 'Bidang DTP',
                dateIso: matDate,
                materialTitle: m.title || m.judul_materi || 'Materi Terjadwal',
                trackLabel: isIndustry ? 'Kamis • Industri' : 'Rabu • Internal',
            });
        }
    });

    return missing.sort((a, b) => b.dateIso.localeCompare(a.dateIso));
}

export function getJournalWeekdayFromEntry(journal: JournalEntry): number | null {
    const raw = journal.date || (journal.waktu_mulai ? String(journal.waktu_mulai).split('T')[0] : '');
    if (!raw) return null;
    try {
        const d = new Date(raw);
        return isNaN(d.getTime()) ? null : d.getDay();
    } catch {
        return null;
    }
}

export function matchesSubjectRecord(
    recordBidangId: string | number | null | undefined,
    recordSubjectName: string | null | undefined,
    subject: Pick<SubjectDTO, 'id' | 'name'>
): boolean {
    if (recordBidangId !== undefined && recordBidangId !== null && String(recordBidangId) !== '') {
        return String(recordBidangId) === String(subject.id);
    }
    if (recordSubjectName && subject.name) {
        return recordSubjectName.trim().toLowerCase() === subject.name.trim().toLowerCase();
    }
    return false;
}

function resolveMentorNameForRole(params: {
    subject: SubjectDTO;
    users: AppUserDTO[];
    targetRole: 'internal_mentor' | 'industry_mentor';
    materials: Material[];
}): string | null {
    const { subject, users, targetRole, materials } = params;

    // 1. Cek daftar pengajar yang tertaut langsung pada DTO bidang dari backend
    const fromSubjectPengajar = (subject.pengajar || []).find((p) => {
        const r = String(p.role || '').toLowerCase();
        if (targetRole === 'internal_mentor') {
            return r === 'internal_mentor' || r === 'pengajar_internal' || r === 'guru';
        }
        return r === 'industry_mentor' || r === 'pengajar_industri' || r === 'mentor';
    });
    if (fromSubjectPengajar?.nama_lengkap) {
        return fromSubjectPengajar.nama_lengkap;
    }

    // 2. Cek master user berdasarkan role + bidang_id / subject name
    const fromUsers = users.find(
        (u) =>
            u.role === targetRole &&
            matchesSubjectRecord(u.bidang_id, u.subject, subject)
    );
    if (fromUsers) {
        return fromUsers.nama_lengkap || fromUsers.name || null;
    }

    // 3. Fallback dari pembuat materi sesuai tipe sesi (Internal/Rabu vs Industrial/Kamis)
    const fromMaterial = materials.find((m) => {
        if (!matchesSubjectRecord(m.bidang_id, m.subject, subject)) return false;
        const isInternalMat = m.type === 'Internal' || m.dayOfWeek === 'Rabu';
        const isIndustrialMat = m.type === 'Industrial' || m.dayOfWeek === 'Kamis';
        if (targetRole === 'internal_mentor') return isInternalMat && Boolean(m.teacherName);
        return isIndustrialMat && Boolean(m.teacherName);
    });

    return fromMaterial?.teacherName || null;
}

/**
 * Membangun matriks status per bidang DTP lengkap dengan pengajar Rabu & Kamis, jumlah siswa, modul, jurnal, dan presensi riil.
 */
export function buildAdminBidangMatrix(params: {
    subjects: SubjectDTO[];
    students: Student[];
    users: AppUserDTO[];
    materials: Material[];
    journals: JournalEntry[];
}): AdminBidangRow[] {
    const { subjects, students, users, materials, journals } = params;

    return subjects.map((sub) => {
        const scopedStudents = students.filter((s) =>
            matchesSubjectRecord(s.bidang_id, s.subject, sub)
        );
        const scopedMaterials = materials.filter((m) =>
            matchesSubjectRecord(m.bidang_id, m.subject, sub)
        );
        const scopedJournals = journals.filter((j) =>
            matchesSubjectRecord(j.subjectId, j.subject, sub)
        );

        const internalMentorName = resolveMentorNameForRole({
            subject: sub,
            users,
            targetRole: 'internal_mentor',
            materials: scopedMaterials,
        });
        const industryMentorName = resolveMentorNameForRole({
            subject: sub,
            users,
            targetRole: 'industry_mentor',
            materials: scopedMaterials,
        });

        const fastCount = scopedStudents.filter((s) => s.kategori_mapping === 'fast').length;
        const middleCount = scopedStudents.filter((s) => s.kategori_mapping === 'middle').length;
        const slowCount = scopedStudents.filter((s) => s.kategori_mapping === 'slow').length;
        const unmappedCount = scopedStudents.filter(
            (s) => !s.kategori_mapping || s.kategori_mapping === 'belum_dipetakan'
        ).length;

        const studentsWithAtt = scopedStudents.filter(
            (s) => typeof s.attendance === 'number' && !isNaN(s.attendance)
        );
        const avgAttendance =
            studentsWithAtt.length > 0
                ? Math.round(
                      studentsWithAtt.reduce((acc, cur) => acc + (cur.attendance as number), 0) /
                          studentsWithAtt.length
                  )
                : null;

        let status: AdminBidangRow['status'] = 'active';
        if (!internalMentorName && !industryMentorName) {
            status = 'needs_mentor';
        } else if (scopedStudents.length === 0) {
            status = 'needs_students';
        } else if (scopedMaterials.length === 0) {
            status = 'needs_material';
        } else {
            status = 'ready';
        }

        return {
            id: String(sub.id),
            code: sub.code || 'DTP',
            name: sub.name,
            description: sub.description,
            internalMentorName,
            industryMentorName,
            studentsCount: scopedStudents.length,
            fastCount,
            middleCount,
            slowCount,
            unmappedCount,
            materialsCount: scopedMaterials.length,
            journalsCount: scopedJournals.length,
            avgAttendance,
            status,
        };
    });
}

/**
 * Menghasilkan daftar pekerjaan Admin yang benar-benar bersumber dari kondisi riil data (tanpa angka dummy).
 */
export function buildAdminTodoList(params: {
    matrix: AdminBidangRow[];
    payrolls: PayrollItem[];
    students: Student[];
    prestasiList?: KlaimPrestasiDTO[];
    materials?: Material[];
    journals?: JournalEntry[];
    todayIso?: string;
}): AdminTodoItem[] {
    const {
        matrix,
        payrolls,
        students,
        prestasiList = [],
        materials = [],
        journals = [],
        todayIso,
    } = params;
    const todos: AdminTodoItem[] = [];

    const disputedPayrollCount = payrolls.filter(
        (p) => (p.status_sanggahan || '').toLowerCase() === 'diajukan'
    ).length;
    if (disputedPayrollCount > 0) {
        todos.push({
            id: 'payroll-dispute',
            title: 'Sanggahan Honor Mentor Industri',
            description: `${disputedPayrollCount} pengajuan koreksi sesi dari mentor perlu ditanggapi`,
            count: disputedPayrollCount,
            severity: 'urgent',
            href: '/payroll',
            ctaLabel: 'Tanggapi',
        });
    }

    const pendingPayrollCount = payrolls.filter(
        (p) => (p.status || 'pending').toLowerCase() === 'pending'
    ).length;
    if (pendingPayrollCount > 0) {
        todos.push({
            id: 'payroll-pending',
            title: 'Validasi Honor Pengajar',
            description: `${pendingPayrollCount} data honor mentor menunggu verifikasi admin`,
            count: pendingPayrollCount,
            severity: 'warning',
            href: '/payroll',
            ctaLabel: 'Periksa',
        });
    }

    const lowAttendanceCount = students.filter(
        (s) => typeof s.attendance === 'number' && s.attendance < 75
    ).length;
    if (lowAttendanceCount > 0) {
        todos.push({
            id: 'low-attendance',
            title: 'Siswa Kehadiran di Bawah 75%',
            description: `${lowAttendanceCount} siswa terdeteksi kritis presensi, perlu koordinasi wali/guru`,
            count: lowAttendanceCount,
            severity: 'urgent',
            href: '/attendance',
            ctaLabel: 'Cek Presensi',
        });
    }

    const missingJournals = todayIso
        ? findMissingJournalSessions({ materials, journals, todayIso })
        : [];
    if (missingJournals.length > 0) {
        const previewBidangs = Array.from(new Set(missingJournals.map((m) => m.bidangName))).slice(0, 2);
        todos.push({
            id: 'missing-session-journals',
            title: 'Sesi Terjadwal Belum Ada Jurnal',
            description: `${missingJournals.length} sesi terlewat belum diisi jurnal (${previewBidangs.join(', ')})`,
            count: missingJournals.length,
            severity: 'warning',
            href: '/schedule',
            ctaLabel: 'Cek Jadwal',
        });
    }

    const missingMentorBidang = matrix.filter((row) => row.status === 'needs_mentor').length;
    if (missingMentorBidang > 0) {
        todos.push({
            id: 'bidang-no-mentor',
            title: 'Bidang Belum Memiliki Pengajar',
            description: `${missingMentorBidang} bidang DTP belum terhubung ke Guru Internal maupun Industri`,
            count: missingMentorBidang,
            severity: 'urgent',
            href: '/planner',
            ctaLabel: 'Atur Bidang',
        });
    }

    const missingMaterialBidang = matrix.filter(
        (row) => row.status === 'needs_material'
    ).length;
    if (missingMaterialBidang > 0) {
        todos.push({
            id: 'bidang-no-material',
            title: 'Bidang Belum Ada Modul Ajar',
            description: `${missingMaterialBidang} bidang aktif belum memiliki materi pembelajaran terunggah`,
            count: missingMaterialBidang,
            severity: 'warning',
            href: '/materials',
            ctaLabel: 'Cek Materi',
        });
    }

    const unmappedStudentsCount = students.filter(
        (s) => !s.kategori_mapping || s.kategori_mapping === 'belum_dipetakan'
    ).length;
    if (unmappedStudentsCount > 0) {
        todos.push({
            id: 'students-unmapped',
            title: 'Siswa Belum Dinilai',
            description: `${unmappedStudentsCount} siswa belum memiliki pemetaan capaian kompetensi`,
            count: unmappedStudentsCount,
            severity: 'info',
            href: '/students',
            ctaLabel: 'Pantau Siswa',
        });
    }

    const needsSupportCount = students.filter(
        (s) => s.kategori_mapping === 'slow'
    ).length;
    if (needsSupportCount > 0) {
        todos.push({
            id: 'students-support',
            title: 'Siswa Perlu Pendampingan',
            description: `${needsSupportCount} siswa memerlukan perhatian tambahan teori atau praktik`,
            count: needsSupportCount,
            severity: 'info',
            href: '/students',
            ctaLabel: 'Lihat Daftar',
        });
    }

    if (prestasiList.length > 0 && todos.length < 4) {
        todos.push({
            id: 'prestasi-rekap',
            title: 'Catatan Prestasi Siswa',
            description: `${prestasiList.length} pencapaian lomba siswa tercatat di portal`,
            count: prestasiList.length,
            severity: 'info',
            href: '/prestasi',
            ctaLabel: 'Lihat',
        });
    }

    return todos;
}

/**
 * Mengumpulkan agenda terdekat dari jadwal materi yang akan datang serta lomba yang masih aktif.
 */
export function buildAdminNearestAgendas(params: {
    materials: Material[];
    competitions: Competition[];
    todayIso: string;
}): AdminAgendaItem[] {
    const { materials, competitions, todayIso } = params;
    const agendas: AdminAgendaItem[] = [];

    const upcomingMaterials = materials
        .filter((m) => {
            const rawDate = (m.date || m.tanggal_sesi || '').split('T')[0];
            return Boolean(rawDate) && rawDate >= todayIso;
        })
        .sort((a, b) => {
            const da = (a.date || a.tanggal_sesi || '').split('T')[0];
            const db = (b.date || b.tanggal_sesi || '').split('T')[0];
            return da.localeCompare(db);
        })
        .slice(0, 3);

    upcomingMaterials.forEach((m) => {
        const rawDate = (m.date || m.tanggal_sesi || '').split('T')[0];
        const parsed = new Date(rawDate);
        const weekdayLabel = !isNaN(parsed.getTime())
            ? parsed.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' })
            : rawDate;
        const isIndustry = m.type === 'Industrial' || m.dayOfWeek === 'Kamis';

        agendas.push({
            id: `mat-${m.id}`,
            kind: 'session',
            badge: isIndustry ? 'Kamis • Industri' : 'Rabu • Internal',
            title: m.title,
            subtitle: `${m.subject || 'DTP'} • ${m.teacherName || 'Pengajar DTP'}`,
            dateLabel: weekdayLabel,
            href: `/materials/${m.id}`,
        });
    });

    const activeCompetitions = competitions
        .filter((c) => {
            const deadlineIso = (c.deadline || c.tanggal_deadline || '').split('T')[0];
            return c.status === 'open' || c.status === 'ongoing' || (Boolean(deadlineIso) && deadlineIso >= todayIso);
        })
        .slice(0, 2);

    activeCompetitions.forEach((c) => {
        const deadlineIso = (c.deadline || c.tanggal_deadline || '').split('T')[0];
        agendas.push({
            id: `comp-${c.id}`,
            kind: 'competition',
            badge: `Lomba • ${c.level || c.tingkat_lomba || 'Nasional'}`,
            title: c.title || c.judul_lomba || 'Info Lomba DTP',
            subtitle: c.tags?.length ? c.tags.slice(0, 2).join(' • ') : 'Kompetisi Siswa DTP',
            dateLabel: deadlineIso || 'Terbuka',
            href: `/competition/${c.id}`,
        });
    });

    return agendas.slice(0, 4);
}

/**
 * Menghitung ringkasan jurnal mengajar bulan berjalan dipisah antara sesi Rabu (Internal) & Kamis (Industri).
 */
export function computeJournalMonthSummary(params: {
    journals: JournalEntry[];
    monthPrefix: string;
}): JournalMonthSummary {
    const { journals, monthPrefix } = params;
    let totalMonth = 0;
    let wednesdayCount = 0;
    let thursdayCount = 0;

    journals.forEach((j) => {
        const rawDate = (j.date || (j.waktu_mulai ? String(j.waktu_mulai).split('T')[0] : '')).trim();
        const inMonth = rawDate.startsWith(monthPrefix);
        if (inMonth) {
            totalMonth += 1;
            const wd = getJournalWeekdayFromEntry(j);
            if (wd === 3) wednesdayCount += 1;
            else if (wd === 4) thursdayCount += 1;
        }
    });

    return {
        totalAll: journals.length,
        totalMonth,
        wednesdayCount,
        thursdayCount,
    };
}
