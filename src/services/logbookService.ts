import { apiClient, authStorage } from './apiClient';
import { extractArray, extractRecord, optStr, RawRecord, str } from '@/utils/apiHelpers';

export interface LogbookEntryDTO {
    id: number | string;
    id_logbook?: string;
    siswa_id?: string;
    materi_id?: string;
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
}

function mapLogbookItem(item: RawRecord): LogbookEntryDTO {
    const idStr = str(item.id_logbook ?? item.id);
    const tanggal = optStr(item.tanggal_kegiatan) || optStr(item.tanggal) || '';
    const kegiatan = optStr(item.ringkasan_aktivitas) || optStr(item.kegiatan) || '';
    return {
        id: idStr,
        id_logbook: idStr,
        siswa_id: optStr(item.siswa_id),
        materi_id: optStr(item.materi_id),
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
    };
}

function normalizeStatusCapaian(raw?: string): 'hijau' | 'kuning' | 'merah' {
    const lower = (raw || '').toLowerCase();
    if (lower.includes('merah') || lower.includes('kendala') || lower === 'red') return 'merah';
    if (lower.includes('kuning') || lower.includes('proses') || lower === 'yellow') return 'kuning';
    return 'hijau';
}

export const logbookService = {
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
                    // fallback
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
                // fallback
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
            created_at: new Date().toISOString(),
        };
    }
};
