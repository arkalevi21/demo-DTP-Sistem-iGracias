import { apiClient, apiFetch } from './apiClient';
import { invalidateNotificationCache, NOTIFICATIONS_UPDATED_EVENT } from './notificationService';
import { asRecord, extractArray, extractRecord, optStr } from '@/utils/apiHelpers';

export interface AnnouncementDTO {
    id: string;
    title: string;
    content: string;
    adminName: string;
    createdAt: string;
    updatedAt?: string;
}

function mapAnnouncement(raw: unknown): AnnouncementDTO | null {
    const rec = asRecord(raw);
    const id = optStr(rec.id_announcement) || optStr(rec.id);
    if (!id) return null;
    const admin = asRecord(rec.admin);
    return {
        id,
        title: optStr(rec.title) || 'Pengumuman DTP',
        content: optStr(rec.content) || '',
        adminName: optStr(admin.nama_lengkap) || optStr(admin.name) || 'Admin DTP',
        createdAt: optStr(rec.created_at) || new Date().toISOString(),
        updatedAt: optStr(rec.updated_at) || undefined,
    };
}

export const announcementService = {
    async getAll(): Promise<AnnouncementDTO[]> {
        if (!process.env.NEXT_PUBLIC_API_URL) return [];
        try {
            const res = await apiFetch<unknown>('/announcements');
            return extractArray(res)
                .map(mapAnnouncement)
                .filter((x): x is AnnouncementDTO => x !== null);
        } catch {
            return [];
        }
    },

    async create(payload: { title: string; content: string }): Promise<AnnouncementDTO> {
        const res = await apiClient.post<unknown>('/announcements', payload);
        const rec = extractRecord(res);
        const mapped = rec ? mapAnnouncement(rec) : null;
        invalidateNotificationCache();
        if (typeof window !== 'undefined') {
            window.dispatchEvent(new Event(NOTIFICATIONS_UPDATED_EVENT));
        }
        return (
            mapped || {
                id: String(Date.now()),
                title: payload.title,
                content: payload.content,
                adminName: 'Admin DTP',
                createdAt: new Date().toISOString(),
            }
        );
    },

    async update(id: string, payload: { title: string; content: string }): Promise<AnnouncementDTO> {
        const res = await apiClient.put<unknown>(`/announcements/${id}`, payload);
        const rec = extractRecord(res);
        const mapped = rec ? mapAnnouncement(rec) : null;
        invalidateNotificationCache();
        if (typeof window !== 'undefined') {
            window.dispatchEvent(new Event(NOTIFICATIONS_UPDATED_EVENT));
        }
        return (
            mapped || {
                id,
                title: payload.title,
                content: payload.content,
                adminName: 'Admin DTP',
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
            }
        );
    },

    async delete(id: string): Promise<void> {
        await apiClient.delete(`/announcements/${id}`);
        invalidateNotificationCache();
        if (typeof window !== 'undefined') {
            window.dispatchEvent(new Event(NOTIFICATIONS_UPDATED_EVENT));
        }
    },
};
