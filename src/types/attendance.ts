export type AttendanceStatus = 'hadir' | 'izin' | 'sakit' | 'alpa';

/**
 * Tabel: dtp_sesi_kelas
 * Kolom: id_sesi, pengajar_id, materi_id, waktu_mulai, waktu_selesai,
 *        ringkasan_jurnal, foto_dokumentasi, status_sesi, created_at, updated_at, deleted_at
 */
export interface DtpSesiKelas {
    id_sesi: string;
    id?: string;
    pengajar_id: string;
    materi_id: string;
    waktu_mulai: string;
    waktu_selesai?: string | null;
    ringkasan_jurnal?: string | null;
    foto_dokumentasi?: string | null;
    status_sesi: 'berlangsung' | 'selesai' | string;
    created_at?: string;
    updated_at?: string;
    deleted_at?: string | null;
}

/**
 * Tabel: dtp_presensi_siswa
 * Kolom: id_presensi, sesi_id, siswa_id, status_kehadiran, catatan, created_at, updated_at
 */
export interface DtpPresensiSiswa {
    id_presensi: string;
    id?: string;
    sesi_id: string;
    siswa_id: string;
    status_kehadiran: AttendanceStatus;
    catatan?: string | null;
    created_at?: string;
    updated_at?: string;
}

export interface DailyAttendanceRecord {
    date: string; // ISO date string (YYYY-MM-DD)
    dayName: string; // 'Rabu' | 'Kamis' etc.
    status: AttendanceStatus;
    note?: string;
}

export interface StudentAttendanceDTO {
    studentId: string;
    studentName: string;
    studentIdentifier: string;
    class: string;
    subject: string;
    dailyStatuses: Record<string, AttendanceStatus>; // date string -> status
    summary: {
        total: number;
        hadir: number;
        izin: number;
        sakit: number;
        alpa: number;
        percentage: number;
    };
}

export interface SubmitAttendancePayload {
    date: string;
    subjectId?: string;
    sesi_id?: string;
    class?: string;
    records: {
        studentId: string;
        siswa_id?: string;
        status: AttendanceStatus;
        status_kehadiran?: AttendanceStatus;
        note?: string;
        catatan?: string;
    }[];
}

export interface AttendanceStatsSummary {
    totalStudents: number;
    averageAttendanceRate: number;
    todayPresent: number;
    todayAbsent: number;
    todayPermission: number;
}
