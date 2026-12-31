import { AppUserDTO, BulkImportResult, KategoriMapping, toBackendRole, toFrontendRole } from '@/types/api';
import { apiFetch, ApiValidationError } from './apiClient';
import { asRecord, extractArray, extractRecord, optStr, RawRecord, str } from '@/utils/apiHelpers';

const STORAGE_KEY = 'dtp_users_data';

const DEFAULT_USERS: AppUserDTO[] = [];

function getLocalUsers(): AppUserDTO[] {
    if (typeof window === 'undefined') return DEFAULT_USERS;
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_USERS));
        return DEFAULT_USERS;
    }
    try {
        const parsed: unknown = JSON.parse(raw);
        return Array.isArray(parsed) ? (parsed as AppUserDTO[]) : DEFAULT_USERS;
    } catch {
        return DEFAULT_USERS;
    }
}

function saveLocalUsers(users: AppUserDTO[]): void {
    if (typeof window !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(users));
    }
}

function mapBackendUser(u: RawRecord, fallback?: Partial<AppUserDTO>): AppUserDTO {
    const bidang = asRecord(u.bidang_kompetensi ?? u.bidang);
    const id = str(u.id_user ?? u.id ?? fallback?.id ?? Date.now());
    const username = optStr(u.username) || fallback?.username || '';
    const name = optStr(u.nama_lengkap) || optStr(u.name) || fallback?.name || 'User';
    const rawSubject =
        optStr(bidang.nama_bidang) ||
        (u.subject && u.subject !== 'Bidang Keahlian' ? optStr(u.subject) : undefined) ||
        fallback?.subject ||
        (u.bidang_id ? 'Bidang Terdaftar' : '-');
    const fotoProfil = optStr(u.foto_profil);
    const statusRaw = str(u.status || fallback?.status || 'active');

    return {
        id,
        id_user: id,
        name,
        nama_lengkap: optStr(u.nama_lengkap) || optStr(u.name) || fallback?.nama_lengkap,
        username,
        identifier: optStr(u.nomor_induk) || optStr(u.identifier) || fallback?.identifier || username || '-',
        email: optStr(u.email) || fallback?.email || `${username || 'user'}@dtp.sch.id`,
        role: toFrontendRole(optStr(u.role) || fallback?.role || 'student'),
        kategori_mapping: (optStr(u.kategori_mapping) || fallback?.kategori_mapping || 'belum_dipetakan') as KategoriMapping,
        tarif_per_sesi: u.tarif_per_sesi ? Number(u.tarif_per_sesi) : fallback?.tarif_per_sesi,
        mitra: optStr(u.mitra) || optStr(u.nama_mitra) || fallback?.mitra,
        bank: optStr(u.bank) || fallback?.bank,
        no_rekening: optStr(u.no_rekening) || optStr(u.nomor_rekening) || fallback?.no_rekening,
        bidang_id: optStr(u.bidang_id) ?? fallback?.bidang_id ?? null,
        class: optStr(u.kelas) || optStr(u.class) || fallback?.class || fallback?.kelas || '',
        kelas: optStr(u.kelas) || optStr(u.class) || fallback?.kelas || fallback?.class || '',
        angkatan: optStr(u.angkatan) || fallback?.angkatan || '',
        catatan_perkembangan: optStr(u.catatan_perkembangan) || fallback?.catatan_perkembangan,
        rekomendasi_pengembangan: optStr(u.rekomendasi_pengembangan) || fallback?.rekomendasi_pengembangan,
        tindak_lanjut_pendampingan: optStr(u.tindak_lanjut_pendampingan) || fallback?.tindak_lanjut_pendampingan,
        updated_by_mentor: optStr(u.updated_by_mentor) || fallback?.updated_by_mentor,
        subject: rawSubject,
        foto_profil: fotoProfil,
        avatar: fotoProfil || fallback?.avatar || '',
        status: statusRaw === 'inactive' ? 'inactive' : 'active',
        created_at: optStr(u.created_at) || fallback?.created_at,
        updated_at: optStr(u.updated_at) || fallback?.updated_at,
    };
}

export const userService = {
    async getAll(roleFilter?: string): Promise<AppUserDTO[]> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            try {
                const backendRole = roleFilter && roleFilter !== 'all' ? toBackendRole(roleFilter) : '';
                const query = backendRole ? `?role=${backendRole}` : '';
                const res = await apiFetch<unknown>(`/users${query}`);
                const rawUsers = extractArray(res, 'users');
                const mapped = rawUsers.map((u) => mapBackendUser(u));

                if (roleFilter && roleFilter !== 'all') {
                    const normalizedRole = toFrontendRole(roleFilter);
                    return mapped.filter((u) => u.role === normalizedRole);
                }
                return mapped;
            } catch (err: unknown) {
                if (err instanceof ApiValidationError && (err.status === 401 || err.status === 403)) {
                    throw err;
                }
                throw err;
            }
        }

        const local = getLocalUsers();
        if (roleFilter && roleFilter !== 'all') {
            const normalizedRole = toFrontendRole(roleFilter);
            return local.filter((u) => u.role === normalizedRole);
        }
        return local;
    },

    async getById(id: string): Promise<AppUserDTO | null> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            try {
                const res = await apiFetch<RawRecord>(`/users/${id}/show`);
                const u = extractRecord(res);
                if (u) {
                    return mapBackendUser(u);
                }
            } catch {
            }
        }
        const local = getLocalUsers();
        return local.find((u) => u.id === id || u.id_user === id) || null;
    },

    validateUser(
        data: {
            name: string;
            username: string;
            identifier?: string;
            role?: string;
            subject?: string;
        },
        currentUsers: AppUserDTO[],
        excludeId?: string | null
    ): void {
        const name = (data.name || '').trim();
        const username = (data.username || '').trim().toLowerCase();
        const role = (data.role || '').trim();

        if (!name || !username || !role) {
            throw new ApiValidationError(
                'Semua field wajib diisi',
                {
                    name: !name ? ['Nama lengkap wajib diisi'] : [],
                    username: !username ? ['Username wajib diisi'] : [],
                    role: !role ? ['Role wajib dipilih'] : [],
                },
                422,
                'AF3.2'
            );
        }

        const isDuplicateUsername = currentUsers.some(
            (u) =>
                u.username.trim().toLowerCase() === username &&
                (excludeId ? u.id !== excludeId && u.id_user !== excludeId : true)
        );

        if (isDuplicateUsername) {
            throw new ApiValidationError(
                'Username sudah digunakan',
                { username: ['Username sudah digunakan'] },
                422,
                'AF3.3'
            );
        }
    },

    async create(data: Omit<AppUserDTO, 'id'>): Promise<AppUserDTO> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            const backendRole = toBackendRole(data.role);
            const isStudent = backendRole === 'siswa';
            const isTeacher = backendRole === 'pengajar_internal' || backendRole === 'pengajar_industri';
            const isIndustry = backendRole === 'pengajar_industri';

            const payload: RawRecord = {
                nama_lengkap: data.nama_lengkap || data.name,
                name: data.nama_lengkap || data.name,
                username: data.username.trim().toLowerCase(),
                nomor_induk: (data.identifier || data.nomor_induk || data.username).trim(),
                identifier: (data.identifier || data.nomor_induk || data.username).trim(),
                email: data.email || `${data.username.trim().toLowerCase()}@dtp.sch.id`,
                role: backendRole,
                bidang_id: isStudent || isTeacher ? data.bidang_id || null : null,
                kategori_mapping: isStudent ? data.kategori_mapping || 'belum_dipetakan' : 'belum_dipetakan',
                tarif_per_sesi: isIndustry ? Number(data.tarif_per_sesi || 0) : null,
                mitra: isIndustry ? data.mitra || data.nama_mitra || null : null,
                bank: isIndustry ? data.bank || null : null,
                no_rekening: isIndustry ? data.no_rekening || data.nomor_rekening || null : null,
                kelas: isStudent ? data.class || data.kelas || null : null,
                angkatan: isStudent ? data.angkatan || null : null,
                class: isStudent ? data.class || data.kelas || null : null,
                status: data.status || 'active',
                password: data.password || 'password123',
                password_confirmation: data.password || 'password123',
                foto_profil: data.avatar || null,
            };

            const res = await apiFetch<RawRecord>('/users/store', {
                method: 'POST',
                body: JSON.stringify(payload),
            });
            const resData = extractRecord(res, 'user');
            if (resData) {
                return mapBackendUser(resData, data);
            }
        }

        const localData = getLocalUsers();
        this.validateUser(data, localData);

        const nowId = String(Date.now());
        const newUser: AppUserDTO = {
            ...data,
            id: nowId,
            id_user: nowId,
            avatar: data.avatar || '',
            status: 'active',
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
        };

        const updated = [newUser, ...localData];
        saveLocalUsers(updated);
        return newUser;
    },

    async update(id: string, data: Partial<AppUserDTO>): Promise<AppUserDTO> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            let existingUser: AppUserDTO | null = null;
            const needsExistingLookup = (!data.name && !data.nama_lengkap) || !data.username || !data.role;
            if (needsExistingLookup) {
                existingUser = await userService.getById(id).catch(() => null);
                if (!existingUser) {
                    throw new ApiValidationError(
                        'Data pengguna gagal dimuat sebelum pembaruan. Muat ulang halaman lalu coba lagi.',
                        {},
                        404
                    );
                }
            }

            const finalName = data.nama_lengkap || data.name || existingUser?.nama_lengkap || existingUser?.name || 'User';
            const finalUsername = (data.username || existingUser?.username || '').trim().toLowerCase();
            const rawRole = data.role || existingUser?.role || 'student';
            const backendRole = toBackendRole(rawRole);
            const isStudent = backendRole === 'siswa';
            const isTeacher = backendRole === 'pengajar_internal' || backendRole === 'pengajar_industri';
            const isIndustry = backendRole === 'pengajar_industri';

            const targetBidangId =
                isStudent || isTeacher
                    ? data.bidang_id !== undefined
                        ? data.bidang_id || null
                        : existingUser?.bidang_id ?? null
                    : null;

            const payload: RawRecord = {
                nama_lengkap: finalName,
                username: finalUsername,
                nomor_induk: data.identifier !== undefined ? data.identifier : data.nomor_induk ?? existingUser?.identifier ?? null,
                identifier: data.identifier !== undefined ? data.identifier : data.nomor_induk ?? existingUser?.identifier ?? null,
                email: data.email ?? existingUser?.email,
                role: backendRole,
                bidang_id: targetBidangId,
                kategori_mapping: isStudent ? data.kategori_mapping ?? existingUser?.kategori_mapping ?? 'belum_dipetakan' : 'belum_dipetakan',
                tarif_per_sesi: isIndustry ? Number(data.tarif_per_sesi ?? existingUser?.tarif_per_sesi ?? 0) : null,
                mitra: isIndustry ? (data.mitra !== undefined ? data.mitra : existingUser?.mitra ?? null) : null,
                bank: isIndustry ? (data.bank !== undefined ? data.bank : existingUser?.bank ?? null) : null,
                no_rekening: isIndustry ? (data.no_rekening !== undefined ? data.no_rekening : existingUser?.no_rekening ?? null) : null,
                kelas: isStudent ? data.class || data.kelas || existingUser?.class || null : null,
                angkatan: isStudent ? (data.angkatan !== undefined ? data.angkatan || null : existingUser?.angkatan ?? null) : null,
                status: data.status ?? existingUser?.status ?? 'active',
                foto_profil: data.avatar || existingUser?.avatar,
                _method: 'PUT',
            };

            if (data.password) {
                payload.password = data.password;
                payload.password_confirmation = data.password;
            }

            const res = await apiFetch<RawRecord>(`/users/update/${id}`, {
                method: 'PUT',
                body: JSON.stringify(payload),
            });
            const resData = extractRecord(res, 'user');
            if (resData) {
                return mapBackendUser(resData, { ...data, id });
            }
        }

        const localData = getLocalUsers();
        const target = localData.find((u) => u.id === id || u.id_user === id);

        if (!target) {
            throw new ApiValidationError('Pengguna tidak ditemukan', {}, 404);
        }

        const merged: AppUserDTO = { ...target, ...data, updated_at: new Date().toISOString() };
        const updatedList = localData.map((u) => (u.id === id || u.id_user === id ? merged : u));
        saveLocalUsers(updatedList);
        return merged;
    },

    async updateCatatanPerkembangan(
        id: string,
        data: {
            catatan_perkembangan?: string;
            rekomendasi_pengembangan?: string;
            tindak_lanjut_pendampingan?: string;
            kategori_mapping?: string;
            semester?: string;
            tahun_ajaran?: string;
            kekuatan_kompetensi?: string;
            area_penguatan?: string;
        }
    ): Promise<AppUserDTO | null> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            const res = await apiFetch<RawRecord>(`/users/${id}/catatan-perkembangan`, {
                method: 'PUT',
                body: JSON.stringify(data),
            });
            const resData = extractRecord(res, 'user');
            return resData ? mapBackendUser(resData) : null;
        }
        return null;
    },

    async getPerkembanganRiwayat(id: string): Promise<RawRecord[]> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            try {
                const res = await apiFetch<unknown>(`/users/${id}/perkembangan-riwayat`);
                return extractArray(res);
            } catch {
                return [];
            }
        }
        return [];
    },

    async delete(id: string): Promise<void> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            await apiFetch(`/users/delete/${id}`, { method: 'DELETE' });
            return;
        }

        const localData = getLocalUsers();
        const updatedList = localData.filter((u) => u.id !== id && u.id_user !== id);
        saveLocalUsers(updatedList);
    },

    async resetFotoProfil(id: string): Promise<AppUserDTO | null> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            const res = await apiFetch<RawRecord>(`/users/${id}/reset-foto`, { method: 'POST' });
            const raw = extractRecord(res);
            return raw ? mapBackendUser(raw) : null;
        }

        const localData = getLocalUsers();
        const updatedList = localData.map((u) =>
            u.id === id || u.id_user === id ? { ...u, foto_profil: null, avatar: '' } : u
        );
        saveLocalUsers(updatedList);
        return updatedList.find((u) => u.id === id || u.id_user === id) || null;
    },

    async bulkStatus(
        ids: string[],
        status: 'active' | 'inactive'
    ): Promise<{ updatedCount: number; skippedCount: number; message: string }> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            const res = await apiFetch<RawRecord>('/users/bulk-status', {
                method: 'POST',
                body: JSON.stringify({ ids, status }),
            });
            const raw = asRecord(res);
            return {
                updatedCount: Number(raw.updated_count ?? ids.length),
                skippedCount: Number(raw.skipped_count ?? 0),
                message: optStr(res.message) || `${ids.length} akun diperbarui.`,
            };
        }

        const localData = getLocalUsers();
        const idSet = new Set(ids);
        let updatedCount = 0;
        const nextList = localData.map((u) => {
            if (idSet.has(String(u.id)) || idSet.has(String(u.id_user))) {
                updatedCount += 1;
                return { ...u, status };
            }
            return u;
        });
        saveLocalUsers(nextList);
        return { updatedCount, skippedCount: 0, message: `${updatedCount} akun berhasil diperbarui.` };
    },

    async bulkDelete(ids: string[]): Promise<{ deletedCount: number; skippedCount: number; message: string }> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            const res = await apiFetch<RawRecord>('/users/bulk-delete', {
                method: 'POST',
                body: JSON.stringify({ ids }),
            });
            const raw = asRecord(res);
            return {
                deletedCount: Number(raw.deleted_count ?? ids.length),
                skippedCount: Number(raw.skipped_count ?? 0),
                message: optStr(res.message) || `${ids.length} akun dihapus.`,
            };
        }

        const localData = getLocalUsers();
        const idSet = new Set(ids);
        const filtered = localData.filter((u) => !idSet.has(String(u.id)) && !idSet.has(String(u.id_user)));
        const deletedCount = localData.length - filtered.length;
        saveLocalUsers(filtered);
        return { deletedCount, skippedCount: 0, message: `${deletedCount} akun berhasil dihapus.` };
    },

    async bulkAssignBidang(
        bidangId: string,
        assignIds: string[],
        unassignIds: string[]
    ): Promise<{ assigned: string[]; unassigned: string[]; failedCount: number }> {
        if (assignIds.length === 0 && unassignIds.length === 0) {
            return { assigned: [], unassigned: [], failedCount: 0 };
        }

        if (process.env.NEXT_PUBLIC_API_URL) {
            try {
                await apiFetch('/users/bulk-bidang', {
                    method: 'POST',
                    body: JSON.stringify({
                        bidang_id: bidangId,
                        assign_ids: assignIds,
                        unassign_ids: unassignIds,
                    }),
                });
                return { assigned: assignIds, unassigned: unassignIds, failedCount: 0 };
            } catch (err) {
                const status = (err as { status?: number })?.status;
                if (status !== 404 && status !== 405) {
                    throw err;
                }
            }
        }

        const assigned: string[] = [];
        const unassigned: string[] = [];
        let failedCount = 0;
        for (const sid of assignIds) {
            try {
                await userService.update(sid, { bidang_id: bidangId });
                assigned.push(sid);
            } catch {
                failedCount++;
            }
        }
        for (const sid of unassignIds) {
            try {
                await userService.update(sid, { bidang_id: null });
                unassigned.push(sid);
            } catch {
                failedCount++;
            }
        }
        return { assigned, unassigned, failedCount };
    },

    async importCsv(csvContent: string): Promise<BulkImportResult> {
        const localData = getLocalUsers();

        if (process.env.NEXT_PUBLIC_API_URL) {
            try {
                const formData = new FormData();
                const blob = new Blob([csvContent], { type: 'text/csv' });
                formData.append('file', blob, 'students.csv');

                const res = await apiFetch<{ imported_count: number; users: AppUserDTO[] }>(
                    '/users/import',
                    {
                        method: 'POST',
                        body: formData,
                    }
                );

                if (res.data) {
                    return {
                        importedCount: res.data.imported_count,
                        users: res.data.users,
                    };
                }
            } catch (err: unknown) {
                throw err;
            }
        }

        const lines = csvContent
            .split(/\r?\n/)
            .map((line) => line.trim())
            .filter((line) => line.length > 0);

        if (lines.length <= 1) {
            throw new ApiValidationError(
                'File CSV kosong atau tidak memiliki baris data siswa.',
                { file: ['Berkas tidak memuat baris data valid'] },
                422,
                'AF3.6_EMPTY'
            );
        }

        const dataRows = lines.slice(1);
        const newUsers: AppUserDTO[] = [];

        dataRows.forEach((row, idx) => {
            const cols = row.split(',').map((c) => c.trim().replace(/^["']|["']$/g, ''));
            const nama_lengkap = cols[0] || `Siswa Baru ${idx + 1}`;
            const username = cols[1] || `user_${Date.now()}_${idx}`;
            const email = cols[2] || `${username}@dtp.sch.id`;
            const kelas = cols[3] || 'XI DTP 1';
            const subject = cols[4] || '';

            const importId = `local-import-${Date.now()}-${idx}`;
            const newUser: AppUserDTO = {
                id: importId,
                id_user: importId,
                name: nama_lengkap,
                nama_lengkap,
                username,
                email,
                avatar: '',
                role: 'student',
                class: kelas,
                kelas,
                subject,
                status: 'active',
                created_at: new Date().toISOString(),
            };
            newUsers.push(newUser);
        });

        const merged = [...localData, ...newUsers];
        saveLocalUsers(merged);

        return {
            importedCount: newUsers.length,
            users: newUsers,
        };
    },

    async importSpreadsheetFile(
        file: File,
        subjects: Array<{ id: string; name: string }> = [],
        options?: {
            defaultRole?: 'auto' | 'student' | 'internal_mentor' | 'industry_mentor';
            selectedRows?: string[][];
        }
    ): Promise<BulkImportResult> {
        const localData = getLocalUsers();
        const roleParamMap: Record<string, string> = {
            auto: 'auto',
            student: 'siswa',
            internal_mentor: 'pengajar_internal',
            industry_mentor: 'pengajar_industri',
        };
        const defaultRoleParam = roleParamMap[options?.defaultRole || 'auto'] || 'auto';

        if (process.env.NEXT_PUBLIC_API_URL) {
            const formData = new FormData();
            formData.append('default_role', defaultRoleParam);
            const lowerName = file.name.toLowerCase();
            if (options?.selectedRows && options.selectedRows.length > 1) {
                const { buildCsvContent } = await import('@/utils/csvExport');
                const [firstRow, ...restRows] = options.selectedRows;
                const csvPayload = buildCsvContent(firstRow, restRows, false, false);
                const csvBlob = new Blob([csvPayload], { type: 'text/csv;charset=utf-8;' });
                formData.append('file', csvBlob, 'import_users.csv');
            } else if (lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls')) {
                const { parseSpreadsheetWorkbook } = await import('@/utils/excelExport');
                const { pickBestSheetIndex } = await import('@/utils/userImportPreview');
                const { buildCsvContent } = await import('@/utils/csvExport');
                const buffer = new Uint8Array(await file.arrayBuffer());
                const sheets = await parseSpreadsheetWorkbook(buffer);
                const bestSheet = sheets[pickBestSheetIndex(sheets)];
                const rows = bestSheet?.rows ?? [];
                if (rows.length <= 1) {
                    throw new ApiValidationError(
                        'Berkas Excel kosong atau tidak memiliki baris data.',
                        { file: ['Berkas tidak memuat baris data valid'] },
                        422,
                        'AF3.6_EMPTY'
                    );
                }
                const [firstRow, ...restRows] = rows;
                const csvPayload = buildCsvContent(firstRow, restRows, false, false);
                const csvBlob = new Blob([csvPayload], { type: 'text/csv;charset=utf-8;' });
                formData.append('file', csvBlob, 'import_users.csv');
            } else {
                formData.append('file', file, file.name);
            }

            const res = await apiFetch<{
                imported_count: number;
                skipped_count?: number;
                detected_role?: string;
                role_counts?: Record<string, number>;
                auto_created_bidangs?: string[];
                users: AppUserDTO[];
                errors?: string[];
            }>(
                '/users/import',
                {
                    method: 'POST',
                    body: formData,
                }
            );
            const dataObj = extractRecord(res);
            const count = Number(dataObj?.imported_count ?? res.data?.imported_count ?? 0);
            const skippedCount = Number(dataObj?.skipped_count ?? res.data?.skipped_count ?? 0);
            const detectedRole = optStr(dataObj?.detected_role ?? res.data?.detected_role);
            const roleCountsRaw = asRecord(dataObj?.role_counts ?? res.data?.role_counts);
            const roleCounts: Record<string, number> = {};
            for (const [k, v] of Object.entries(roleCountsRaw)) {
                if (typeof v === 'number' && v > 0) roleCounts[k] = v;
            }
            const autoCreatedBidangs = Array.isArray(dataObj?.auto_created_bidangs)
                ? (dataObj.auto_created_bidangs as string[])
                : Array.isArray(res.data?.auto_created_bidangs)
                ? res.data.auto_created_bidangs
                : [];
            const errors = Array.isArray(dataObj?.errors)
                ? (dataObj.errors as string[])
                : Array.isArray(res.data?.errors)
                ? res.data.errors
                : [];
            const rawUsersList = Array.isArray(dataObj?.users)
                ? dataObj.users
                : Array.isArray(res.data?.users)
                ? res.data.users
                : [];
            const users = rawUsersList.map((u) => mapBackendUser(asRecord(u)));
            return {
                importedCount: count,
                skippedCount,
                detectedRole,
                roleCounts,
                autoCreatedBidangs,
                users,
                errors,
            };
        }

        const { parseSpreadsheetWorkbook } = await import('@/utils/excelExport');
        const { analyzeSpreadsheetRows, pickBestSheetIndex } = await import('@/utils/userImportPreview');
        let rows = options?.selectedRows;
        if (!rows) {
            const buffer = new Uint8Array(await file.arrayBuffer());
            const sheets = await parseSpreadsheetWorkbook(buffer);
            rows = sheets[pickBestSheetIndex(sheets)]?.rows ?? [];
        }

        if (rows.length <= 1) {
            throw new ApiValidationError(
                'Berkas Excel/CSV kosong atau tidak memiliki baris data.',
                { file: ['Berkas tidak memuat baris data valid'] },
                422,
                'AF3.6_EMPTY'
            );
        }

        const analysis = analyzeSpreadsheetRows(rows, options?.defaultRole || 'auto', localData);
        const errors: string[] = [];
        const skippedRows = analysis.allRows.filter((item) => item.isDuplicate);
        skippedRows.forEach((item) => {
            errors.push(`Baris ${item.rowNumber}: ${item.nama} (${item.duplicateReason || 'sudah terdaftar'}).`);
        });

        const freshRows = analysis.allRows.filter((item) => !item.isDuplicate);
        const newUsers: AppUserDTO[] = freshRows.map((item, idx) => {
            const matchedSubject = subjects.find(
                (s) => s.name.trim().toLowerCase() === item.bidang.trim().toLowerCase()
            );
            const mappedRole =
                item.role === 'pengajar_internal'
                    ? 'internal_mentor'
                    : item.role === 'pengajar_industri'
                    ? 'industry_mentor'
                    : 'student';

            return {
                id: `local-import-${Date.now()}-${idx}`,
                id_user: `local-import-${Date.now()}-${idx}`,
                name: item.nama,
                nama_lengkap: item.nama,
                username: item.username,
                identifier: item.nomorInduk || item.username,
                nomor_induk: item.nomorInduk || undefined,
                email: item.email || `${item.username}@smktelkom-sda.sch.id`,
                avatar: '',
                role: mappedRole,
                bidang_id: matchedSubject?.id || null,
                class: item.kelas || (mappedRole === 'student' ? 'XI DTP 1' : ''),
                kelas: item.kelas || undefined,
                angkatan: item.angkatan || undefined,
                subject: matchedSubject?.name || item.bidang || '-',
                status: 'active',
                created_at: new Date().toISOString(),
            };
        });

        if (analysis.totalValidRows === 0) {
            throw new ApiValidationError(
                'Tidak ditemukan baris dengan kolom Nama Lengkap yang valid.',
                { file: ['Data nama lengkap kosong'] },
                422,
                'AF3.6_EMPTY'
            );
        }

        if (newUsers.length > 0) {
            saveLocalUsers([...localData, ...newUsers]);
        }

        return {
            importedCount: newUsers.length,
            skippedCount: skippedRows.length,
            detectedRole: analysis.detectedRole,
            roleCounts: analysis.roleCounts as Record<string, number>,
            users: newUsers,
            errors,
        };
    },

    generateCsvTemplate(role: 'auto' | 'student' | 'internal_mentor' | 'industry_mentor' = 'student'): string {
        if (role === 'internal_mentor') {
            return 'NIP,Nama Guru,Bidang DTP,Email\nGURU-DEV-01,"Putri Ayu Zartika, S.Tr.T., M.T.",Software Developer,putri_ayu@smktelkom-sda.sch.id\nGURU-CLD-01,"Novra Edi Pratama, S.ST.",Cloud Engineer,novra_edi@smktelkom-sda.sch.id';
        }
        if (role === 'industry_mentor') {
            return 'No,Bidang DTP,Nama Mentor,Mitra,Nama Bank,No Rekening,Harga\n1,Cloud Engineer,Jose Bagus Ramadhan,Google Cloud Community,BNI,1341694118,400000\n2,Software Developer,Muhamad Iqbal Permana,PT Floo Integra Digital,BCA,4700232536,350000';
        }
        return 'NOMOR INDUK,KELAS,BIDANG DTP,NAMA\n1445/202.065,XI SIJA 1,Software Developer,Budi Santoso\n1518/1152.067,XI TJAT 2,Artificial Intelligence (AI) Specialist,Siti Rahma';
    },
};
