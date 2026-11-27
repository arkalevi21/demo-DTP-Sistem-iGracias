/**
 * Tabel: dtp_info_lomba
 * Kolom: id_lomba, pembuat_id, judul_lomba, tingkat_lomba, deskripsi, poster_url, tanggal_deadline, link_pendaftaran, created_at, updated_at
 */
export interface DtpInfoLomba {
    id_lomba: string;
    id?: string;
    pembuat_id: string;
    judul_lomba: string;
    tingkat_lomba: string;
    deskripsi?: string;
    poster_url?: string;
    tanggal_deadline: string;
    link_pendaftaran?: string;
    created_at?: string;
    updated_at?: string;
}

/**
 * Tabel: dtp_riwayat_prestasi
 * Kolom: id_riwayat, siswa_id, lomba_id, nama_lomba_kustom, tingkat_lomba, capaian_prestasi, file_sertifikat, created_at, updated_at, deleted_at
 */
export interface DtpRiwayatPrestasi {
    id_riwayat: string;
    id?: string;
    siswa_id: string;
    lomba_id?: string | null;
    nama_lomba_kustom?: string | null;
    tingkat_lomba: string;
    capaian_prestasi: string;
    file_sertifikat?: string | null;
    siswa?: {
        id_user?: string;
        nama_lengkap?: string;
        foto_profil?: string;
    };
    lomba?: DtpInfoLomba;
    created_at?: string;
    updated_at?: string;
    deleted_at?: string | null;
}

export interface CompetitionParticipant {
    id: string;
    name: string;
    class: string;
    status: 'Reviewing' | 'Accepted' | 'Rejected' | 'Completed';
    role?: string;
}

export interface Competition {
    id: number | string;
    id_lomba?: string;
    title: string;
    judul_lomba?: string;
    level: string;
    tingkat_lomba?: string;
    deadline: string;
    tanggal_deadline?: string;
    participants: CompetitionParticipant[];
    image: string;
    poster_url?: string;
    tags: string[];
    description?: string;
    deskripsi?: string;
    link_pendaftaran?: string;
    prize?: string;
    status?: 'open' | 'ongoing' | 'completed';
    created_at?: string;
    updated_at?: string;
}

export interface LeaderboardEntry {
    rank: number;
    name: string;
    points: number;
    class: string;
    avatar?: string;
}
