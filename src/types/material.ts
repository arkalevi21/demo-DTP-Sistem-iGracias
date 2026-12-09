export type MaterialContentType = 'pdf' | 'video' | 'document' | 'link' | 'file_berkas' | 'tautan_video' | 'url_eksternal';
export type MaterialAttachmentMode = 'file' | 'video' | 'link';
export type TeachingDay = 'Rabu' | 'Kamis';
export type LearnerPace = 'Fast Learner' | 'Moderate' | 'Needs Attention';

export interface MaterialAttachmentInput {
    id_lampiran?: string;
    mode: MaterialAttachmentMode;
    nama_lampiran?: string;
    file?: File | null;
    url?: string;
    existingUrl?: string;
}

/**
 * Tabel: dtp_lampiran_materi
 */
export interface LampiranMateri {
    id_lampiran?: string;
    materi_id?: string;
    nama_lampiran: string;
    tipe_lampiran: string;
    file_path_url: string;
    created_at?: string;
    updated_at?: string;
}

export interface MaterialCompletedStudent {
    id: string;
    name: string;
    class?: string;
    completedAt?: string;
}

/**
 * Tabel: dtp_materi_pembelajaran
 */
export interface Material {
    id_materi?: string;
    id: string; // alias id_materi
    bidang_id?: string;
    pembuat_id?: string;
    tanggal_sesi?: string;
    date: string; // alias tanggal_sesi
    judul_materi?: string;
    title: string; // alias judul_materi
    deskripsi?: string;
    description: string; // alias deskripsi
    latihan_challenge?: string;
    learningMode?: 'teori' | 'praktik';
    progres_siswas_count?: number;
    completedStudents?: MaterialCompletedStudent[];
    is_completed_by_me?: boolean;
    is_visible?: boolean | number;
    dayOfWeek: TeachingDay;
    type: 'Internal' | 'Industrial';
    teacherName: string;
    teacherRole: string;
    subject: string;
    contentUrl: string;
    contentType: MaterialContentType;
    fileName?: string;
    linkUrl?: string;
    lampiran?: LampiranMateri[];
    createdAt: string;
    updatedAt?: string;
    meetingNumber?: number;
}

export type DtpMateriPembelajaran = Material;

export interface ComprehensionScore {
    id: string;
    materialId: string;
    studentId: string;
    studentName: string;
    studentClass: string;
    score: number; // 1-5
    submittedAt: string;
}

export interface CreateMaterialPayload {
    bidang_id?: string;
    judul_materi?: string;
    title: string;
    deskripsi?: string;
    description: string;
    latihan_challenge?: string;
    learningMode?: 'teori' | 'praktik';
    tanggal_sesi?: string;
    date: string;
    dayOfWeek: TeachingDay;
    type: 'Internal' | 'Industrial';
    subject: string;
    contentUrl?: string;
    contentType?: MaterialContentType | string;
    tipe_lampiran?: 'file_berkas' | 'tautan_video' | 'url_eksternal' | string;
    nama_lampiran?: string;
    file?: File | Blob | null;
    url?: string;
    attachments?: MaterialAttachmentInput[];
    isAdmin?: boolean;
    is_visible?: boolean | number;
}
