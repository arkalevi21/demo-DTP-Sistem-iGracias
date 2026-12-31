'use client';

import React, { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import clsx from 'clsx';
import {
    BookOpen,
    CheckSquare,
    DollarSign,
    History,
    Home,
    Image as ImageIcon,
    Layers,
    LayoutGrid,
    Loader2,
    LogOut,
    LucideIcon,
    User,
    X,
} from 'lucide-react';
import { NAVIGATION_MENUS, isMenuItemActive, isOwnPortfolioPath } from '@/components/layout/navigationConfig';
import { useSidebar } from '@/components/SidebarContext';
import { authService } from '@/services/authService';
import { authStorage } from '@/services/apiClient';
import { UserRole } from '@/types';

function subscribeStorage(cb: () => void): () => void {
    if (typeof window === 'undefined') return () => {};
    window.addEventListener('storage', cb);
    return () => window.removeEventListener('storage', cb);
}

function getCurrentUserIdSnapshot(): string {
    const u = authStorage.getUser();
    return u ? String(u.id_user || u.id || '') : '';
}

interface DockTabItem {
    href: string;
    label: string;
    icon: LucideIcon;
    isCenterPrimary?: boolean;
    matchExact?: boolean;
}

const ROLE_DOCK_TABS: Record<UserRole, DockTabItem[]> = {
    admin: [
        { href: '/', label: 'Beranda', icon: Home, matchExact: true },
        { href: '/attendance', label: 'Presensi', icon: CheckSquare },
        { href: '/jurnal/history', label: 'Jurnal', icon: History, isCenterPrimary: true },
        { href: '/payroll', label: 'Honor', icon: DollarSign },
    ],
    internal_mentor: [
        { href: '/', label: 'Beranda', icon: Home, matchExact: true },
        { href: '/materials', label: 'Materi', icon: BookOpen },
        { href: '/jurnal', label: 'Jurnal', icon: Layers, isCenterPrimary: true, matchExact: true },
        { href: '/attendance', label: 'Presensi', icon: CheckSquare },
    ],
    industry_mentor: [
        { href: '/', label: 'Beranda', icon: Home, matchExact: true },
        { href: '/materials', label: 'Materi', icon: BookOpen },
        { href: '/jurnal', label: 'Jurnal', icon: Layers, isCenterPrimary: true, matchExact: true },
        { href: '/payroll', label: 'Honor', icon: DollarSign },
    ],
    student: [
        { href: '/', label: 'Beranda', icon: Home, matchExact: true },
        { href: '/materials', label: 'Materi', icon: BookOpen },
        { href: '/logbook', label: 'Logbook', icon: Layers, isCenterPrimary: true },
        { href: '/gallery', label: 'Galeri', icon: ImageIcon },
    ],
};

function isTabActive(pathname: string, tab: DockTabItem, currentUserId?: string): boolean {
    if (tab.href === '/portfolio') return isOwnPortfolioPath(pathname, currentUserId);
    if (tab.matchExact) return pathname === tab.href;
    return pathname === tab.href || pathname.startsWith(`${tab.href}/`);
}

export function AdminMobileBottomDock({ role }: { role?: UserRole }) {
    const pathname = usePathname();
    const router = useRouter();
    const { userRole } = useSidebar();
    const currentUserId = useSyncExternalStore(subscribeStorage, getCurrentUserIdSnapshot, () => '');
    const [isSheetOpen, setIsSheetOpen] = useState(false);
    const [confirmLogout, setConfirmLogout] = useState(false);
    const [isLoggingOut, setIsLoggingOut] = useState(false);

    const activeRole = (role || userRole || 'admin') as UserRole;
    const dockTabs = ROLE_DOCK_TABS[activeRole] || ROLE_DOCK_TABS.admin;
    const roleMenus = useMemo(
        () => (NAVIGATION_MENUS[activeRole] || NAVIGATION_MENUS.admin).filter((item) => item.href !== '/'),
        [activeRole]
    );

    const roleDisplayTitle =
        activeRole === 'admin'
            ? 'Semua Menu Admin'
            : activeRole === 'industry_mentor'
            ? 'Menu Mentor Industri'
            : activeRole === 'internal_mentor'
            ? 'Menu Guru Internal'
            : 'Semua Menu Siswa';

    const roleShortLabel =
        activeRole === 'admin'
            ? 'Admin'
            : activeRole === 'industry_mentor'
            ? 'Mentor Industri'
            : activeRole === 'internal_mentor'
            ? 'Guru Internal'
            : 'Siswa DTP';

    const isOtherActive = !dockTabs.some((tab) => isTabActive(pathname, tab, currentUserId));

    const closeSheet = () => {
        if (isLoggingOut) return;
        setIsSheetOpen(false);
        setConfirmLogout(false);
    };

    useEffect(() => {
        if (!isSheetOpen) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && !isLoggingOut) {
                setIsSheetOpen(false);
                setConfirmLogout(false);
            }
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [isSheetOpen, isLoggingOut]);

    const handleConfirmLogout = async () => {
        setIsLoggingOut(true);
        try {
            await authService.logout();
        } catch {
            authStorage.clearToken();
        } finally {
            setIsLoggingOut(false);
            setIsSheetOpen(false);
            setConfirmLogout(false);
            router.replace('/login');
        }
    };

    return (
        <>
            {isSheetOpen && (
                <div
                    className="md:hidden fixed inset-0 z-40 flex items-end justify-center p-3 bg-black/55 animate-in fade-in duration-150 overflow-hidden"
                    onClick={closeSheet}
                >
                    <div
                        role="dialog"
                        aria-modal="true"
                        aria-label={roleDisplayTitle}
                        className="w-full max-w-md bg-white rounded-2xl border border-neutral-200 shadow-2xl p-4 pb-5 space-y-4 max-h-[82vh] overflow-y-auto overflow-x-hidden touch-pan-y overscroll-contain animate-in slide-in-from-bottom duration-200"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between gap-2 pb-2 border-b border-neutral-100">
                            <h3 className="text-sm font-extrabold text-neutral-900">
                                {roleDisplayTitle}
                            </h3>
                            <button
                                type="button"
                                onClick={closeSheet}
                                className="p-2 rounded-xl text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 cursor-pointer"
                                aria-label="Tutup menu lainnya"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <div className="grid grid-cols-4 gap-x-2 gap-y-3.5">
                            {roleMenus.map((item) => {
                                const Icon = item.icon;
                                const active = isMenuItemActive(pathname, item.href, roleMenus, currentUserId);
                                return (
                                    <Link
                                        key={item.href}
                                        href={item.href}
                                        onClick={closeSheet}
                                        className="flex flex-col items-center gap-1.5 active:scale-95 transition-transform"
                                    >
                                        <div
                                            className={clsx(
                                                'w-12 h-12 rounded-2xl border flex items-center justify-center transition-colors',
                                                active
                                                    ? 'bg-[#D6001C] text-white border-[#D6001C] shadow-xs'
                                                    : 'bg-neutral-50 text-[#D6001C] border-neutral-200/80'
                                            )}
                                        >
                                            <Icon className="w-5 h-5" />
                                        </div>
                                        <span
                                            className={clsx(
                                                'text-[11px] text-center leading-tight line-clamp-2',
                                                active
                                                    ? 'font-bold text-[#D6001C]'
                                                    : 'font-semibold text-neutral-700'
                                            )}
                                        >
                                            {item.name}
                                        </span>
                                    </Link>
                                );
                            })}
                        </div>

                        {confirmLogout ? (
                            <div className="pt-3 border-t border-neutral-100 space-y-2.5">
                                <p className="text-xs font-semibold text-neutral-800 text-center">
                                    Keluar dari sesi {roleShortLabel} saat ini?
                                </p>
                                <div className="grid grid-cols-2 gap-2">
                                    <button
                                        type="button"
                                        disabled={isLoggingOut}
                                        onClick={() => setConfirmLogout(false)}
                                        className="h-10 px-3 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-700 text-xs font-semibold cursor-pointer disabled:opacity-50"
                                    >
                                        Batal
                                    </button>
                                    <button
                                        type="button"
                                        disabled={isLoggingOut}
                                        onClick={handleConfirmLogout}
                                        className="h-10 px-3 rounded-xl bg-[#D6001C] hover:bg-[#B50018] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                                    >
                                        {isLoggingOut ? (
                                            <Loader2 className="w-4 h-4 animate-spin" />
                                        ) : (
                                            <LogOut className="w-4 h-4" />
                                        )}
                                        <span>{isLoggingOut ? 'Keluar…' : 'Ya, Keluar'}</span>
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <div className="grid grid-cols-2 gap-2 pt-3 border-t border-neutral-100">
                                <Link
                                    href="/settings"
                                    onClick={closeSheet}
                                    className="h-10 px-3 rounded-xl border border-neutral-200 bg-neutral-50/70 hover:bg-neutral-100 text-neutral-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                                >
                                    <User className="w-4 h-4 text-neutral-700" />
                                    <span>Profil</span>
                                </Link>
                                <button
                                    type="button"
                                    onClick={() => setConfirmLogout(true)}
                                    className="h-10 px-3 rounded-xl border border-red-300 bg-white hover:bg-neutral-50 text-[#D6001C] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                                >
                                    <LogOut className="w-4 h-4" />
                                    <span>Keluar</span>
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            )}

            <nav
                aria-label={`Navigasi Cepat Mobile ${roleShortLabel}`}
                className="md:hidden fixed bottom-3 left-3.5 right-3.5 z-30 bg-white border border-neutral-200/90 rounded-2xl shadow-lg px-1.5 py-1.5"
            >
                <div className="grid grid-cols-5 items-center gap-1">
                    {dockTabs.map((tab) => {
                        const Icon = tab.icon;
                        const active = isTabActive(pathname, tab, currentUserId);

                        if (tab.isCenterPrimary) {
                            return (
                                <Link
                                    key={tab.href}
                                    href={tab.href}
                                    onClick={closeSheet}
                                    aria-current={active ? 'page' : undefined}
                                    className={clsx(
                                        'flex flex-col items-center justify-center py-1.5 rounded-xl active:scale-95 transition-[transform,colors]',
                                        active
                                            ? 'bg-[#D6001C] text-white font-bold shadow-xs'
                                            : 'text-neutral-600 hover:text-neutral-900 font-semibold'
                                    )}
                                >
                                    <Icon className={clsx('w-4 h-4', active && 'stroke-[2.2]')} aria-hidden="true" />
                                    <span className="text-[10px] mt-0.5 leading-none">{tab.label}</span>
                                </Link>
                            );
                        }

                        return (
                            <Link
                                key={tab.href}
                                href={tab.href}
                                onClick={closeSheet}
                                aria-current={active ? 'page' : undefined}
                                className={clsx(
                                    'flex flex-col items-center justify-center py-1.5 rounded-xl transition-colors',
                                    active
                                        ? 'text-[#D6001C] bg-neutral-100 font-bold'
                                        : 'text-neutral-600 hover:text-neutral-900 font-semibold'
                                )}
                            >
                                <Icon className={clsx('w-4 h-4', active && 'stroke-[2.2]')} aria-hidden="true" />
                                <span className="text-[10px] mt-0.5 leading-none">{tab.label}</span>
                            </Link>
                        );
                    })}

                    <button
                        type="button"
                        onClick={() => {
                            setConfirmLogout(false);
                            setIsSheetOpen((prev) => !prev);
                        }}
                        className={clsx(
                            'flex flex-col items-center justify-center py-1.5 rounded-xl transition-colors cursor-pointer',
                            isSheetOpen || isOtherActive
                                ? 'text-[#D6001C] bg-neutral-100 font-bold'
                                : 'text-neutral-600 hover:text-neutral-900 font-semibold'
                        )}
                        aria-expanded={isSheetOpen}
                        aria-label="Buka semua menu lainnya"
                    >
                        <LayoutGrid className={clsx('w-4 h-4', (isSheetOpen || isOtherActive) && 'stroke-[2.2]')} />
                        <span className="text-[10px] mt-0.5 leading-none">Lainnya</span>
                    </button>
                </div>
            </nav>
        </>
    );
}
