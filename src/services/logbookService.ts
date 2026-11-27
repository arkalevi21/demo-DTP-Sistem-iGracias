import { apiClient } from './apiClient';
import { extractArray, extractRecord, optStr, RawRecord, str } from '@/utils/apiHelpers';

export interface LogbookEntryDTO {
    id: number | string;
    id_logbook?: string;
    siswa_id?: string;
    tanggal: string;
    tanggal_kegiatan?: string;
    kegiatan: string;
    ringkasan_aktivitas?: string;
    kendala?: string;
    solusi?: string;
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
        tanggal,
        tanggal_kegiatan: tanggal,
        kegiatan,
        ringkasan_aktivitas: kegiatan,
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
            try {
                const res = await apiClient.get<unknown>('/logbook');
                return extractArray(res).map(mapLogbookItem);
            } catch {
                // fallback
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
        tanggal?: string;
        tanggal_kegiatan?: string;
        kegiatan?: string;
        ringkasan_aktivitas?: string;
        status_capaian?: string;
        link_bukti_karya?: string;
        kendala?: string;
        solusi?: string;
    }): Promise<LogbookEntryDTO> {
        const todayLocalStr = new Date().toLocaleDateString('sv-SE');
        const payloadData = {
            tanggal_kegiatan: payload.tanggal_kegiatan || payload.tanggal || todayLocalStr,
            ringkasan_aktivitas: payload.ringkasan_aktivitas || payload.kegiatan || '',
            status_capaian: normalizeStatusCapaian(payload.status_capaian),
            link_bukti_karya: payload.link_bukti_karya ? payload.link_bukti_karya.trim() : null,
            tanggal: payload.tanggal_kegiatan || payload.tanggal || todayLocalStr,
            kegiatan: payload.ringkasan_aktivitas || payload.kegiatan || '',
        };

        if (process.env.NEXT_PUBLIC_API_URL) {
            const res = await apiClient.post<unknown>('/logbook', payloadData);
            const data = extractRecord(res) || {};
            const idStr = str(data.id_logbook ?? data.id ?? Date.now());
            return {
                id: idStr,
                id_logbook: idStr,
                tanggal: optStr(data.tanggal_kegiatan) || payloadData.tanggal_kegiatan,
                kegiatan: optStr(data.ringkasan_aktivitas) || payloadData.ringkasan_aktivitas,
                status_capaian: optStr(data.status_capaian) || payloadData.status_capaian,
                link_bukti_karya: optStr(data.link_bukti_karya) ?? payloadData.link_bukti_karya,
                created_at: optStr(data.created_at) || new Date().toISOString(),
            };
        }

        return {
            id: Date.now(),
            ...payloadData,
            status_verifikasi: 'menunggu',
            created_at: new Date().toISOString(),
        };
    },

    async update(
        id: string | number,
        payload: {
            tanggal_kegiatan?: string;
            ringkasan_aktivitas?: string;
            status_capaian?: string;
            link_bukti_karya?: string;
        }
    ): Promise<LogbookEntryDTO> {
        const todayLocalStr = new Date().toLocaleDateString('sv-SE');
        const payloadData = {
            tanggal_kegiatan: payload.tanggal_kegiatan || todayLocalStr,
            ringkasan_aktivitas: payload.ringkasan_aktivitas || '',
            status_capaian: normalizeStatusCapaian(payload.status_capaian),
            link_bukti_karya: payload.link_bukti_karya ? payload.link_bukti_karya.trim() : null,
        };

        if (process.env.NEXT_PUBLIC_API_URL) {
            const res = await apiClient.put<unknown>(`/logbook/${id}`, payloadData);
            const data = extractRecord(res) || {};
            const idStr = str(data.id_logbook ?? data.id ?? id);
            return {
                id: idStr,
                id_logbook: idStr,
                tanggal: optStr(data.tanggal_kegiatan) || payloadData.tanggal_kegiatan,
                kegiatan: optStr(data.ringkasan_aktivitas) || payloadData.ringkasan_aktivitas,
                status_capaian: optStr(data.status_capaian) || payloadData.status_capaian,
                link_bukti_karya: optStr(data.link_bukti_karya) ?? payloadData.link_bukti_karya,
                created_at: optStr(data.created_at) || new Date().toISOString(),
            };
        }

        return {
            id,
            ...payloadData,
            tanggal: payloadData.tanggal_kegiatan,
            kegiatan: payloadData.ringkasan_aktivitas,
            status_verifikasi: 'menunggu',
            created_at: new Date().toISOString(),
        };
    }
};
