import { AttendanceStatsSummary, AttendanceStatus, StudentAttendanceDTO, SubmitAttendancePayload } from '@/types';
import { apiClient } from './apiClient';
import { asRecord, extractArray, optStr, RawRecord, str } from '@/utils/apiHelpers';

const ATTENDANCE_STORAGE_KEY = 'dtp_attendance_records';

const DTP_SESSIONS = [
    { id: 's1', date: '2026-03-05', sessionNumber: 1, title: 'Sesi 1', weekLabel: 'Pekan 1', label: 'Sesi 1' },
    { id: 's2', date: '2026-03-12', sessionNumber: 2, title: 'Sesi 2', weekLabel: 'Pekan 2', label: 'Sesi 2' },
    { id: 's3', date: '2026-03-19', sessionNumber: 3, title: 'Sesi 3', weekLabel: 'Pekan 3', label: 'Sesi 3' },
    { id: 's4', date: '2026-03-26', sessionNumber: 4, title: 'Sesi 4', weekLabel: 'Pekan 4', label: 'Sesi 4' },
    { id: 's5', date: '2026-04-02', sessionNumber: 5, title: 'Sesi 5', weekLabel: 'Pekan 5', label: 'Sesi 5' },
    { id: 's6', date: '2026-04-09', sessionNumber: 6, title: 'Sesi 6', weekLabel: 'Pekan 6', label: 'Sesi 6' },
];

export const attendanceService = {
    getDates() {
        return DTP_SESSIONS;
    },

    async getRekapPresensi(params?: { bulan?: string; bidang_id?: string }): Promise<RawRecord | null> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            try {
                const searchParams = new URLSearchParams();
                if (params?.bulan) searchParams.append('bulan', params.bulan);
                if (params?.bidang_id && params.bidang_id !== 'Semua Bidang') searchParams.append('bidang_id', params.bidang_id);

                const qs = searchParams.toString();
                const res = await apiClient.get<RawRecord>(qs ? `/presensi?${qs}` : '/presensi');
                return asRecord(res);
            } catch (err) {
                console.warn('Gagal memuat /presensi dari backend:', err);
            }
        }
        return null;
    },

    async getAttendanceList(classFilter?: string): Promise<StudentAttendanceDTO[]> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            try {
                const query = classFilter && classFilter !== 'Semua Kelas' ? `?class=${encodeURIComponent(classFilter)}` : '';
                const res = await apiClient.get<unknown>(`/sesi-kelas/daftar-siswa${query}`);
                const list = extractArray(res).filter(
                    (item) => !item.role || item.role === 'siswa' || item.role === 'student'
                );
                return list.map((item) => {
                    const bidang = asRecord(item.bidang);
                    const summaryObj = asRecord(item.summary);
                    const daily = asRecord(item.dailyStatuses) as Record<string, AttendanceStatus>;

                    return {
                        studentId: str(item.id_user ?? item.id ?? item.siswa_id),
                        studentName: optStr(item.nama_lengkap) || optStr(item.name) || 'Siswa',
                        studentIdentifier: optStr(item.username) || optStr(item.identifier) || '-',
                        class: optStr(item.kelas) || optStr(item.class) || 'XI DTP',
                        subject: optStr(bidang.nama_bidang) || optStr(item.subject) || 'Bidang DTP',
                        dailyStatuses: daily,
                        summary: {
                            total: Number(summaryObj.total ?? 0),
                            hadir: Number(summaryObj.hadir ?? 0),
                            izin: Number(summaryObj.izin ?? 0),
                            sakit: Number(summaryObj.sakit ?? 0),
                            alpa: Number(summaryObj.alpa ?? 0),
                            percentage: Number(summaryObj.percentage ?? 0),
                        },
                    };
                });
            } catch {
                // fallback
            }
        }

        if (typeof window !== 'undefined') {
            const raw = localStorage.getItem(ATTENDANCE_STORAGE_KEY);
            if (raw) {
                try {
                    const parsed = JSON.parse(raw) as StudentAttendanceDTO[];
                    if (classFilter && classFilter !== 'Semua Kelas') {
                        return parsed.filter((item) => item.class === classFilter);
                    }
                    return parsed;
                } catch {
                    // abaikan error parse
                }
            }
        }

        return [];
    },

    async submitAttendance(payload: SubmitAttendancePayload): Promise<boolean> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            try {
                const sesiId = payload.sesi_id || '1';
                const presensiArray = payload.records.map((rec) => {
                    const raw = (rec.status_kehadiran || rec.status || 'hadir').toLowerCase();
                    const status_kehadiran =
                        raw === 'alpa' || raw === 'alpha' || raw === 'alfa'
                            ? 'alfa'
                            : raw === 'izin'
                            ? 'izin'
                            : raw === 'sakit'
                            ? 'sakit'
                            : 'hadir';
                    return {
                        siswa_id: rec.siswa_id || rec.studentId,
                        status_kehadiran,
                        catatan: rec.catatan || rec.note || null,
                    };
                });

                await apiClient.post(`/sesi-kelas/${sesiId}/simpan-journal`, {
                    presensi: presensiArray,
                });
                return true;
            } catch (err) {
                throw err;
            }
        }

        const list = await this.getAttendanceList();
        const updated = list.map((item) => {
            const record = payload.records.find(
                (r) => r.studentId === item.studentId || (r.siswa_id && r.siswa_id === item.studentId)
            );
            if (record) {
                const newDaily = { ...item.dailyStatuses, [payload.date]: record.status };
                const vals = Object.values(newDaily);
                const hadir = vals.filter((v) => v === 'hadir').length;
                return {
                    ...item,
                    dailyStatuses: newDaily,
                    summary: {
                        ...item.summary,
                        hadir,
                        percentage: vals.length > 0 ? Math.round((hadir / vals.length) * 100) : 0,
                    },
                };
            }
            return item;
        });

        if (typeof window !== 'undefined') {
            localStorage.setItem(ATTENDANCE_STORAGE_KEY, JSON.stringify(updated));
        }
        return true;
    },

    async getStats(): Promise<AttendanceStatsSummary> {
        const list = await this.getAttendanceList();
        const totalStudents = list.length;
        const avg =
            totalStudents > 0
                ? Math.round(list.reduce((acc, curr) => acc + curr.summary.percentage, 0) / totalStudents)
                : 0;

        return {
            totalStudents,
            averageAttendanceRate: avg,
            todayPresent: Math.round(totalStudents * (avg / 100)),
            todayAbsent: Math.round(totalStudents * ((100 - avg) / 200)),
            todayPermission: Math.round(totalStudents * ((100 - avg) / 200)),
        };
    },

    async submitCorrection(presensiId: string, alasan_koreksi: string): Promise<boolean> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            await apiClient.post(`/presensi-siswa/${presensiId}/koreksi`, { alasan_koreksi });
            return true;
        }
        return false;
    },

    async respondCorrection(
        presensiId: string,
        payload: {
            status_koreksi: 'disetujui' | 'ditolak';
            status_kehadiran?: 'hadir' | 'izin' | 'sakit' | 'alfa';
            tanggapan_koreksi?: string;
        }
    ): Promise<boolean> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            await apiClient.post(`/presensi-siswa/${presensiId}/tanggapi-koreksi`, payload);
            return true;
        }
        return false;
    },
};
