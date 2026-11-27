'use client';

import { useState, useEffect } from 'react';
import { Bell, BookOpen, Trophy, Calendar, AlertCircle, CheckCircle2, Info, Clock, BellOff } from 'lucide-react';
import clsx from 'clsx';
import { EmptyState } from '@/components/ui/EmptyState';

type NotifType = 'jurnal' | 'competition' | 'deadline' | 'system' | 'info';

type Notification = {
    id: number;
    type: NotifType;
    title: string;
    message: string;
    time: string;
    date: string;
    read: boolean;
};

const DEFAULT_NOTIFICATIONS: Notification[] = [
    {
        id: 1,
        type: 'jurnal',
        title: 'Jurnal Sesi Baru',
        message: 'Pengajar Internal telah menginput materi praktikum Fiber Optic & Pengukuran OTDR.',
        time: '10 menit lalu',
        date: 'Hari Ini',
        read: false,
    },
    {
        id: 2,
        type: 'deadline',
        title: 'Batas Pengisian Logbook',
        message: 'Pengisian logbook harian sesi praktikum Rabu akan ditutup pukul 17:00 WIB.',
        time: '1 jam lalu',
        date: 'Hari Ini',
        read: false,
    },
    {
        id: 3,
        type: 'competition',
        title: 'Kompetisi LKS Tingkat Provinsi',
        message: 'Pendaftaran kompetisi LKS Bidang IT Network Cabang Provinsi Jawa Timur telah dibuka.',
        time: '3 jam lalu',
        date: 'Hari Ini',
        read: true,
    },
    {
        id: 4,
        type: 'system',
        title: 'Verifikasi Honorarium Payroll',
        message: 'Laporan payroll sesi mengajar industri periode aktif telah disahkan oleh Administrator.',
        time: 'Kemarin, 14:20',
        date: 'Kemarin',
        read: true,
    },
    {
        id: 5,
        type: 'info',
        title: 'Pembaruan Jadwal Laboratorium',
        message: 'Ruangan Lab DTP 2 dapat digunakan untuk sesi pendampingan siswa persiapan lomba.',
        time: 'Kemarin, 09:15',
        date: 'Kemarin',
        read: true,
    },
];

const NOTIF_STORAGE_KEY = 'dtp_notifications_list';

const TYPE_CONFIG: Record<NotifType, { icon: typeof BookOpen; color: string; bg: string }> = {
    jurnal: { icon: BookOpen, color: 'text-blue-600', bg: 'bg-blue-100' },
    competition: { icon: Trophy, color: 'text-amber-600', bg: 'bg-amber-100' },
    deadline: { icon: Calendar, color: 'text-red-600', bg: 'bg-red-100' },
    system: { icon: AlertCircle, color: 'text-purple-600', bg: 'bg-purple-100' },
    info: { icon: Info, color: 'text-neutral-600', bg: 'bg-neutral-100' },
};

export default function NotificationsPage() {
    const [notifications, setNotifications] = useState<Notification[]>(() => {
        if (typeof window !== 'undefined') {
            try {
                const saved = localStorage.getItem(NOTIF_STORAGE_KEY);
                if (saved) return JSON.parse(saved);
            } catch {}
        }
        return DEFAULT_NOTIFICATIONS;
    });
    const [filter, setFilter] = useState<'all' | 'unread'>('all');

    useEffect(() => {
        if (typeof window !== 'undefined') {
            try {
                localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(notifications));
            } catch {}
        }
    }, [notifications]);

    const displayed = filter === 'unread' ? notifications.filter(n => !n.read) : notifications;
    const unreadCount = notifications.filter(n => !n.read).length;

    const handleMarkAllRead = () => {
        setNotifications(prev => prev.map(n => ({ ...n, read: true })));
    };

    const handleToggleRead = (id: number) => {
        setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: !n.read } : n));
    };

    // Group by date
    const grouped = displayed.reduce((acc, notif) => {
        if (!acc[notif.date]) acc[notif.date] = [];
        acc[notif.date].push(notif);
        return acc;
    }, {} as Record<string, Notification[]>);

    return (
        <div className="max-w-4xl mx-auto pb-20">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                <div>
                    <h1 className="text-2xl font-bold text-neutral-900 flex items-center gap-2">
                        <Bell className="h-6 w-6 text-brand-red" />
                        Notifikasi
                    </h1>
                    <p className="text-neutral-500 text-sm">
                        Pemberitahuan aktivitas, presensi, dan info penting sistem DTP.
                    </p>
                </div>
                {unreadCount > 0 && (
                    <button
                        onClick={handleMarkAllRead}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-brand-red bg-red-50 hover:bg-red-100 transition-colors self-start sm:self-auto"
                    >
                        <CheckCircle2 className="h-4 w-4" />
                        Tandai Semua Dibaca
                    </button>
                )}
            </div>

            {/* Filter Tabs */}
            <div className="flex gap-2 mb-6">
                <button
                    onClick={() => setFilter('all')}
                    className={clsx(
                        'px-4 py-2 rounded-xl text-xs font-bold transition-all border',
                        filter === 'all'
                            ? 'bg-neutral-900 text-white border-neutral-900 shadow-sm'
                            : 'bg-white text-neutral-600 border-neutral-200 hover:border-neutral-300'
                    )}
                >
                    Semua ({notifications.length})
                </button>
                <button
                    onClick={() => setFilter('unread')}
                    className={clsx(
                        'px-4 py-2 rounded-xl text-xs font-bold transition-all border',
                        filter === 'unread'
                            ? 'bg-neutral-900 text-white border-neutral-900 shadow-sm'
                            : 'bg-white text-neutral-600 border-neutral-200 hover:border-neutral-300'
                    )}
                >
                    Belum Dibaca ({unreadCount})
                </button>
            </div>

            {/* Notifications List */}
            {displayed.length === 0 ? (
                <EmptyState
                    icon={BellOff}
                    title="Tidak Ada Notifikasi Baru"
                    description="Semua pemberitahuan dan aktivitas terkini sudah dibaca atau belum ada notifikasi masuk dari server."
                />
            ) : (
                <div className="space-y-6">
                    {Object.entries(grouped).map(([date, notifs]) => (
                        <div key={date}>
                            <h2 className="text-xs font-bold text-neutral-400 uppercase tracking-wider mb-3 px-1">
                                {date}
                            </h2>
                            <div className="bg-white rounded-2xl border border-neutral-200 shadow-sm overflow-hidden divide-y divide-neutral-100">
                                {notifs.map(notif => {
                                    const cfg = TYPE_CONFIG[notif.type] || TYPE_CONFIG.info;
                                    const Icon = cfg.icon;
                                    return (
                                        <div
                                            key={notif.id}
                                            onClick={() => handleToggleRead(notif.id)}
                                            className={clsx(
                                                'p-4 sm:p-5 flex items-start gap-4 cursor-pointer hover:bg-neutral-50 transition-colors',
                                                !notif.read && 'bg-neutral-50/70'
                                            )}
                                        >
                                            <div className={clsx('p-2.5 rounded-xl shrink-0 mt-0.5', cfg.bg)}>
                                                <Icon className={clsx('h-5 w-5', cfg.color)} />
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center gap-2 mb-1">
                                                    <h3 className={clsx('text-sm font-bold', notif.read ? 'text-neutral-700' : 'text-neutral-900')}>
                                                        {notif.title}
                                                    </h3>
                                                    {!notif.read && (
                                                        <span className="h-2 w-2 rounded-full bg-brand-red shrink-0" />
                                                    )}
                                                </div>
                                                <p className="text-xs text-neutral-500 leading-relaxed mb-2">
                                                    {notif.message}
                                                </p>
                                                <div className="flex items-center gap-1.5 text-[10px] text-neutral-400">
                                                    <Clock className="h-3 w-3" />
                                                    <span>{notif.time}</span>
                                                </div>
                                            </div>
                                        </div>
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
