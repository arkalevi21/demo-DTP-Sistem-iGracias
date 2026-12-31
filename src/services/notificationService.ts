import { apiClient, apiFetch, authStorage } from './apiClient';
import { journalService } from './journalService';
import { payrollService } from './payrollService';
import { competitionService } from './competitionService';
import { materialService } from './materialService';
import { logbookService, LogbookEntryDTO } from './logbookService';
import { asRecord, extractArray, optStr } from '@/utils/apiHelpers';
import { formatIndoNotificationDate } from '@/utils/dateHelpers';
import type { Competition, JournalEntry, Material, PayrollItem, UserRole } from '@/types';

export { formatIndoNotificationDate };

export type NotificationCategory =
    | 'jurnal'
    | 'payroll'
    | 'competition'
    | 'logbook'
    | 'material'
    | 'like'
    | 'comment'
    | 'reply'
    | 'portfolio'
    | 'announcement'
    | 'info';

export type NotificationGroup = 'penting' | 'interaksi';

export interface DtpNotificationItem {
    id: string;
    backendId?: string;
    type: NotificationCategory;
    group: NotificationGroup;
    title: string;
    message: string;
    time: string;
    dateGroup: string;
    timestampMs: number;
    href: string;
    read: boolean;
}

const READ_IDS_STORAGE_PREFIX = 'dtp_read_notification_ids';
export const NOTIFICATIONS_UPDATED_EVENT = 'dtp:notifications-updated';

function getReadStorageKey(): string {
    const user = authStorage.getUser();
    const userScope = String(user?.id_user || user?.id || user?.username || 'anon');
    return `${READ_IDS_STORAGE_PREFIX}_${userScope}`;
}

function getReadIds(): Set<string> {
    if (typeof window === 'undefined') return new Set();
    try {
        const raw = localStorage.getItem(getReadStorageKey());
        const parsed: unknown = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
    } catch {
        return new Set();
    }
}

function saveReadIds(ids: Set<string>): void {
    if (typeof window === 'undefined') return;
    try {
        const trimmed = Array.from(ids).slice(-300);
        localStorage.setItem(getReadStorageKey(), JSON.stringify(trimmed));
        window.dispatchEvent(new Event(NOTIFICATIONS_UPDATED_EVENT));
    } catch {
    }
}

const NOTIFICATION_CACHE_TTL_MS = 20_000;
const notificationCache = new Map<string, { items: DtpNotificationItem[]; expiresAt: number }>();
const inflightNotifications = new Map<string, Promise<DtpNotificationItem[]>>();

export function invalidateNotificationCache(): void {
    notificationCache.clear();
    inflightNotifications.clear();
}

export function markNotificationRead(id: string): void {
    const ids = getReadIds();
    const wasUnreadLocally = !ids.has(id);
    if (wasUnreadLocally) {
        ids.add(id);
    }

    notificationCache.forEach((entry) => {
        entry.items = entry.items.map((item) =>
            item.id === id ? { ...item, read: true } : item
        );
    });

    saveReadIds(ids);

    if (id.startsWith('db:') && process.env.NEXT_PUBLIC_API_URL) {
        const backendId = id.slice(3);
        void apiClient.post(`/notifications/${backendId}/read`).catch(() => {});
    }
}

export function markAllNotificationsRead(idsToMark: string[]): void {
    const ids = getReadIds();
    let changed = false;
    for (const id of idsToMark) {
        if (!ids.has(id)) {
            ids.add(id);
            changed = true;
        }
    }

    notificationCache.forEach((entry) => {
        entry.items = entry.items.map((item) => ({ ...item, read: true }));
    });

    if (changed || idsToMark.some((id) => id.startsWith('db:'))) {
        saveReadIds(ids);
    }

    if (process.env.NEXT_PUBLIC_API_URL) {
        void apiClient.post('/notifications/read-all').catch(() => {});
    }
}

function mapBackendCategoryToType(rawType: string): NotificationCategory {
    const t = rawType.toLowerCase();
    if (t === 'like') return 'like';
    if (t === 'comment') return 'comment';
    if (t === 'reply' || t === 'mention') return 'reply';
    if (t.startsWith('portfolio')) return 'portfolio';
    if (t === 'announcement') return 'announcement';
    if (t === 'jurnal') return 'jurnal';
    if (t === 'payroll') return 'payroll';
    if (t === 'competition') return 'competition';
    if (t === 'logbook') return 'logbook';
    if (t === 'material') return 'material';
    return 'info';
}

export async function fetchRoleNotifications(role: UserRole): Promise<DtpNotificationItem[]> {
    if (typeof window === 'undefined' || !authStorage.getToken()) {
        return [];
    }

    const uid = String(authStorage.getUser()?.id_user || authStorage.getUser()?.id || 'anon');
    const cacheKey = `${uid}:${role}`;
    const cached = notificationCache.get(cacheKey);
    if (cached && Date.now() < cached.expiresAt) {
        const readIds = getReadIds();
        return cached.items.map((item) => ({
            ...item,
            read: item.read || readIds.has(item.id),
        }));
    }

    const existingInflight = inflightNotifications.get(cacheKey);
    if (existingInflight) {
        return existingInflight;
    }

    const loadPromise = (async (): Promise<DtpNotificationItem[]> => {
        const readIds = getReadIds();
        const currentUser = authStorage.getUser();
        const items: DtpNotificationItem[] = [];
        const todayIso = new Date().toLocaleDateString('sv-SE');

        const [backendRaw, journals, payrolls, competitions, materials, logbooks] = await Promise.all([
            process.env.NEXT_PUBLIC_API_URL
                ? apiFetch<unknown>('/notifications').catch(() => [])
                : Promise.resolve([]),
            role === 'admin' || role === 'internal_mentor' || role === 'industry_mentor'
                ? journalService.getAll().catch(() => [] as JournalEntry[])
                : Promise.resolve([] as JournalEntry[]),
            role === 'admin' || role === 'industry_mentor'
                ? payrollService.getPayrollList().catch(() => [] as PayrollItem[])
                : Promise.resolve([] as PayrollItem[]),
            competitionService.getAll().catch(() => [] as Competition[]),
            role === 'student'
                ? materialService.getAll().catch(() => [] as Material[])
                : Promise.resolve([] as Material[]),
            role === 'student'
                ? logbookService.getAll().catch(() => [] as LogbookEntryDTO[])
                : Promise.resolve([] as LogbookEntryDTO[]),
        ]);

        const backendList = extractArray(backendRaw);
        for (const raw of backendList) {
            const rec = asRecord(raw);
            const backendId = optStr(rec.id_notifikasi) || optStr(rec.id);
            if (!backendId) continue;
            const id = `db:${backendId}`;
            const rawType = optStr(rec.type) || 'info';
            const mappedType = mapBackendCategoryToType(rawType);
            const rawGroup = optStr(rec.category);
            const group: NotificationGroup =
                rawGroup === 'interaksi' || mappedType === 'like' || mappedType === 'comment' || mappedType === 'reply'
                    ? 'interaksi'
                    : 'penting';
            const { dateGroup, timeLabel, timestampMs } = formatIndoNotificationDate(
                optStr(rec.created_at) || optStr(rec.updated_at)
            );
            const isRead = Boolean(rec.read_at) || readIds.has(id);

            items.push({
                id,
                backendId,
                type: mappedType,
                group,
                title: optStr(rec.title) || 'Notifikasi',
                message: optStr(rec.message) || '',
                time: timeLabel,
                dateGroup,
                timestampMs,
                href: optStr(rec.href) || '/notifications',
                read: isRead,
            });
        }

        const currentUserId = currentUser?.id ? String(currentUser.id) : '';
        const currentMentorBidangId = currentUser?.bidang_id ? String(currentUser.bidang_id) : '';

        for (const p of payrolls) {
            if (role === 'admin' && p.status_sanggahan === 'diajukan') {
                const { dateGroup, timeLabel, timestampMs } = formatIndoNotificationDate(p.tanggal_sanggahan);
                const id = `payroll-sanggahan-${p.id}-${p.tanggal_sanggahan || ''}`;
                items.push({
                    id,
                    type: 'payroll',
                    group: 'penting',
                    title: `Sanggahan Sesi: ${p.mentor}`,
                    message: p.catatan_sanggahan
                        ? `Catatan pengajar: "${p.catatan_sanggahan}"`
                        : 'Pengajar industri mengajukan koreksi jumlah sesi KBM.',
                    time: timeLabel,
                    dateGroup,
                    timestampMs,
                    href: '/payroll',
                    read: readIds.has(id),
                });
            } else if (role === 'admin' && (p.status || '').toLowerCase() === 'pending' && p.sessions > 0) {
                const { dateGroup, timeLabel, timestampMs } = formatIndoNotificationDate(todayIso);
                const id = `payroll-pending-${p.id}-${p.periode_bulan || ''}`;
                items.push({
                    id,
                    type: 'payroll',
                    group: 'penting',
                    title: 'Payroll Menunggu Validasi',
                    message: `Honor ${p.mentor} (${p.sessions} sesi) periode ${p.periode_bulan || 'aktif'} siap diverifikasi.`,
                    time: timeLabel,
                    dateGroup,
                    timestampMs,
                    href: '/payroll',
                    read: readIds.has(id),
                });
            } else if (
                role === 'industry_mentor' &&
                ((p.status || '').toLowerCase() === 'paid' || (p.status || '').toLowerCase() === 'dibayar')
            ) {
                const { dateGroup, timeLabel, timestampMs } = formatIndoNotificationDate(p.tanggal_transfer || p.paidAt);
                const id = `payroll-paid-${p.id}-${p.periode_bulan || ''}`;
                items.push({
                    id,
                    type: 'payroll',
                    group: 'penting',
                    title: 'Honorarium Telah Dibayarkan',
                    message: `Slip & bukti transfer untuk ${p.sessions} sesi periode ${p.periode_bulan || 'aktif'} telah tersedia.`,
                    time: timeLabel,
                    dateGroup,
                    timestampMs,
                    href: '/payroll',
                    read: readIds.has(id),
                });
            }
        }

        const scopedJournals =
            role === 'admin'
                ? journals
                : journals.filter((j) => {
                      const rawBidang = j.subjectId ?? (j as JournalEntry & { bidang_id?: string | number }).bidang_id;
                      const jBidang = rawBidang ? String(rawBidang) : '';
                      const jMentor = j.mentorId ? String(j.mentorId) : '';
                      if (currentMentorBidangId && jBidang) return jBidang === currentMentorBidangId;
                      if (currentUserId && jMentor) return jMentor === currentUserId;
                      return !currentMentorBidangId && !currentUserId;
                  });

        for (const j of scopedJournals.slice(0, 5)) {
            const { dateGroup, timeLabel, timestampMs } = formatIndoNotificationDate(j.created_at || j.date);
            const id = `journal-${j.id}`;
            items.push({
                id,
                type: 'jurnal',
                group: 'penting',
                title: `Jurnal Sesi: ${j.topic || 'Pembelajaran DTP'}`,
                message: `${j.mentorName || 'Pengajar'} mencatat sesi bidang ${j.subject || 'DTP'}.`,
                time: timeLabel,
                dateGroup,
                timestampMs,
                href: `/jurnal/history/${j.id}`,
                read: readIds.has(id),
            });
        }

        if (role === 'student') {
            const hasTodayLogbook = logbooks.some((lb) => {
                const d = String(lb.tanggal || lb.tanggal_kegiatan || lb.created_at || '').split('T')[0];
                return d === todayIso;
            });
            if (!hasTodayLogbook) {
                const { dateGroup, timeLabel, timestampMs } = formatIndoNotificationDate(todayIso);
                const id = `logbook-reminder-${todayIso}`;
                items.push({
                    id,
                    type: 'logbook',
                    group: 'penting',
                    title: 'Pengingat Logbook Harian',
                    message: 'Anda belum mengisi catatan progres & refleksi pembelajaran hari ini.',
                    time: timeLabel,
                    dateGroup,
                    timestampMs,
                    href: '/logbook',
                    read: readIds.has(id),
                });
            }

            const nestedSiswaBidang = (currentUser as { siswa?: { bidang_id?: string | number } } | null)?.siswa?.bidang_id;
            const studentBidangId = String(currentUser?.bidang_id || nestedSiswaBidang || '');
            const scopedMaterials = studentBidangId
                ? materials.filter((m) => String(m.bidang_id || '') === studentBidangId)
                : materials;
            for (const m of scopedMaterials.slice(0, 3)) {
                const { dateGroup, timeLabel, timestampMs } = formatIndoNotificationDate(m.createdAt || m.date || m.tanggal_sesi);
                const id = `material-${m.id}`;
                items.push({
                    id,
                    type: 'material',
                    group: 'penting',
                    title: `Materi: ${m.title}`,
                    message: `${m.subject || 'Bidang DTP'} — oleh ${m.teacherName || 'Pengajar DTP'}.`,
                    time: timeLabel,
                    dateGroup,
                    timestampMs,
                    href: `/materials/${m.id}`,
                    read: readIds.has(id),
                });
            }
        }

        const nowMs = Date.now();
        const activeCompetitions = competitions.filter((c) => {
            const raw = c.deadline || c.tanggal_deadline;
            if (!raw) return true;
            const d = new Date(raw);
            if (isNaN(d.getTime())) return true;
            d.setHours(23, 59, 59, 999);
            return d.getTime() >= nowMs;
        });
        for (const c of activeCompetitions.slice(0, 3)) {
            const deadlineStr = c.deadline || c.tanggal_deadline || '';
            const createdOrDate = (c as Competition & { created_at?: string }).created_at || deadlineStr;
            const { dateGroup, timeLabel: formattedDeadline, timestampMs } = formatIndoNotificationDate(createdOrDate);
            const id = `competition-${c.id}`;
            items.push({
                id,
                type: 'competition',
                group: 'penting',
                title: `Info Lomba: ${c.title || c.judul_lomba || 'Kompetisi DTP'}`,
                message: deadlineStr
                    ? `Batas pendaftaran: ${formatIndoNotificationDate(deadlineStr).timeLabel}.`
                    : c.tingkat_lomba
                    ? `Kompetisi tingkat ${c.tingkat_lomba} terbuka untuk siswa DTP.`
                    : 'Kompetisi terbuka untuk siswa DTP.',
                time: formattedDeadline,
                dateGroup,
                timestampMs,
                href: `/competition/${c.id}`,
                read: readIds.has(id),
            });
        }

        const seen = new Set<string>();
        const uniqueItems: DtpNotificationItem[] = [];
        for (const item of items) {
            if (!seen.has(item.id)) {
                seen.add(item.id);
                uniqueItems.push(item);
            }
        }

        uniqueItems.sort((a, b) => {
            const aPinned = a.type === 'announcement' && !a.read ? 1 : 0;
            const bPinned = b.type === 'announcement' && !b.read ? 1 : 0;
            if (aPinned !== bPinned) return bPinned - aPinned;
            return b.timestampMs - a.timestampMs;
        });

        notificationCache.set(cacheKey, {
            items: uniqueItems,
            expiresAt: Date.now() + NOTIFICATION_CACHE_TTL_MS,
        });
        return uniqueItems;
    })().finally(() => {
        if (inflightNotifications.get(cacheKey) === loadPromise) {
            inflightNotifications.delete(cacheKey);
        }
    });

    inflightNotifications.set(cacheKey, loadPromise);
    return loadPromise;
}
