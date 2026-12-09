'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
    Bell,
    BookOpen,
    Trophy,
    ClipboardList,
    DollarSign,
    Info,
    Clock,
    BellOff,
    CheckCircle2,
    ArrowUpRight,
} from 'lucide-react';
import clsx from 'clsx';
import { useSidebar } from '@/components/SidebarContext';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingState } from '@/components/ui/LoadingState';
import {
    DtpNotificationItem,
    NotificationCategory,
    NOTIFICATIONS_UPDATED_EVENT,
    fetchRoleNotifications,
    markAllNotificationsRead,
    markNotificationRead,
} from '@/services/notificationService';

const TYPE_CONFIG: Record<NotificationCategory, { icon: typeof BookOpen; color: string; bg: string }> = {
    jurnal: { icon: BookOpen, color: 'text-blue-700', bg: 'bg-white border border-blue-200' },
    competition: { icon: Trophy, color: 'text-amber-700', bg: 'bg-white border border-amber-200' },
    logbook: { icon: ClipboardList, color: 'text-[#D6001C]', bg: 'bg-white border border-red-200' },
    payroll: { icon: DollarSign, color: 'text-emerald-700', bg: 'bg-white border border-emerald-200' },
    material: { icon: BookOpen, color: 'text-[#A30015]', bg: 'bg-white border border-red-200' },
    info: { icon: Info, color: 'text-neutral-600', bg: 'bg-neutral-100' },
};

export default function NotificationsPage() {
    const { userRole } = useSidebar();
    const [notifications, setNotifications] = useState<DtpNotificationItem[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [filter, setFilter] = useState<'all' | 'unread'>('all');

    const loadData = useCallback(async () => {
        const list = await fetchRoleNotifications(userRole || 'student');
        setNotifications(list);
        setIsLoading(false);
    }, [userRole]);

    useEffect(() => {
        let isMounted = true;
        const runLoad = async () => {
            const list = await fetchRoleNotifications(userRole || 'student');
            if (isMounted) {
                setNotifications(list);
                setIsLoading(false);
            }
        };
        void runLoad();
        window.addEventListener(NOTIFICATIONS_UPDATED_EVENT, runLoad);
        return () => {
            isMounted = false;
            window.removeEventListener(NOTIFICATIONS_UPDATED_EVENT, runLoad);
        };
    }, [userRole]);

    const displayed = filter === 'unread' ? notifications.filter((n) => !n.read) : notifications;
    const unreadCount = notifications.filter((n) => !n.read).length;

    const handleMarkAllRead = () => {
        markAllNotificationsRead(notifications.map((n) => n.id));
        void loadData();
    };

    const grouped = displayed.reduce((acc, notif) => {
        if (!acc[notif.dateGroup]) acc[notif.dateGroup] = [];
        acc[notif.dateGroup].push(notif);
        return acc;
    }, {} as Record<string, DtpNotificationItem[]>);

    if (isLoading) {
        return (
            <div className="max-w-4xl mx-auto py-12">
                <LoadingState message="Memuat aktivitas & notifikasi terkini..." />
            </div>
        );
    }

    return (
        <div className="w-full pb-20">
            <div className={clsx('flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6', !unreadCount && 'hidden md:flex')}>
                <div className="hidden md:block">
                    <h1 className="text-2xl font-bold text-neutral-900 flex items-center gap-2">
                        <Bell className="h-6 w-6 text-brand-red" />
                        Notifikasi
                    </h1>
                    <p className="text-neutral-500 text-sm">
                        Pemberitahuan langsung dari aktivitas jurnal, payroll, materi, logbook, dan kompetisi DTP.
                    </p>
                </div>
                {unreadCount > 0 && (
                    <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-[#D6001C] bg-white border border-red-300 hover:bg-neutral-50 transition-colors self-start sm:self-auto cursor-pointer"
                    >
                        <CheckCircle2 className="h-4 w-4" />
                        Tandai Semua Dibaca
                    </button>
                )}
            </div>

            <div className="flex gap-2 mb-6">
                <button
                    type="button"
                    onClick={() => setFilter('all')}
                    className={clsx(
                        'px-4 py-2 rounded-xl text-xs font-bold transition-all border cursor-pointer',
                        filter === 'all'
                            ? 'bg-neutral-900 text-white border-neutral-900 shadow-sm'
                            : 'bg-white text-neutral-600 border-neutral-200 hover:border-neutral-300'
                    )}
                >
                    Semua ({notifications.length})
                </button>
                <button
                    type="button"
                    onClick={() => setFilter('unread')}
                    className={clsx(
                        'px-4 py-2 rounded-xl text-xs font-bold transition-all border cursor-pointer',
                        filter === 'unread'
                            ? 'bg-neutral-900 text-white border-neutral-900 shadow-sm'
                            : 'bg-white text-neutral-600 border-neutral-200 hover:border-neutral-300'
                    )}
                >
                    Belum Dibaca ({unreadCount})
                </button>
            </div>

            {displayed.length === 0 ? (
                <EmptyState
                    icon={BellOff}
                    title="Tidak Ada Notifikasi Baru"
                    description="Semua pemberitahuan sudah dibaca atau belum ada aktivitas terbaru untuk akun Anda."
                />
            ) : (
                <div className="space-y-6">
                    {Object.entries(grouped).map(([dateGroup, notifs]) => (
                        <div key={dateGroup}>
                            <h2 className="text-xs font-bold text-neutral-600 uppercase tracking-wider mb-2.5 px-1">
                                {dateGroup}
                            </h2>
                            <div className="-mx-3.5 sm:-mx-6 lg:-mx-7 2xl:-mx-9 bg-white border-y border-neutral-200/80 overflow-hidden divide-y divide-neutral-100">
                                {notifs.map((notif) => {
                                    const cfg = TYPE_CONFIG[notif.type] || TYPE_CONFIG.info;
                                    const Icon = cfg.icon;
                                    return (
                                        <Link
                                            key={notif.id}
                                            href={notif.href}
                                            onClick={() => markNotificationRead(notif.id)}
                                            className={clsx(
                                                'px-3.5 sm:px-6 lg:px-7 2xl:px-9 py-4 sm:py-5 flex items-start gap-4 hover:bg-neutral-50 transition-colors',
                                                !notif.read && 'bg-red-50/20'
                                            )}
                                        >
                                            <div className={clsx('p-2.5 rounded-xl shrink-0 mt-0.5', cfg.bg)}>
                                                <Icon className={clsx('h-5 w-5', cfg.color)} />
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center justify-between gap-2 mb-1">
                                                    <div className="flex items-center gap-2 min-w-0">
                                                        <h3
                                                            className={clsx(
                                                                'text-sm font-bold truncate',
                                                                notif.read ? 'text-neutral-700' : 'text-neutral-900'
                                                            )}
                                                        >
                                                            {notif.title}
                                                        </h3>
                                                        {!notif.read && (
                                                            <span className="h-2 w-2 rounded-full bg-brand-red shrink-0" />
                                                        )}
                                                    </div>
                                                    <ArrowUpRight className="w-4 h-4 text-neutral-400 shrink-0" />
                                                </div>
                                                <p className="text-xs text-neutral-500 leading-relaxed mb-2">
                                                    {notif.message}
                                                </p>
                                                <div className="flex items-center gap-1.5 text-[11px] text-neutral-500 font-mono">
                                                    <Clock className="h-3 w-3" />
                                                    <span>{notif.time}</span>
                                                </div>
                                            </div>
                                        </Link>
                                    );
                                })}
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
