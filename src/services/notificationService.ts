import { authStorage } from './apiClient';
import { getJournalReminders, journalService } from './journalService';
import { payrollService } from './payrollService';
import { competitionService } from './competitionService';
import { materialService } from './materialService';
import { logbookService, LogbookEntryDTO } from './logbookService';
import type { Competition, JournalEntry, Material, PayrollItem, UserRole } from '@/types';

export type NotificationCategory = 'jurnal' | 'payroll' | 'competition' | 'logbook' | 'material' | 'info';

export interface DtpNotificationItem {
    id: string;
    type: NotificationCategory;
    title: string;
    message: string;
    time: string;
    dateGroup: string;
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
        const trimmed = Array.from(ids).slice(-200);
        localStorage.setItem(getReadStorageKey(), JSON.stringify(trimmed));
        window.dispatchEvent(new Event(NOTIFICATIONS_UPDATED_EVENT));
    } catch {
        // abaikan quota error
    }
}

export function markNotificationRead(id: string): void {
    const ids = getReadIds();
    if (!ids.has(id)) {
        ids.add(id);
        saveReadIds(ids);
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
    if (changed) {
        saveReadIds(ids);
    }
}

function resolveDateGroup(rawDate?: string | null): { dateGroup: string; timeLabel: string } {
    if (!rawDate) return { dateGroup: 'Terbaru', timeLabel: 'Baru-baru ini' };
    const isoDate = String(rawDate).split('T')[0];
    const now = new Date();
    const todayIso = now.toLocaleDateString('sv-SE');
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    const yesterdayIso = yesterday.toLocaleDateString('sv-SE');

    if (isoDate === todayIso) return { dateGroup: 'Hari Ini', timeLabel: `Hari ini (${isoDate})` };
    if (isoDate === yesterdayIso) return { dateGroup: 'Kemarin', timeLabel: `Kemarin (${isoDate})` };
    return { dateGroup: 'Terbaru', timeLabel: isoDate };
}

/**
 * Mengumpulkan notifikasi real sesuai peran pengguna dari data jurnal, payroll, lomba, materi, dan logbook.
 */
export async function fetchRoleNotifications(role: UserRole): Promise<DtpNotificationItem[]> {
    if (typeof window === 'undefined' || !authStorage.getToken()) {
        return [];
    }

    const readIds = getReadIds();
    const currentUser = authStorage.getUser();
    const items: Omit<DtpNotificationItem, 'read'>[] = [];
    const todayIso = new Date().toLocaleDateString('sv-SE');

    const [journals, payrolls, competitions, materials, logbooks] = await Promise.all([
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

    // 1. Sanggahan & Status Payroll Real
    const currentUserId = currentUser?.id ? String(currentUser.id) : '';
    const currentMentorBidangId = currentUser?.bidang_id ? String(currentUser.bidang_id) : '';

    for (const p of payrolls) {
        if (role === 'admin' && p.status_sanggahan === 'diajukan') {
            const { dateGroup, timeLabel } = resolveDateGroup(p.tanggal_sanggahan);
            items.push({
                id: `payroll-sanggahan-${p.id}-${p.tanggal_sanggahan || ''}`,
                type: 'payroll',
                title: `Sanggahan Sesi: ${p.mentor}`,
                message: p.catatan_sanggahan
                    ? `Catatan pengajar: "${p.catatan_sanggahan}"`
                    : 'Pengajar industri mengajukan koreksi jumlah sesi KBM.',
                time: timeLabel,
                dateGroup,
                href: '/payroll',
            });
        } else if (role === 'admin' && (p.status || '').toLowerCase() === 'pending' && p.sessions > 0) {
            items.push({
                id: `payroll-pending-${p.id}-${p.periode_bulan || ''}`,
                type: 'payroll',
                title: `Payroll Menunggu Validasi`,
                message: `Honor ${p.mentor} (${p.sessions} sesi) periode ${p.periode_bulan || 'aktif'} siap diverifikasi.`,
                time: p.periode_bulan || 'Periode aktif',
                dateGroup: 'Hari Ini',
                href: '/payroll',
            });
        } else if (
            role === 'industry_mentor' &&
            ((p.status || '').toLowerCase() === 'paid' || (p.status || '').toLowerCase() === 'dibayar')
        ) {
            const { dateGroup, timeLabel } = resolveDateGroup(p.tanggal_transfer || p.paidAt);
            items.push({
                id: `payroll-paid-${p.id}-${p.periode_bulan || ''}`,
                type: 'payroll',
                title: 'Honorarium Telah Dibayarkan',
                message: `Slip & bukti transfer untuk ${p.sessions} sesi periode ${p.periode_bulan || 'aktif'} telah tersedia.`,
                time: timeLabel,
                dateGroup,
                href: '/payroll',
            });
        }
    }

    // 2. Pengingat Jurnal Belum Terisi & Aktivitas Jurnal Mengajar Real
    if (role === 'internal_mentor' || role === 'industry_mentor') {
        const reminders = getJournalReminders().filter((r) => {
            if (r.mentorId && currentUserId && String(r.mentorId) === currentUserId) return true;
            if (r.subjectId && currentMentorBidangId && String(r.subjectId) === currentMentorBidangId) return true;
            return !r.mentorId && !r.subjectId;
        });
        for (const rem of reminders) {
            const { dateGroup } = resolveDateGroup(rem.createdAt);
            items.push({
                id: rem.id,
                type: 'jurnal',
                title: `Pengingat Jurnal Belum Terisi (${rem.subjectName})`,
                message: `Sesi tanggal ${rem.dateIso} belum memiliki catatan jurnal${rem.senderName ? ` — diingatkan oleh ${rem.senderName}` : ''}.`,
                time: rem.dateIso,
                dateGroup,
                href: `/jurnal?date=${rem.dateIso}`,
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
                  return true;
              });

    for (const j of scopedJournals.slice(0, 5)) {
        const { dateGroup, timeLabel } = resolveDateGroup(j.date || j.created_at);
        items.push({
            id: `journal-${j.id}`,
            type: 'jurnal',
            title: `Jurnal Sesi: ${j.topic || 'Pembelajaran DTP'}`,
            message: `${j.mentorName || 'Pengajar'} mencatat sesi bidang ${j.subject || 'DTP'}.`,
            time: timeLabel,
            dateGroup,
            href: `/jurnal/history/${j.id}`,
        });
    }

    // 3. Materi & Pengingat Logbook untuk Siswa
    if (role === 'student') {
        const hasTodayLogbook = logbooks.some((lb) => {
            const d = String(lb.tanggal || lb.tanggal_kegiatan || lb.created_at || '').split('T')[0];
            return d === todayIso;
        });
        if (!hasTodayLogbook) {
            items.push({
                id: `logbook-reminder-${todayIso}`,
                type: 'logbook',
                title: 'Pengingat Logbook Harian',
                message: 'Anda belum mengisi catatan progres & refleksi pembelajaran hari ini.',
                time: `Hari ini (${todayIso})`,
                dateGroup: 'Hari Ini',
                href: '/logbook',
            });
        }

        const nestedSiswaBidang = (currentUser as { siswa?: { bidang_id?: string | number } } | null)?.siswa?.bidang_id;
        const studentBidangId = String(currentUser?.bidang_id || nestedSiswaBidang || '');
        const scopedMaterials = studentBidangId
            ? materials.filter((m) => String(m.bidang_id || '') === studentBidangId)
            : materials;
        for (const m of scopedMaterials.slice(0, 3)) {
            const { dateGroup, timeLabel } = resolveDateGroup(m.date || m.tanggal_sesi);
            items.push({
                id: `material-${m.id}`,
                type: 'material',
                title: `Materi: ${m.title}`,
                message: `${m.subject || 'Bidang DTP'} — oleh ${m.teacherName || 'Pengajar DTP'}.`,
                time: timeLabel,
                dateGroup,
                href: `/materials/${m.id}`,
            });
        }
    }

    // 4. Info Lomba Aktif (Semua Role)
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
        const { dateGroup } = resolveDateGroup(deadlineStr);
        items.push({
            id: `competition-${c.id}`,
            type: 'competition',
            title: `Info Lomba: ${c.title || c.judul_lomba || 'Kompetisi DTP'}`,
            message: deadlineStr
                ? `Batas pendaftaran: ${String(deadlineStr).split('T')[0]}.`
                : c.tingkat_lomba
                ? `Kompetisi tingkat ${c.tingkat_lomba} terbuka untuk siswa DTP.`
                : 'Kompetisi terbuka untuk siswa DTP.',
            time: deadlineStr ? `Deadline ${String(deadlineStr).split('T')[0]}` : 'Aktif',
            dateGroup,
            href: `/competition/${c.id}`,
        });
    }

    const seen = new Set<string>();
    const uniqueItems: DtpNotificationItem[] = [];
    for (const item of items) {
        if (!seen.has(item.id)) {
            seen.add(item.id);
            uniqueItems.push({
                ...item,
                read: readIds.has(item.id),
            });
        }
    }
    return uniqueItems;
}
