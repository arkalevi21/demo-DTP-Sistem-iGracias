import { apiClient } from './apiClient';
import { asRecord, extractArray, optStr, type RawRecord, str } from '@/utils/apiHelpers';
import { getDemoSimulatedDay, isDemoModeFlag } from '@/utils/demoSchedule';

const BACKEND_DAY_NAMES = ['minggu', 'senin', 'selasa', 'rabu', 'kamis', 'jumat', 'sabtu'] as const;

function resolveBackendSimParams(): { simulasi_hari: string; simulasi_jam: string } | null {
    if (!isDemoModeFlag()) return null;
    const simDay = getDemoSimulatedDay();
    if (simDay === 'rabu' || simDay === 'kamis') {
        return { simulasi_hari: simDay, simulasi_jam: '13:30' };
    }
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    return {
        simulasi_hari: BACKEND_DAY_NAMES[now.getDay()] ?? 'senin',
        simulasi_jam: `${hh}:${mm}`,
    };
}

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
    pengajar_nama?: string;
    theoryActivities?: string;
    practiceActivities?: string;
    challenges?: string;
    presensi?: RawRecord[];
    jurnal_asesmen?: RawRecord[];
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
            const simParams = resolveBackendSimParams();
            const simQuery = simParams
                ? `?simulasi_hari=${encodeURIComponent(simParams.simulasi_hari)}&simulasi_jam=${encodeURIComponent(simParams.simulasi_jam)}`
                : '';
            const res = asRecord(await apiClient.get<RawRecord>(`/sesi-kelas/status-hari-ini${simQuery}`));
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
                const jurnalAsesmenArr = Array.isArray(inner.jurnal_asesmen) ? inner.jurnal_asesmen.map(asRecord) : [];
                const resolvedSesiId = optStr(inner.id_sesi) || optStr(inner.id);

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
                pengajar_nama: optStr(innerPengajar.nama_lengkap) || optStr(innerPengajar.name) || optStr(inner.nama_pengajar),
                theoryActivities: optStr(inner.aktivitas_teori) || undefined,
                practiceActivities: optStr(inner.aktivitas_praktik) || undefined,
                challenges: optStr(inner.kendala_pembelajaran) || undefined,
                presensi: presensiArr,
                jurnal_asesmen: jurnalAsesmenArr,
            };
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
            const simDay = getDemoSimulatedDay();
            const simParams = resolveBackendSimParams();
            const query = simParams
                ? `?simulasi_hari=${encodeURIComponent(simParams.simulasi_hari)}&simulasi_jam=${encodeURIComponent(simParams.simulasi_jam)}`
                : '';
            const body = {
                ...(payload || {}),
                force: simDay !== 'auto' ? Boolean(payload?.force) : false,
            };
            const res = await apiClient.post(`/sesi-kelas/check-in${query}`, body);
            return res.data || res;
        }
        return { success: true, message: 'Check-in sesi kelas berhasil diproses' };
    },

    async getDaftarSiswa(sesiId?: number | string): Promise<SiswaSesiItem[]> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            const query = sesiId ? `?sesi_id=${sesiId}` : '';
            const res = await apiClient.get<unknown>(`/sesi-kelas/daftar-siswa${query}`);
            const list = extractArray(res);
            return list.map((s) => {
                const idVal = str(s.id_user ?? s.id);
                const rawFlag = optStr(s.flag);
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
                    flag: rawFlag === 'green' || rawFlag === 'yellow' || rawFlag === 'red' ? rawFlag : undefined,
                    capaian_kompetensi: optStr(s.capaian_kompetensi),
                    status_portofolio: optStr(s.status_portofolio),
                    is_kandidat_lomba: Boolean(s.is_kandidat_lomba),
                    is_perlu_recovery: Boolean(s.is_perlu_recovery),
                    catatan: optStr(s.catatan) || optStr(s.komentar) || '',
                    komentar: optStr(s.komentar) || optStr(s.catatan) || '',
                };
            });
        }
        return [];
    },

    async getOpsiMateri(): Promise<OpsiMateriItem[]> {
        if (process.env.NEXT_PUBLIC_API_URL) {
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
            const res = await apiClient.get<unknown>('/sesi-kelas/riwayat');
            return extractArray(res);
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

    async simpanPresensiBatch(
        id_sesi: number | string,
        items: Array<{
            siswa_id: number | string;
            status_kehadiran: 'hadir' | 'izin' | 'sakit' | 'alfa';
            catatan?: string;
        }>
    ): Promise<RawRecord | unknown> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            if (items.length === 0) return { success: true };
            try {
                return await apiClient.post(`/sesi-kelas/${id_sesi}/presensi-siswa/batch`, { items });
            } catch (err) {
                const status = (err as { status?: number })?.status;
                if (status === 404 || status === 405) {
                    return Promise.all(
                        items.map((item) => sesiBelajarService.simpanPresensiItem(id_sesi, item))
                    );
                }
                throw err;
            }
        }
        return { success: true };
    },

    async getJurnalAsesmen(): Promise<RawRecord[]> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            const res = await apiClient.get<unknown>('/jurnal-asesmen');
            return extractArray(res);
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
            if (payload.siswa.length === 0) {
                return { success: true, total: 0, saved: 0 };
            }

            const CONCURRENCY = 5;
            let failedCount = 0;
            let firstError: unknown = null;

            for (let i = 0; i < payload.siswa.length; i += CONCURRENCY) {
                const chunk = payload.siswa.slice(i, i + CONCURRENCY);
                const settled = await Promise.allSettled(
                    chunk.map((item) => {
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
                        return apiClient.post(`/sesi-kelas/${id_sesi}/jurnal-asesmen`, body);
                    })
                );

                settled.forEach((result) => {
                    if (result.status === 'rejected') {
                        failedCount++;
                        if (!firstError) {
                            firstError = result.reason;
                        }
                    }
                });
            }

            if (failedCount > 0) {
                if ((failedCount === payload.siswa.length || failedCount === 1) && firstError instanceof Error) {
                    throw firstError;
                }
                const detail = firstError instanceof Error && firstError.message ? ` (${firstError.message})` : '';
                throw new Error(
                    `${failedCount} dari ${payload.siswa.length} data asesmen siswa gagal disimpan ke server.${detail}`
                );
            }
            return { success: true, total: payload.siswa.length, saved: payload.siswa.length };
        }
        return { success: true };
    },

    async simpanJurnalAsesmenBatch(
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
            if (payload.siswa.length === 0) {
                return { success: true, total: 0, saved: 0 };
            }

            const items = payload.siswa.map((item) => {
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

                return {
                    siswa_id: item.siswa_id,
                    capaian_kompetensi: capaianBackend,
                    status_portofolio: portoBackend,
                    is_kandidat_lomba: Boolean(item.is_kandidat_lomba ?? item.flag === 'green'),
                    is_perlu_recovery: Boolean(item.is_perlu_recovery ?? item.flag === 'red'),
                    komentar: item.komentar || item.catatan || '',
                };
            });

            try {
                return await apiClient.post(`/sesi-kelas/${id_sesi}/jurnal-asesmen/batch`, { items });
            } catch (err) {
                const status = (err as { status?: number })?.status;
                if (status === 404 || status === 405) {
                    return sesiBelajarService.simpanJurnalAsesmen(id_sesi, payload);
                }
                throw err;
            }
        }
        return { success: true };
    },
};
