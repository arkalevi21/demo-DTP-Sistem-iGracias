import { ComprehensionScore, CreateMaterialPayload, LampiranMateri, Material, MaterialAttachmentInput, MaterialCompletedStudent, MaterialContentType, TeachingDay } from '@/types';
import { apiClient, authStorage } from './apiClient';
import { asRecord, extractArray, extractRecord, optStr, RawRecord, str } from '@/utils/apiHelpers';

const MATERIAL_STORAGE_KEY = 'dtp_materials_data';
const MATERIAL_MODE_STORAGE_KEY = 'dtp_material_modes';
const DEFAULT_MATERIALS: Material[] = [];

function getMaterialModeMap(): Record<string, 'teori' | 'praktik'> {
    if (typeof window === 'undefined') return {};
    try {
        const raw = localStorage.getItem(MATERIAL_MODE_STORAGE_KEY);
        if (!raw) return {};
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        const out: Record<string, 'teori' | 'praktik'> = {};
        Object.entries(parsed).forEach(([k, v]) => {
            if (v === 'teori' || v === 'praktik') out[k] = v;
        });
        return out;
    } catch {
        return {};
    }
}

function saveMaterialMode(key: string, mode?: 'teori' | 'praktik'): void {
    if (typeof window === 'undefined' || !key || !mode) return;
    try {
        const current = getMaterialModeMap();
        current[key] = mode;
        localStorage.setItem(MATERIAL_MODE_STORAGE_KEY, JSON.stringify(current));
    } catch {
        // ignore storage quota
    }
}

function getLocalMaterials(): Material[] {
    if (typeof window === 'undefined') return DEFAULT_MATERIALS;
    const raw = localStorage.getItem(MATERIAL_STORAGE_KEY);
    if (!raw) {
        localStorage.setItem(MATERIAL_STORAGE_KEY, JSON.stringify(DEFAULT_MATERIALS));
        return DEFAULT_MATERIALS;
    }
    try {
        const parsed: unknown = JSON.parse(raw);
        return Array.isArray(parsed) ? (parsed as Material[]) : DEFAULT_MATERIALS;
    } catch {
        return DEFAULT_MATERIALS;
    }
}

function mapBackendMaterial(m: RawRecord): Material {
    const lampiranArr = Array.isArray(m.lampiran) ? m.lampiran : [];
    const mappedLampiran: LampiranMateri[] = lampiranArr
        .map((item) => {
            const rec = asRecord(item);
            const url = optStr(rec.file_path_url) || optStr(rec.url) || '';
            const tipe = optStr(rec.tipe_lampiran) || 'url_eksternal';
            if (!url && !rec.nama_lampiran) return null;
            return {
                id_lampiran: optStr(rec.id_lampiran ?? rec.id) || undefined,
                materi_id: optStr(rec.materi_id ?? m.id_materi) || undefined,
                nama_lampiran: optStr(rec.nama_lampiran) || 'Lampiran',
                tipe_lampiran: tipe,
                file_path_url: url,
                created_at: optStr(rec.created_at) || undefined,
                updated_at: optStr(rec.updated_at) || undefined,
            } as LampiranMateri;
        })
        .filter((x): x is LampiranMateri => x !== null);
    const firstLampiran = mappedLampiran[0];
    const pembuat = asRecord(m.pembuat);
    const bidang = asRecord(m.bidang);

    const rawDate = optStr(m.tanggal_sesi) || optStr(m.date) || new Date().toISOString().split('T')[0];
    let calculatedDay: TeachingDay = 'Rabu';
    if (rawDate) {
        const d = new Date(rawDate);
        if (!isNaN(d.getTime())) {
            calculatedDay = d.getDay() === 4 ? 'Kamis' : 'Rabu';
        }
    }

    const isIndustrial =
        pembuat.role === 'pengajar_industri' ||
        m.type === 'Industrial' ||
        (pembuat.role === 'admin' && calculatedDay === 'Kamis');

    const idStr = str(m.id_materi ?? m.id);
    const titleStr = optStr(m.judul_materi) || optStr(m.title) || 'Materi Pembelajaran';
    const descStr = optStr(m.deskripsi) || optStr(m.description) || '';
    const contentType = (firstLampiran?.tipe_lampiran || optStr(m.contentType) || 'pdf') as MaterialContentType;

    const rawMode = (optStr(m.mode_pembelajaran) || optStr(m.jenis_materi) || optStr(m.learningMode) || '').toLowerCase();
    const storedModes = getMaterialModeMap();
    const learningMode: 'teori' | 'praktik' =
        rawMode === 'teori' || rawMode === 'praktik'
            ? rawMode
            : storedModes[idStr] || storedModes[`${rawDate}:${titleStr.toLowerCase()}`] || (isIndustrial ? 'praktik' : 'teori');

    const rawProgres = Array.isArray(m.progres_siswas) ? m.progres_siswas : [];
    const completedStudents: MaterialCompletedStudent[] | undefined =
        rawProgres.length > 0
            ? rawProgres.map((item) => {
                  const rec = asRecord(item);
                  const siswa = asRecord(rec.siswa || rec.user);
                  return {
                      id: str(rec.siswa_id ?? rec.user_id ?? siswa.id_user ?? siswa.id),
                      name: optStr(siswa.nama_lengkap) || optStr(siswa.name) || optStr(rec.nama_siswa) || 'Siswa DTP',
                      class: optStr(siswa.kelas) || optStr(siswa.class),
                      completedAt: optStr(rec.updated_at) || optStr(rec.created_at),
                  };
              })
            : undefined;

    return {
        id: idStr,
        id_materi: idStr,
        title: titleStr,
        judul_materi: optStr(m.judul_materi) || optStr(m.title),
        description: descStr,
        deskripsi: descStr,
        latihan_challenge: optStr(m.latihan_challenge) || '',
        learningMode,
        progres_siswas_count: Number(m.progres_siswas_count ?? completedStudents?.length ?? 0),
        completedStudents,
        is_completed_by_me: Boolean(m.is_completed_by_me),
        date: rawDate,
        tanggal_sesi: rawDate,
        dayOfWeek: (optStr(m.dayOfWeek) as TeachingDay) || calculatedDay,
        type: isIndustrial ? 'Industrial' : 'Internal',
        teacherName: optStr(pembuat.nama_lengkap) || optStr(m.teacherName) || 'Pengajar DTP',
        teacherRole:
            pembuat.role === 'pengajar_industri'
                ? 'Mentor Industri'
                : pembuat.role === 'admin'
                ? 'Administrator'
                : 'Pengajar Internal',
        subject: optStr(bidang.nama_bidang) || optStr(m.subject) || 'Bidang Keahlian',
        bidang_id: optStr(m.bidang_id),
        pembuat_id: optStr(m.pembuat_id),
        contentUrl: firstLampiran?.file_path_url || optStr(m.contentUrl) || '',
        contentType,
        lampiran: mappedLampiran.length > 0 ? mappedLampiran : undefined,
        is_visible: typeof m.is_visible === 'boolean' || typeof m.is_visible === 'number' ? m.is_visible : 1,
        createdAt: optStr(m.created_at) || new Date().toISOString(),
    };
}

function resolveAttachmentTypeCode(mode: MaterialAttachmentInput['mode']): 'file_berkas' | 'tautan_video' | 'url_eksternal' {
    if (mode === 'file') return 'file_berkas';
    if (mode === 'video') return 'tautan_video';
    return 'url_eksternal';
}

function appendAttachmentsToFormData(
    formData: FormData,
    attachments: MaterialAttachmentInput[],
    fallbackTitle: string
): void {
    attachments.forEach((att, idx) => {
        const tipe = resolveAttachmentTypeCode(att.mode);
        const label =
            att.nama_lampiran?.trim() ||
            att.file?.name ||
            `${fallbackTitle} (${idx + 1})`;

        formData.append(`lampiran[${idx}][tipe_lampiran]`, tipe);
        formData.append(`lampiran[${idx}][nama_lampiran]`, label.slice(0, 100));
        if (att.id_lampiran) {
            formData.append(`lampiran[${idx}][id_lampiran]`, att.id_lampiran);
        }
        if (att.mode === 'file' && att.file) {
            formData.append(`lampiran[${idx}][file]`, att.file);
        } else if (att.mode !== 'file' && att.url) {
            formData.append(`lampiran[${idx}][url]`, att.url);
        }
    });

    // Backward-compatible fields untuk item pertama agar endpoint lama tetap berjalan lancar
    const primary = attachments[0];
    if (primary) {
        const primaryType = resolveAttachmentTypeCode(primary.mode);
        const primaryName =
            primary.nama_lampiran?.trim() ||
            primary.file?.name ||
            fallbackTitle;
        formData.append('tipe_lampiran', primaryType);
        formData.append('nama_lampiran', primaryName.slice(0, 100));
        if (primary.mode === 'file' && primary.file) {
            formData.append('file', primary.file);
        } else if (primary.mode !== 'file' && primary.url) {
            formData.append('url', primary.url);
        }
    }
}

export const materialService = {
    async getAll(subjectFilter?: string): Promise<Material[]> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            try {
                const query = subjectFilter ? `?subject=${encodeURIComponent(subjectFilter)}` : '';
                const res = await apiClient.get<unknown>(`/materi-pembelajaran${query}`);
                const list = extractArray(res);
                return list.map(mapBackendMaterial);
            } catch {
                // fallback
            }
        }

        const locals = getLocalMaterials();
        if (subjectFilter) {
            return locals.filter((m) => m.subject.toLowerCase() === subjectFilter.toLowerCase());
        }
        return locals;
    },

    async getById(id: string): Promise<Material | null> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            try {
                const res = await apiClient.get<unknown>(`/materi-pembelajaran/${id}/show`);
                const m = extractRecord(res);
                if (!m) return null;
                return mapBackendMaterial(m);
            } catch {
                // fallback
            }
        }

        const locals = getLocalMaterials();
        return locals.find((m) => m.id === id || m.id_materi === id) || null;
    },

    async create(payload: CreateMaterialPayload | FormData): Promise<Material> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            let body: FormData;
            const currentUser = authStorage.getUser();
            if (payload instanceof FormData) {
                body = payload;
            } else {
                const formData = new FormData();
                const isAdmin = payload.isAdmin ?? currentUser?.role === 'admin';

                if (isAdmin && payload.bidang_id) {
                    formData.append('bidang_id', payload.bidang_id);
                }
                formData.append('tanggal_sesi', payload.tanggal_sesi || payload.date || new Date().toISOString().split('T')[0]);
                formData.append('judul_materi', payload.judul_materi || payload.title || 'Materi Baru');
                if (payload.deskripsi || payload.description) {
                    formData.append('deskripsi', payload.deskripsi || payload.description);
                }
                if (payload.latihan_challenge) {
                    formData.append('latihan_challenge', payload.latihan_challenge);
                }
                formData.append('is_visible', '1');

                const attachments = payload.attachments && payload.attachments.length > 0 ? payload.attachments : null;
                if (attachments) {
                    appendAttachmentsToFormData(
                        formData,
                        attachments,
                        payload.judul_materi || payload.title || 'Lampiran Modul'
                    );
                } else {
                    const hasFile = Boolean(payload.file);
                    const hasUrl = Boolean(payload.url || payload.contentUrl);
                    const tipeLampiran = hasFile
                        ? 'file_berkas'
                        : payload.tipe_lampiran === 'tautan_video'
                        ? 'tautan_video'
                        : 'url_eksternal';

                    formData.append('tipe_lampiran', tipeLampiran);
                    formData.append(
                        'nama_lampiran',
                        payload.nama_lampiran || payload.judul_materi || payload.title || 'Lampiran Modul'
                    );

                    if (hasFile && payload.file) {
                        formData.append('file', payload.file);
                    }
                    if (hasUrl) {
                        formData.append('url', payload.url || payload.contentUrl || '');
                    }
                }
                if (payload.learningMode) {
                    formData.append('mode_pembelajaran', payload.learningMode);
                }
                body = formData;
            }

            const res = await apiClient.post<unknown>('/materi-pembelajaran/store', body);
            const m = extractRecord(res) || {};
            const mapped = mapBackendMaterial(m);
            const chosenMode = !(payload instanceof FormData) ? payload.learningMode : undefined;
            if (chosenMode) {
                if (mapped.id) saveMaterialMode(mapped.id, chosenMode);
                const rawTitle = !(payload instanceof FormData) ? payload.judul_materi || payload.title : '';
                const rawDate = !(payload instanceof FormData) ? payload.tanggal_sesi || payload.date : '';
                if (rawTitle && rawDate) saveMaterialMode(`${rawDate}:${rawTitle.toLowerCase()}`, chosenMode);
            }
            return {
                ...mapped,
                title: mapped.title || (payload instanceof FormData ? String(payload.get('judul_materi')) : payload.title),
                judul_materi: mapped.judul_materi || (payload instanceof FormData ? String(payload.get('judul_materi')) : payload.title),
                dayOfWeek: !(payload instanceof FormData) && payload.dayOfWeek ? payload.dayOfWeek : mapped.dayOfWeek,
                type: !(payload instanceof FormData) && payload.type ? payload.type : mapped.type,
                learningMode: chosenMode || mapped.learningMode,
                contentUrl: mapped.contentUrl || (!(payload instanceof FormData) ? payload.contentUrl || '' : ''),
                contentType: mapped.contentType || (!(payload instanceof FormData) ? (payload.contentType as MaterialContentType) || 'pdf' : 'pdf'),
            };
        }

        const locals = getLocalMaterials();
        const isFd = payload instanceof FormData;
        const rawDate = isFd
            ? String(payload.get('tanggal_sesi') || payload.get('date') || new Date().toISOString().split('T')[0])
            : String(payload.tanggal_sesi || payload.date || new Date().toISOString().split('T')[0]);

        const rawTitle = isFd
            ? String(payload.get('judul_materi') || payload.get('title') || 'Materi Baru')
            : String(payload.judul_materi || payload.title || 'Materi Baru');

        const rawDesc = isFd
            ? String(payload.get('deskripsi') || payload.get('description') || '')
            : String(payload.deskripsi || payload.description || '');

        const rawSubject = isFd
            ? String(payload.get('subject') || 'Bidang Keahlian')
            : String(payload.subject || 'Bidang Keahlian');

        const defaultType: 'Internal' | 'Industrial' = new Date(rawDate).getDay() === 4 ? 'Industrial' : 'Internal';
        const rawType = (isFd ? (payload.get('type') as 'Internal' | 'Industrial' | null) : payload.type) || defaultType;

        const defaultDay: TeachingDay = new Date(rawDate).getDay() === 4 ? 'Kamis' : 'Rabu';
        const rawDay = (isFd ? (payload.get('dayOfWeek') as TeachingDay | null) : payload.dayOfWeek) || defaultDay;

        const fileEntry = isFd ? payload.get('file') : payload.file;
        const urlEntry = isFd ? String(payload.get('url') || '') : payload.url || payload.contentUrl || '';
        const draftAttachments = !isFd ? payload.attachments : undefined;

        const newId = `mat-${Date.now()}`;
        const chosenMode = (!isFd ? payload.learningMode : (payload.get('mode_pembelajaran') as 'teori' | 'praktik' | null)) || (rawType === 'Industrial' ? 'praktik' : 'teori');
        saveMaterialMode(newId, chosenMode);
        const rawTipeLampiran = isFd ? String(payload.get('tipe_lampiran') || '') : String(payload.tipe_lampiran || '');

        const localLampiran: LampiranMateri[] = draftAttachments && draftAttachments.length > 0
            ? draftAttachments.map((att, idx) => ({
                  id_lampiran: `lamp-${Date.now()}-${idx}`,
                  materi_id: newId,
                  nama_lampiran: att.nama_lampiran || att.file?.name || `${rawTitle} (${idx + 1})`,
                  tipe_lampiran: resolveAttachmentTypeCode(att.mode),
                  file_path_url: att.mode === 'file' ? (att.file ? `#file:${att.file.name}` : att.existingUrl || '#') : (att.url || '#'),
              }))
            : [
                  {
                      id_lampiran: `lamp-${Date.now()}-0`,
                      materi_id: newId,
                      nama_lampiran: (isFd ? String(payload.get('nama_lampiran') || '') : payload.nama_lampiran) || (fileEntry instanceof File ? fileEntry.name : rawTitle),
                      tipe_lampiran: fileEntry ? 'file_berkas' : rawTipeLampiran === 'tautan_video' ? 'tautan_video' : 'url_eksternal',
                      file_path_url: urlEntry || (fileEntry instanceof File ? `#file:${fileEntry.name}` : '#'),
                  },
              ];

        const firstLocal = localLampiran[0];
        const newMaterial: Material = {
            id: newId,
            id_materi: newId,
            title: rawTitle,
            judul_materi: rawTitle,
            description: rawDesc,
            deskripsi: rawDesc,
            learningMode: chosenMode,
            date: rawDate,
            tanggal_sesi: rawDate,
            dayOfWeek: rawDay,
            type: rawType,
            teacherName: 'Pengajar DTP',
            teacherRole: rawType === 'Industrial' ? 'Pengajar Industri' : 'Pengajar Internal',
            subject: rawSubject,
            bidang_id: isFd ? (payload.get('bidang_id') ? String(payload.get('bidang_id')) : undefined) : payload.bidang_id,
            contentUrl: firstLocal?.file_path_url || urlEntry || '#',
            contentType: (firstLocal?.tipe_lampiran as MaterialContentType) || 'link',
            fileName: fileEntry instanceof File ? fileEntry.name : undefined,
            linkUrl: urlEntry || undefined,
            lampiran: localLampiran,
            is_visible: 1,
            createdAt: new Date().toISOString(),
        };

        const updated = [newMaterial, ...locals];
        if (typeof window !== 'undefined') {
            localStorage.setItem(MATERIAL_STORAGE_KEY, JSON.stringify(updated));
        }

        return newMaterial;
    },

    async update(id: string, payload: Partial<CreateMaterialPayload> | FormData): Promise<void> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            let body: FormData;
            if (payload instanceof FormData) {
                body = payload;
                const modeFd = payload.get('mode_pembelajaran');
                if (modeFd === 'teori' || modeFd === 'praktik') {
                    saveMaterialMode(id, modeFd);
                }
            } else {
                const formData = new FormData();
                formData.append('judul_materi', payload.judul_materi || payload.title || 'Materi');
                if (payload.deskripsi || payload.description) {
                    formData.append('deskripsi', payload.deskripsi || payload.description || '');
                }
                if (payload.latihan_challenge !== undefined) {
                    formData.append('latihan_challenge', payload.latihan_challenge || '');
                }
                if (payload.learningMode) {
                    formData.append('mode_pembelajaran', payload.learningMode);
                    saveMaterialMode(id, payload.learningMode);
                }
                if (payload.is_visible !== undefined) {
                    formData.append('is_visible', payload.is_visible ? '1' : '0');
                }
                if (payload.attachments && payload.attachments.length > 0) {
                    appendAttachmentsToFormData(
                        formData,
                        payload.attachments,
                        payload.judul_materi || payload.title || 'Lampiran'
                    );
                } else if (payload.tipe_lampiran) {
                    formData.append('tipe_lampiran', payload.tipe_lampiran);
                    formData.append('nama_lampiran', payload.nama_lampiran || 'Lampiran');
                    if (payload.file) formData.append('file', payload.file);
                    if (payload.url) formData.append('url', payload.url);
                }
                body = formData;
            }
            await apiClient.post(`/materi-pembelajaran/update/${id}`, body);
            return;
        }

        const locals = getLocalMaterials();
        const isUpdateFd = payload instanceof FormData;
        const patchAttachments = !isUpdateFd && payload.attachments && payload.attachments.length > 0
            ? payload.attachments.map((att, idx) => ({
                  id_lampiran: att.id_lampiran || `lamp-${Date.now()}-${idx}`,
                  materi_id: id,
                  nama_lampiran: att.nama_lampiran || att.file?.name || `${payload.title || payload.judul_materi || 'Lampiran'} (${idx + 1})`,
                  tipe_lampiran: resolveAttachmentTypeCode(att.mode),
                  file_path_url: att.mode === 'file'
                      ? (att.file ? `#file:${att.file.name}` : att.existingUrl || '#')
                      : (att.url || '#'),
              }))
            : undefined;
        const patchData: Partial<Material> = isUpdateFd
                ? (() => {
                      const modeFd = payload.get('mode_pembelajaran');
                      if (modeFd === 'teori' || modeFd === 'praktik') {
                          saveMaterialMode(id, modeFd);
                          return { learningMode: modeFd };
                      }
                      return {};
                  })()
                : {
                      ...(payload.title || payload.judul_materi
                          ? { title: payload.title || payload.judul_materi, judul_materi: payload.judul_materi || payload.title }
                          : {}),
                      ...(payload.description !== undefined || payload.deskripsi !== undefined
                          ? { description: payload.description ?? payload.deskripsi, deskripsi: payload.deskripsi ?? payload.description }
                          : {}),
                      ...(payload.latihan_challenge !== undefined ? { latihan_challenge: payload.latihan_challenge } : {}),
                      ...(payload.date ? { date: payload.date, tanggal_sesi: payload.date } : {}),
                      ...(payload.learningMode ? { learningMode: payload.learningMode } : {}),
                      ...(patchAttachments
                          ? {
                                lampiran: patchAttachments,
                                contentUrl: patchAttachments[0]?.file_path_url || '#',
                                contentType: (patchAttachments[0]?.tipe_lampiran as MaterialContentType) || 'link',
                            }
                          : {}),
                  };
        const updated = locals.map((m) => (m.id === id || m.id_materi === id ? { ...m, ...patchData } : m));
        if (typeof window !== 'undefined') {
            localStorage.setItem(MATERIAL_STORAGE_KEY, JSON.stringify(updated));
        }
    },

    async delete(id: string): Promise<void> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            await apiClient.delete(`/materi-pembelajaran/delete/${id}`);
            return;
        }

        const locals = getLocalMaterials();
        const updated = locals.filter((m) => m.id !== id && m.id_materi !== id);
        if (typeof window !== 'undefined') {
            localStorage.setItem(MATERIAL_STORAGE_KEY, JSON.stringify(updated));
        }
    },

    async submitComprehensionScore(materialId: string, score: number, studentName = 'Siswa DTP'): Promise<ComprehensionScore> {
        return {
            id: `score-${Date.now()}`,
            materialId,
            studentId: 'current-student',
            studentName,
            studentClass: 'XI DTP',
            score,
            submittedAt: new Date().toISOString(),
        };
    },

    async toggleCompleted(
        id: string,
        status_selesai?: boolean
    ): Promise<{ is_completed_by_me: boolean; progres_siswas_count: number }> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            const res = await apiClient.post<unknown>(
                `/materi-pembelajaran/${id}/tandai-selesai`,
                status_selesai !== undefined ? { status_selesai } : {}
            );
            const data = extractRecord(res) || {};
            return {
                is_completed_by_me: Boolean(data.is_completed_by_me),
                progres_siswas_count: Number(data.progres_siswas_count ?? 0),
            };
        }
        return { is_completed_by_me: Boolean(status_selesai ?? true), progres_siswas_count: 1 };
    },
};
