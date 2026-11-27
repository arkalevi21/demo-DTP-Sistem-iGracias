import { ComprehensionScore, CreateMaterialPayload, Material, MaterialContentType, TeachingDay } from '@/types';
import { apiClient, authStorage } from './apiClient';
import { asRecord, extractArray, extractRecord, optStr, RawRecord, str } from '@/utils/apiHelpers';

const MATERIAL_STORAGE_KEY = 'dtp_materials_data';
const DEFAULT_MATERIALS: Material[] = [];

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
    const lampiran = asRecord(lampiranArr[0]);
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
    const contentType = (optStr(lampiran.tipe_lampiran) || optStr(m.contentType) || 'pdf') as MaterialContentType;

    return {
        id: idStr,
        id_materi: idStr,
        title: titleStr,
        judul_materi: optStr(m.judul_materi) || optStr(m.title),
        description: descStr,
        deskripsi: descStr,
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
        contentUrl: optStr(lampiran.file_path_url) || optStr(m.contentUrl) || '',
        contentType,
        is_visible: typeof m.is_visible === 'boolean' || typeof m.is_visible === 'number' ? m.is_visible : 1,
        createdAt: optStr(m.created_at) || new Date().toISOString(),
    };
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
                formData.append('is_visible', '1');

                const hasFile = Boolean(payload.file);
                const hasUrl = Boolean(payload.url || payload.contentUrl);
                const tipeLampiran = hasFile ? 'file_berkas' : 'url_eksternal';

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
                body = formData;
            }

            const res = await apiClient.post<unknown>('/materi-pembelajaran/store', body);
            const m = extractRecord(res) || {};
            const mapped = mapBackendMaterial(m);
            return {
                ...mapped,
                title: mapped.title || (payload instanceof FormData ? String(payload.get('judul_materi')) : payload.title),
                judul_materi: mapped.judul_materi || (payload instanceof FormData ? String(payload.get('judul_materi')) : payload.title),
                dayOfWeek: !(payload instanceof FormData) && payload.dayOfWeek ? payload.dayOfWeek : mapped.dayOfWeek,
                type: !(payload instanceof FormData) && payload.type ? payload.type : mapped.type,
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

        const newMaterial: Material = {
            id: `mat-${Date.now()}`,
            id_materi: `mat-${Date.now()}`,
            title: rawTitle,
            judul_materi: rawTitle,
            description: rawDesc,
            deskripsi: rawDesc,
            date: rawDate,
            tanggal_sesi: rawDate,
            dayOfWeek: rawDay,
            type: rawType,
            teacherName: 'Pengajar DTP',
            teacherRole: rawType === 'Industrial' ? 'Pengajar Industri' : 'Pengajar Internal',
            subject: rawSubject,
            bidang_id: isFd ? (payload.get('bidang_id') ? String(payload.get('bidang_id')) : undefined) : payload.bidang_id,
            contentUrl: urlEntry || '#',
            contentType: fileEntry ? 'pdf' : 'link',
            fileName: fileEntry instanceof File ? fileEntry.name : undefined,
            linkUrl: urlEntry || undefined,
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
            } else {
                const formData = new FormData();
                formData.append('judul_materi', payload.judul_materi || payload.title || 'Materi');
                if (payload.deskripsi || payload.description) {
                    formData.append('deskripsi', payload.deskripsi || payload.description || '');
                }
                if (payload.is_visible !== undefined) {
                    formData.append('is_visible', payload.is_visible ? '1' : '0');
                }
                if (payload.tipe_lampiran) {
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
        const patchData: Partial<Material> =
            payload instanceof FormData
                ? {}
                : {
                      ...(payload.title ? { title: payload.title, judul_materi: payload.title } : {}),
                      ...(payload.description ? { description: payload.description, deskripsi: payload.description } : {}),
                      ...(payload.date ? { date: payload.date, tanggal_sesi: payload.date } : {}),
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

    async submitComprehensionScore(materialId: string, score: number, studentName = 'Arka Levi'): Promise<ComprehensionScore> {
        return {
            id: `score-${Date.now()}`,
            materialId,
            studentId: 'current-student',
            studentName,
            studentClass: 'XI DTP',
            score,
            submittedAt: new Date().toISOString(),
        };
    }
};
