import { apiClient, apiFetch } from './apiClient';
import { asRecord, optStr } from '@/utils/apiHelpers';

export const POST_LOGIN_PUSH_PROMPT_KEY = 'dtp_post_login_push_prompt';

export type PushPermissionState = 'granted' | 'denied' | 'default' | 'unsupported';

export interface SubscribePushResult {
    status: 'subscribed' | 'denied' | 'unsupported' | 'unconfigured' | 'error';
    message?: string;
}

export interface PushDeviceStatus {
    activeDevices: number;
    vapidEnabled: boolean;
}

let cachedVapidConfig: { enabled: boolean; publicKey: string } | null = null;

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    const buffer = new ArrayBuffer(rawData.length);
    const outputArray = new Uint8Array(buffer);
    for (let i = 0; i < rawData.length; i++) {
        outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
}

export function markPostLoginPushPromptPending(): void {
    if (typeof window === 'undefined') return;
    try {
        window.sessionStorage.setItem(POST_LOGIN_PUSH_PROMPT_KEY, '1');
    } catch {
    }
}

export function isPostLoginPushPromptPending(): boolean {
    if (typeof window === 'undefined') return false;
    try {
        return window.sessionStorage.getItem(POST_LOGIN_PUSH_PROMPT_KEY) === '1';
    } catch {
        return false;
    }
}

export function clearPostLoginPushPromptPending(): void {
    if (typeof window === 'undefined') return;
    try {
        window.sessionStorage.removeItem(POST_LOGIN_PUSH_PROMPT_KEY);
    } catch {
    }
}

export function isIosDevice(): boolean {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
    const ua = navigator.userAgent || '';
    const isStandardIos = /iPad|iPhone|iPod/i.test(ua);
    const isIpadOsDesktop = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
    return isStandardIos || isIpadOsDesktop;
}

export function isStandaloneDisplayMode(): boolean {
    if (typeof window === 'undefined') return false;
    const navStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
    const mediaStandalone = typeof window.matchMedia === 'function'
        && window.matchMedia('(display-mode: standalone)').matches;
    return navStandalone || mediaStandalone;
}

export function isPushSupported(): boolean {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
    return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

export function getNotificationPermissionState(): PushPermissionState {
    if (!isPushSupported()) return 'unsupported';
    return Notification.permission;
}

export async function registerPushServiceWorker(): Promise<ServiceWorkerRegistration | null> {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null;
    try {
        const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
        return registration;
    } catch {
        return null;
    }
}

async function fetchVapidPublicKey(forceFresh = false): Promise<{ enabled: boolean; publicKey: string }> {
    if (!process.env.NEXT_PUBLIC_API_URL) {
        return { enabled: false, publicKey: '' };
    }
    if (!forceFresh && cachedVapidConfig) {
        return cachedVapidConfig;
    }
    try {
        const res = await apiFetch<unknown>('/push/vapid-public-key', { cache: 'no-store' });
        const rec = asRecord(asRecord(res).data ?? res);
        const publicKey = optStr(rec.public_key) ?? '';
        const enabled = Boolean(rec.enabled) && Boolean(publicKey);
        cachedVapidConfig = { enabled, publicKey };
        return cachedVapidConfig;
    } catch {
        return { enabled: false, publicKey: '' };
    }
}

export async function preparePushPrerequisites(): Promise<void> {
    if (typeof window === 'undefined' || !process.env.NEXT_PUBLIC_API_URL) return;
    if (!isPushSupported()) return;
    await Promise.all([
        registerPushServiceWorker(),
        fetchVapidPublicKey(true),
    ]);
}

async function sendSubscriptionToBackend(subscription: PushSubscription): Promise<void> {
    const json = subscription.toJSON();
    const endpoint = json.endpoint || subscription.endpoint;
    const p256dh = json.keys?.p256dh || '';
    const auth = json.keys?.auth || '';
    if (!endpoint || !p256dh || !auth) {
        throw new Error('Data langganan perangkat tidak lengkap.');
    }

    await apiClient.post('/push/subscribe', {
        endpoint,
        keys: { p256dh, auth },
        content_encoding: 'aes128gcm',
    });
}

export async function subscribeToPushNotifications(forceResubscribe = false): Promise<SubscribePushResult> {
    if (!process.env.NEXT_PUBLIC_API_URL) {
        return { status: 'unconfigured', message: 'Koneksi backend belum tersedia untuk push notifikasi.' };
    }
    if (!isPushSupported()) {
        return { status: 'unsupported', message: 'Browser atau mode saat ini belum mendukung notifikasi push.' };
    }

    const permission = Notification.permission === 'default'
        ? await Notification.requestPermission()
        : Notification.permission;

    if (permission !== 'granted') {
        return {
            status: 'denied',
            message: 'Izin notifikasi ditolak. Anda dapat mengaktifkannya kembali dari pengaturan browser.',
        };
    }

    const registration = await registerPushServiceWorker();
    if (!registration) {
        return { status: 'error', message: 'Gagal mendaftarkan service worker notifikasi.' };
    }

    const readyReg = await navigator.serviceWorker.ready;
    const vapid = await fetchVapidPublicKey(forceResubscribe);
    if (!vapid.enabled || !vapid.publicKey) {
        return { status: 'unconfigured', message: 'Konfigurasi VAPID di server backend belum aktif.' };
    }

    try {
        let subscription = await readyReg.pushManager.getSubscription();
        if (subscription && forceResubscribe) {
            await subscription.unsubscribe().catch(() => {});
            subscription = null;
        }
        if (!subscription) {
            subscription = await readyReg.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: urlBase64ToUint8Array(vapid.publicKey),
            });
        }

        await sendSubscriptionToBackend(subscription);
        return { status: 'subscribed', message: 'Notifikasi pop-up perangkat berhasil diaktifkan.' };
    } catch (err: unknown) {
        return {
            status: 'error',
            message: (err instanceof Error ? err.message : '') || 'Gagal mendaftarkan perangkat untuk notifikasi.',
        };
    }
}

export async function syncExistingPushSubscription(): Promise<void> {
    if (!process.env.NEXT_PUBLIC_API_URL || !isPushSupported()) return;
    if (Notification.permission !== 'granted') return;

    const registration = await registerPushServiceWorker();
    if (!registration) return;

    try {
        const readyReg = await navigator.serviceWorker.ready;
        let subscription = await readyReg.pushManager.getSubscription();
        if (!subscription) {
            const vapid = await fetchVapidPublicKey(true);
            if (!vapid.enabled || !vapid.publicKey) return;
            subscription = await readyReg.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: urlBase64ToUint8Array(vapid.publicKey),
            });
        }
        await sendSubscriptionToBackend(subscription);
    } catch {
    }
}

export async function fetchPushDeviceStatus(): Promise<PushDeviceStatus | null> {
    if (!process.env.NEXT_PUBLIC_API_URL) return null;
    try {
        const res = await apiFetch<unknown>('/push/subscriptions', { cache: 'no-store' });
        const rec = asRecord(asRecord(res).data ?? res);
        return {
            activeDevices: Number(rec.active_devices ?? 0),
            vapidEnabled: rec.vapid_enabled !== undefined ? Boolean(rec.vapid_enabled) : true,
        };
    } catch {
        return null;
    }
}

export async function sendTestPushNotification(): Promise<{ success: boolean; message: string }> {
    if (!process.env.NEXT_PUBLIC_API_URL) {
        return { success: false, message: 'Backend API belum terkonfigurasi.' };
    }
    try {
        const res = await apiClient.post<unknown>('/push/test', {});
        const rec = asRecord(res);
        return {
            success: Boolean(rec.success ?? true),
            message: optStr(rec.message) || 'Tes notifikasi terkirim ke perangkat Anda.',
        };
    } catch (err: unknown) {
        return {
            success: false,
            message: (err instanceof Error ? err.message : '') || 'Gagal mengirim tes notifikasi.',
        };
    }
}

export async function unsubscribeFromPushNotifications(): Promise<void> {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
    try {
        const registration = await navigator.serviceWorker.getRegistration('/sw.js')
            || await navigator.serviceWorker.getRegistration('/');
        if (!registration) return;
        const subscription = await registration.pushManager.getSubscription();
        if (!subscription) return;

        if (process.env.NEXT_PUBLIC_API_URL) {
            await apiClient.post('/push/unsubscribe', { endpoint: subscription.endpoint }).catch(() => {});
        }
        await subscription.unsubscribe().catch(() => {});
    } catch {
    }
}
