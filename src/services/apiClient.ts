import { ApiResponse, AppUserDTO, LaravelErrorResponse } from '@/types/api';
import { apiRequestCache } from '@/utils/requestCache';

/**
 * Konfigurasi API Base URL.
 * Secara default mengarah ke Next.js API proxy (`/api`), namun dapat langsung
 * diarahkan ke backend Laravel live dengan mengatur `NEXT_PUBLIC_API_URL`
 * di file `.env.local` (contoh: `http://localhost:8000/api`).
 */
export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || '/api';

function isLoopbackApiUrl(url: string): boolean {
    return url.includes('localhost') || url.includes('127.0.0.1');
}

/**
 * Mendapatkan API Base URL dinamis.
 * Jika backend masih berjalan di localhost/127.0.0.1 dan frontend diakses dari perangkat lain
 * (misal HP via ngrok atau IP jaringan lokal), otomatis gunakan proxy Next.js `/laravel-api`.
 */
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

/**
 * Helper untuk mendapatkan URL absolut berkas dari storage Laravel (misal foto profil, bukti transfer, lampiran).
 */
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

/**
 * Helper untuk token otentikasi
 */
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
        apiRequestCache.invalidate();
        const usePersistent =
            remember !== undefined
                ? remember
                : Boolean(localStorage.getItem(AUTH_TOKEN_KEY)) || !sessionStorage.getItem(AUTH_TOKEN_KEY);
        const serialized = JSON.stringify(user);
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
    }
};

/**
 * Custom error class untuk response validasi standar Laravel (HTTP 422)
 * dan error kode Alternative Flow (AF2 / AF3).
 */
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

/**
 * Helper fetcher yang siap menghubungkan frontend dengan backend Laravel.
 * Menyertakan header Accept: application/json, Bearer Token otomatis,
 * serta parsing error validasi Laravel 422.
 */
export async function apiFetch<T = unknown>(
    endpoint: string,
    options: RequestInit = {}
): Promise<ApiResponse<T>> {
    const isFullUrl = endpoint.startsWith('http://') || endpoint.startsWith('https://');
    const apiBase = getApiBaseUrl();
    const url = isFullUrl ? endpoint : `${apiBase}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;
    const method = (options.method || 'GET').toUpperCase();

    const executeFetch = async (): Promise<ApiResponse<T>> => {
        const headers: Record<string, string> = {
            'Accept': 'application/json',
            ...(options.headers as Record<string, string>),
        };

        if (!(options.body instanceof FormData)) {
            headers['Content-Type'] = 'application/json';
        }

        // Ambil auth token jika tersimpan di localStorage / sessionStorage
        const token = authStorage.getToken();
        if (token && !headers['Authorization']) {
            headers['Authorization'] = `Bearer ${token}`;
        }

        try {
            const response = await fetch(url, {
                ...options,
                headers,
            });

            const data = await response.json().catch(() => ({}));

            if (!response.ok) {
                const errData = data as LaravelErrorResponse;
                let message = errData.message || `Request gagal dengan status ${response.status}`;
                if (response.status === 401) {
                    // AF1.4 (Token Expired / Sesi Habis)
                    authStorage.clearToken();
                    message = 'Sesi Anda telah habis, silakan login kembali';
                    if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
                        const currentPath = window.location.pathname + window.location.search;
                        const redirectQuery = currentPath && currentPath !== '/' ? `&redirect=${encodeURIComponent(currentPath)}` : '';
                        window.location.href = `/login?error=session_expired${redirectQuery}`;
                    }
                } else if (response.status === 403) {
                    message = errData.message || 'Akses ditolak (403 Forbidden). Anda tidak memiliki hak akses admin ke resource ini.';
                } else if (errData.errors && typeof errData.errors === 'object') {
                    const details = Object.entries(errData.errors)
                        .map(([field, errs]) => `${field}: ${Array.isArray(errs) ? errs.join(', ') : errs}`)
                        .join('; ');
                    if (details) {
                        message = `${message} (${details})`;
                    }
                }
                throw new ApiValidationError(
                    message,
                    errData.errors || {},
                    response.status,
                    errData.code
                );
            }

            return data as ApiResponse<T>;
        } catch (err) {
            if (err instanceof ApiValidationError) {
                throw err;
            }
            throw new Error(err instanceof Error ? err.message : 'Terjadi kesalahan jaringan');
        }
    };

    if (method !== 'GET' && method !== 'HEAD') {
        apiRequestCache.invalidate();
        try {
            return await executeFetch();
        } finally {
            apiRequestCache.invalidate();
        }
    }

    if (options.cache === 'no-store') {
        return executeFetch();
    }

    const tokenScope = (authStorage.getToken() || 'anon').slice(-12);
    const isRealtimeEndpoint =
        endpoint.includes('/me') ||
        endpoint.includes('/check-session') ||
        endpoint.includes('/sesi-kelas/status-hari-ini');

    return apiRequestCache.run({
        key: `${tokenScope}:${url}`,
        ttlMs: isRealtimeEndpoint ? 0 : 25_000,
        loader: executeFetch,
    });
}

/**
 * REST Client Object memudahkan pemanggilan api.<method>(endpoint, data)
 */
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
