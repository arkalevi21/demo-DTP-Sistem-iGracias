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
    Heart,
    MessageCircle,
    CornerDownRight,
    Layers,
    Megaphone,
    RefreshCw,
    Send,
} from 'lucide-react';
import clsx from 'clsx';
import { useSidebar } from '@/components/SidebarContext';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingState } from '@/components/ui/LoadingState';
import { Toast } from '@/components/ui/Toast';
import {
    DtpNotificationItem,
    NotificationCategory,
    NOTIFICATIONS_UPDATED_EVENT,
    fetchRoleNotifications,
    markAllNotificationsRead,
    markNotificationRead,
} from '@/services/notificationService';
import {
    PushDeviceStatus,
    PushPermissionState,
    fetchPushDeviceStatus,
    getNotificationPermissionState,
    isIosDevice,
    isPushSupported,
    isStandaloneDisplayMode,
    preparePushPrerequisites,
    sendTestPushNotification,
    subscribeToPushNotifications,
} from '@/services/pushNotificationService';

const TYPE_CONFIG: Record<NotificationCategory, { icon: typeof BookOpen; color: string; bg: string }> = {
    announcement: { icon: Megaphone, color: 'text-[#D6001C]', bg: 'bg-red-50 border border-red-200' },
    jurnal: { icon: BookOpen, color: 'text-blue-700', bg: 'bg-white border border-blue-200' },
    competition: { icon: Trophy, color: 'text-amber-700', bg: 'bg-white border border-amber-200' },
    logbook: { icon: ClipboardList, color: 'text-[#D6001C]', bg: 'bg-white border border-red-200' },
    payroll: { icon: DollarSign, color: 'text-emerald-700', bg: 'bg-white border border-emerald-200' },
    material: { icon: BookOpen, color: 'text-[#A30015]', bg: 'bg-white border border-red-200' },
    portfolio: { icon: Layers, color: 'text-neutral-900', bg: 'bg-neutral-100 border border-neutral-200' },
    like: { icon: Heart, color: 'text-[#D6001C]', bg: 'bg-red-50 border border-red-200' },
    comment: { icon: MessageCircle, color: 'text-neutral-800', bg: 'bg-neutral-100 border border-neutral-200' },
    reply: { icon: CornerDownRight, color: 'text-blue-700', bg: 'bg-blue-50 border border-blue-200' },
    info: { icon: Info, color: 'text-neutral-600', bg: 'bg-neutral-100' },
};

type NotifFilterTab = 'all' | 'penting' | 'interaksi' | 'unread';

export default function NotificationsPage() {
    const { userRole } = useSidebar();
    const [notifications, setNotifications] = useState<DtpNotificationItem[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [filter, setFilter] = useState<NotifFilterTab>('all');

    const [permState, setPermState] = useState<PushPermissionState>('default');
    const [needsIosInstall, setNeedsIosInstall] = useState(false);
    const [deviceStatus, setDeviceStatus] = useState<PushDeviceStatus | null>(null);
    const [isBusyPush, setIsBusyPush] = useState(false);
    const [isTestingPush, setIsTestingPush] = useState(false);
    const [pushToast, setPushToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

    const showPushToast = useCallback((message: string, type: 'success' | 'error' = 'success') => {
        setPushToast({ message, type });
        window.setTimeout(() => setPushToast(null), 5000);
    }, []);

    const refreshPushStatus = useCallback(async () => {
        if (typeof window === 'undefined') return;
        setPermState(getNotificationPermissionState());
        setNeedsIosInstall(isIosDevice() && !isStandaloneDisplayMode());
        if (process.env.NEXT_PUBLIC_API_URL) {
            const st = await fetchPushDeviceStatus();
            setDeviceStatus(st);
        }
    }, []);

    const loadData = useCallback(async () => {
        const list = await fetchRoleNotifications(userRole || 'student');
        setNotifications(list);
        setIsLoading(false);
    }, [userRole]);

    useEffect(() => {
        let isMounted = true;
        const runLoad = async () => {
            const [list, st] = await Promise.all([
                fetchRoleNotifications(userRole || 'student'),
                process.env.NEXT_PUBLIC_API_URL ? fetchPushDeviceStatus() : Promise.resolve(null),
            ]);
            if (isMounted) {
                setNotifications(list);
                setPermState(getNotificationPermissionState());
                setNeedsIosInstall(isIosDevice() && !isStandaloneDisplayMode());
                setDeviceStatus(st);
                setIsLoading(false);
            }
        };
        void runLoad();
        if (process.env.NEXT_PUBLIC_API_URL && isPushSupported()) {
            void preparePushPrerequisites();
        }
        window.addEventListener(NOTIFICATIONS_UPDATED_EVENT, runLoad);
        return () => {
            isMounted = false;
            window.removeEventListener(NOTIFICATIONS_UPDATED_EVENT, runLoad);
        };
    }, [userRole]);

    const importantCount = notifications.filter((n) => n.group === 'penting').length;
    const interactionCount = notifications.filter((n) => n.group === 'interaksi').length;
    const unreadCount = notifications.filter((n) => !n.read).length;

    const displayed =
        filter === 'unread'
            ? notifications.filter((n) => !n.read)
            : filter === 'penting'
            ? notifications.filter((n) => n.group === 'penting')
            : filter === 'interaksi'
            ? notifications.filter((n) => n.group === 'interaksi')
            : notifications;

    const handleMarkAllRead = () => {
        markAllNotificationsRead(notifications.map((n) => n.id));
        void loadData();
    };

    const handleEnableOrSyncPush = async (forceResubscribe: boolean) => {
        if (isBusyPush) return;
        setIsBusyPush(true);
        try {
            const res = await subscribeToPushNotifications(forceResubscribe);
            await refreshPushStatus();
            if (res.message) {
                showPushToast(res.message, res.status === 'subscribed' ? 'success' : 'error');
            }
        } finally {
            setIsBusyPush(false);
        }
    };

    const handleTestPush = async () => {
        if (isTestingPush) return;
        setIsTestingPush(true);
        showPushToast('Mengirim tes pop-up dalam 3 detik. Silakan kembali ke layar utama atau kunci layar HP.', 'success');
        window.setTimeout(async () => {
            try {
                const res = await sendTestPushNotification();
                await refreshPushStatus();
                showPushToast(res.message, res.success ? 'success' : 'error');
            } finally {
                setIsTestingPush(false);
            }
        }, 3000);
    };

    const grouped = displayed.reduce((acc, notif) => {
        if (!acc[notif.dateGroup]) acc[notif.dateGroup] = [];
        acc[notif.dateGroup].push(notif);
        return acc;
    }, {} as Record<string, DtpNotificationItem[]>);

    if (isLoading) {
        return (
            <div className="max-w-4xl mx-auto py-12">
                <LoadingState message="Memuat notifikasi..." />
            </div>
        );
    }

    const showDevicePushBar = Boolean(process.env.NEXT_PUBLIC_API_URL);

    return (
        <div className="w-full max-w-[1680px] mx-auto pb-20">
            <Toast
                message={pushToast?.message ?? null}
                variant={pushToast?.type}
                onClose={() => setPushToast(null)}
            />

            <div className={clsx('flex lg:hidden flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4', !unreadCount && 'hidden md:flex lg:hidden')}>
                <div className="hidden md:block">
                    <h1 className="text-2xl font-bold text-neutral-900 flex items-center gap-2">
                        <Bell className="h-6 w-6 text-brand-red" />
                        Notifikasi
                    </h1>
                </div>
                {unreadCount > 0 && (
                    <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold text-[#D6001C] bg-white border border-red-300 hover:bg-neutral-50 transition-colors cursor-pointer"
                    >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>Tandai Semua Dibaca</span>
                    </button>
                )}
            </div>

            {showDevicePushBar && (
                <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-white border border-neutral-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2 min-w-0 text-xs">
                        <span
                            className={clsx(
                                'w-2 h-2 rounded-full shrink-0',
                                deviceStatus && !deviceStatus.vapidEnabled
                                    ? 'bg-[#D6001C]'
                                    : permState === 'granted' && (deviceStatus?.activeDevices ?? 0) > 0
                                    ? 'bg-emerald-600'
                                    : permState === 'denied'
                                    ? 'bg-[#D6001C]'
                                    : 'bg-amber-500'
                            )}
                        />
                        <span className="font-medium text-neutral-700 leading-snug">
                            {deviceStatus && !deviceStatus.vapidEnabled
                                ? 'Push server belum aktif (kunci VAPID belum diisi di backend).'
                                : needsIosInstall && permState === 'unsupported'
                                ? 'Buka dari pintasan Layar Utama Safari agar notifikasi pop-up iPhone dapat diaktifkan.'
                                : permState === 'denied'
                                ? 'Izin notifikasi diblokir browser. Aktifkan lewat Pengaturan Situs / Pengaturan HP.'
                                : permState === 'granted' && (deviceStatus?.activeDevices ?? 0) > 0
                                ? `Notifikasi pop-up HP aktif (${deviceStatus?.activeDevices} perangkat terdaftar).`
                                : permState === 'granted'
                                ? 'Izin browser aktif, namun perangkat ini belum terdaftar ke server.'
                                : 'Notifikasi pop-up HP belum diaktifkan di perangkat ini.'}
                        </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                        {permState === 'default' && (
                            <button
                                type="button"
                                disabled={isBusyPush}
                                onClick={() => handleEnableOrSyncPush(false)}
                                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#D6001C] hover:bg-[#A30015] text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                            >
                                <Bell className="w-3.5 h-3.5" />
                                <span>{isBusyPush ? 'Mengaktifkan...' : 'Aktifkan Pop-up'}</span>
                            </button>
                        )}
                        {permState === 'granted' && (deviceStatus?.activeDevices ?? 0) === 0 && (
                            <button
                                type="button"
                                disabled={isBusyPush}
                                onClick={() => handleEnableOrSyncPush(true)}
                                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#D6001C] hover:bg-[#A30015] text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                            >
                                <RefreshCw className={clsx('w-3.5 h-3.5', isBusyPush && 'animate-spin')} />
                                <span>{isBusyPush ? 'Mendaftarkan...' : 'Daftarkan Perangkat'}</span>
                            </button>
                        )}
                        {permState === 'granted' && (deviceStatus?.activeDevices ?? 0) > 0 && (
                            <>
                                <button
                                    type="button"
                                    disabled={isBusyPush}
                                    onClick={() => handleEnableOrSyncPush(true)}
                                    className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-700 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                                    title="Perbarui token push perangkat ini"
                                >
                                    <RefreshCw className={clsx('w-3 h-3', isBusyPush && 'animate-spin')} />
                                    <span>Sinkron Ulang</span>
                                </button>
                                <button
                                    type="button"
                                    disabled={isTestingPush}
                                    onClick={handleTestPush}
                                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-neutral-900 hover:bg-black text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                                >
                                    <Send className="w-3 h-3" />
                                    <span>{isTestingPush ? 'Mengirim...' : 'Tes Pop-up'}</span>
                                </button>
                            </>
                        )}
                    </div>
                </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                    {(
                        [
                            { key: 'all' as const, label: `Semua (${notifications.length})` },
                            { key: 'penting' as const, label: `Penting (${importantCount})` },
                            { key: 'interaksi' as const, label: `Interaksi (${interactionCount})` },
                            { key: 'unread' as const, label: `Belum Dibaca (${unreadCount})` },
                        ] as const
                    ).map((tab) => (
                        <button
                            key={tab.key}
                            type="button"
                            onClick={() => setFilter(tab.key)}
                            className={clsx(
                                'px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all border cursor-pointer shrink-0',
                                filter === tab.key
                                    ? 'bg-neutral-900 text-white border-neutral-900 shadow-sm'
                                    : 'bg-white text-neutral-600 border-neutral-200 hover:border-neutral-300'
                            )}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>
                {unreadCount > 0 && (
                    <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="hidden lg:inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-[#D6001C] bg-white border border-red-300 hover:bg-neutral-50 transition-colors cursor-pointer"
                    >
                        <CheckCircle2 className="h-4 w-4" />
                        Tandai Semua Dibaca
                    </button>
                )}
            </div>

            {displayed.length === 0 ? (
                <EmptyState
                    icon={BellOff}
                    title="Belum Ada Notifikasi"
                    description={
                        filter === 'interaksi'
                            ? 'Belum ada notifikasi like, komentar, atau balasan pada karya.'
                            : filter === 'unread'
                            ? 'Semua pemberitahuan sudah dibaca.'
                            : 'Belum ada pemberitahuan pada kategori ini.'
                    }
                />
            ) : (
                <div className="space-y-6">
                    {Object.entries(grouped).map(([dateGroup, notifs]) => (
                        <div key={dateGroup}>
                            <h2 className="text-xs font-bold text-neutral-600 uppercase tracking-wider mb-2.5 px-1">
                                {dateGroup}
                            </h2>
                            <div className="-mx-3.5 sm:-mx-6 md:mx-0 bg-white border-y md:border border-neutral-200/90 md:rounded-2xl md:shadow-2xs overflow-hidden divide-y divide-neutral-100">
                                {notifs.map((notif) => {
                                    const cfg = TYPE_CONFIG[notif.type] || TYPE_CONFIG.info;
                                    const Icon = cfg.icon;
                                    return (
                                        <Link
                                            key={notif.id}
                                            href={notif.href}
                                            onClick={() => markNotificationRead(notif.id)}
                                            className={clsx(
                                                'px-3.5 sm:px-5 py-4 sm:py-5 flex items-start gap-4 hover:bg-neutral-50 transition-colors',
                                                !notif.read && 'bg-neutral-50/60 border-l-2 border-l-[#D6001C]'
                                            )}
                                        >
                                            <div className={clsx('p-2.5 rounded-xl shrink-0 mt-0.5', cfg.bg)}>
                                                <Icon className={clsx('h-5 w-5', cfg.color)} />
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center justify-between gap-2 mb-1">
                                                    <div className="flex items-center gap-2 min-w-0">
                                                        {notif.type === 'announcement' && (
                                                            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#D6001C] shrink-0">
                                                                <span className="w-1.5 h-1.5 rounded-full bg-[#D6001C]" />
                                                                Pengumuman
                                                            </span>
                                                        )}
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
                                                <p className="text-xs text-neutral-500 leading-relaxed mb-2 whitespace-pre-line">
                                                    {notif.message}
                                                </p>
                                                <div className="flex items-center gap-2 text-[11px] text-neutral-500 font-mono">
                                                    <Clock className="h-3 w-3 shrink-0" />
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
