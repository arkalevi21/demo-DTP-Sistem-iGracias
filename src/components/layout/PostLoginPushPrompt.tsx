'use client';

import { useEffect, useState } from 'react';
import { Bell, Loader2, Share, Smartphone, X } from 'lucide-react';
import { Toast } from '@/components/ui/Toast';
import {
    clearPostLoginPushPromptPending,
    getNotificationPermissionState,
    isIosDevice,
    isPostLoginPushPromptPending,
    isPushSupported,
    isStandaloneDisplayMode,
    preparePushPrerequisites,
    subscribeToPushNotifications,
    syncExistingPushSubscription,
} from '@/services/pushNotificationService';

export default function PostLoginPushPrompt() {
    const [promptMode, setPromptMode] = useState<'none' | 'request' | 'ios-install'>('none');
    const [isSubscribing, setIsSubscribing] = useState(false);
    const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

    useEffect(() => {
        if (typeof window === 'undefined') return;
        if (!process.env.NEXT_PUBLIC_API_URL) {
            clearPostLoginPushPromptPending();
            return;
        }
        if (!isPostLoginPushPromptPending()) return;

        const perm = getNotificationPermissionState();
        if (perm === 'granted') {
            clearPostLoginPushPromptPending();
            void syncExistingPushSubscription();
            return;
        }

        if (perm === 'denied') {
            clearPostLoginPushPromptPending();
            return;
        }

        if (perm === 'default' && isPushSupported()) {
            void preparePushPrerequisites();
            const timer = window.setTimeout(() => {
                setPromptMode('request');
            }, 350);
            return () => window.clearTimeout(timer);
        }

        if (isIosDevice() && !isStandaloneDisplayMode()) {
            const timer = window.setTimeout(() => {
                setPromptMode('ios-install');
            }, 350);
            return () => window.clearTimeout(timer);
        }

        clearPostLoginPushPromptPending();
    }, []);

    const handleDismiss = () => {
        clearPostLoginPushPromptPending();
        setPromptMode('none');
    };

    const handleActivate = async () => {
        if (isSubscribing) return;
        setIsSubscribing(true);
        try {
            const result = await subscribeToPushNotifications();
            clearPostLoginPushPromptPending();
            setPromptMode('none');
            if (result.status === 'subscribed') {
                setToast({ message: result.message || 'Notifikasi pop-up perangkat aktif.', type: 'success' });
            } else if (result.message) {
                setToast({ message: result.message, type: 'error' });
            }
            window.setTimeout(() => setToast(null), 4000);
        } finally {
            setIsSubscribing(false);
        }
    };

    return (
        <>
            <Toast
                message={toast?.message ?? null}
                variant={toast?.type}
                onClose={() => setToast(null)}
            />

            {promptMode !== 'none' && (
                <div
                    className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center p-3.5 sm:p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-150"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="push-prompt-title"
                >
                    <div className="w-full max-w-md rounded-2xl bg-white border border-neutral-200 shadow-2xl overflow-hidden animate-in slide-in-from-bottom-3 sm:zoom-in-95 duration-200">
                        <div className="h-1 w-full bg-[#D6001C]" />
                        <div className="p-5 space-y-4">
                            <div className="flex items-start justify-between gap-3">
                                <div className="flex items-start gap-3">
                                    <div className="w-10 h-10 rounded-xl bg-red-50 border border-red-100 text-[#D6001C] flex items-center justify-center shrink-0">
                                        {promptMode === 'ios-install' ? (
                                            <Smartphone className="w-5 h-5" />
                                        ) : (
                                            <Bell className="w-5 h-5" />
                                        )}
                                    </div>
                                    <div>
                                        <h2 id="push-prompt-title" className="text-sm font-bold text-neutral-900">
                                            {promptMode === 'ios-install'
                                                ? 'Pasang ke Layar Utama iPhone'
                                                : 'Aktifkan Notifikasi Aplikasi'}
                                        </h2>
                                        <p className="text-xs text-neutral-600 leading-relaxed mt-1">
                                            {promptMode === 'ios-install'
                                                ? 'Agar notifikasi pop-up muncul di iPhone/iPad seperti aplikasi, tambahkan halaman ini ke layar utama terlebih dahulu.'
                                                : 'Terima pemberitahuan pop-up pengumuman resmi, info lomba baru, persetujuan karya, suka, dan komentar langsung di perangkat Anda.'}
                                        </p>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    disabled={isSubscribing}
                                    onClick={handleDismiss}
                                    className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 transition-colors cursor-pointer shrink-0"
                                    aria-label="Tutup"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>

                            {promptMode === 'ios-install' ? (
                                <>
                                    <div className="rounded-xl bg-neutral-50 border border-neutral-200/80 p-3.5 space-y-2 text-xs text-neutral-700">
                                        <p className="flex items-center gap-2 font-medium">
                                            <span className="w-5 h-5 rounded-full bg-neutral-900 text-white text-[11px] font-bold flex items-center justify-center shrink-0">1</span>
                                            <span>Ketuk ikon <Share className="inline w-3.5 h-3.5 mx-0.5 text-[#D6001C]" /> <strong>Bagikan</strong> di Safari</span>
                                        </p>
                                        <p className="flex items-center gap-2 font-medium">
                                            <span className="w-5 h-5 rounded-full bg-neutral-900 text-white text-[11px] font-bold flex items-center justify-center shrink-0">2</span>
                                            <span>Pilih <strong>Tambah ke Layar Utama</strong>, lalu buka dari pintasan tersebut</span>
                                        </p>
                                    </div>
                                    <div className="flex items-center justify-end">
                                        <button
                                            type="button"
                                            onClick={handleDismiss}
                                            className="h-9 px-4 rounded-xl bg-neutral-900 hover:bg-black text-white text-xs font-bold transition-colors cursor-pointer"
                                        >
                                            Saya Mengerti
                                        </button>
                                    </div>
                                </>
                            ) : (
                                <div className="flex items-center justify-end gap-2 pt-1">
                                    <button
                                        type="button"
                                        disabled={isSubscribing}
                                        onClick={handleDismiss}
                                        className="h-9 px-4 rounded-xl text-xs font-semibold text-neutral-600 hover:bg-neutral-100 transition-colors cursor-pointer disabled:opacity-50"
                                    >
                                        Nanti Saja
                                    </button>
                                    <button
                                        type="button"
                                        disabled={isSubscribing}
                                        onClick={handleActivate}
                                        className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-[#D6001C] hover:bg-[#A30015] text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
                                    >
                                        {isSubscribing ? (
                                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        ) : (
                                            <Bell className="w-3.5 h-3.5" />
                                        )}
                                        <span>{isSubscribing ? 'Mengaktifkan...' : 'Izinkan Notifikasi'}</span>
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}
