import { KategoriMapping, Student, StudentAnalysis, StudentAssessmentSummary, StudentFilterParams } from '@/types';
import { apiClient } from './apiClient';
import { analyzeStudent } from '@/utils/studentLogic';
import { asRecord, extractArray, extractRecord, optStr, RawRecord, str } from '@/utils/apiHelpers';
import { computeStudentAssessmentSummary } from '@/utils/assessmentAccumulation';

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

async function fetchAggregationContext(bulan?: string): Promise<StudentAggregationContext> {
    const monthQuery = bulan && bulan !== 'all' ? `?bulan=${encodeURIComponent(bulan)}` : '';
    const [rekapRes, riwayatRes, projectRes, logbookRes] = await Promise.all([
        apiClient.get<unknown>(`/presensi${monthQuery}`).catch(() => null),
        apiClient.get<unknown>(`/sesi-kelas/riwayat${monthQuery}`).catch(() => []),
        apiClient.get<unknown>('/portofolio').catch(() => apiClient.get<unknown>('/portofolio-karya').catch(() => [])),
        apiClient.get<unknown>('/logbook').catch(() => null),
    ]);

    const presensiList = extractArray(rekapRes);
    const riwayatList = extractArray(riwayatRes);
    const allAssessments: RawRecord[] = [];
    riwayatList.forEach((ses) => {
        const pengajar = asRecord(ses.pengajar);
        const pengajarRole = optStr(pengajar.role) || optStr(ses.mentorRole);
        const assessments = ses.jurnal_asesmen;
        if (Array.isArray(assessments)) {
            assessments.forEach((ja) => {
                const rec = asRecord(ja);
                if (pengajarRole && !rec.pengajar_role) {
                    rec.pengajar_role = pengajarRole;
                }
                allAssessments.push(rec);
            });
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

    const pRec = ctx.presensiList.find((p) => str(p.id_user ?? p.siswa_id ?? p.id) === sId);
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
    const studentAssessmentRows: Array<{ capaian_kompetensi?: string; status_portofolio?: string; pengajar_role?: string }> = [];
    ctx.allAssessments.forEach((j) => {
        const targetId = str(j.siswa_id ?? j.studentId);
        if (targetId === sId) {
            const c = str(j.capaian_kompetensi).toLowerCase();
            if (c === 'tercapai') asTercapai++;
            else if (c === 'pendampingan' || Boolean(j.is_perlu_recovery)) asPendampingan++;
            else asProses++;
            studentAssessmentRows.push({
                capaian_kompetensi: optStr(j.capaian_kompetensi) || undefined,
                status_portofolio: optStr(j.status_portofolio) || undefined,
                pengajar_role: optStr(j.pengajar_role) || undefined,
            });
        }
    });
    const realAssessment = {
        tercapai: asTercapai,
        proses: asProses,
        pendampingan: asPendampingan,
    };

    const rawBackendSummary = asRecord(item.assessment_summary);
    let assessmentSummary: StudentAssessmentSummary;
    if (rawBackendSummary && rawBackendSummary.combined) {
        const intRec = asRecord(rawBackendSummary.internal);
        const indRec = asRecord(rawBackendSummary.industry);
        const combRec = asRecord(rawBackendSummary.combined);
        assessmentSummary = {
            internal: {
                count: Number(intRec.count ?? 0),
                average_score: intRec.average_score !== null && intRec.average_score !== undefined ? Number(intRec.average_score) : null,
                category: (optStr(intRec.category) || 'belum_dipetakan') as KategoriMapping,
            },
            industry: {
                count: Number(indRec.count ?? 0),
                average_score: indRec.average_score !== null && indRec.average_score !== undefined ? Number(indRec.average_score) : null,
                category: (optStr(indRec.category) || 'belum_dipetakan') as KategoriMapping,
            },
            combined: {
                score: combRec.score !== null && combRec.score !== undefined ? Number(combRec.score) : null,
                category: (optStr(combRec.category) || 'belum_dipetakan') as KategoriMapping,
                weight_internal: Number(combRec.weight_internal ?? 50),
                weight_industry: Number(combRec.weight_industry ?? 50),
                mode: (optStr(combRec.mode) || 'unassessed') as StudentAssessmentSummary['combined']['mode'],
            },
        };
    } else {
        assessmentSummary = computeStudentAssessmentSummary(studentAssessmentRows);
    }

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
        assessment_summary: assessmentSummary,
        journal: realLogbook,
        avgScore: item.avgScore !== undefined && item.avgScore !== null ? Number(item.avgScore) : null,
        projectCount: realProjectsCount,
        hasInternship: Boolean(item.hasInternship),
    };
}

export const studentService = {
    async getAll(filters?: StudentFilterParams): Promise<Student[]> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            try {
                const params = new URLSearchParams();
                params.append('role', 'siswa');
                if (filters?.class && filters.class !== 'Semua Kelas') params.append('class', filters.class);
                if (filters?.search) params.append('search', filters.search);
                if (filters?.bulan && filters.bulan !== 'all') params.append('bulan', filters.bulan);

                const [res, ctx] = await Promise.all([
                    apiClient.get<unknown>(`/users?${params.toString()}`).catch(async () => {
                        return apiClient.get<unknown>('/sesi-kelas/daftar-siswa').catch(() => []);
                    }),
                    fetchAggregationContext(filters?.bulan),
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

    async getById(id: string, options?: { includeContext?: boolean }): Promise<Student | null> {
        const includeContext = options?.includeContext ?? true;
        if (process.env.NEXT_PUBLIC_API_URL) {
            try {
                const emptyCtx: StudentAggregationContext = {
                    presensiList: [],
                    allAssessments: [],
                    logbookList: [],
                    projects: [],
                };
                const [res, ctx] = await Promise.all([
                    apiClient.get<unknown>(`/users/${id}/show`).catch(() => apiClient.get<unknown>(`/users/${id}`)),
                    includeContext ? fetchAggregationContext() : Promise.resolve(emptyCtx),
                ]);

                const item = extractRecord(res);
                if (item) {
                    return mapStudentWithContext(item, ctx, id);
                }
            } catch {
            }
        }

        const students = getLocalStudents();
        return students.find((s) => s.id === id || s.id_user === id) || null;
    },

    analyze(student: Student): StudentAnalysis {
        return analyzeStudent(student);
    }
};
