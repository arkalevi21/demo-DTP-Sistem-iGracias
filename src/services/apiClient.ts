import type { ApiResponse, AppUserDTO } from '@/types/api';
import {
    isHtmlErrorPayload,
    type LaravelErrorPayload,
    resolveLaravelHttpError,
    translateNetworkError,
} from '@/utils/laravelErrorHandler';
import { apiRequestCache } from '@/utils/requestCache';

export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || '/api';

function isLoopbackApiUrl(url: string): boolean {
    return url.includes('localhost') || url.includes('127.0.0.1');
}

export function getApiBaseUrl(): string {
    const configuredUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api').replace(/\/+$/, '');
    if (typeof window !== 'undefined') {
        const isLocalHost = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
        if (!isLocalHost && isLoopbackApiUrl(configuredUrl)) {
            return `${window.location.origin}/laravel-api`;
        }
    }
    return configuredUrl;
}

export function getStorageUrl(path?: string | null): string {
    if (!path) return '';
    if (path.startsWith('data:') || path.startsWith('blob:')) return path;
    const configuredUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api').replace(/\/+$/, '');
    const baseHost = configuredUrl.replace(/\/api$/, '');
    const usesLoopbackBackend = isLoopbackApiUrl(configuredUrl);

    if (path.startsWith('http://') || path.startsWith('https://')) {
        if (path.includes('localhost:8000') || path.includes('127.0.0.1:8000')) {
            const clean = path.replace(/^https?:\/\/(localhost|127\.0\.0\.1):8000\/?/, '');
            if (!usesLoopbackBackend) {
                return `${baseHost}/${clean}`;
            }
            if (typeof window !== 'undefined') {
                const isLocalHost = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
                if (!isLocalHost) {
                    return `${window.location.origin}/${clean}`;
                }
            }
        }
        return path;
    }
    const cleanPath = path.startsWith('/') ? path.slice(1) : path;
    if (typeof window !== 'undefined') {
        const isLocalHost = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
        if (!isLocalHost && usesLoopbackBackend) {
            return `${window.location.origin}/storage/${cleanPath.replace(/^storage\//, '')}`;
        }
    }
    if (cleanPath.startsWith('storage/')) {
        return `${baseHost}/${cleanPath}`;
    }
    return `${baseHost}/storage/${cleanPath}`;
}

export const AUTH_TOKEN_KEY = 'dtp_auth_token';
export const USER_SESSION_KEY = 'dtp_user_session';

export const authStorage = {
    getToken(): string | null {
        if (typeof window === 'undefined') return null;
        return localStorage.getItem(AUTH_TOKEN_KEY) || sessionStorage.getItem(AUTH_TOKEN_KEY);
    },
    setToken(token: string, remember = true): void {
        if (typeof window === 'undefined') return;
        apiRequestCache.invalidate();
        localStorage.removeItem(AUTH_TOKEN_KEY);
        sessionStorage.removeItem(AUTH_TOKEN_KEY);
        if (remember) {
            localStorage.setItem(AUTH_TOKEN_KEY, token);
        } else {
            sessionStorage.setItem(AUTH_TOKEN_KEY, token);
        }
    },
    getUser(): AppUserDTO | null {
        if (typeof window === 'undefined') return null;
        const raw = localStorage.getItem(USER_SESSION_KEY) || sessionStorage.getItem(USER_SESSION_KEY);
        try {
            return raw ? (JSON.parse(raw) as AppUserDTO) : null;
        } catch {
            return null;
        }
    },
    setUser(user: AppUserDTO, remember?: boolean): void {
        if (typeof window === 'undefined') return;
        const prevUser = this.getUser();
        const prevId = prevUser ? String(prevUser.id_user || prevUser.id || '') : '';
        const nextId = String(user.id_user || user.id || '');
        if (!prevUser || prevId !== nextId || prevUser.role !== user.role) {
            apiRequestCache.invalidate();
        }
        const usePersistent =
            remember !== undefined
                ? remember
                : Boolean(localStorage.getItem(AUTH_TOKEN_KEY)) || !sessionStorage.getItem(AUTH_TOKEN_KEY);
        const {
            bank: _omitBank,
            no_rekening: _omitNoRekening,
            tarif_per_sesi: _omitTarif,
            ...safeSessionUser
        } = user;
        void _omitBank;
        void _omitNoRekening;
        void _omitTarif;
        const serialized = JSON.stringify(safeSessionUser);
        localStorage.removeItem(USER_SESSION_KEY);
        sessionStorage.removeItem(USER_SESSION_KEY);
        if (usePersistent) {
            localStorage.setItem(USER_SESSION_KEY, serialized);
        } else {
            sessionStorage.setItem(USER_SESSION_KEY, serialized);
        }
        window.dispatchEvent(new Event('dtp:role-change'));
    },
    clearToken(): void {
        if (typeof window === 'undefined') return;
        apiRequestCache.invalidate();
        localStorage.removeItem(AUTH_TOKEN_KEY);
        sessionStorage.removeItem(AUTH_TOKEN_KEY);
        localStorage.removeItem(USER_SESSION_KEY);
        sessionStorage.removeItem(USER_SESSION_KEY);
        localStorage.removeItem('dtp_user_role');
        sessionStorage.removeItem('dtp_user_role');
        localStorage.removeItem('dtp_user_name');
        window.dispatchEvent(new Event('dtp:role-change'));
    }
};

export function notifySessionExpired(redirectPath?: string): void {
    authStorage.clearToken();
    apiRequestCache.invalidate();
    if (typeof window === 'undefined') return;

    const currentPath = redirectPath ?? `${window.location.pathname}${window.location.search}`;
    const expiredEvent = new CustomEvent('dtp:auth-expired', {
        cancelable: true,
        detail: { redirectPath: currentPath },
    });
    window.dispatchEvent(expiredEvent);

    if (!expiredEvent.defaultPrevented && !window.location.pathname.startsWith('/login')) {
        const redirectQuery =
            currentPath && currentPath !== '/'
                ? `&redirect=${encodeURIComponent(currentPath)}`
                : '';
        window.location.href = `/login?error=session_expired${redirectQuery}`;
    }
}

export class ApiValidationError extends Error {
    public status: number;
    public errors: Record<string, string[]>;
    public code?: string;

    constructor(message: string, errors: Record<string, string[]> = {}, status = 422, code?: string) {
        super(message);
        this.name = 'ApiValidationError';
        this.status = status;
        this.errors = errors;
        this.code = code;
    }
}

function resolveInvalidationPrefixes(endpoint: string): string[] | undefined {
    const clean = endpoint.split('?')[0].toLowerCase();
    if (clean.startsWith('/portofolio') || clean.startsWith('/komentar')) {
        return ['/portofolio'];
    }
    if (clean.startsWith('/bidang-kompetensi')) {
        return ['/bidang-kompetensi', '/users'];
    }
    if (clean.startsWith('/users')) {
        return ['/users', '/bidang-kompetensi', '/presensi', '/sesi-kelas/daftar-siswa'];
    }
    if (clean.startsWith('/sesi-kelas')) {
        return ['/sesi-kelas', '/presensi', '/payroll', '/users', '/logbook/status-sesi', '/jurnal-asesmen'];
    }
    if (clean.startsWith('/presensi')) {
        return ['/presensi', '/sesi-kelas'];
    }
    if (clean.startsWith('/logbook')) {
        return ['/logbook', '/jurnal-asesmen'];
    }
    if (clean.startsWith('/payroll')) {
        return ['/payroll'];
    }
    if (clean.startsWith('/materi-pembelajaran')) {
        return ['/materi-pembelajaran', '/sesi-kelas/opsi-materi'];
    }
    if (clean.startsWith('/info-lomba')) {
        return ['/info-lomba'];
    }
    if (clean.startsWith('/klaim-prestasi')) {
        return ['/klaim-prestasi'];
    }
    if (clean.startsWith('/profil')) {
        return ['/me', '/profil', '/users'];
    }
    return undefined;
}

export async function apiFetch<T = unknown>(
    endpoint: string,
    options: RequestInit = {}
): Promise<ApiResponse<T>> {
    const isFullUrl = endpoint.startsWith('http://') || endpoint.startsWith('https://');
    const apiBase = getApiBaseUrl();
    const url = isFullUrl ? endpoint : `${apiBase}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;
    const method = (options.method || 'GET').toUpperCase();

    const isLoginRequest =
        endpoint.toLowerCase().includes('/login') ||
        url.toLowerCase().includes('/login');

    const executeFetch = async (): Promise<ApiResponse<T>> => {
        const mergedHeaders = new Headers(options.headers);
        if (!mergedHeaders.has('Accept')) {
            mergedHeaders.set('Accept', 'application/json');
        }

        if (options.body !== undefined && !(options.body instanceof FormData) && !mergedHeaders.has('Content-Type')) {
            mergedHeaders.set('Content-Type', 'application/json');
        }

        const isInternalApiRequest = !isFullUrl || url.startsWith(apiBase);
        const token = authStorage.getToken();
        if (token && isInternalApiRequest && !mergedHeaders.has('Authorization')) {
            mergedHeaders.set('Authorization', `Bearer ${token}`);
        }

        const headers: Record<string, string> = {};
        mergedHeaders.forEach((value, key) => {
            headers[key] = value;
        });

        const controller =
            typeof AbortController !== 'undefined' && !options.signal ? new AbortController() : null;
        const timeoutId = controller ? setTimeout(() => controller.abort(), 30_000) : null;

        try {
            const response = await fetch(url, {
                ...options,
                headers,
                signal: options.signal || controller?.signal,
            });

            const rawText = await response.text().catch(() => '');
            let jsonData: LaravelErrorPayload | null = null;
            if (rawText.trim()) {
                try {
                    const parsed = JSON.parse(rawText);
                    if (parsed && typeof parsed === 'object') {
                        jsonData = parsed as LaravelErrorPayload;
                    }
                } catch {
                    jsonData = null;
                }
            }

            if (!response.ok) {
                if (response.status === 401 && !isLoginRequest) {
                    notifySessionExpired();
                }

                const resolved = resolveLaravelHttpError({
                    status: response.status,
                    rawText,
                    jsonData,
                    isLoginRequest,
                });

                throw new ApiValidationError(
                    resolved.message,
                    resolved.errors,
                    response.status,
                    resolved.code
                );
            }

            if (isHtmlErrorPayload(rawText)) {
                throw new ApiValidationError(
                    'Server mengembalikan halaman HTML yang tidak valid. Periksa konfigurasi API backend.',
                    {},
                    502
                );
            }

            if (response.status === 204 || !rawText.trim()) {
                return { success: true } as ApiResponse<T>;
            }

            if (jsonData === null) {
                throw new ApiValidationError('Format respons server tidak valid.', {}, response.status);
            }

            return jsonData as unknown as ApiResponse<T>;
        } catch (err) {
            if (err instanceof ApiValidationError) {
                throw err;
            }
            throw new Error(translateNetworkError(err));
        } finally {
            if (timeoutId) {
                clearTimeout(timeoutId);
            }
        }
    };

    if (method !== 'GET' && method !== 'HEAD') {
        const prefixes = resolveInvalidationPrefixes(endpoint);
        apiRequestCache.invalidate(prefixes);
        try {
            return await executeFetch();
        } finally {
            apiRequestCache.invalidate(prefixes);
        }
    }

    if (options.cache === 'no-store') {
        return executeFetch();
    }

    const rawToken = authStorage.getToken();
    const tokenScope = rawToken
        ? `${rawToken.slice(Math.floor(rawToken.length / 2), Math.floor(rawToken.length / 2) + 12)}:${rawToken.slice(-12)}`
        : 'anon';
    const isRealtimeEndpoint =
        endpoint.includes('/check-session') ||
        endpoint.includes('/sesi-kelas/status-hari-ini') ||
        endpoint.includes('/logbook/status-sesi');
    const isProfileEndpoint = endpoint.includes('/me') || endpoint.includes('/profil');

    return apiRequestCache.run({
        key: `${tokenScope}:${url}`,
        ttlMs: isRealtimeEndpoint ? 0 : isProfileEndpoint ? 12_000 : 25_000,
        loader: executeFetch,
    });
}

export const apiClient = {
    get: <T = unknown>(endpoint: string, headers?: HeadersInit) =>
        apiFetch<T>(endpoint, { method: 'GET', headers }),

    post: <T = unknown>(endpoint: string, body?: unknown, headers?: HeadersInit) =>
        apiFetch<T>(endpoint, {
            method: 'POST',
            body: body instanceof FormData ? body : JSON.stringify(body),
            headers,
        }),

    put: <T = unknown>(endpoint: string, body?: unknown, headers?: HeadersInit) =>
        apiFetch<T>(endpoint, {
            method: 'PUT',
            body: body instanceof FormData ? body : JSON.stringify(body),
            headers,
        }),

    patch: <T = unknown>(endpoint: string, body?: unknown, headers?: HeadersInit) =>
        apiFetch<T>(endpoint, {
            method: 'PATCH',
            body: body instanceof FormData ? body : JSON.stringify(body),
            headers,
        }),

    delete: <T = unknown>(endpoint: string, headers?: HeadersInit) =>
        apiFetch<T>(endpoint, { method: 'DELETE', headers }),
};
