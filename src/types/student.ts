import { KategoriMapping } from './api';

export type LearnerCategory = 'Fast' | 'Middle' | 'Slow' | 'fast' | 'middle' | 'slow' | 'belum_dipetakan';

export interface StudentLogbookMetric {
    green: number; // Hijau
    yellow: number; // Kuning
    red: number; // Merah
}

export interface StudentAssessmentMetric {
    tercapai: number; // Tercapai
    proses: number; // Proses
    pendampingan: number; // Pendampingan
}

export interface StudentJournalMetric {
    green: number;
    yellow: number;
    red: number;
}

export interface Student {
    id: string;
    id_user?: string;
    name: string;
    nama_lengkap?: string;
    class: string;
    kelas?: string;
    angkatan?: string;
    avatar: string;
    foto_profil?: string;
    identifier?: string;
    nomor_induk?: string;
    username?: string;
    role?: string;
    subject?: string;
    bidang_id?: string;
    kategori_mapping?: KategoriMapping;
    catatan_perkembangan?: string;
    rekomendasi_pengembangan?: string;
    tindak_lanjut_pendampingan?: string;
    updated_by_mentor?: string;
    attendance?: number | null; // Percentage (0-100) or null if no session
    logbook?: StudentLogbookMetric; // Logbook Mandiri Siswa (H/K/M)
    assessment?: StudentAssessmentMetric; // Asesmen KBM Pengajar (T/P/P)
    journal: StudentJournalMetric;
    avgScore?: number | null;
    projectCount: number;
    hasInternship?: boolean;
}

export interface StudentAnalysis {
    category: LearnerCategory;
    reason: string;
    isReadyToHire: boolean;
    readinessScore: number;
}

export interface StudentFilterParams {
    class?: string;
    subject?: string;
    readiness?: 'ready' | 'not_ready' | 'all';
    category?: LearnerCategory | 'all';
    search?: string;
}
