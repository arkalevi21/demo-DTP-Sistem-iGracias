export type JournalSessionType = 'regular' | 'review';
export type StudentLearningFlag = 'green' | 'yellow' | 'red';
export type JournalFollowUpStatus = 'belum_ditindaklanjuti' | 'dalam_proses' | 'selesai';

export interface JournalStructuredMeta {
    theoryActivities?: string;
    practiceActivities?: string;
    challenges?: string;
    followUpStatus?: JournalFollowUpStatus;
}

/**
 * Tabel: dtp_jurnal_asesmen
 * Kolom: id_asesmen, sesi_id, siswa_id, pengajar_id,
 *        capaian_kompetensi, status_portofolio, is_kandidat_lomba, is_perlu_recovery, komentar,
 *        created_at, updated_at
 */
export interface DtpJurnalAsesmen {
    id_asesmen: string;
    id?: string;
    sesi_id: string;
    siswa_id: string;
    pengajar_id: string;
    capaian_kompetensi: string;
    status_portofolio: string;
    is_kandidat_lomba: boolean | number;
    is_perlu_recovery: boolean | number;
    komentar: string;
    created_at?: string;
    updated_at?: string;
}

export interface StudentJournalEvaluation {
    studentId: string;
    siswa_id?: string;
    studentName: string;
    identifier?: string;
    nisn?: string;
    kelas?: string;
    flag: StudentLearningFlag;
    capaian_kompetensi?: string;
    status_portofolio?: string;
    is_kandidat_lomba?: boolean;
    is_perlu_recovery?: boolean;
    kategori_mapping?: string;
    note?: string;
    komentar?: string;
    attendance?: 'H' | 'I' | 'S' | 'A';
    status_kehadiran?: string;
    catatan_presensi?: string | null;
}

export type JournalEvaluation = StudentJournalEvaluation;

export interface JournalPresensi {
    id_presensi?: string;
    siswa_id: string;
    studentName?: string;
    identifier?: string;
    kelas?: string;
    status_kehadiran: 'hadir' | 'izin' | 'sakit' | 'alfa';
    attendance?: 'H' | 'I' | 'S' | 'A';
    is_terlambat?: boolean;
    menit_terlambat?: number | null;
    catatan?: string | null;
}

export interface JournalEntry {
    id: string;
    id_sesi?: string;
    subject: string;
    subjectId?: string;
    materi_id?: string;
    date: string;
    topic: string;
    materi_deskripsi?: string;
    notes: string;
    ringkasan_jurnal?: string;
    rekomendasi_berikutnya?: string;
    sessionType: JournalSessionType;
    mentorId: string;
    pengajar_id?: string;
    mentorName: string;
    foto_dokumentasi?: string;
    waktu_mulai?: string;
    waktu_selesai?: string;
    durasi?: string;
    status_sesi?: string;
    status_validasi?: 'menunggu' | 'disetujui' | 'perlu_revisi' | string;
    catatan_validasi?: string;
    theoryActivities?: string;
    practiceActivities?: string;
    challenges?: string;
    followUpStatus?: JournalFollowUpStatus;
    presensi?: JournalPresensi[];
    attendanceStats?: {
        hadir: number;
        izin: number;
        sakit: number;
        alfa: number;
        total: number;
        percentage: number;
    };
    evaluations: StudentJournalEvaluation[];
    assessedCount?: number;
    stats?: {
        greenCount: number;
        yellowCount: number;
        redCount: number;
        totalStudents: number;
    };
    created_at?: string;
    updated_at?: string;
}

export interface CreateJournalPayload {
    subject: string;
    subjectId?: string;
    materi_id?: string;
    date: string;
    topic: string;
    notes: string;
    ringkasan_jurnal?: string;
    sessionType: JournalSessionType;
    foto_dokumentasi?: string;
    evaluations: StudentJournalEvaluation[];
}
