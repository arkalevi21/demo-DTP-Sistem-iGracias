import {
    CreateJournalPayload,
    JournalEntry,
    JournalEvaluation,
    JournalFollowUpStatus,
    JournalPresensi,
    JournalStructuredMeta,
} from '@/types';
import { apiClient, getStorageUrl } from './apiClient';
import { asRecord, extractArray, extractRecord, optStr, RawRecord, str } from '@/utils/apiHelpers';

const JOURNAL_STRUCTURED_META_KEY = 'dtp_journal_structured_meta';
const JOURNAL_REMINDERS_KEY = 'dtp_journal_reminders';

export interface JournalReminderItem {
    id: string;
    subjectId?: string;
    subjectName: string;
    dateIso: string;
    mentorId?: string;
    mentorName?: string;
    senderName?: string;
    createdAt: string;
}

export function getJournalStructuredMetaMap(): Record<string, JournalStructuredMeta> {
    if (typeof window === 'undefined') return {};
    try {
        const raw = localStorage.getItem(JOURNAL_STRUCTURED_META_KEY);
        const parsed: unknown = raw ? JSON.parse(raw) : {};
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
            ? (parsed as Record<string, JournalStructuredMeta>)
            : {};
    } catch {
        return {};
    }
}

export function getJournalStructuredMeta(sesiId: string): JournalStructuredMeta | null {
    if (!sesiId) return null;
    const map = getJournalStructuredMetaMap();
    return map[String(sesiId)] || null;
}

export function saveJournalStructuredMeta(
    sesiId: string,
    patch: JournalStructuredMeta
): JournalStructuredMeta {
    const key = String(sesiId);
    const map = getJournalStructuredMetaMap();
    const existing = map[key] || {};
    const merged: JournalStructuredMeta = {
        ...existing,
        ...patch,
    };
    if (typeof window !== 'undefined') {
        try {
            map[key] = merged;
            localStorage.setItem(JOURNAL_STRUCTURED_META_KEY, JSON.stringify(map));
        } catch {
            // abaikan error kuota storage
        }
    }
    return merged;
}

export function getJournalReminders(): JournalReminderItem[] {
    if (typeof window === 'undefined') return [];
    try {
        const raw = localStorage.getItem(JOURNAL_REMINDERS_KEY);
        const parsed: unknown = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? (parsed as JournalReminderItem[]) : [];
    } catch {
        return [];
    }
}

export function saveJournalReminder(item: Omit<JournalReminderItem, 'id' | 'createdAt'>): JournalReminderItem {
    const list = getJournalReminders();
    const dedupKey = `${item.subjectName.toLowerCase()}::${item.dateIso}`;
    const existing = list.find(
        (r) => `${r.subjectName.toLowerCase()}::${r.dateIso}` === dedupKey
    );
    if (existing) return existing;

    const created: JournalReminderItem = {
        ...item,
        id: `jrem-${item.dateIso}-${Date.now()}`,
        createdAt: new Date().toISOString(),
    };
    if (typeof window !== 'undefined') {
        try {
            localStorage.setItem(JOURNAL_REMINDERS_KEY, JSON.stringify([created, ...list].slice(0, 60)));
            window.dispatchEvent(new Event('dtp:notifications-updated'));
        } catch {
            // abaikan
        }
    }
    return created;
}

export function markJournalSlotFilledReminder(subjectName: string, dateIso: string): void {
    if (typeof window === 'undefined') return;
    const list = getJournalReminders();
    const next = list.filter(
        (r) => !(r.subjectName.toLowerCase() === subjectName.toLowerCase() && r.dateIso === dateIso)
    );
    if (next.length !== list.length) {
        try {
            localStorage.setItem(JOURNAL_REMINDERS_KEY, JSON.stringify(next));
            window.dispatchEvent(new Event('dtp:notifications-updated'));
        } catch {
            // abaikan
        }
    }
}

function formatSessionDuration(startStr?: string, endStr?: string): string {
    if (!startStr || !endStr) return '-';
    try {
        const start = new Date(startStr);
        const end = new Date(endStr);
        const diffMs = end.getTime() - start.getTime();
        if (diffMs <= 0 || isNaN(diffMs)) return '-';
        const hours = Math.floor(diffMs / (1000 * 60 * 60));
        const minutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
        if (hours > 0 && minutes > 0) return `${hours} Jam ${minutes} Menit`;
        if (hours > 0) return `${hours} Jam`;
        return `${minutes} Menit`;
    } catch {
        return '-';
    }
}

const JOURNAL_STORAGE_KEY = 'dtp_journals_data';
const DEFAULT_JOURNALS: JournalEntry[] = [];

function getLocalJournals(): JournalEntry[] {
    if (typeof window === 'undefined') return DEFAULT_JOURNALS;
    const raw = localStorage.getItem(JOURNAL_STORAGE_KEY);
    if (!raw) {
        localStorage.setItem(JOURNAL_STORAGE_KEY, JSON.stringify(DEFAULT_JOURNALS));
        return DEFAULT_JOURNALS;
    }
    try {
        const parsed: unknown = JSON.parse(raw);
        return Array.isArray(parsed) ? (parsed as JournalEntry[]) : DEFAULT_JOURNALS;
    } catch {
        return DEFAULT_JOURNALS;
    }
}

function toAttCode(rawStatus: string): 'H' | 'I' | 'S' | 'A' {
    if (rawStatus === 'izin' || rawStatus === 'i') return 'I';
    if (rawStatus === 'sakit' || rawStatus === 's') return 'S';
    if (rawStatus === 'alfa' || rawStatus === 'alpa' || rawStatus === 'a') return 'A';
    return 'H';
}

function mapSesiKelasToJournalEntry(sesi: RawRecord): JournalEntry {
    const presensiRaw = Array.isArray(sesi.presensi) ? sesi.presensi.map(asRecord) : [];
    const presensiMap = new Map<string, RawRecord>();
    presensiRaw.forEach((p) => {
        if (p.siswa_id) {
            presensiMap.set(str(p.siswa_id), p);
        }
    });

    const jurnalAsesmenRaw = Array.isArray(sesi.jurnal_asesmen) ? sesi.jurnal_asesmen.map(asRecord) : [];
    const evaluations: JournalEvaluation[] = jurnalAsesmenRaw.map((ja) => {
        const c = optStr(ja.capaian_kompetensi) || 'tercapai';
        const p = optStr(ja.status_portofolio) || 'proses';
        const pRec = presensiMap.get(str(ja.siswa_id));
        const rawStatus = str(pRec?.status_kehadiran ?? 'hadir').toLowerCase();
        const attCode = toAttCode(rawStatus);
        const siswa = asRecord(ja.siswa);

        let calculatedFlag: 'green' | 'yellow' | 'red' = 'yellow';
        if (Boolean(ja.is_perlu_recovery) || c === 'pendampingan' || attCode === 'A') {
            calculatedFlag = 'red';
        } else if (Boolean(ja.is_kandidat_lomba) || c === 'tercapai') {
            calculatedFlag = 'green';
        }

        const mappedCat = optStr(siswa.kategori_mapping) || (c === 'tercapai' && p === 'selesai' ? 'fast' : c === 'pendampingan' || p === 'belum' ? 'slow' : 'middle');
        const effectiveNote = optStr(ja.komentar) || optStr(pRec?.catatan) || '';
        const siswaId = str(ja.siswa_id);

        return {
            studentId: siswaId,
            siswa_id: siswaId,
            studentName: optStr(siswa.nama_lengkap) || 'Siswa DTP',
            identifier: optStr(siswa.nomor_induk) || optStr(siswa.username) || '-',
            nisn: optStr(siswa.nomor_induk) || optStr(siswa.username) || '-',
            kelas: optStr(siswa.kelas) || 'XI DTP',
            flag: calculatedFlag,
            capaian_kompetensi: c,
            status_portofolio: p,
            kategori_mapping: mappedCat,
            is_kandidat_lomba: Boolean(ja.is_kandidat_lomba),
            is_perlu_recovery: Boolean(ja.is_perlu_recovery),
            note: effectiveNote,
            komentar: effectiveNote,
            attendance: attCode,
            status_kehadiran: rawStatus,
            catatan_presensi: optStr(pRec?.catatan) ?? null,
        };
    });

    const evaluatedStudentIds = new Set(evaluations.map((e) => str(e.studentId ?? e.siswa_id)));
    presensiRaw.forEach((p) => {
        const sid = str(p.siswa_id);
        if (!evaluatedStudentIds.has(sid)) {
            const rawStatus = str(p.status_kehadiran ?? 'hadir').toLowerCase();
            const attCode = toAttCode(rawStatus);
            const isAbsent = attCode === 'I' || attCode === 'S' || attCode === 'A';
            const siswa = asRecord(p.siswa);

            evaluations.push({
                studentId: sid,
                siswa_id: sid,
                studentName: optStr(siswa.nama_lengkap) || 'Siswa DTP',
                identifier: optStr(siswa.nomor_induk) || optStr(siswa.username) || '-',
                nisn: optStr(siswa.nomor_induk) || optStr(siswa.username) || '-',
                kelas: optStr(siswa.kelas) || 'XI DTP',
                flag: isAbsent ? 'red' : 'green',
                capaian_kompetensi: isAbsent ? 'pendampingan' : 'tercapai',
                status_portofolio: isAbsent ? 'belum' : 'proses',
                kategori_mapping: optStr(siswa.kategori_mapping) || (isAbsent ? 'slow' : 'middle'),
                is_kandidat_lomba: false,
                is_perlu_recovery: false,
                note: optStr(p.catatan) || '',
                komentar: optStr(p.catatan) || '',
                attendance: attCode,
                status_kehadiran: rawStatus,
                catatan_presensi: optStr(p.catatan) ?? null,
            });
        }
    });

    const presensiList: JournalPresensi[] = presensiRaw.map((p) => {
        const rawStatus = str(p.status_kehadiran ?? 'hadir').toLowerCase();
        const attCode = toAttCode(rawStatus);
        const siswa = asRecord(p.siswa);
        return {
            id_presensi: optStr(p.id_presensi),
            siswa_id: str(p.siswa_id),
            studentName: optStr(siswa.nama_lengkap) || 'Siswa DTP',
            identifier: optStr(siswa.nomor_induk) || optStr(siswa.username) || '-',
            kelas: optStr(siswa.kelas) || 'XI DTP',
            status_kehadiran: rawStatus as 'hadir' | 'izin' | 'sakit' | 'alfa',
            attendance: attCode,
            is_terlambat: Boolean(p.is_terlambat),
            menit_terlambat: p.menit_terlambat !== undefined && p.menit_terlambat !== null ? Number(p.menit_terlambat) : null,
            catatan: optStr(p.catatan) ?? null,
        };
    });

    let hadir = 0;
    let izin = 0;
    let sakit = 0;
    let alfa = 0;
    presensiList.forEach((p) => {
        if (p.status_kehadiran === 'hadir') hadir++;
        else if (p.status_kehadiran === 'izin') izin++;
        else if (p.status_kehadiran === 'sakit') sakit++;
        else if (p.status_kehadiran === 'alfa') alfa++;
    });
    const totalPresensi = presensiList.length;
    const percentage = totalPresensi > 0 ? Math.round((hadir / totalPresensi) * 100) : 100;

    const greenCount = evaluations.filter((e) => e.flag === 'green').length;
    const yellowCount = evaluations.filter((e) => e.flag === 'yellow').length;
    const redCount = evaluations.filter((e) => e.flag === 'red').length;

    const materi = asRecord(sesi.materi);
    const materiBidang = asRecord(materi.bidang);
    const pengajar = asRecord(sesi.pengajar);
    const waktuMulai = optStr(sesi.waktu_mulai);
    const waktuSelesai = optStr(sesi.waktu_selesai);
    const sesiId = str(sesi.id_sesi ?? sesi.id);
    const fotoDok = optStr(sesi.foto_dokumentasi);
    const localMeta = getJournalStructuredMeta(sesiId);
    const theoryActivities = optStr(sesi.aktivitas_teori) || localMeta?.theoryActivities;
    const practiceActivities = optStr(sesi.aktivitas_praktik) || localMeta?.practiceActivities;
    const challenges = optStr(sesi.kendala_pembelajaran) || localMeta?.challenges;
    const rawFollowUp = (optStr(sesi.status_tindak_lanjut) || localMeta?.followUpStatus) as JournalFollowUpStatus | undefined;

    return {
        id: sesiId,
        id_sesi: sesiId,
        subject: optStr(materiBidang.nama_bidang) || 'Bidang Keahlian DTP',
        subjectId: optStr(materi.bidang_id),
        materi_id: optStr(sesi.materi_id),
        materi_deskripsi: optStr(materi.deskripsi) || '',
        date: waktuMulai ? waktuMulai.split('T')[0] : '',
        topic: optStr(materi.judul_materi) || 'Sesi Pembelajaran DTP',
        notes: optStr(sesi.ringkasan_jurnal) || '',
        ringkasan_jurnal: optStr(sesi.ringkasan_jurnal) || '',
        rekomendasi_berikutnya: optStr(sesi.rekomendasi_berikutnya) || '',
        theoryActivities,
        practiceActivities,
        challenges,
        followUpStatus: rawFollowUp || (optStr(sesi.rekomendasi_berikutnya) || challenges ? 'belum_ditindaklanjuti' : undefined),
        foto_dokumentasi: fotoDok ? getStorageUrl(fotoDok) : undefined,
        sessionType: 'regular',
        mentorId: optStr(sesi.pengajar_id) || '',
        mentorName: optStr(pengajar.nama_lengkap) || optStr(pengajar.name) || optStr(sesi.mentorName) || optStr(sesi.nama_pengajar) || 'Pengajar',
        evaluations,
        assessedCount: jurnalAsesmenRaw.length,
        presensi: presensiList,
        attendanceStats: {
            hadir,
            izin,
            sakit,
            alfa,
            total: totalPresensi,
            percentage,
        },
        stats: {
            greenCount,
            yellowCount,
            redCount,
            totalStudents: totalPresensi || evaluations.length || 1,
        },
        created_at: optStr(sesi.created_at),
        waktu_mulai: waktuMulai,
        waktu_selesai: waktuSelesai,
        durasi: formatSessionDuration(waktuMulai, waktuSelesai),
        status_sesi: optStr(sesi.status_sesi),
        status_validasi: optStr(sesi.status_validasi) || 'menunggu',
        catatan_validasi: optStr(sesi.catatan_validasi) || undefined,
    };
}

export const journalService = {
    async validateJournal(
        id: string,
        status_validasi: 'menunggu' | 'disetujui' | 'perlu_revisi',
        catatan_validasi?: string
    ): Promise<JournalEntry | null> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            const res = await apiClient.post<unknown>(`/sesi-kelas/${id}/validasi`, {
                status_validasi,
                catatan_validasi: catatan_validasi || null,
            });
            const data = extractRecord(res);
            return data ? mapSesiKelasToJournalEntry(data) : null;
        }
        return null;
    },

    async updateFollowUpStatus(
        id: string,
        status_tindak_lanjut: JournalFollowUpStatus,
        rekomendasi_berikutnya?: string
    ): Promise<JournalEntry | null> {
        saveJournalStructuredMeta(id, { followUpStatus: status_tindak_lanjut });
        if (process.env.NEXT_PUBLIC_API_URL) {
            const payload: Record<string, unknown> = { status_tindak_lanjut };
            if (rekomendasi_berikutnya !== undefined) {
                payload.rekomendasi_berikutnya = rekomendasi_berikutnya;
            }
            const res = await apiClient.post<unknown>(`/sesi-kelas/${id}/tindak-lanjut`, payload);
            const data = extractRecord(res);
            return data ? mapSesiKelasToJournalEntry(data) : null;
        }
        return null;
    },

    /**
     * Mengambil seluruh riwayat sesi mengajar & jurnal asesmen pengajar.
     * Route: GET /sesi-kelas/riwayat
     */
    async getAll(subjectFilter?: string): Promise<JournalEntry[]> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            try {
                const res = await apiClient.get<unknown>('/sesi-kelas/riwayat');
                const list = extractArray(res);
                if (list.length > 0) {
                    return list.map(mapSesiKelasToJournalEntry);
                }
            } catch {
                // fallback
            }
        }

        const locals = getLocalJournals();
        if (subjectFilter) {
            return locals.filter((j) => j.subject === subjectFilter);
        }
        return locals;
    },

    async getById(id: string): Promise<JournalEntry | null> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            try {
                const res = await apiClient.get<unknown>(`/sesi-kelas/${id}`);
                const data = extractRecord(res);
                if (data && (data.id_sesi || data.id)) {
                    return mapSesiKelasToJournalEntry(data);
                }
            } catch {
                // fallback to list search
            }
        }
        const list = await this.getAll();
        return list.find((j) => str(j.id) === str(id) || str(j.id_sesi) === str(id)) || null;
    },

    /**
     * Laravel: Route::post('/sesi-kelas/{id_sesi}/jurnal-asesmen', [JurnalAsesmenController::class, 'store'])
     */
    async create(payload: CreateJournalPayload & { id_sesi?: string; sesi_id?: string }): Promise<JournalEntry> {
        const sesiId = payload.sesi_id || payload.id_sesi || '1';

        if (process.env.NEXT_PUBLIC_API_URL) {
            try {
                if (payload.notes) {
                    await apiClient.post(`/sesi-kelas/${sesiId}/simpan-journal`, {
                        ringkasan_jurnal: payload.notes,
                        foto_dokumentasi: payload.foto_dokumentasi,
                    }).catch(() => {});
                }

                for (const ev of payload.evaluations) {
                    const rawCapaian = (ev.capaian_kompetensi || '').toLowerCase();
                    const capaianBackend =
                        rawCapaian.includes('tercapai') || rawCapaian.includes('kompeten') || ev.flag === 'green'
                            ? 'tercapai'
                            : rawCapaian.includes('pendampingan') || rawCapaian.includes('bimbingan') || ev.flag === 'red'
                            ? 'pendampingan'
                            : 'proses';

                    const rawPorto = (ev.status_portofolio || '').toLowerCase();
                    const portoBackend =
                        rawPorto.includes('selesai') || rawPorto.includes('completed')
                            ? 'selesai'
                            : rawPorto.includes('belum') || rawPorto.includes('not')
                            ? 'belum'
                            : 'proses';

                    const assessmentData = {
                        siswa_id: ev.studentId || ev.siswa_id,
                        capaian_kompetensi: capaianBackend,
                        status_portofolio: portoBackend,
                        is_kandidat_lomba: ev.is_kandidat_lomba ?? ev.flag === 'green',
                        is_perlu_recovery: ev.is_perlu_recovery ?? ev.flag === 'red',
                        komentar: ev.note || ev.komentar || payload.notes || '',
                    };
                    await apiClient.post(`/sesi-kelas/${sesiId}/jurnal-asesmen`, assessmentData);
                }
            } catch {
                // fallback
            }
        }

        const current = getLocalJournals();
        const greenCount = payload.evaluations.filter((e) => e.flag === 'green').length;
        const yellowCount = payload.evaluations.filter((e) => e.flag === 'yellow').length;
        const redCount = payload.evaluations.filter((e) => e.flag === 'red').length;

        const newEntry: JournalEntry = {
            id: `j-${Date.now()}`,
            id_sesi: sesiId,
            subject: payload.subject,
            subjectId: payload.subjectId,
            date: payload.date,
            topic: payload.topic,
            notes: payload.notes,
            sessionType: payload.sessionType,
            mentorId: 'current-user',
            mentorName: 'Pengajar DTP',
            evaluations: payload.evaluations,
            stats: {
                greenCount,
                yellowCount,
                redCount,
                totalStudents: payload.evaluations.length,
            },
            created_at: new Date().toISOString(),
        };

        const updated = [newEntry, ...current];
        if (typeof window !== 'undefined') {
            localStorage.setItem(JOURNAL_STORAGE_KEY, JSON.stringify(updated));
        }

        return newEntry;
    }
};
