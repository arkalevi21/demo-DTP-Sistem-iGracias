import { KategoriMapping, Student, StudentAnalysis, StudentFilterParams } from '@/types';
import { apiClient } from './apiClient';
import { analyzeStudent } from '@/utils/studentLogic';
import { asRecord, extractArray, extractRecord, optStr, RawRecord, str } from '@/utils/apiHelpers';

const STUDENTS_STORAGE_KEY = 'dtp_students_data';
const DEFAULT_STUDENTS: Student[] = [];

interface StudentAggregationContext {
    presensiList: RawRecord[];
    allAssessments: RawRecord[];
    logbookList: RawRecord[];
    projects: RawRecord[];
}

function getLocalStudents(): Student[] {
    if (typeof window === 'undefined') return DEFAULT_STUDENTS;
    const raw = localStorage.getItem(STUDENTS_STORAGE_KEY);
    if (!raw) {
        localStorage.setItem(STUDENTS_STORAGE_KEY, JSON.stringify(DEFAULT_STUDENTS));
        return DEFAULT_STUDENTS;
    }
    try {
        const parsed: unknown = JSON.parse(raw);
        return Array.isArray(parsed) ? (parsed as Student[]) : DEFAULT_STUDENTS;
    } catch {
        return DEFAULT_STUDENTS;
    }
}

async function fetchAggregationContext(): Promise<StudentAggregationContext> {
    const [rekapRes, riwayatRes, projectRes, logbookRes] = await Promise.all([
        apiClient.get<unknown>('/presensi').catch(() => null),
        apiClient.get<unknown>('/sesi-kelas/riwayat').catch(() => []),
        apiClient.get<unknown>('/portofolio').catch(() => apiClient.get<unknown>('/portofolio-karya').catch(() => [])),
        apiClient.get<unknown>('/jurnal-asesmen').catch(() => null),
    ]);

    const presensiList = extractArray(rekapRes);
    const riwayatList = extractArray(riwayatRes);
    const allAssessments: RawRecord[] = [];
    riwayatList.forEach((ses) => {
        const assessments = ses.jurnal_asesmen;
        if (Array.isArray(assessments)) {
            assessments.forEach((ja) => allAssessments.push(asRecord(ja)));
        }
    });

    return {
        presensiList,
        allAssessments,
        logbookList: extractArray(logbookRes),
        projects: extractArray(projectRes),
    };
}

function mapStudentWithContext(item: RawRecord, ctx: StudentAggregationContext, fallbackId?: string): Student {
    const sId = str(item.id_user ?? item.id ?? fallbackId ?? '');
    const bidang = asRecord(item.bidang_kompetensi ?? item.bidang);

    const pRec = ctx.presensiList.find((p) => str(p.id) === sId);
    let realAttendance: number | null = null;
    if (pRec && Number(pRec.total_sesi ?? 0) > 0 && pRec.percent !== null && pRec.percent !== undefined) {
        realAttendance = Number(pRec.percent);
    } else if (item.attendance !== undefined && item.attendance !== null) {
        realAttendance = Number(item.attendance);
    }

    let lbGreen = 0;
    let lbYellow = 0;
    let lbRed = 0;
    ctx.logbookList.forEach((lb) => {
        if (str(lb.siswa_id ?? lb.student_id) === sId) {
            const sc = str(lb.status_capaian).toLowerCase();
            if (sc === 'hijau' || sc === 'green') lbGreen++;
            else if (sc === 'merah' || sc === 'red') lbRed++;
            else if (sc === 'kuning' || sc === 'yellow') lbYellow++;
        }
    });
    const realLogbook = { green: lbGreen, yellow: lbYellow, red: lbRed };

    let asTercapai = 0;
    let asProses = 0;
    let asPendampingan = 0;
    ctx.allAssessments.forEach((j) => {
        const targetId = str(j.siswa_id ?? j.studentId);
        if (targetId === sId) {
            const c = str(j.capaian_kompetensi).toLowerCase();
            if (c === 'tercapai') asTercapai++;
            else if (c === 'pendampingan' || Boolean(j.is_perlu_recovery)) asPendampingan++;
            else asProses++;
        }
    });
    const realAssessment = {
        tercapai: asTercapai,
        proses: asProses,
        pendampingan: asPendampingan,
    };

    const userProjects = ctx.projects.filter((p) => str(p.siswa_id ?? p.studentId) === sId);
    const realProjectsCount = userProjects.length > 0 ? userProjects.length : Number(item.projectCount ?? 0);

    const rawSubject =
        optStr(bidang.nama_bidang) ||
        (item.subject && item.subject !== 'Bidang Keahlian' ? optStr(item.subject) : undefined) ||
        (item.bidang_id ? 'Bidang Terdaftar' : '-');

    return {
        id: sId,
        id_user: sId,
        name: optStr(item.nama_lengkap) || optStr(item.name) || 'Siswa DTP',
        nama_lengkap: optStr(item.nama_lengkap) || optStr(item.name),
        class: optStr(item.kelas) || optStr(item.class) || 'XI DTP',
        angkatan: optStr(item.angkatan) || undefined,
        avatar: optStr(item.foto_profil) || optStr(item.avatar) || '',
        foto_profil: optStr(item.foto_profil) || optStr(item.avatar),
        identifier: optStr(item.nomor_induk) || optStr(item.identifier) || optStr(item.username) || '-',
        nomor_induk: optStr(item.nomor_induk) || optStr(item.identifier) || '-',
        username: optStr(item.username),
        role: 'student',
        subject: rawSubject,
        bidang_id: optStr(item.bidang_id),
        kategori_mapping: (optStr(item.kategori_mapping) || 'belum_dipetakan') as KategoriMapping,
        catatan_perkembangan: optStr(item.catatan_perkembangan) || undefined,
        rekomendasi_pengembangan: optStr(item.rekomendasi_pengembangan) || undefined,
        tindak_lanjut_pendampingan: optStr(item.tindak_lanjut_pendampingan) || undefined,
        updated_by_mentor: optStr(item.updated_by_mentor) || undefined,
        attendance: realAttendance,
        logbook: realLogbook,
        assessment: realAssessment,
        journal: realLogbook,
        avgScore: item.avgScore !== undefined && item.avgScore !== null ? Number(item.avgScore) : null,
        projectCount: realProjectsCount,
        hasInternship: Boolean(item.hasInternship),
    };
}

export const studentService = {
    /**
     * Mengambil daftar siswa dari backend Laravel (dtp_users dengan role siswa).
     */
    async getAll(filters?: StudentFilterParams): Promise<Student[]> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            try {
                const params = new URLSearchParams();
                params.append('role', 'siswa');
                if (filters?.class && filters.class !== 'Semua Kelas') params.append('class', filters.class);
                if (filters?.search) params.append('search', filters.search);

                const [res, ctx] = await Promise.all([
                    apiClient.get<unknown>(`/users?${params.toString()}`).catch(async () => {
                        return apiClient.get<unknown>('/sesi-kelas/daftar-siswa').catch(() => []);
                    }),
                    fetchAggregationContext(),
                ]);

                let list = extractArray(res, 'users');
                if (list.length === 0) {
                    const fallbackSiswa = await apiClient.get<unknown>('/sesi-kelas/daftar-siswa').catch(() => null);
                    if (fallbackSiswa) {
                        list = extractArray(fallbackSiswa);
                    }
                }

                const onlyStudents = list.filter((item) => {
                    const r = str(item.role).toLowerCase();
                    return !r || r === 'siswa' || r === 'student';
                });

                return onlyStudents.map((item) => mapStudentWithContext(item, ctx));
            } catch {
                // fallback
            }
        }

        let students = getLocalStudents().filter((s) => {
            const r = str(s.role).toLowerCase();
            return !r || r === 'siswa' || r === 'student';
        });

        if (filters?.class && filters.class !== 'Semua Kelas') {
            students = students.filter((s) => s.class === filters.class);
        }

        if (filters?.search) {
            const query = filters.search.toLowerCase();
            students = students.filter(
                (s) => s.name.toLowerCase().includes(query) || s.class.toLowerCase().includes(query)
            );
        }

        if (filters?.readiness && filters.readiness !== 'all') {
            students = students.filter((s) => {
                const analysis = analyzeStudent(s);
                return filters.readiness === 'ready' ? analysis.isReadyToHire : !analysis.isReadyToHire;
            });
        }

        return students;
    },

    async getById(id: string): Promise<Student | null> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            try {
                const [res, ctx] = await Promise.all([
                    apiClient.get<unknown>(`/users/${id}/show`).catch(() => apiClient.get<unknown>(`/users/${id}`)),
                    fetchAggregationContext(),
                ]);

                const item = extractRecord(res);
                if (item) {
                    return mapStudentWithContext(item, ctx, id);
                }
            } catch {
                // fallback
            }
        }

        const students = getLocalStudents();
        return students.find((s) => s.id === id || s.id_user === id) || null;
    },

    analyze(student: Student): StudentAnalysis {
        return analyzeStudent(student);
    }
};
