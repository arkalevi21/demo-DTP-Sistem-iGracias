import { Competition, CompetitionParticipant, LeaderboardEntry, DtpInfoLomba } from '@/types';
import { apiClient, getStorageUrl } from './apiClient';
import { asRecord, extractArray, optStr, RawRecord, str } from '@/utils/apiHelpers';

export interface KlaimPrestasiDTO {
    id_riwayat?: string;
    id?: number | string;
    siswa_id?: string;
    siswa_name?: string;
    siswa_username?: string;
    siswa_class?: string;
    siswa_bidang_id?: string | null;
    siswa_bidang_name?: string;
    siswa?: RawRecord;
    lomba_id?: string | null;
    nama_lomba?: string;
    nama_lomba_kustom?: string;
    tingkat?: string;
    tingkat_lomba?: string;
    capaian?: string;
    capaian_prestasi?: string;
    file_sertifikat?: string | null;
    bukti_sertifikat?: string | null;
    status?: string;
    created_at?: string;
}

const INITIAL_CHALLENGES: Competition[] = [];
const LEADERBOARD: LeaderboardEntry[] = [];

export const competitionService = {
    async getAll(): Promise<Competition[]> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            try {
                const res = await apiClient.get<unknown>('/info-lomba');
                const list = extractArray(res);
                return list.map((item) => {
                    const posterRaw = optStr(item.poster_url) || optStr(item.image);
                    const posterUrl = posterRaw ? getStorageUrl(posterRaw) : '';
                    const rawDeadline = optStr(item.tanggal_deadline) || optStr(item.deadline) || '';
                    const deadline = rawDeadline.includes('T') ? rawDeadline.split('T')[0] : rawDeadline;
                    const idStr = str(item.id_lomba ?? item.id);
                    const level = optStr(item.tingkat_lomba) || optStr(item.level) || 'Nasional';
                    const rawParticipants = item.participants ?? item.peserta;

                    return {
                        id: idStr,
                        id_lomba: idStr,
                        title: optStr(item.judul_lomba) || optStr(item.title) || optStr(item.nama_lomba) || 'Info Lomba',
                        judul_lomba: optStr(item.judul_lomba) || optStr(item.title) || '',
                        level,
                        tingkat_lomba: level,
                        deadline,
                        tanggal_deadline: deadline,
                        participants: Array.isArray(rawParticipants) ? (rawParticipants as CompetitionParticipant[]) : [],
                        image: posterUrl,
                        poster_url: posterUrl,
                        tags: Array.isArray(item.tags) ? (item.tags as string[]) : [level],
                        description: optStr(item.deskripsi) || optStr(item.description) || '',
                        deskripsi: optStr(item.deskripsi) || optStr(item.description) || '',
                        link_pendaftaran: optStr(item.link_pendaftaran) || optStr(item.link) || '',
                    };
                });
            } catch {
                // fallback
            }
        }
        return INITIAL_CHALLENGES;
    },

    async getById(id: number | string): Promise<Competition | null> {
        const list = await this.getAll();
        return list.find((c) => str(c.id) === str(id) || str(c.id_lomba) === str(id)) || null;
    },

    async store(payload: FormData | Partial<DtpInfoLomba> | RawRecord): Promise<RawRecord | unknown> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            const res = await apiClient.post('/info-lomba/store', payload);
            return res.data || res;
        }
        return { success: true };
    },

    async update(id: number | string, payload: FormData | Partial<DtpInfoLomba> | RawRecord): Promise<RawRecord | unknown> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            const res = await apiClient.post(`/info-lomba/update/${id}`, payload);
            return res.data || res;
        }
        return { success: true };
    },

    async delete(id: number | string): Promise<RawRecord | unknown> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            const res = await apiClient.delete(`/info-lomba/delete/${id}`);
            return res.data || res;
        }
        return { success: true };
    },

    async getPrestasiList(): Promise<KlaimPrestasiDTO[]> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            try {
                const res = await apiClient.get<unknown>('/klaim-prestasi');
                const list = extractArray(res);
                return list.map((item) => {
                    const certFile = optStr(item.file_sertifikat) || optStr(item.bukti_sertifikat) || null;
                    const certUrl = certFile ? getStorageUrl(certFile) : null;
                    const siswa = asRecord(item.siswa);
                    const siswaBidang = asRecord(siswa.bidang_kompetensi ?? siswa.bidang);
                    const siswaBidangId =
                        optStr(siswa.bidang_id) ??
                        optStr(siswaBidang.id_bidang) ??
                        optStr(siswaBidang.id) ??
                        null;
                    const siswaBidangName =
                        optStr(siswaBidang.nama_bidang) ||
                        optStr(siswaBidang.name) ||
                        '';
                    const infoLomba = asRecord(item.info_lomba);
                    const lomba = asRecord(item.lomba);
                    const idStr = str(item.id_riwayat ?? item.id);

                    return {
                        id: idStr,
                        id_riwayat: idStr,
                        siswa_id: optStr(item.siswa_id),
                        siswa_name: optStr(siswa.nama_lengkap) || optStr(siswa.name) || 'Siswa DTP',
                        siswa_username: optStr(siswa.username) || '',
                        siswa_class: optStr(siswa.kelas) || optStr(siswa.class) || '',
                        siswa_bidang_id: siswaBidangId,
                        siswa_bidang_name: siswaBidangName,
                        lomba_id: optStr(item.lomba_id) ?? null,
                        nama_lomba:
                            optStr(item.nama_lomba_kustom) ||
                            optStr(infoLomba.judul_lomba) ||
                            optStr(lomba.judul_lomba) ||
                            optStr(item.nama_lomba) ||
                            'Kejuaraan Siswa',
                        nama_lomba_kustom: optStr(item.nama_lomba_kustom) || '',
                        tingkat: optStr(item.tingkat_lomba) || optStr(item.tingkat) || '',
                        tingkat_lomba: optStr(item.tingkat_lomba) || optStr(item.tingkat) || '',
                        capaian: optStr(item.capaian_prestasi) || optStr(item.capaian) || '',
                        capaian_prestasi: optStr(item.capaian_prestasi) || optStr(item.capaian) || '',
                        file_sertifikat: certUrl,
                        bukti_sertifikat: certUrl,
                        created_at: optStr(item.created_at),
                    };
                });
            } catch {
                // fallback
            }
        }
        return [];
    },

    async klaimPrestasi(payload: FormData | KlaimPrestasiDTO | RawRecord): Promise<RawRecord | unknown> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            const res = await apiClient.post('/klaim-prestasi', payload);
            return res.data || res;
        }
        return { success: true, message: 'Prestasi berhasil ditambahkan' };
    },

    async updatePrestasi(id: number | string, payload: FormData | Partial<KlaimPrestasiDTO>): Promise<RawRecord | unknown> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            const res = await apiClient.post(`/klaim-prestasi/${id}`, payload);
            return res.data || res;
        }
        return { success: true };
    },

    async deletePrestasi(id: number | string): Promise<RawRecord | unknown> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            const res = await apiClient.delete(`/klaim-prestasi/${id}`);
            return res.data || res;
        }
        return { success: true };
    },

    async getLeaderboard(): Promise<LeaderboardEntry[]> {
        return LEADERBOARD;
    },

    async registerParticipant(): Promise<boolean> {
        return true;
    }
};
