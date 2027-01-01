import { AppUserDTO, AuthResponse, LoginPayload, toFrontendRole } from '@/types';
import { apiClient, authStorage, ApiValidationError, notifySessionExpired } from './apiClient';
import { asRecord, extractRecord, optStr, RawRecord, str } from '@/utils/apiHelpers';
import { DEMO_USERS } from '@/lib/demoUsers';
import { setDemoModeFlag } from '@/utils/demoSchedule';
import { unsubscribeFromPushNotifications } from './pushNotificationService';

export { authStorage };

export interface UserProfileDTO {
    id_user?: string;
    id: string | number;
    bidang_id?: string | null;
    nama_lengkap?: string;
    name: string;
    username: string;
    email?: string;
    nomor_induk?: string;
    identifier?: string;
    class?: string;
    kelas?: string;
    foto_profil?: string | null;
    remove_foto_profil?: boolean;
    role: string;
    kategori_mapping?: string;
    tarif_per_sesi?: number;
    phone?: string;
    address?: string;
    bio?: string;
    skills?: string[];
    avatar?: string;
    bidang_kompetensi?: RawRecord;
    [key: string]: unknown;
}

function mapRawAuthUser(userRaw: RawRecord, fallbackUsername = ''): AppUserDTO {
    const studentProfile = asRecord(userRaw.student_profile ?? userRaw.studentProfile);
    const bidang = asRecord(userRaw.bidang_kompetensi ?? userRaw.bidang);
    const username = str(userRaw.username, fallbackUsername);
    const rawIdentifier =
        optStr(userRaw.nomor_induk) ||
        optStr(userRaw.identifier) ||
        optStr(userRaw.nim) ||
        optStr(userRaw.nisn) ||
        optStr(userRaw.nip) ||
        optStr(studentProfile.nomor_induk) ||
        username ||
        '-';
    const rawName = optStr(userRaw.nama_lengkap) || optStr(userRaw.name) || 'Pengguna';
    const rawKelas =
        optStr(userRaw.kelas) ||
        optStr(userRaw.class) ||
        optStr(studentProfile.kelas);
    const rawSubject =
        optStr(bidang.nama_bidang) ||
        (userRaw.subject !== 'Bidang Keahlian' ? optStr(userRaw.subject) : undefined) ||
        '';
    const rawId = str(userRaw.id_user ?? userRaw.id ?? '1');
    const fotoProfil = optStr(userRaw.foto_profil);

    return {
        id: rawId,
        id_user: rawId,
        name: rawName,
        nama_lengkap: optStr(userRaw.nama_lengkap) || optStr(userRaw.name),
        username,
        nomor_induk:
            optStr(userRaw.nomor_induk) ||
            optStr(userRaw.identifier) ||
            optStr(userRaw.nim) ||
            optStr(userRaw.nisn) ||
            optStr(userRaw.nip),
        identifier: rawIdentifier,
        email: optStr(userRaw.email) || `${username}@dtp.sch.id`,
        role: toFrontendRole(str(userRaw.role, 'siswa')),
        kategori_mapping: optStr(userRaw.kategori_mapping) as AppUserDTO['kategori_mapping'],
        tarif_per_sesi: userRaw.tarif_per_sesi ? Number(userRaw.tarif_per_sesi) : undefined,
        mitra: optStr(userRaw.mitra) || optStr(userRaw.nama_mitra),
        bank: optStr(userRaw.bank),
        no_rekening: optStr(userRaw.no_rekening) || optStr(userRaw.nomor_rekening),
        bidang_id: optStr(userRaw.bidang_id) ?? null,
        class: rawKelas,
        kelas: rawKelas,
        angkatan: optStr(userRaw.angkatan),
        subject: rawSubject,
        status: optStr(userRaw.status) === 'inactive' ? 'inactive' : 'active',
        foto_profil: fotoProfil,
        avatar: fotoProfil || '',
        bio: optStr(userRaw.bio) || undefined,
        skills: Array.isArray(userRaw.skills) ? (userRaw.skills as unknown[]).map((s) => str(s)).filter(Boolean) : undefined,
    };
}

export const authService = {
    async login(payload: LoginPayload): Promise<AuthResponse> {
        const u = (payload.username || payload.email || '').trim();
        const p = payload.password || '';

        if (!u || !p) {
            throw new ApiValidationError(
                'Username dan Password wajib diisi',
                {
                    username: !u ? ['Username wajib diisi'] : [],
                    password: !p ? ['Password wajib diisi'] : [],
                },
                400,
                'AF1.1'
            );
        }

        if (process.env.NEXT_PUBLIC_API_URL) {
            try {
                const res = await apiClient.post<RawRecord>('/login', {
                    username: u,
                    password: p,
                });

                const resObj = asRecord(res);
                const resData = asRecord(res.data || resObj);
                const nestedData = asRecord(resData.data);
                const token = optStr(resData.token) || optStr(resData.access_token) || optStr(nestedData.token);
                const userRaw = extractRecord(resData, 'user') || (resData.id || resData.id_user || resData.username ? resData : null);

                if (!userRaw || !token) {
                    throw new ApiValidationError('Username atau Password salah', {}, 401, 'AF1.2');
                }

                const user = mapRawAuthUser(userRaw, u);
                const authResponse: AuthResponse = {
                    token,
                    token_type: 'Bearer',
                    expires_in: typeof resData.expires_in === 'number' ? resData.expires_in : undefined,
                    user,
                };

                authStorage.setToken(token, payload.remember ?? true);
                authStorage.setUser(user, payload.remember ?? true);
                if (resData.is_demo_mode !== undefined || resObj.is_demo_mode !== undefined) {
                    setDemoModeFlag(Boolean(resData.is_demo_mode ?? resObj.is_demo_mode));
                }
                return authResponse;
            } catch (err: unknown) {
                if (err instanceof ApiValidationError) {
                    const lower = err.message.toLowerCase();
                    if (
                        err.status === 404 ||
                        err.code === 'AF1.3' ||
                        lower.includes('tidak ditemukan') ||
                        lower.includes('not found') ||
                        lower.includes('tidak terdaftar')
                    ) {
                        throw new ApiValidationError('Akun tidak ditemukan dalam sistem', err.errors || {}, 404, 'AF1.3');
                    }
                    if (
                        err.status === 401 ||
                        err.code === 'AF1.2' ||
                        lower.includes('kredensial') ||
                        lower.includes('password salah') ||
                        lower.includes('salah')
                    ) {
                        throw new ApiValidationError('Username atau Password salah', err.errors || {}, 401, 'AF1.2');
                    }
                    if (err.status === 422 && (err.errors?.username || err.errors?.password)) {
                        throw new ApiValidationError('Username dan Password wajib diisi', err.errors, 422, 'AF1.1');
                    }
                }
                const lowerMessage = (err instanceof Error ? err.message : '').toLowerCase();
                if (
                    lowerMessage.includes('jaringan') ||
                    lowerMessage.includes('fetch') ||
                    lowerMessage.includes('networkerror') ||
                    lowerMessage.includes('load failed')
                ) {
                    throw new Error('Gagal terhubung ke server backend. Pastikan server Laravel aktif dan dapat diakses.');
                }
                throw err;
            }
        }

        return this.localLogin(u, p, payload.remember ?? true);
    },

    localLogin(u: string, p: string, remember: boolean): AuthResponse {
        const registeredUsers: Array<{
            id: string;
            username: string;
            password: string;
            name: string;
            role: string;
            desc: string;
            subject?: string;
            kelas?: string;
        }> = DEMO_USERS.map((user) => ({ ...user }));

        if (typeof window !== 'undefined') {
            try {
                const storedUsers = localStorage.getItem('dtp_users_data');
                if (storedUsers) {
                    const parsed: unknown = JSON.parse(storedUsers);
                    if (Array.isArray(parsed)) {
                        for (const item of parsed) {
                            const pu = asRecord(item);
                            const uname = optStr(pu.username);
                            if (uname && !registeredUsers.some(ru => ru.username.toLowerCase() === uname.toLowerCase())) {
                                registeredUsers.push({
                                    id: optStr(pu.id_user) || optStr(pu.id) || `local-${uname}`,
                                    username: uname,
                                    password: optStr(pu.password) || 'password123',
                                    name: optStr(pu.name) || optStr(pu.nama_lengkap) || uname,
                                    role: optStr(pu.role) || 'student',
                                    desc: optStr(pu.desc) || 'Pengguna Terdaftar',
                                    subject: optStr(pu.subject),
                                    kelas: optStr(pu.kelas) || optStr(pu.class),
                                });
                            }
                        }
                    }
                }
            } catch {
            }
        }

        const foundUser = registeredUsers.find(
            (ru) => ru.username.toLowerCase() === u.toLowerCase()
        );

        if (!foundUser) {
            throw new ApiValidationError(
                'Akun tidak ditemukan dalam sistem',
                { username: ['Akun tidak ditemukan dalam sistem'] },
                404,
                'AF1.3'
            );
        }

        if (foundUser.password !== p) {
            throw new ApiValidationError(
                'Username atau Password salah',
                { password: ['Username atau Password salah'] },
                401,
                'AF1.2'
            );
        }

        const payloadToken = {
            sub: foundUser.username,
            name: foundUser.name,
            role: foundUser.role,
            desc: foundUser.desc,
            exp: Math.floor(Date.now() / 1000) + 3600,
            iat: Math.floor(Date.now() / 1000),
        };
        const encodeBase64Json = (val: unknown): string => {
            const json = JSON.stringify(val);
            if (typeof window !== 'undefined') {
                const bytes = new TextEncoder().encode(json);
                let binary = '';
                bytes.forEach((b) => {
                    binary += String.fromCharCode(b);
                });
                return btoa(binary);
            }
            return Buffer.from(json, 'utf-8').toString('base64');
        };
        const encodedPayload = encodeBase64Json(payloadToken);
        const mockJwt = `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.${encodedPayload}.mock_dtp_signature`;

        const localUser: AppUserDTO = {
            id: foundUser.id,
            id_user: foundUser.id,
            name: foundUser.name,
            nama_lengkap: foundUser.name,
            username: foundUser.username,
            identifier: foundUser.username,
            email: `${foundUser.username}@dtp.sch.id`,
            role: toFrontendRole(foundUser.role),
            subject: foundUser.subject || 'Bidang Keahlian',
            class: foundUser.kelas,
            kelas: foundUser.kelas,
            status: 'active',
            avatar: '',
        };

        const mockResponse: AuthResponse = {
            token: mockJwt,
            token_type: 'Bearer',
            expires_in: 3600,
            user: localUser,
        };

        authStorage.setToken(mockResponse.token, remember);
        authStorage.setUser(localUser, remember);
        return mockResponse;
    },

    simulateExpiredSession(): void {
        const expiredPayload = {
            sub: 'expired_user',
            exp: Math.floor(Date.now() / 1000) - 300,
        };
        const encoded = typeof window !== 'undefined'
            ? btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(expiredPayload))))
            : Buffer.from(JSON.stringify(expiredPayload), 'utf-8').toString('base64');
        authStorage.setToken(`eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.${encoded}.expired_sig`);
        notifySessionExpired('/login');
    },

    async logout(): Promise<void> {
        await unsubscribeFromPushNotifications().catch(() => {});
        if (process.env.NEXT_PUBLIC_API_URL) {
            try {
                await apiClient.post('/logout');
            } catch {
            }
        }
        authStorage.clearToken();
    },

    async getCurrentUser(): Promise<AppUserDTO | null> {
        if (!authStorage.getToken()) return null;

        if (process.env.NEXT_PUBLIC_API_URL) {
            try {
                const res = await apiClient.get<RawRecord>('/me');
                const resRecord = asRecord(res);
                if (resRecord.is_demo_mode !== undefined) {
                    setDemoModeFlag(Boolean(resRecord.is_demo_mode));
                }
                const raw = extractRecord(res);
                if (!raw) return null;

                const user = mapRawAuthUser(raw);
                authStorage.setUser(user);
                return user;
            } catch (err: unknown) {
                if (err instanceof ApiValidationError && err.status === 401) {
                    authStorage.clearToken();
                    return null;
                }
                return authStorage.getUser();
            }
        }
        return authStorage.getUser();
    },

    async getProfile(): Promise<UserProfileDTO | null> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            try {
                const res = await apiClient.get<RawRecord>('/profil');
                const p = extractRecord(res);
                if (!p) return null;

                const studentProfile = asRecord(p.student_profile ?? p.studentProfile);
                const profileIdentifier =
                    optStr(p.nomor_induk) ||
                    optStr(p.identifier) ||
                    optStr(p.nim) ||
                    optStr(p.nisn) ||
                    optStr(p.nip) ||
                    optStr(studentProfile.nomor_induk) ||
                    str(p.username);

                return {
                    id: str(p.id_user ?? p.id),
                    id_user: optStr(p.id_user) || optStr(p.id),
                    bidang_id: optStr(p.bidang_id) ?? null,
                    name: optStr(p.nama_lengkap) || optStr(p.name) || 'User',
                    nama_lengkap: optStr(p.nama_lengkap) || optStr(p.name),
                    username: str(p.username),
                    email: optStr(p.email),
                    nomor_induk: optStr(p.nomor_induk) || optStr(p.identifier) || optStr(p.nim) || optStr(p.nisn) || optStr(p.nip),
                    identifier: profileIdentifier,
                    class: optStr(p.kelas) || optStr(p.class) || optStr(studentProfile.kelas),
                    kelas: optStr(p.kelas) || optStr(p.class) || optStr(studentProfile.kelas),
                    role: str(p.role),
                    kategori_mapping: optStr(p.kategori_mapping),
                    tarif_per_sesi: p.tarif_per_sesi ? Number(p.tarif_per_sesi) : undefined,
                    foto_profil: optStr(p.foto_profil),
                    avatar: optStr(p.foto_profil),
                    skills: Array.isArray(p.skills) ? (p.skills as unknown[]).map((s) => str(s)).filter(Boolean) : [],
                    bidang_kompetensi: asRecord(p.bidang ?? p.bidang_kompetensi),
                };
            } catch {
            }
        }
        return null;
    },

    async updateProfile(payload: FormData | Partial<UserProfileDTO>): Promise<UserProfileDTO> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            let body: FormData | Record<string, unknown> = payload as Record<string, unknown>;
            if (payload instanceof FormData) {
                if (payload.has('password') && !payload.has('password_confirmation')) {
                    payload.append('password_confirmation', String(payload.get('password')));
                }
                body = payload;
            } else if (payload.password && !payload.password_confirmation) {
                body = {
                    ...payload,
                    password_confirmation: payload.password,
                };
            }
            const res = await apiClient.post<RawRecord>('/profil', body);
            const data = extractRecord(res) || {};

            const currentUser = authStorage.getUser();
            const fallbackUser = currentUser || ({} as Partial<AppUserDTO>);
            const resolvedId =
                optStr(data.nomor_induk) ||
                optStr(data.identifier) ||
                optStr(data.nim) ||
                optStr(data.nisn) ||
                optStr(data.nip) ||
                fallbackUser.nomor_induk ||
                fallbackUser.identifier;

            const hasFotoField = Object.prototype.hasOwnProperty.call(data, 'foto_profil');
            const nextFoto = hasFotoField ? (optStr(data.foto_profil) || null) : fallbackUser.foto_profil;
            const nextAvatar = hasFotoField ? (optStr(data.foto_profil) || '') : (fallbackUser.foto_profil || fallbackUser.avatar || '');

            const updatedUser: AppUserDTO = {
                ...fallbackUser,
                id: str(data.id_user ?? data.id ?? fallbackUser.id),
                id_user: str(data.id_user ?? data.id ?? fallbackUser.id_user),
                name: optStr(data.nama_lengkap) || optStr(data.name) || fallbackUser.name || '',
                nama_lengkap: optStr(data.nama_lengkap) || optStr(data.name) || fallbackUser.nama_lengkap,
                username: optStr(data.username) || fallbackUser.username || '',
                nomor_induk: optStr(data.nomor_induk) || fallbackUser.nomor_induk,
                identifier: resolvedId,
                class: optStr(data.kelas) || optStr(data.class) || fallbackUser.class || fallbackUser.kelas,
                kelas: optStr(data.kelas) || optStr(data.class) || fallbackUser.class || fallbackUser.kelas,
                role: toFrontendRole(optStr(data.role) || fallbackUser.role || 'student'),
                foto_profil: nextFoto,
                avatar: nextAvatar,
                tarif_per_sesi: data.tarif_per_sesi ? Number(data.tarif_per_sesi) : fallbackUser.tarif_per_sesi,
                bidang_id: data.bidang_id !== undefined ? optStr(data.bidang_id) || null : fallbackUser.bidang_id,
                bio: data.bio !== undefined ? (optStr(data.bio) ?? '') : fallbackUser.bio,
                skills: Array.isArray(data.skills)
                    ? (data.skills as unknown[]).map((s) => str(s)).filter(Boolean)
                    : fallbackUser.skills,
                status: fallbackUser.status || 'active',
            };
            authStorage.setUser(updatedUser);

            if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('auth:user-updated', { detail: updatedUser }));
            }

            return {
                ...data,
                id: str(data.id_user ?? data.id),
                id_user: optStr(data.id_user) || optStr(data.id),
                name: optStr(data.nama_lengkap) || optStr(data.name) || '',
                nama_lengkap: optStr(data.nama_lengkap) || optStr(data.name),
                username: optStr(data.username) || '',
                role: str(data.role),
                foto_profil: optStr(data.foto_profil),
                avatar: optStr(data.foto_profil) || '',
            };
        }
        return payload as UserProfileDTO;
    },

    isAuthenticated(): boolean {
        return !!authStorage.getToken();
    }
};
