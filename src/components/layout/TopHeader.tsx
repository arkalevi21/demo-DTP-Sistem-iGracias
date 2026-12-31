'use client';

import { useState, useMemo, useEffect, useCallback } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { ArrowLeft, Bell, Menu, X, Check, ChevronRight } from 'lucide-react';
import clsx from 'clsx';
import { useSidebar } from '@/components/SidebarContext';
import { authStorage } from '@/services/apiClient';
import { NAVIGATION_MENUS, isOwnPortfolioPath } from '@/components/layout/navigationConfig';
import { getCurrentSemesterLabel } from '@/utils/dateHelpers';
import { useDemoSchedule } from '@/hooks/useDemoSchedule';
import {
    DtpNotificationItem,
    NOTIFICATIONS_UPDATED_EVENT,
    fetchRoleNotifications,
    markAllNotificationsRead,
    markNotificationRead,
} from '@/services/notificationService';

interface TopHeaderProps {
    hideOnMobile?: boolean;
    hideOnDesktop?: boolean;
    useBackOnMobile?: boolean;
    hideEntirely?: boolean;
    className?: string;
}

export default function TopHeader({
    hideOnMobile = false,
    hideOnDesktop = false,
    useBackOnMobile = false,
    hideEntirely = false,
    className = '',
}: TopHeaderProps) {
    const { toggleSidebar, userRole } = useSidebar();
    const pathname = usePathname();
    const [showNotifications, setShowNotifications] = useState(false);

    const mobileBackTarget = useMemo(() => {
        const isStudent = userRole === 'student';
        if (pathname.startsWith('/users')) return { href: '/', title: 'Kelola Pengguna' };
        if (pathname.startsWith('/planner')) return { href: '/', title: 'Kelola Bidang' };
        if (pathname === '/materials') {
            return {
                href: '/',
                title: userRole === 'admin' ? 'Kelola Materi' : isStudent ? 'Materi Belajar' : 'Materi Pembelajaran',
            };
        }
        if (pathname.startsWith('/materials/')) return { href: '/materials', title: 'Detail Materi' };
        if (pathname === '/logbook') return { href: '/', title: 'Logbook Harian' };
        if (pathname === '/portfolio') return { href: '/', title: 'Portofolio Saya' };
        if (pathname.startsWith('/portfolio/')) {
            const uid = String(authStorage.getUser()?.id_user || authStorage.getUser()?.id || '');
            return isOwnPortfolioPath(pathname, uid)
                ? { href: '/', title: 'Portofolio Saya' }
                : { href: '/gallery', title: 'Portofolio Siswa' };
        }
        if (pathname === '/jurnal') return { href: '/', title: 'Jurnal Mengajar' };
        if (pathname === '/jurnal/history') return { href: '/', title: 'Riwayat Jurnal' };
        if (pathname.startsWith('/jurnal/history/')) return { href: '/jurnal/history', title: 'Detail Jurnal' };
        if (pathname.startsWith('/attendance')) return { href: '/', title: isStudent ? 'Presensi Saya' : 'Presensi Siswa' };
        if (pathname === '/students') return { href: '/', title: userRole === 'admin' ? 'Pemetaan Siswa' : 'Pantauan Siswa' };
        if (pathname.startsWith('/students/')) return { href: '/students', title: 'Detail Siswa' };
        if (pathname === '/competition') return { href: '/', title: userRole === 'admin' ? 'Kelola Lomba' : 'Info Lomba' };
        if (pathname.startsWith('/competition/')) return { href: '/competition', title: 'Detail Lomba' };
        if (pathname.startsWith('/prestasi')) return { href: '/', title: isStudent ? 'Prestasi Saya' : 'Prestasi Siswa' };
        if (pathname === '/reports') return { href: '/', title: 'Laporan Bidang' };
        if (pathname.startsWith('/reports/')) return { href: '/reports', title: 'Detail Laporan' };
        if (pathname.startsWith('/payroll')) return { href: '/', title: userRole === 'admin' ? 'Honor Pengajar' : 'Honor Saya' };
        if (pathname.startsWith('/settings')) return { href: '/', title: 'Pengaturan Akun' };
        if (pathname.startsWith('/notifications')) return { href: '/', title: 'Notifikasi' };
        if (pathname.startsWith('/announcements')) return { href: '/', title: 'Pengumuman' };
        if (pathname.startsWith('/gallery')) return { href: '/', title: isStudent ? 'Galeri Sekolah' : 'Galeri Karya' };
        if (pathname.startsWith('/schedule')) return { href: '/', title: isStudent ? 'Jadwal Saya' : userRole === 'admin' ? 'Jadwal KBM' : 'Jadwal Mengajar' };
        return { href: '/', title: userRole === 'admin' ? 'Menu Admin' : isStudent ? 'Menu Siswa' : 'Menu Pengajar' };
    }, [pathname, userRole]);
    const [notifications, setNotifications] = useState<DtpNotificationItem[]>([]);
    const [filterTab, setFilterTab] = useState<'all' | 'penting' | 'interaksi' | 'unread'>('all');
    const semesterLabel = useMemo(() => getCurrentSemesterLabel(), []);
    const { formattedDateLong: todayLabel } = useDemoSchedule();

    const currentRole = userRole || 'admin';

    const desktopHeaderMeta = useMemo(() => {
        const isStudent = userRole === 'student';
        const menuList = NAVIGATION_MENUS[currentRole] || [];

        if (pathname.startsWith('/materials/')) {
            return {
                parentHref: '/materials',
                parentLabel: userRole === 'admin' ? 'Kelola Materi' : isStudent ? 'Materi Belajar' : 'Materi Pembelajaran',
                title: 'Detail Materi',
            };
        }
        if (pathname.startsWith('/jurnal/history/')) {
            return {
                parentHref: '/jurnal/history',
                parentLabel: 'Riwayat Jurnal',
                title: 'Detail Sesi Jurnal',
            };
        }
        if (pathname.startsWith('/students/')) {
            return {
                parentHref: '/students',
                parentLabel: userRole === 'admin' ? 'Pemetaan Siswa' : 'Pantauan Siswa',
                title: 'Detail Siswa',
            };
        }
        if (pathname.startsWith('/competition/')) {
            return {
                parentHref: '/competition',
                parentLabel: userRole === 'admin' ? 'Kelola Lomba' : 'Info Lomba',
                title: 'Detail Lomba',
            };
        }
        if (pathname.startsWith('/reports/')) {
            return {
                parentHref: '/reports',
                parentLabel: 'Laporan Bidang',
                title: 'Detail Laporan Bidang',
            };
        }
        if (pathname.startsWith('/gallery/')) {
            return {
                parentHref: '/gallery',
                parentLabel: isStudent ? 'Galeri Sekolah' : 'Galeri Karya',
                title: 'Detail Karya',
            };
        }
        if (pathname.startsWith('/portfolio/')) {
            const uid = String(authStorage.getUser()?.id_user || authStorage.getUser()?.id || '');
            if (isOwnPortfolioPath(pathname, uid)) {
                return { section: 'Karya & Prestasi', title: 'Portofolio Saya' };
            }
            return {
                parentHref: '/gallery',
                parentLabel: isStudent ? 'Galeri Sekolah' : 'Galeri Karya',
                title: 'Portofolio Siswa',
            };
        }
        if (pathname.startsWith('/settings')) {
            return { section: 'Akun', title: 'Pengaturan Akun' };
        }
        if (pathname.startsWith('/notifications')) {
            return { section: 'Sistem', title: 'Notifikasi' };
        }
        if (pathname.startsWith('/announcements')) {
            return { section: 'Manajemen Sistem', title: 'Pengumuman' };
        }

        const matchedMenu = menuList.find((item) =>
            item.href === '/' ? pathname === '/' : pathname === item.href || pathname.startsWith(`${item.href}/`)
        );
        if (matchedMenu) {
            return {
                section: matchedMenu.section,
                title: matchedMenu.name,
            };
        }

        return {
            title: mobileBackTarget.title,
        };
    }, [pathname, userRole, currentRole, mobileBackTarget.title]);

    const syncNotifications = useCallback(async () => {
        const list = await fetchRoleNotifications(currentRole);
        setNotifications(list);
    }, [currentRole]);

    useEffect(() => {
        if (hideEntirely) return;
        let isMounted = true;

        const runSync = async () => {
            const list = await fetchRoleNotifications(currentRole);
            if (isMounted) setNotifications(list);
        };

        void runSync();
        window.addEventListener(NOTIFICATIONS_UPDATED_EVENT, runSync);
        return () => {
            isMounted = false;
            window.removeEventListener(NOTIFICATIONS_UPDATED_EVENT, runSync);
        };
    }, [currentRole, hideEntirely]);

    if (hideEntirely) return null;

    const unreadCount = notifications.filter((n) => !n.read).length;

    const handleMarkAllAsRead = () => {
        const ids = notifications.map((n) => n.id);
        markAllNotificationsRead(ids);
        void syncNotifications();
    };

    const filteredNotifications =
        filterTab === 'unread'
            ? notifications.filter((n) => !n.read)
            : filterTab === 'penting'
            ? notifications.filter((n) => n.group === 'penting')
            : filterTab === 'interaksi'
            ? notifications.filter((n) => n.group === 'interaksi')
            : notifications;

    return (
        <header
            className={clsx(
                'sticky top-0 z-30 h-14 sm:h-16 w-full items-center border-b border-neutral-200/80 bg-white px-3.5 sm:px-6 lg:px-7 2xl:px-9 shadow-2xs',
                hideOnMobile && hideOnDesktop
                    ? 'hidden md:flex lg:hidden'
                    : hideOnMobile
                    ? 'hidden md:flex'
                    : hideOnDesktop
                    ? 'flex lg:hidden'
                    : 'flex',
                className
            )}
        >
            <div className="w-full max-w-[1680px] mx-auto flex items-center justify-between gap-4">
            <div className={clsx('flex items-center lg:hidden min-w-0', useBackOnMobile && 'flex-1 md:flex-initial')}>
                {useBackOnMobile ? (
                    <>
                        <div className="md:hidden flex items-center gap-2.5 min-w-0">
                            <Link
                                href={mobileBackTarget.href}
                                className="inline-flex items-center justify-center w-9 h-9 -ml-1.5 rounded-xl text-neutral-800 hover:bg-neutral-100 active:scale-95 transition-all shrink-0"
                                aria-label={`Kembali dari ${mobileBackTarget.title}`}
                            >
                                <ArrowLeft className="h-5 w-5 text-neutral-900" />
                            </Link>
                            <h1 className="text-base font-extrabold text-neutral-900 tracking-tight truncate">
                                {mobileBackTarget.title}
                            </h1>
                        </div>
                        <button
                            onClick={toggleSidebar}
                            className="hidden md:inline-flex rounded-lg p-2 -ml-1 text-neutral-700 hover:bg-neutral-100 hover:text-neutral-900 transition-colors cursor-pointer"
                            aria-label="Buka menu navigasi"
                        >
                            <Menu className="h-5 w-5" />
                        </button>
                    </>
                ) : (
                    <button
                        onClick={toggleSidebar}
                        className="rounded-lg p-2 -ml-1 text-neutral-700 hover:bg-neutral-100 hover:text-neutral-900 transition-colors cursor-pointer"
                        aria-label="Buka menu navigasi"
                    >
                        <Menu className="h-5 w-5" />
                    </button>
                )}
            </div>

            <div
                className={clsx(
                    'items-center justify-center lg:hidden select-none',
                    useBackOnMobile ? 'hidden md:flex' : 'flex'
                )}
            >
                <Image
                    src="/DTP_Monogram.svg"
                    alt="Digital Talent Program"
                    width={55}
                    height={20}
                    className="h-5 w-auto object-contain shrink-0"
                />
            </div>

            <div className="hidden lg:flex items-center gap-2 min-w-0">
                {desktopHeaderMeta.parentHref && desktopHeaderMeta.parentLabel ? (
                    <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 min-w-0">
                        <Link
                            href={desktopHeaderMeta.parentHref}
                            className="text-xs font-semibold text-neutral-500 hover:text-neutral-900 transition-colors whitespace-nowrap"
                        >
                            {desktopHeaderMeta.parentLabel}
                        </Link>
                        <ChevronRight className="w-3.5 h-3.5 text-neutral-400 shrink-0" aria-hidden="true" />
                        <span className="text-[15px] xl:text-base font-extrabold text-neutral-900 tracking-tight truncate">
                            {desktopHeaderMeta.title}
                        </span>
                    </nav>
                ) : (
                    <span className="text-[15px] xl:text-[17px] font-extrabold text-neutral-900 tracking-tight truncate">
                        {desktopHeaderMeta.title}
                    </span>
                )}
            </div>

            <div className={clsx('items-center gap-2 sm:gap-4', useBackOnMobile ? 'hidden md:flex' : 'flex')}>
                <div className="hidden sm:flex flex-col items-end text-right leading-tight select-none">
                    <span className="text-xs font-semibold text-neutral-800">
                        {todayLabel}
                    </span>
                    <div className="flex items-center gap-1.5 mt-0.5">
                        <span className="h-1.5 w-1.5 rounded-full shrink-0 bg-emerald-500" />
                        <span className="font-mono text-[11px] text-neutral-500 font-medium">
                            {semesterLabel}
                        </span>
                    </div>
                </div>

                <div className="relative">
                    <button
                        onClick={() => setShowNotifications(!showNotifications)}
                        className={`relative rounded-full p-2 transition-all cursor-pointer ${
                            showNotifications
                                ? 'bg-neutral-100 text-neutral-900'
                                : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900'
                        }`}
                        aria-label="Lihat notifikasi"
                        aria-expanded={showNotifications}
                    >
                        <Bell className="h-5 w-5" />
                        {unreadCount > 0 && (
                            <span className="absolute right-1 top-1 flex h-2.5 w-2.5">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#D6001C] opacity-75"></span>
                                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#D6001C] ring-2 ring-white"></span>
                            </span>
                        )}
                    </button>

                    {showNotifications && (
                        <>
                            <div
                                className="fixed inset-0 z-40"
                                onClick={() => setShowNotifications(false)}
                            />
                            <div className="absolute right-0 top-11 sm:top-12 w-[calc(100vw-1.5rem)] max-w-sm sm:w-92 bg-white border border-neutral-200/90 rounded-2xl sm:rounded-3xl shadow-xl z-50 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-150">
                                <div className="p-4 border-b border-neutral-100 flex items-center justify-between bg-neutral-50/50">
                                    <div className="flex items-center gap-2">
                                        <h4 className="font-bold text-neutral-900 text-sm">Notifikasi DTP</h4>
                                        {unreadCount > 0 && (
                                            <span className="text-[10px] font-bold font-mono bg-[#D6001C] text-white px-2 py-0.5 rounded-full">
                                                {unreadCount} baru
                                            </span>
                                        )}
                                    </div>
                                    <div className="flex items-center gap-2">
                                        {unreadCount > 0 && (
                                            <button
                                                onClick={handleMarkAllAsRead}
                                                className="text-xs font-semibold text-neutral-500 hover:text-[#D6001C] flex items-center gap-1 cursor-pointer"
                                                title="Tandai semua dibaca"
                                            >
                                                <Check className="h-3 w-3" />
                                                <span>Tandai Baca</span>
                                            </button>
                                        )}
                                        <button
                                            onClick={() => setShowNotifications(false)}
                                            className="text-neutral-400 hover:text-neutral-600 p-1 rounded-lg hover:bg-neutral-100"
                                            aria-label="Tutup"
                                        >
                                            <X className="h-4 w-4" />
                                        </button>
                                    </div>
                                </div>

                                <div className="px-4 py-2 border-b border-neutral-100 flex items-center gap-1.5 bg-neutral-50/30 overflow-x-auto no-scrollbar">
                                    {(
                                        [
                                            { key: 'all' as const, label: 'Semua' },
                                            { key: 'penting' as const, label: 'Penting' },
                                            { key: 'interaksi' as const, label: 'Interaksi' },
                                            { key: 'unread' as const, label: `Belum (${unreadCount})` },
                                        ] as const
                                    ).map((tab) => (
                                        <button
                                            key={tab.key}
                                            onClick={() => setFilterTab(tab.key)}
                                            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                                                filterTab === tab.key
                                                    ? 'bg-neutral-900 text-white'
                                                    : 'text-neutral-500 hover:bg-neutral-200/60'
                                            }`}
                                        >
                                            {tab.label}
                                        </button>
                                    ))}
                                </div>

                                <div className="divide-y divide-neutral-100 max-h-72 overflow-y-auto">
                                    {filteredNotifications.length === 0 ? (
                                        <div className="p-8 text-center text-xs text-neutral-400">
                                            Belum ada notifikasi aktivitas baru
                                        </div>
                                    ) : (
                                        filteredNotifications.map((n) => (
                                            <Link
                                                key={n.id}
                                                href={n.href}
                                                onClick={() => {
                                                    markNotificationRead(n.id);
                                                    setShowNotifications(false);
                                                }}
                                                className={`block p-3.5 hover:bg-neutral-50 cursor-pointer transition-colors ${
                                                    !n.read ? 'bg-neutral-50/70 border-l-2 border-l-[#D6001C]' : ''
                                                }`}
                                            >
                                                <div className="flex items-start gap-2.5">
                                                    <span
                                                        className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
                                                            !n.read ? 'bg-[#D6001C]' : 'bg-neutral-300'
                                                        }`}
                                                    />
                                                    <div className="min-w-0 flex-1">
                                                        <p className="text-xs text-neutral-900 leading-snug font-semibold">
                                                            {n.title}
                                                        </p>
                                                        <p className="text-[11px] text-neutral-600 leading-snug mt-0.5 line-clamp-2">
                                                            {n.message}
                                                        </p>
                                                        <p className="text-[10px] text-neutral-400 font-mono mt-1">
                                                            {n.time}
                                                        </p>
                                                    </div>
                                                </div>
                                            </Link>
                                        ))
                                    )}
                                </div>

                                <div className="p-3 border-t border-neutral-100 text-center bg-neutral-50/50">
                                    <Link
                                        href="/notifications"
                                        onClick={() => setShowNotifications(false)}
                                        className="text-xs text-[#D6001C] font-semibold hover:underline block"
                                    >
                                        Buka Pusat Notifikasi Lengkap →
                                    </Link>
                                </div>
                            </div>
                        </>
                    )}
                </div>
            </div>
            </div>
        </header>
    );
}
