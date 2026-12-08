import { apiClient } from './apiClient';
import { getJournalStructuredMeta, saveJournalStructuredMeta } from './journalService';
import { JournalStructuredMeta } from '@/types';
import { asRecord, extractArray, optStr, RawRecord, str } from '@/utils/apiHelpers';

export interface SesiMateriSummary {
    id_materi?: string;
    judul_materi?: string;
}

export interface SesiSessionSummary {
    id_sesi?: string;
    topik?: string;
    waktu_mulai?: string;
    waktu_selesai?: string;
    materi?: SesiMateriSummary;
}

export interface SesiKelasStatus {
    id_sesi?: string;
    id?: number | string;
    is_active: boolean;
    sudah_check_in: boolean;
    is_completed_today?: boolean;
    is_teaching_day?: boolean;
    target_day_name?: string;
    current_day_name?: string;
    is_before_hours?: boolean;
    start_time_label?: string;
    current_time_label?: string;
    has_schedule?: boolean;
    has_materials?: boolean;
    can_check_in?: boolean;
    reason_code?: 'ACTIVE_SESSION' | 'COMPLETED_TODAY' | 'NOT_TEACHING_DAY' | 'BEFORE_HOURS' | 'NO_MATERIALS' | 'READY' | string;
    message?: string;
    waktu_check_in?: string;
    waktu_mulai?: string;
    waktu_selesai?: string;
    materi?: SesiMateriSummary;
    completed_session?: SesiSessionSummary;
    data?: SesiSessionSummary;
    materi_id?: number | string;
    topik?: string;
    catatan?: string;
    ringkasan_jurnal?: string;
    rekomendasi_berikutnya?: string;
    total_siswa?: number;
    hadir_count?: number;
    foto_dokumentasi?: string;
    status_validasi?: 'menunggu' | 'disetujui' | 'perlu_revisi' | string;
    catatan_validasi?: string;
    pengajar_nama?: string;
    theoryActivities?: string;
    practiceActivities?: string;
    challenges?: string;
    followUpStatus?: JournalStructuredMeta['followUpStatus'];
    presensi?: RawRecord[];
    [key: string]: unknown;
}

export interface SiswaSesiItem {
    id: number | string;
    id_user?: string;
    siswa_id?: string;
    name: string;
    nama_lengkap?: string;
    identifier?: string;
    username?: string;
    class?: string;
    kelas?: string;
    status_kehadiran?: 'hadir' | 'izin' | 'sakit' | 'alpa';
    capaian_kompetensi?: string;
    status_portofolio?: string;
    is_kandidat_lomba?: boolean;
    is_perlu_recovery?: boolean;
    flag?: 'green' | 'yellow' | 'red';
    catatan?: string;
    komentar?: string;
}

export interface OpsiMateriItem {
    id: number | string;
    id_materi?: string;
    judul: string;
    judul_materi?: string;
    deskripsi?: string;
    bidang?: string;
    bidang_id?: string;
    tanggal_sesi?: string;
    date?: string;
    dayOfWeek?: 'Rabu' | 'Kamis';
    type?: 'Internal' | 'Industrial';
}

export const sesiBelajarService = {
    async statusHariIni(): Promise<SesiKelasStatus> {
        const realDay = new Date().getDay();
        const isRealTeachingDay = realDay === 3 || realDay === 4;

        if (process.env.NEXT_PUBLIC_API_URL) {
            try {
                const res = asRecord(await apiClient.get<RawRecord>('/sesi-kelas/status-hari-ini'));
                const inner = res.data ? asRecord(res.data) : res;
                const hasActive = Boolean(
                    res.has_active_session ||
                    res.is_active ||
                    inner.status_sesi === 'aktif' ||
                    inner.status_sesi === 'berlangsung'
                );
                const hasCheckedIn = Boolean(hasActive || inner.waktu_mulai || inner.waktu_check_in);
                const isCompletedToday = Boolean(res.is_completed_today || inner.status_sesi === 'selesai');
                const innerMateri = asRecord(inner.materi);
                const innerPengajar = asRecord(inner.pengajar);
                const presensiArr = Array.isArray(inner.presensi) ? inner.presensi.map(asRecord) : [];
                const resolvedSesiId = optStr(inner.id_sesi) || optStr(inner.id);
                const localMeta = resolvedSesiId ? getJournalStructuredMeta(resolvedSesiId) : null;

                return {
                    id_sesi: resolvedSesiId,
                    id: resolvedSesiId,
                    is_active: hasActive,
                    sudah_check_in: hasCheckedIn,
                    is_completed_today: isCompletedToday,
                    is_teaching_day: res.is_teaching_day !== undefined ? Boolean(res.is_teaching_day) : isRealTeachingDay,
                    target_day_name: optStr(res.target_day_name) || (realDay === 4 ? 'Kamis' : 'Rabu'),
                    current_day_name: optStr(res.current_day_name),
                    is_before_hours: Boolean(res.is_before_hours),
                    start_time_label: optStr(res.start_time_label) || '13:00 WIB',
                    current_time_label: optStr(res.current_time_label),
                    has_schedule: res.has_schedule !== undefined ? Boolean(res.has_schedule) : true,
                    has_materials: res.has_materials !== undefined ? Boolean(res.has_materials) : true,
                    can_check_in: res.can_check_in !== undefined ? Boolean(res.can_check_in) : (!isCompletedToday && !hasActive),
                    reason_code: optStr(res.reason_code) || (hasActive ? 'ACTIVE_SESSION' : isCompletedToday ? 'COMPLETED_TODAY' : 'READY'),
                    message: optStr(res.message),
                    waktu_check_in: optStr(inner.waktu_mulai) || optStr(inner.waktu_check_in),
                    waktu_mulai: optStr(inner.waktu_mulai),
                    waktu_selesai: optStr(inner.waktu_selesai),
                    materi: innerMateri.judul_materi
                        ? {
                              id_materi: optStr(innerMateri.id_materi),
                              judul_materi: optStr(innerMateri.judul_materi),
                          }
                        : undefined,
                    completed_session: isCompletedToday
                        ? {
                              id_sesi: optStr(inner.id_sesi) || optStr(inner.id),
                              topik: optStr(inner.topik),
                              waktu_mulai: optStr(inner.waktu_mulai),
                              waktu_selesai: optStr(inner.waktu_selesai),
                              materi: innerMateri.judul_materi
                                  ? {
                                        id_materi: optStr(innerMateri.id_materi),
                                        judul_materi: optStr(innerMateri.judul_materi),
                                    }
                                  : undefined,
                          }
                        : undefined,
                    materi_id: optStr(inner.materi_id),
                    topik: optStr(innerMateri.judul_materi) || optStr(inner.topik),
                    ringkasan_jurnal: optStr(inner.ringkasan_jurnal) || optStr(inner.catatan),
                    catatan: optStr(inner.ringkasan_jurnal) || optStr(inner.catatan),
                    rekomendasi_berikutnya: optStr(inner.rekomendasi_berikutnya),
                    total_siswa: Number(inner.total_siswa ?? presensiArr.length),
                    hadir_count: Number(inner.hadir_count ?? 0),
                    foto_dokumentasi: optStr(inner.foto_dokumentasi),
                    status_validasi: optStr(inner.status_validasi) || 'menunggu',
                    catatan_validasi: optStr(inner.catatan_validasi),
                    pengajar_nama: optStr(innerPengajar.nama_lengkap) || optStr(innerPengajar.name) || optStr(inner.nama_pengajar),
                    theoryActivities: optStr(inner.aktivitas_teori) || localMeta?.theoryActivities,
                    practiceActivities: optStr(inner.aktivitas_praktik) || localMeta?.practiceActivities,
                    challenges: optStr(inner.kendala_pembelajaran) || localMeta?.challenges,
                    followUpStatus:
                        (optStr(inner.status_tindak_lanjut) as JournalStructuredMeta['followUpStatus']) ||
                        localMeta?.followUpStatus,
                    presensi: presensiArr,
                };
            } catch {
                // fallback
            }
        }
        return {
            is_active: false,
            sudah_check_in: false,
            is_completed_today: false,
            is_teaching_day: isRealTeachingDay,
            target_day_name: realDay === 4 ? 'Kamis' : 'Rabu',
            is_before_hours: false,
            start_time_label: '13:00 WIB',
            has_schedule: isRealTeachingDay,
            has_materials: true,
            can_check_in: isRealTeachingDay,
            reason_code: isRealTeachingDay ? 'READY' : 'NOT_TEACHING_DAY',
        };
    },

    async checkIn(payload?: { bidang_id?: number | string; materi_id?: number | string; force?: boolean }): Promise<RawRecord | unknown> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            const res = await apiClient.post('/sesi-kelas/check-in', payload || {});
            return res.data || res;
        }
        return { success: true, message: 'Check-in sesi kelas berhasil diproses' };
    },

    async getDaftarSiswa(sesiId?: number | string): Promise<SiswaSesiItem[]> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            try {
                const query = sesiId ? `?sesi_id=${sesiId}` : '';
                const res = await apiClient.get<unknown>(`/sesi-kelas/daftar-siswa${query}`);
                const list = extractArray(res);
                return list.map((s) => {
                    const idVal = str(s.id_user ?? s.id);
                    const rawFlag = optStr(s.flag);
                    const computedFlag: 'green' | 'yellow' | 'red' =
                        rawFlag === 'green' || rawFlag === 'yellow' || rawFlag === 'red'
                            ? rawFlag
                            : Boolean(s.is_kandidat_lomba)
                            ? 'green'
                            : Boolean(s.is_perlu_recovery)
                            ? 'red'
                            : 'yellow';
                    return {
                        id: idVal,
                        id_user: idVal,
                        siswa_id: idVal,
                        name: optStr(s.nama_lengkap) || optStr(s.name) || 'Siswa DTP',
                        nama_lengkap: optStr(s.nama_lengkap) || optStr(s.name),
                        identifier: optStr(s.username) || optStr(s.identifier) || '-',
                        username: optStr(s.username),
                        class: optStr(s.kelas) || optStr(s.class) || 'XI DTP',
                        kelas: optStr(s.kelas) || optStr(s.class),
                        status_kehadiran: (optStr(s.status_kehadiran) || 'hadir') as SiswaSesiItem['status_kehadiran'],
                        flag: computedFlag,
                        capaian_kompetensi: optStr(s.capaian_kompetensi) || 'Kompeten',
                        status_portofolio: optStr(s.status_portofolio) || 'Dalam Pengerjaan',
                        is_kandidat_lomba: Boolean(s.is_kandidat_lomba),
                        is_perlu_recovery: Boolean(s.is_perlu_recovery),
                        catatan: optStr(s.catatan) || optStr(s.komentar) || '',
                        komentar: optStr(s.komentar) || optStr(s.catatan) || '',
                    };
                });
            } catch {
                // fallback
            }
        }
        return [];
    },

    async getOpsiMateri(): Promise<OpsiMateriItem[]> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            try {
                const res = await apiClient.get<unknown>('/sesi-kelas/opsi-materi');
                const list = extractArray(res);
                return list.map((m) => {
                    const bidang = asRecord(m.bidang);
                    const idVal = str(m.id_materi ?? m.id);
                    const judulVal = optStr(m.judul_materi) || optStr(m.judul) || optStr(m.title) || 'Materi';
                    return {
                        id: idVal,
                        id_materi: idVal,
                        judul: judulVal,
                        judul_materi: judulVal,
                        deskripsi: optStr(m.deskripsi) || optStr(m.description) || '',
                        bidang: optStr(bidang.nama_bidang) || optStr(m.bidang) || '',
                        bidang_id: optStr(m.bidang_id),
                        tanggal_sesi: optStr(m.tanggal_sesi) || optStr(m.date),
                        date: optStr(m.tanggal_sesi) || optStr(m.date),
                        dayOfWeek: optStr(m.dayOfWeek) as OpsiMateriItem['dayOfWeek'],
                        type: optStr(m.type) as OpsiMateriItem['type'],
                    };
                });
            } catch {
                // fallback
            }
        }
        return [];
    },

    async simpanPresensiItem(
        sesiId: number | string,
        payload: {
            siswa_id: number | string;
            status_kehadiran: 'hadir' | 'izin' | 'sakit' | 'alfa';
            catatan?: string;
            is_terlambat?: boolean;
            menit_terlambat?: number;
        }
    ): Promise<RawRecord | unknown> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            const res = await apiClient.post<RawRecord>(`/sesi-kelas/${sesiId}/presensi-siswa`, {
                siswa_id: payload.siswa_id,
                status_kehadiran: payload.status_kehadiran,
                catatan: payload.catatan || null,
                ...(payload.is_terlambat !== undefined ? { is_terlambat: payload.is_terlambat } : {}),
                ...(payload.menit_terlambat !== undefined ? { menit_terlambat: payload.menit_terlambat } : {}),
            });
            return res?.data || res;
        }
        return { success: true };
    },

    async simpanJournal(
        sesiId: number | string,
        payload: {
            topik?: string;
            ringkasan_jurnal?: string;
            catatan?: string;
            materi_id?: number | string | null;
            rekomendasi_berikutnya?: string;
            theoryActivities?: string;
            practiceActivities?: string;
            challenges?: string;
            followUpStatus?: JournalStructuredMeta['followUpStatus'];
            foto_dokumentasi?: File | string | null;
            presensi?: Array<{
                siswa_id: number | string;
                status_kehadiran: 'hadir' | 'izin' | 'sakit' | 'alfa';
                catatan?: string;
                is_terlambat?: boolean;
                menit_terlambat?: number;
            }>;
            finalisasi?: boolean;
        }
    ): Promise<RawRecord | unknown> {
        saveJournalStructuredMeta(String(sesiId), {
            theoryActivities: payload.theoryActivities,
            practiceActivities: payload.practiceActivities,
            challenges: payload.challenges,
            followUpStatus: payload.followUpStatus,
        });
        if (process.env.NEXT_PUBLIC_API_URL) {
            if (payload.foto_dokumentasi instanceof File) {
                const formData = new FormData();
                if (payload.materi_id) {
                    formData.append('materi_id', String(payload.materi_id));
                }
                const ringkasan = payload.ringkasan_jurnal || payload.catatan || payload.topik || '';
                if (ringkasan) {
                    formData.append('ringkasan_jurnal', ringkasan);
                }
                if (payload.rekomendasi_berikutnya) {
                    formData.append('rekomendasi_berikutnya', payload.rekomendasi_berikutnya);
                }
                if (payload.theoryActivities) {
                    formData.append('aktivitas_teori', payload.theoryActivities);
                }
                if (payload.practiceActivities) {
                    formData.append('aktivitas_praktik', payload.practiceActivities);
                }
                if (payload.challenges) {
                    formData.append('kendala_pembelajaran', payload.challenges);
                }
                if (payload.followUpStatus) {
                    formData.append('status_tindak_lanjut', payload.followUpStatus);
                }
                formData.append('foto_dokumentasi', payload.foto_dokumentasi);
                if (payload.finalisasi) {
                    formData.append('finalisasi', '1');
                }
                if (payload.presensi && payload.presensi.length > 0) {
                    payload.presensi.forEach((p, idx) => {
                        formData.append(`presensi[${idx}][siswa_id]`, String(p.siswa_id));
                        formData.append(`presensi[${idx}][status_kehadiran]`, p.status_kehadiran);
                        if (p.catatan) {
                            formData.append(`presensi[${idx}][catatan]`, p.catatan);
                        }
                        if (p.is_terlambat !== undefined) {
                            formData.append(`presensi[${idx}][is_terlambat]`, p.is_terlambat ? '1' : '0');
                        }
                        if (p.menit_terlambat !== undefined) {
                            formData.append(`presensi[${idx}][menit_terlambat]`, String(p.menit_terlambat));
                        }
                    });
                }
                const res = await apiClient.post(`/sesi-kelas/${sesiId}/simpan-journal`, formData);
                return res.data || res;
            }

            const jsonPayload = {
                materi_id: payload.materi_id || undefined,
                ringkasan_jurnal: payload.ringkasan_jurnal || payload.catatan || payload.topik || '',
                rekomendasi_berikutnya: payload.rekomendasi_berikutnya || undefined,
                aktivitas_teori: payload.theoryActivities || undefined,
                aktivitas_praktik: payload.practiceActivities || undefined,
                kendala_pembelajaran: payload.challenges || undefined,
                status_tindak_lanjut: payload.followUpStatus || undefined,
                finalisasi: Boolean(payload.finalisasi),
                presensi: (payload.presensi || []).map((p) => ({
                    siswa_id: p.siswa_id,
                    status_kehadiran: p.status_kehadiran,
                    catatan: p.catatan || undefined,
                    ...(p.is_terlambat !== undefined ? { is_terlambat: p.is_terlambat } : {}),
                    ...(p.menit_terlambat !== undefined ? { menit_terlambat: p.menit_terlambat } : {}),
                })),
            };
            const res = await apiClient.post(`/sesi-kelas/${sesiId}/simpan-journal`, jsonPayload);
            return res.data || res;
        }
        return { success: true };
    },

    async getRiwayatSesi(): Promise<RawRecord[]> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            try {
                const res = await apiClient.get<unknown>('/sesi-kelas/riwayat');
                return extractArray(res);
            } catch {
                // fallback
            }
        }
        return [];
    },

    async akhiriKelas(sesiId: number | string, payload?: RawRecord): Promise<RawRecord | unknown> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            const res = await apiClient.post(`/sesi-kelas/${sesiId}/akhiri-kelas`, payload || {});
            return res.data || res;
        }
        return { success: true };
    },

    async getJurnalAsesmen(): Promise<RawRecord[]> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            try {
                const res = await apiClient.get<unknown>('/jurnal-asesmen');
                return extractArray(res);
            } catch {
                // fallback
            }
        }
        return [];
    },

    async simpanJurnalAsesmen(
        id_sesi: number | string,
        payload: {
            siswa: Array<{
                siswa_id: number | string;
                status_kehadiran?: string;
                capaian_kompetensi?: string;
                status_portofolio?: string;
                is_kandidat_lomba?: boolean | number;
                is_perlu_recovery?: boolean | number;
                flag?: 'green' | 'yellow' | 'red';
                catatan?: string;
                komentar?: string;
            }>;
        }
    ): Promise<RawRecord | unknown> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            let failedCount = 0;
            let lastError: unknown = null;
            for (const item of payload.siswa) {
                const rawCapaian = (item.capaian_kompetensi || '').toLowerCase();
                const capaianBackend =
                    rawCapaian.includes('tercapai') || rawCapaian.includes('kompeten') || item.flag === 'green'
                        ? 'tercapai'
                        : rawCapaian.includes('pendampingan') || rawCapaian.includes('bimbingan') || item.flag === 'red'
                        ? 'pendampingan'
                        : 'proses';

                const rawPorto = (item.status_portofolio || '').toLowerCase();
                const portoBackend =
                    rawPorto.includes('selesai') || rawPorto.includes('completed')
                        ? 'selesai'
                        : rawPorto.includes('belum') || rawPorto.includes('not')
                        ? 'belum'
                        : 'proses';

                const body = {
                    sesi_id: id_sesi,
                    siswa_id: item.siswa_id,
                    capaian_kompetensi: capaianBackend,
                    status_portofolio: portoBackend,
                    is_kandidat_lomba: Boolean(item.is_kandidat_lomba ?? item.flag === 'green'),
                    is_perlu_recovery: Boolean(item.is_perlu_recovery ?? item.flag === 'red'),
                    komentar: item.komentar || item.catatan || '',
                };
                try {
                    await apiClient.post(`/sesi-kelas/${id_sesi}/jurnal-asesmen`, body);
                } catch (err) {
                    failedCount++;
                    lastError = err;
                }
            }
            if (failedCount > 0) {
                if (failedCount === payload.siswa.length && lastError instanceof Error) {
                    throw lastError;
                }
                throw new Error(`${failedCount} dari ${payload.siswa.length} data asesmen siswa gagal disimpan ke server.`);
            }
            return { success: true };
        }
        return { success: true };
    }
};
