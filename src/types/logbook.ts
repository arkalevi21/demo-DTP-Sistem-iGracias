/**
 * Tabel: dtp_logbook_siswa
 * Kolom: id_logbook, siswa_id, tanggal_kegiatan, ringkasan_aktivitas, status_capaian, link_bukti_karya,
 *        created_at, updated_at, deleted_at
 */
export interface DtpLogbookSiswa {
    id_logbook: string;
    id?: string;
    siswa_id: string;
    tanggal_kegiatan: string;
    ringkasan_aktivitas: string;
    status_capaian: string;
    link_bukti_karya?: string | null;
    siswa?: {
        id_user?: string;
        nama_lengkap?: string;
        foto_profil?: string;
    };
    created_at?: string;
    updated_at?: string;
    deleted_at?: string | null;
}

export interface CreateLogbookPayload {
    tanggal_kegiatan: string;
    ringkasan_aktivitas: string;
    status_capaian: string;
    link_bukti_karya?: string;
}

export interface UpdateLogbookPayload extends Partial<CreateLogbookPayload> {
    id?: string;
}

