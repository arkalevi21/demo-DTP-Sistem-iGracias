'use client';

import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import Sidebar from './Sidebar/Sidebar';
import TopHeader from './TopHeader';
import DemoDayPresenterPopover from './DemoDayPresenterPopover';
import PostLoginPushPrompt from './PostLoginPushPrompt';
import { AdminMobileBottomDock } from '@/components/dashboard/admin/AdminMobileBottomDock';
import { useSidebar } from '@/components/SidebarContext';
import { AUTH_TOKEN_KEY, authStorage } from '@/services/apiClient';
import { canRoleAccessPath } from './navigationConfig';

function subscribeNoop() {
    return () => {};
}

function isTokenExpired(token: string | null): boolean {
    if (!token || !token.includes('.')) return false;
    try {
        const parts = token.split('.');
        if (parts[1]) {
            const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
            const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
            const payload = JSON.parse(atob(padded)) as { exp?: number };
            if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) {
                return true;
            }
        }
    } catch {
        return false;
    }
    return false;
}

function getSafeRedirectTarget(): string {
    if (typeof window === 'undefined') return '/';
    const raw = new URLSearchParams(window.location.search).get('redirect');
    if (raw && raw.startsWith('/') && !raw.startsWith('//') && !raw.startsWith('/login')) {
        return raw;
    }
    return '/';
}

export default function ClientLayout({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();
    const router = useRouter();
    const { userRole } = useSidebar();
    const isMounted = useSyncExternalStore(subscribeNoop, () => true, () => false);

    const isLoginPage = pathname === '/login';
    const isDashboard = pathname === '/';
    const isStudent = userRole === 'student';

    const authState = !isMounted
        ? { authenticated: false, expired: false }
        : (() => {
              const token = authStorage.getToken();
              if (!token) {
                  return { authenticated: false, expired: false };
              }
              if (isTokenExpired(token)) {
                  return { authenticated: false, expired: true };
              }
              return { authenticated: true, expired: false };
          })();

    const accessCheck = useMemo(() => {
        if (!authState.authenticated || isLoginPage) {
            return { allowed: true, redirectTo: '/' };
        }
        return canRoleAccessPath(userRole, pathname);
    }, [authState.authenticated, isLoginPage, userRole, pathname]);

    useEffect(() => {
        if (!isMounted) return;

        if (authState.expired) {
            authStorage.clearToken();
            if (!isLoginPage) {
                const redirectSuffix = pathname && pathname !== '/' ? `&redirect=${encodeURIComponent(pathname)}` : '';
                router.replace(`/login?error=session_expired${redirectSuffix}`);
            }
            return;
        }

        if (!authState.authenticated && !isLoginPage) {
            const redirectSuffix = pathname && pathname !== '/' ? `?redirect=${encodeURIComponent(pathname)}` : '';
            router.replace(`/login${redirectSuffix}`);
            return;
        }

        if (authState.authenticated && isLoginPage) {
            router.replace(getSafeRedirectTarget());
            return;
        }

        if (authState.authenticated && !accessCheck.allowed) {
            router.replace(accessCheck.redirectTo);
        }
    }, [isMounted, authState.authenticated, authState.expired, isLoginPage, pathname, accessCheck, router]);

    useEffect(() => {
        if (!isMounted || typeof window === 'undefined') return;

        const navigateToExpiredLogin = (rawPath?: string) => {
            if (isLoginPage || pathname === '/login') return;
            const targetPath = rawPath || `${pathname}${window.location.search}`;
            const redirectSuffix =
                targetPath && targetPath !== '/' && !targetPath.startsWith('/login')
                    ? `&redirect=${encodeURIComponent(targetPath)}`
                    : '';
            router.replace(`/login?error=session_expired${redirectSuffix}`);
        };

        const handleAuthExpired = (event: Event) => {
            event.preventDefault();
            const customEvent = event as CustomEvent<{ redirectPath?: string }>;
            navigateToExpiredLogin(customEvent.detail?.redirectPath);
        };

        const handleStorageSync = (event: StorageEvent) => {
            if (event.key === AUTH_TOKEN_KEY && !event.newValue) {
                authStorage.clearToken();
                navigateToExpiredLogin();
            }
        };

        window.addEventListener('dtp:auth-expired', handleAuthExpired);
        window.addEventListener('storage', handleStorageSync);
        return () => {
            window.removeEventListener('dtp:auth-expired', handleAuthExpired);
            window.removeEventListener('storage', handleStorageSync);
        };
    }, [isMounted, isLoginPage, pathname, router]);

    if (isLoginPage) {
        return <main className="min-h-screen bg-white text-neutral-900">{children}</main>;
    }

    if (!isMounted || !authState.authenticated || !accessCheck.allowed) {
        return (
            <div
                role="status"
                aria-live="polite"
                className="min-h-screen bg-neutral-50 flex flex-col items-center justify-center gap-2.5"
            >
                <Loader2 className="w-6 h-6 text-[#D6001C] animate-spin" aria-hidden="true" />
                <p className="text-xs text-neutral-500 font-medium">
                    {authState.authenticated && !accessCheck.allowed ? 'Mengalihkan sesuai hak akses…' : 'Memuat sistem…'}
                </p>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-neutral-50/50">
            <a
                href="#main-content"
                className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[120] focus:px-3.5 focus:py-2 focus:rounded-lg focus:bg-neutral-900 focus:text-white focus:text-xs focus:font-semibold"
            >
                Lewati ke konten utama
            </a>
            <Sidebar />
            <div className="lg:pl-64 transition-[padding] duration-300 flex flex-col min-h-screen">
                <TopHeader
                    hideOnDesktop={isStudent && isDashboard}
                    hideOnMobile={isDashboard}
                    useBackOnMobile={!isDashboard}
                />
                <main
                    id="main-content"
                    tabIndex={-1}
                    className={`flex-1 focus:outline-none ${
                        isDashboard
                            ? 'p-0'
                            : 'p-3.5 sm:p-6 pb-24 md:pb-6 lg:p-7 2xl:p-9'
                    } min-h-[calc(100vh-3.5rem)] sm:min-h-[calc(100vh-4rem)] flex flex-col`}
                >
                    {children}
                </main>
            </div>
            <AdminMobileBottomDock />
            <PostLoginPushPrompt />
            <DemoDayPresenterPopover />
        </div>
    );
}
