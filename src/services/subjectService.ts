import { SubjectDTO } from '@/types/api';
import { apiFetch, ApiValidationError } from './apiClient';
import { extractArray, extractRecord, optStr, RawRecord, str } from '@/utils/apiHelpers';

const TRASH_STORAGE_KEY = 'dtp_trashed_subjects_v1';
let isRemoteTrashUnsupported = false;

function getLocalTrash(): SubjectDTO[] {
    if (typeof window === 'undefined') return [];
    try {
        const raw = localStorage.getItem(TRASH_STORAGE_KEY);
        const parsed: unknown = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? (parsed as SubjectDTO[]) : [];
    } catch {
        return [];
    }
}

function saveLocalTrash(items: SubjectDTO[]): void {
    if (typeof window === 'undefined') return;
    try {
        localStorage.setItem(TRASH_STORAGE_KEY, JSON.stringify(items));
    } catch {
        // abaikan error kuota storage
    }
}

function mapSubject(item: RawRecord, fallback?: { name?: string; code?: string; description?: string; mentorId?: string | null }): SubjectDTO {
    const id = str(item.id_bidang ?? item.id);
    const code = optStr(item.kode_bidang) || optStr(item.code) || fallback?.code || '';
    const name = optStr(item.nama_bidang) || optStr(item.name) || fallback?.name || '';
    const description = optStr(item.deskripsi) || optStr(item.description) || fallback?.description || '';
    const rawPengajar = Array.isArray(item.pengajar) ? (item.pengajar as SubjectDTO['pengajar']) : [];
    const rawStudentIds = Array.isArray(item.studentIds)
        ? (item.studentIds as string[])
        : Array.isArray(item.student_ids)
        ? (item.student_ids as string[])
        : [];

    return {
        id,
        id_bidang: id,
        code,
        kode_bidang: code,
        name,
        nama_bidang: name,
        description,
        deskripsi: description,
        target_kompetensi: optStr(item.target_kompetensi) || '',
        kuota_siswa:
            item.kuota_siswa !== undefined && item.kuota_siswa !== null && Number(item.kuota_siswa) > 0
                ? Number(item.kuota_siswa)
                : undefined,
        mentorId: optStr(item.mentorId) || optStr(item.mentor_id) || optStr(item.user_id) || fallback?.mentorId || null,
        studentIds: rawStudentIds,
        pengajar: rawPengajar,
        created_at: optStr(item.created_at),
        updated_at: optStr(item.updated_at),
        deleted_at: optStr(item.deleted_at) ?? null,
    };
}

/**
 * Subject Service untuk Kelola Bidang DTP (dtp_bidang_kompetensi).
 */
export const subjectService = {
    async getAll(): Promise<SubjectDTO[]> {
        const res = await apiFetch<unknown>('/bidang-kompetensi');
        const rawList = extractArray(res);
        return rawList.map((item) => mapSubject(item));
    },

    async getById(id: string): Promise<SubjectDTO | null> {
        const res = await apiFetch<RawRecord>(`/bidang-kompetensi/${id}/show`);
        const item = extractRecord(res);
        return item ? mapSubject(item) : null;
    },

    validateSubject(name: string): void {
        if (!name.trim()) {
            throw new ApiValidationError('Nama Bidang wajib diisi', { name: ['Nama Bidang wajib diisi'] }, 422);
        }
    },

    async create(data: {
        name: string;
        code: string;
        description?: string;
        target_kompetensi?: string;
        kuota_siswa?: number;
        mentorId?: string | null;
        internal_mentor_ids?: string[];
        industry_mentor_ids?: string[];
    }): Promise<SubjectDTO> {
        this.validateSubject(data.name);

        const payload = {
            kode_bidang: data.code.trim().toUpperCase(),
            nama_bidang: data.name.trim(),
            deskripsi: (data.description || '').trim(),
            target_kompetensi: (data.target_kompetensi || '').trim() || null,
            ...(data.kuota_siswa !== undefined ? { kuota_siswa: data.kuota_siswa } : {}),
            ...(data.internal_mentor_ids !== undefined ? { internal_mentor_ids: data.internal_mentor_ids } : {}),
            ...(data.industry_mentor_ids !== undefined ? { industry_mentor_ids: data.industry_mentor_ids } : {}),
            code: data.code.trim().toUpperCase(),
            name: data.name.trim(),
            description: (data.description || '').trim(),
        };

        const res = await apiFetch<RawRecord>('/bidang-kompetensi/store', {
            method: 'POST',
            body: JSON.stringify(payload),
        });

        const resData = extractRecord(res) || {};
        return mapSubject(resData, data);
    },

    async update(
        id: string,
        data: {
            name: string;
            code: string;
            description?: string;
            target_kompetensi?: string;
            kuota_siswa?: number;
            mentorId?: string | null;
            internal_mentor_ids?: string[];
            industry_mentor_ids?: string[];
        }
    ): Promise<SubjectDTO> {
        this.validateSubject(data.name);

        const payload = {
            kode_bidang: data.code.trim().toUpperCase(),
            nama_bidang: data.name.trim(),
            deskripsi: (data.description || '').trim(),
            target_kompetensi: (data.target_kompetensi || '').trim() || null,
            ...(data.kuota_siswa !== undefined ? { kuota_siswa: data.kuota_siswa } : {}),
            ...(data.internal_mentor_ids !== undefined ? { internal_mentor_ids: data.internal_mentor_ids } : {}),
            ...(data.industry_mentor_ids !== undefined ? { industry_mentor_ids: data.industry_mentor_ids } : {}),
            code: data.code.trim().toUpperCase(),
            name: data.name.trim(),
            description: (data.description || '').trim(),
        };

        const res = await apiFetch<RawRecord>(`/bidang-kompetensi/update/${id}`, {
            method: 'PUT',
            body: JSON.stringify(payload),
        });

        const resData = extractRecord(res) || {};
        return mapSubject(resData, data);
    },

    async delete(id: string, subjectToTrash?: SubjectDTO): Promise<void> {
        try {
            await apiFetch(`/bidang-kompetensi/delete/${id}`, { method: 'DELETE' });
        } catch (err) {
            try {
                await apiFetch(`/subjects/${id}`, { method: 'DELETE' });
            } catch (fallbackErr) {
                if (process.env.NEXT_PUBLIC_API_URL) {
                    throw fallbackErr instanceof Error ? fallbackErr : err;
                }
            }
        }

        if (subjectToTrash) {
            const currentTrash = getLocalTrash().filter((s) => s.id !== id);
            const trashedItem: SubjectDTO = {
                ...subjectToTrash,
                deleted_at: new Date().toISOString(),
            };
            saveLocalTrash([trashedItem, ...currentTrash]);
        }
    },

    getLocalTrashOnly(): SubjectDTO[] {
        return getLocalTrash();
    },

    async getTrash(): Promise<SubjectDTO[]> {
        if (isRemoteTrashUnsupported) {
            return getLocalTrash();
        }
        try {
            const res = await apiFetch<unknown>('/bidang-kompetensi/trash');
            const rawList = extractArray(res);
            if (rawList.length > 0) {
                return rawList.map((item) => ({
                    ...mapSubject(item),
                    deleted_at: optStr(item.deleted_at) || new Date().toISOString(),
                }));
            }
        } catch (err: unknown) {
            if (err instanceof ApiValidationError && (err.status === 404 || err.status === 405)) {
                isRemoteTrashUnsupported = true;
            }
        }
        return getLocalTrash();
    },

    async restore(id: string): Promise<SubjectDTO> {
        const trash = getLocalTrash();
        const target = trash.find((s) => s.id === id);

        try {
            const res = await apiFetch<RawRecord>(`/bidang-kompetensi/restore/${id}`, { method: 'POST' });
            const item = extractRecord(res);
            if (item && (item.id || item.id_bidang)) {
                saveLocalTrash(trash.filter((s) => s.id !== id));
                return { ...mapSubject(item), deleted_at: null };
            }
        } catch (err) {
            if (target) {
                try {
                    const created = await this.create({
                        name: target.name,
                        code: target.code,
                        description: target.description,
                        mentorId: target.mentorId,
                    });
                    saveLocalTrash(trash.filter((s) => s.id !== id));
                    return { ...created, deleted_at: null };
                } catch (createErr) {
                    if (process.env.NEXT_PUBLIC_API_URL) {
                        throw createErr instanceof Error ? createErr : err;
                    }
                }
            } else if (process.env.NEXT_PUBLIC_API_URL) {
                throw err;
            }
        }

        saveLocalTrash(trash.filter((s) => s.id !== id));

        return target
            ? { ...target, deleted_at: null }
            : {
                  id,
                  code: 'BD-RESTORED',
                  name: 'Bidang Dipulihkan',
                  description: '',
                  studentIds: [],
                  deleted_at: null,
              };
    },

    async restoreBulk(ids: string[]): Promise<{ restored: SubjectDTO[]; failedCount: number; lastError?: string }> {
        const restored: SubjectDTO[] = [];
        let failedCount = 0;
        let lastError: string | undefined;
        for (const id of ids) {
            try {
                const item = await this.restore(id);
                restored.push(item);
            } catch (err) {
                failedCount += 1;
                lastError = err instanceof Error ? err.message : lastError;
            }
        }
        return { restored, failedCount, lastError };
    },

    async initOfficial(): Promise<SubjectDTO[]> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            const res = await apiFetch<unknown>('/bidang-kompetensi/init-official', {
                method: 'POST',
                body: JSON.stringify({}),
            });
            const list = extractArray(res);
            return list.map((item) => mapSubject(item as RawRecord));
        }
        return this.getAll();
    },
};
