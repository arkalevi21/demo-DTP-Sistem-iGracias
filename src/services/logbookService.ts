import { apiClient, authStorage } from './apiClient';
import { asRecord, extractArray, extractRecord, optStr, RawRecord, str } from '@/utils/apiHelpers';

export interface LogbookSessionStatusDTO {
    is_open: boolean;
    reason_code: 'OPEN' | 'WINDOW_EXPIRED' | 'NO_SESSION';
    window_hours: number;
    session_date: string | null;
    started_at: string | null;
    deadline_at: string | null;
    remaining_seconds: number;
    open_dates: string[];
    sesi: {
        id_sesi: string;
        status_sesi: string;
        waktu_mulai: string;
        waktu_selesai?: string | null;
        materi_id?: string | null;
        materi?: {
            id_materi?: string;
            judul_materi?: string;
            tanggal_sesi?: string;
        } | null;
        pengajar?: {
            id_user?: string;
            nama_lengkap?: string;
            role?: string;
        } | null;
    } | null;
}

export interface LogbookEntryDTO {
    id: number | string;
    id_logbook?: string;
    siswa_id?: string;
    materi_id?: string;
    materi_judul?: string;
    tanggal: string;
    tanggal_kegiatan?: string;
    kegiatan: string;
    ringkasan_aktivitas?: string;
    kendala?: string;
    solusi?: string;
    refleksi?: string;
    tindak_lanjut?: string;
    status_capaian?: string;
    status_verifikasi?: string;
    link_bukti_karya?: string | null;
    catatan_mentor?: string;
    created_at?: string;
    updated_at?: string;
}

function mapLogbookItem(item: RawRecord): LogbookEntryDTO {
    const idStr = str(item.id_logbook ?? item.id);
    const tanggal = optStr(item.tanggal_kegiatan) || optStr(item.tanggal) || '';
    const kegiatan = optStr(item.ringkasan_aktivitas) || optStr(item.kegiatan) || '';
    const nestedMateri = asRecord(item.materi);
    return {
        id: idStr,
        id_logbook: idStr,
        siswa_id: optStr(item.siswa_id),
        materi_id: optStr(item.materi_id) || optStr(nestedMateri.id_materi),
        materi_judul: optStr(nestedMateri.judul_materi) || optStr(item.materi_judul),
        tanggal,
        tanggal_kegiatan: tanggal,
        kegiatan,
        ringkasan_aktivitas: kegiatan,
        kendala: optStr(item.kendala),
        solusi: optStr(item.solusi),
        refleksi: optStr(item.refleksi),
        status_capaian: optStr(item.status_capaian) || optStr(item.status_verifikasi) || 'Dalam Proses',
        status_verifikasi: optStr(item.status_capaian) || optStr(item.status_verifikasi) || 'menunggu',
        link_bukti_karya: optStr(item.link_bukti_karya) || optStr(item.link) || '',
        created_at: optStr(item.created_at),
        updated_at: optStr(item.updated_at),
    };
}

function normalizeStatusCapaian(raw?: string): 'hijau' | 'kuning' | 'merah' {
    const lower = (raw || '').toLowerCase();
    if (lower.includes('merah') || lower.includes('kendala') || lower === 'red') return 'merah';
    if (lower.includes('kuning') || lower.includes('proses') || lower === 'yellow') return 'kuning';
    return 'hijau';
}

export const logbookService = {
    async getSessionStatus(): Promise<LogbookSessionStatusDTO> {
        const emptyStatus: LogbookSessionStatusDTO = {
            is_open: false,
            reason_code: 'NO_SESSION',
            window_hours: 24,
            session_date: null,
            started_at: null,
            deadline_at: null,
            remaining_seconds: 0,
            open_dates: [],
            sesi: null,
        };
        if (process.env.NEXT_PUBLIC_API_URL) {
            try {
                const res = await apiClient.get<unknown>('/logbook/status-sesi');
                const data = extractRecord(res);
                if (data) {
                    const sesiRec = asRecord(data.sesi);
                    const hasSesi = Object.keys(sesiRec).length > 0;
                    const pengajarRec = asRecord(sesiRec.pengajar);
                    const materiRec = asRecord(sesiRec.materi);
                    return {
                        is_open: Boolean(data.is_open),
                        reason_code:
                            data.reason_code === 'OPEN' || data.reason_code === 'WINDOW_EXPIRED'
                                ? data.reason_code
                                : 'NO_SESSION',
                        window_hours: typeof data.window_hours === 'number' ? data.window_hours : 24,
                        session_date: optStr(data.session_date) || null,
                        started_at: optStr(data.started_at) || null,
                        deadline_at: optStr(data.deadline_at) || null,
                        remaining_seconds: typeof data.remaining_seconds === 'number' ? data.remaining_seconds : 0,
                        open_dates: Array.isArray(data.open_dates)
                            ? data.open_dates.filter((d): d is string => typeof d === 'string')
                            : [],
                        sesi: hasSesi
                            ? {
                                  id_sesi: str(sesiRec.id_sesi),
                                  status_sesi: optStr(sesiRec.status_sesi) || 'aktif',
                                  waktu_mulai: optStr(sesiRec.waktu_mulai) || '',
                                  waktu_selesai: optStr(sesiRec.waktu_selesai) || null,
                                  materi_id: optStr(sesiRec.materi_id) || null,
                                  materi: Object.keys(materiRec).length > 0
                                      ? {
                                            id_materi: optStr(materiRec.id_materi),
                                            judul_materi: optStr(materiRec.judul_materi),
                                            tanggal_sesi: optStr(materiRec.tanggal_sesi),
                                        }
                                      : null,
                                  pengajar: Object.keys(pengajarRec).length > 0
                                      ? {
                                            id_user: optStr(pengajarRec.id_user),
                                            nama_lengkap: optStr(pengajarRec.nama_lengkap),
                                            role: optStr(pengajarRec.role),
                                        }
                                      : null,
                              }
                            : null,
                    };
                }
            } catch {
            }
        }
        return emptyStatus;
    },

    async getAll(): Promise<LogbookEntryDTO[]> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            const role = String(authStorage.getUser()?.role || '').toLowerCase();
            const isStudent = role === 'student' || role === 'siswa';
            const primaryEndpoint = isStudent ? '/logbook' : '/jurnal-asesmen';
            const fallbackEndpoint = isStudent ? '/jurnal-asesmen' : '/logbook';
            try {
                const res = await apiClient.get<unknown>(primaryEndpoint);
                return extractArray(res).map(mapLogbookItem);
            } catch {
                try {
                    const fallbackRes = await apiClient.get<unknown>(fallbackEndpoint);
                    return extractArray(fallbackRes).map(mapLogbookItem);
                } catch {
                }
            }
        }
        return [];
    },

    async getById(id: number | string): Promise<LogbookEntryDTO | null> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            try {
                const res = await apiClient.get<unknown>(`/logbook/${id}`);
                const item = extractRecord(res);
                return item ? mapLogbookItem(item) : null;
            } catch {
            }
        }
        return null;
    },

    async store(payload: {
        materi_id?: string | null;
        tanggal?: string;
        tanggal_kegiatan?: string;
        kegiatan?: string;
        ringkasan_aktivitas?: string;
        status_capaian?: string;
        link_bukti_karya?: string;
        bukti_file?: File | null;
        kendala?: string;
        solusi?: string;
        refleksi?: string;
    }): Promise<LogbookEntryDTO> {
        const todayLocalStr = new Date().toLocaleDateString('sv-SE');
        const payloadData = {
            ...(payload.materi_id ? { materi_id: payload.materi_id } : {}),
            tanggal_kegiatan: payload.tanggal_kegiatan || payload.tanggal || todayLocalStr,
            ringkasan_aktivitas: payload.ringkasan_aktivitas || payload.kegiatan || '',
            kendala: payload.kendala || null,
            solusi: payload.solusi || null,
            refleksi: payload.refleksi || null,
            status_capaian: normalizeStatusCapaian(payload.status_capaian),
            link_bukti_karya: payload.link_bukti_karya ? payload.link_bukti_karya.trim() : null,
            tanggal: payload.tanggal_kegiatan || payload.tanggal || todayLocalStr,
            kegiatan: payload.ringkasan_aktivitas || payload.kegiatan || '',
        };

        if (process.env.NEXT_PUBLIC_API_URL) {
            let body: FormData | typeof payloadData = payloadData;
            if (payload.bukti_file instanceof File) {
                const fd = new FormData();
                if (payload.materi_id) fd.append('materi_id', payload.materi_id);
                fd.append('tanggal_kegiatan', payloadData.tanggal_kegiatan);
                fd.append('ringkasan_aktivitas', payloadData.ringkasan_aktivitas);
                fd.append('status_capaian', payloadData.status_capaian);
                if (payloadData.kendala) fd.append('kendala', payloadData.kendala);
                if (payloadData.solusi) fd.append('solusi', payloadData.solusi);
                if (payloadData.refleksi) fd.append('refleksi', payloadData.refleksi);
                if (payloadData.link_bukti_karya) fd.append('link_bukti_karya', payloadData.link_bukti_karya);
                fd.append('bukti_file', payload.bukti_file);
                body = fd;
            }
            const res = await apiClient.post<unknown>('/logbook', body);
            const data = extractRecord(res) || {};
            return mapLogbookItem({ ...payloadData, ...data });
        }

        return {
            id: Date.now(),
            ...payloadData,
            kendala: payloadData.kendala ?? undefined,
            solusi: payloadData.solusi ?? undefined,
            refleksi: payloadData.refleksi ?? undefined,
            status_verifikasi: 'menunggu',
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
        };
    },

    async update(
        id: string | number,
        payload: {
            materi_id?: string | null;
            tanggal_kegiatan?: string;
            ringkasan_aktivitas?: string;
            kendala?: string;
            solusi?: string;
            refleksi?: string;
            status_capaian?: string;
            link_bukti_karya?: string;
            bukti_file?: File | null;
        }
    ): Promise<LogbookEntryDTO> {
        const todayLocalStr = new Date().toLocaleDateString('sv-SE');
        const payloadData = {
            ...(payload.materi_id ? { materi_id: payload.materi_id } : {}),
            tanggal_kegiatan: payload.tanggal_kegiatan || todayLocalStr,
            ringkasan_aktivitas: payload.ringkasan_aktivitas || '',
            kendala: payload.kendala || null,
            solusi: payload.solusi || null,
            refleksi: payload.refleksi || null,
            status_capaian: normalizeStatusCapaian(payload.status_capaian),
            link_bukti_karya: payload.link_bukti_karya ? payload.link_bukti_karya.trim() : null,
        };

        if (process.env.NEXT_PUBLIC_API_URL) {
            let res: unknown;
            if (payload.bukti_file instanceof File) {
                const fd = new FormData();
                fd.append('_method', 'PUT');
                if (payload.materi_id) fd.append('materi_id', payload.materi_id);
                fd.append('tanggal_kegiatan', payloadData.tanggal_kegiatan);
                fd.append('ringkasan_aktivitas', payloadData.ringkasan_aktivitas);
                fd.append('status_capaian', payloadData.status_capaian);
                if (payloadData.kendala) fd.append('kendala', payloadData.kendala);
                if (payloadData.solusi) fd.append('solusi', payloadData.solusi);
                if (payloadData.refleksi) fd.append('refleksi', payloadData.refleksi);
                if (payloadData.link_bukti_karya) fd.append('link_bukti_karya', payloadData.link_bukti_karya);
                fd.append('bukti_file', payload.bukti_file);
                res = await apiClient.post<unknown>(`/logbook/${id}`, fd);
            } else {
                res = await apiClient.put<unknown>(`/logbook/${id}`, payloadData);
            }
            const data = extractRecord(res) || {};
            return mapLogbookItem({ ...payloadData, ...data, id });
        }

        return {
            id,
            ...payloadData,
            kendala: payloadData.kendala ?? undefined,
            solusi: payloadData.solusi ?? undefined,
            refleksi: payloadData.refleksi ?? undefined,
            tanggal: payloadData.tanggal_kegiatan,
            kegiatan: payloadData.ringkasan_aktivitas,
            status_verifikasi: 'menunggu',
            updated_at: new Date().toISOString(),
        };
    }
};
