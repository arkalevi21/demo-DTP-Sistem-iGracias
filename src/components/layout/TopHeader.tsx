'use client';

import { useState, useMemo } from 'react';
import Link from 'next/link';
import { Bell, Menu, X, Check } from 'lucide-react';
import clsx from 'clsx';
import { useSidebar } from '@/components/SidebarContext';
import { USER_ROLES } from '@/utils/constants';
import { getCurrentSemesterLabel } from '@/utils/dateHelpers';

interface NotificationItem {
    id: number;
    text: string;
    time: string;
    read: boolean;
    type?: 'journal' | 'payroll' | 'material';
}

const INITIAL_NOTIFICATIONS: NotificationItem[] = [
    {
        id: 1,
        text: 'Jurnal Sesi Baru: Guru Internal telah menginput materi Fiber Optic.',
        time: 'Baru saja',
        read: false,
        type: 'journal',
    },
    {
        id: 2,
        text: 'Payroll Siap Verifikasi: Honorarium sesi praktikum industri telah diajukan.',
        time: '2 jam lalu',
        read: false,
        type: 'payroll',
    },
];

interface TopHeaderProps {
    hideOnMobile?: boolean;
    hideEntirely?: boolean;
    className?: string;
}

export default function TopHeader({ hideOnMobile = false, hideEntirely = false, className = '' }: TopHeaderProps) {
    const { toggleSidebar, userRole } = useSidebar();
    const [showNotifications, setShowNotifications] = useState(false);
    const [notifications, setNotifications] = useState<NotificationItem[]>(INITIAL_NOTIFICATIONS);
    const [filterTab, setFilterTab] = useState<'all' | 'unread'>('all');
    const semesterLabel = useMemo(() => getCurrentSemesterLabel(), []);

    if (hideEntirely) return null;

    const currentRole = userRole || 'admin';
    const roleMeta = USER_ROLES[currentRole] || USER_ROLES.admin;

    const unreadCount = notifications.filter((n) => !n.read).length;

    const markAllAsRead = () => {
        setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    };

    const filteredNotifications =
        filterTab === 'unread' ? notifications.filter((n) => !n.read) : notifications;

    return (
        <header
            className={clsx(
                "sticky top-0 z-30 h-14 sm:h-16 w-full items-center justify-between border-b border-neutral-200/80 bg-white/85 backdrop-blur-md px-3.5 sm:px-6 2xl:px-8 shadow-2xs",
                hideOnMobile ? "hidden sm:flex" : "flex",
                className
            )}
        >
            {/* Mobile Hamburger Button */}
            <div className="flex items-center lg:hidden">
                <button
                    onClick={toggleSidebar}
                    className="rounded-lg p-2 -ml-1 text-neutral-700 hover:bg-neutral-100 hover:text-neutral-900 transition-colors cursor-pointer"
                    aria-label="Buka menu navigasi"
                >
                    <Menu className="h-5 w-5" />
                </button>
            </div>

            {/* Mobile Center Brand / Logo */}
            <div className="flex items-center gap-1.5 lg:hidden select-none">
                <span className="w-2 h-2 rounded-full bg-[#D6001C]" />
                <span className="text-xs font-black tracking-tight text-neutral-900 font-mono">DTP SYSTEM</span>
            </div>

            {/* Desktop Left Spacer (Search bar removed per user request) */}
            <div className="hidden lg:block" />

            {/* Right side controls: Compact on mobile, detailed on desktop */}
            <div className="flex items-center gap-2 sm:gap-4">
                {/* Teks Role & Status Sesi: Hidden on mobile for clean minimalist layout; visible on sm+ */}
                <div className="hidden sm:flex flex-col items-end text-right leading-tight select-none">
                    <div className="flex items-center gap-1">
                        <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-400 font-bold">Role:</span>
                        <span className="text-xs font-bold text-[#D6001C]">{roleMeta.label}</span>
                    </div>
                    <div className="flex items-center gap-1.5 mt-0.5">
                        <span className="h-1.5 w-1.5 rounded-full shrink-0 bg-emerald-500" />
                        <span className="font-mono text-[11px] text-neutral-600 font-medium">
                            {semesterLabel}
                        </span>
                    </div>
                </div>

                {/* Notifications Menu Button & Dropdown */}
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
                                {/* Header */}
                                <div className="p-4 border-b border-neutral-100 flex items-center justify-between bg-neutral-50/50">
                                    <div className="flex items-center gap-2">
                                        <h4 className="font-bold text-neutral-900 text-sm">Notifikasi DTP</h4>
                                        {unreadCount > 0 && (
                                            <span className="text-[10px] font-bold font-mono bg-red-50 text-[#D6001C] border border-red-200/60 px-2 py-0.5 rounded-full">
                                                {unreadCount} baru
                                            </span>
                                        )}
                                    </div>
                                    <div className="flex items-center gap-2">
                                        {unreadCount > 0 && (
                                            <button
                                                onClick={markAllAsRead}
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

                                {/* Filter Tabs */}
                                <div className="px-4 py-2 border-b border-neutral-100 flex items-center gap-2 bg-neutral-50/30">
                                    <button
                                        onClick={() => setFilterTab('all')}
                                        className={`px-3 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                                            filterTab === 'all'
                                                ? 'bg-neutral-900 text-white'
                                                : 'text-neutral-500 hover:bg-neutral-200/60'
                                        }`}
                                    >
                                        Semua
                                    </button>
                                    <button
                                        onClick={() => setFilterTab('unread')}
                                        className={`px-3 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                                            filterTab === 'unread'
                                                ? 'bg-neutral-900 text-white'
                                                : 'text-neutral-500 hover:bg-neutral-200/60'
                                        }`}
                                    >
                                        Belum Dibaca ({unreadCount})
                                    </button>
                                </div>

                                {/* Notification List */}
                                <div className="divide-y divide-neutral-100 max-h-72 overflow-y-auto">
                                    {filteredNotifications.length === 0 ? (
                                        <div className="p-8 text-center text-xs text-neutral-400">
                                            Tidak ada notifikasi yang ditemukan
                                        </div>
                                    ) : (
                                        filteredNotifications.map((n) => (
                                            <Link
                                                key={n.id}
                                                href="/notifications"
                                                onClick={() => setShowNotifications(false)}
                                                className={`block p-3.5 hover:bg-neutral-50 cursor-pointer transition-colors ${
                                                    !n.read ? 'bg-red-50/30' : ''
                                                }`}
                                            >
                                                <div className="flex items-start gap-2.5">
                                                    <span
                                                        className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
                                                            !n.read ? 'bg-[#D6001C]' : 'bg-neutral-300'
                                                        }`}
                                                    />
                                                    <div className="min-w-0 flex-1">
                                                        <p className="text-xs text-neutral-800 leading-snug font-medium">
                                                            {n.text}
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

                                {/* Footer Link */}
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
        </header>
    );
}
