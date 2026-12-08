/**
 * Master preset 9 Bidang DTP resmi SMK Telkom Sidoarjo serta ekstensi penyimpanan
 * kuota, riwayat semester bidang, master mitra industri, audit log pengguna, dan matriks hak akses.
 */
import { apiClient } from '@/services/apiClient';
import { getAcademicYearLabel, getCurrentSemesterLabel } from './dateHelpers';

export interface DtpBidangPreset {
    code: string;
    name: string;
    description: string;
    target_kompetensi: string;
    defaultQuota: number;
}

export const OFFICIAL_DTP_BIDANG_PRESETS: readonly DtpBidangPreset[] = [
    {
        code: 'NSA-01',
        name: 'Network System Administrator',
        description: 'Administrasi sistem jaringan komputer, server, virtualisasi, dan layanan jaringan.',
        target_kompetensi: 'Mampu mengonfigurasi, mengelola, menguji, dan melakukan troubleshooting jaringan komputer, server, virtualisasi, serta layanan jaringan.',
        defaultQuota: 35,
    },
    {
        code: 'NIE-01',
        name: 'Network Infrastructure Engineer',
        description: 'Perancangan, instalasi, pengujian, dan pemeliharaan infrastruktur jaringan telekomunikasi dan fiber optik.',
        target_kompetensi: 'Mampu merancang, membangun, menginstal, menguji, dan memelihara infrastruktur jaringan telekomunikasi, khususnya fiber optik, sesuai standar industri.',
        defaultQuota: 35,
    },
    {
        code: 'DEV-01',
        name: 'Software Developer',
        description: 'Pengembangan aplikasi berbasis pemrograman, database, dan integrasi API sesuai standar industri.',
        target_kompetensi: 'Mampu merancang, mengembangkan, mengintegrasikan, dan menguji aplikasi berbasis pemrograman dan database untuk menghasilkan solusi digital yang fungsional.',
        defaultQuota: 35,
    },
    {
        code: 'DMS-01',
        name: 'Digital Marketing Specialist',
        description: 'Strategi pemasaran digital, riset pasar, konten kreatif, kampanye digital, dan analisis performa.',
        target_kompetensi: 'Mampu merancang, menjalankan, dan mengevaluasi strategi pemasaran digital melalui riset pasar, pengembangan konten, kampanye, dan analisis performa.',
        defaultQuota: 40,
    },
    {
        code: 'IOT-01',
        name: 'Internet of Things (IoT) Engineer',
        description: 'Perancangan mikrokontroler, sensor, aktuator, dan komunikasi data perangkat pintar IoT.',
        target_kompetensi: 'Mampu merancang, memprogram, dan mengintegrasikan perangkat elektronik, mikrokontroler, sensor, aktuator, serta komunikasi data untuk menghasilkan solusi perangkat pintar.',
        defaultQuota: 35,
    },
    {
        code: 'AIS-01',
        name: 'Artificial Intelligence (AI) Specialist',
        description: 'Pengolahan data, machine learning, dan implementasi model kecerdasan buatan untuk solusi nyata.',
        target_kompetensi: 'Mampu mengolah dan menganalisis data, mengembangkan model machine learning, serta mengimplementasikan teknologi AI untuk menyelesaikan permasalahan nyata.',
        defaultQuota: 35,
    },
    {
        code: 'CLD-01',
        name: 'Cloud Engineer',
        description: 'Perancangan, konfigurasi, deployment, dan pengelolaan infrastruktur layanan cloud computing.',
        target_kompetensi: 'Mampu merancang, mengonfigurasi, mengimplementasikan, dan mengelola infrastruktur serta layanan cloud computing secara efektif dan aman.',
        defaultQuota: 35,
    },
    {
        code: 'VCD-01',
        name: 'Visual Communication Designer',
        description: 'Konsep kreatif, identitas visual, desain grafis, UI/UX, dan media komunikasi visual.',
        target_kompetensi: 'Mampu merancang konsep kreatif, identitas visual, desain grafis, dan media komunikasi yang efektif sesuai kebutuhan pengguna dan industri kreatif.',
        defaultQuota: 35,
    },
    {
        code: 'SEC-01',
        name: 'Cyber Security Specialist',
        description: 'Identifikasi ancaman keamanan digital, analisis kerentanan, pemantauan keamanan, dan mitigasi etis.',
        target_kompetensi: 'Mampu mengidentifikasi ancaman keamanan digital, menganalisis kerentanan, mengimplementasikan sistem pemantauan keamanan, serta melakukan mitigasi ancaman siber secara etis.',
        defaultQuota: 35,
    },
] as const;

export interface BidangSemesterSnapshot {
    id: string;
    bidangId: string;
    bidangName: string;
    bidangCode: string;
    semesterLabel: string;
    academicYear: string;
    internalMentors: string[];
    industryMentors: string[];
    targetKompetensi: string;
    studentCount: number;
    quota: number;
    updatedAt: string;
    note?: string;
}

export interface UserAuditLogEntry {
    id: string;
    timestamp: string;
    actorName: string;
    action: 'create' | 'update' | 'delete' | 'import' | 'mapping';
    targetName: string;
    targetRole?: string;
    detail: string;
}

const BIDANG_QUOTAS_KEY = 'dtp_bidang_quotas_v1';
const BIDANG_SEMESTER_HISTORY_KEY = 'dtp_bidang_semester_history_v1';
const USER_AUDIT_LOG_KEY = 'dtp_user_audit_logs_v1';

function readStorage<T>(key: string, fallback: T): T {
    if (typeof window === 'undefined') return fallback;
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return fallback;
        return JSON.parse(raw) as T;
    } catch {
        return fallback;
    }
}

function writeStorage<T>(key: string, value: T): void {
    if (typeof window === 'undefined') return;
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch {
        // abaikan jika kuota penuh
    }
}

export function getBidangQuotas(): Record<string, number> {
    return readStorage<Record<string, number>>(BIDANG_QUOTAS_KEY, {});
}

export function setBidangQuota(bidangId: string, quota: number): Record<string, number> {
    const current = getBidangQuotas();
    const cleanQuota = Math.max(1, Math.min(200, Math.round(quota) || 25));
    const next = { ...current, [bidangId]: cleanQuota };
    writeStorage(BIDANG_QUOTAS_KEY, next);
    return next;
}

export function getDefaultQuotaForBidangName(name?: string): number {
    if (!name) return 25;
    const match = OFFICIAL_DTP_BIDANG_PRESETS.find(
        (p) => p.name.toLowerCase() === name.trim().toLowerCase()
    );
    return match?.defaultQuota ?? 25;
}

export function getSemesterSelectorOptions(referenceDate: Date = new Date()): string[] {
    const currentLabel = getCurrentSemesterLabel(referenceDate);
    const currentAY = getAcademicYearLabel(referenceDate);
    const startYear = Number(currentAY.split('/')[0]);
    const prevAY = `${startYear - 1}/${startYear}`;
    const candidates = [
        currentLabel,
        `Semester Genap ${currentAY}`,
        `Semester Ganjil ${currentAY}`,
        `Semester Genap ${prevAY}`,
        `Semester Ganjil ${prevAY}`,
    ];
    return Array.from(new Set(candidates));
}

export function getBidangSemesterHistory(bidangId?: string): BidangSemesterSnapshot[] {
    const all = readStorage<BidangSemesterSnapshot[]>(BIDANG_SEMESTER_HISTORY_KEY, []);
    if (!bidangId) return all;
    return all.filter((item) => item.bidangId === bidangId);
}

export function saveBidangSemesterSnapshot(
    snapshot: Omit<BidangSemesterSnapshot, 'id' | 'updatedAt'>
): BidangSemesterSnapshot[] {
    const all = getBidangSemesterHistory();
    const entry: BidangSemesterSnapshot = {
        ...snapshot,
        id: `${snapshot.bidangId}-${snapshot.semesterLabel}-${Date.now()}`,
        updatedAt: new Date().toISOString(),
    };
    const filtered = all.filter(
        (item) =>
            !(
                item.bidangId === snapshot.bidangId &&
                item.semesterLabel === snapshot.semesterLabel
            )
    );
    const next = [entry, ...filtered].slice(0, 120);
    writeStorage(BIDANG_SEMESTER_HISTORY_KEY, next);
    return next;
}

export function getUserAuditLogs(): UserAuditLogEntry[] {
    return readStorage<UserAuditLogEntry[]>(USER_AUDIT_LOG_KEY, []);
}

export function appendUserAuditLog(
    entry: Omit<UserAuditLogEntry, 'id' | 'timestamp'>
): UserAuditLogEntry[] {
    const current = getUserAuditLogs();
    const newItem: UserAuditLogEntry = {
        ...entry,
        id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
    };
    const next = [newItem, ...current].slice(0, 200);
    writeStorage(USER_AUDIT_LOG_KEY, next);
    return next;
}

function extractApiList(res: unknown): Record<string, unknown>[] {
    if (Array.isArray(res)) return res as Record<string, unknown>[];
    if (res && typeof res === 'object') {
        const obj = res as Record<string, unknown>;
        if (Array.isArray(obj.data)) return obj.data as Record<string, unknown>[];
    }
    return [];
}

export async function fetchBidangSemesterHistory(bidangId?: string): Promise<BidangSemesterSnapshot[]> {
    if (!process.env.NEXT_PUBLIC_API_URL) return getBidangSemesterHistory(bidangId);
    try {
        const query = bidangId ? `?bidang_id=${encodeURIComponent(bidangId)}` : '';
        const res = await apiClient.get<unknown>(`/bidang-kompetensi/semester-history${query}`);
        const mapped: BidangSemesterSnapshot[] = extractApiList(res).map((r) => ({
            id: String(r.id_snapshot ?? r.id ?? ''),
            bidangId: String(r.bidang_id ?? ''),
            bidangName: String((r.bidang as Record<string, unknown> | undefined)?.nama_bidang ?? ''),
            bidangCode: String((r.bidang as Record<string, unknown> | undefined)?.kode_bidang ?? ''),
            semesterLabel: String(r.semester_label ?? ''),
            academicYear: String(r.academic_year ?? ''),
            internalMentors: Array.isArray(r.internal_mentors) ? (r.internal_mentors as string[]) : [],
            industryMentors: Array.isArray(r.industry_mentors) ? (r.industry_mentors as string[]) : [],
            targetKompetensi: String(r.target_kompetensi ?? ''),
            studentCount: Number(r.student_count ?? 0),
            quota: Number(r.quota ?? 25),
            updatedAt: String(r.updated_at ?? r.created_at ?? new Date().toISOString()),
            note: r.note ? String(r.note) : undefined,
        }));
        if (!bidangId) writeStorage(BIDANG_SEMESTER_HISTORY_KEY, mapped);
        return mapped;
    } catch {
        return getBidangSemesterHistory(bidangId);
    }
}

export async function syncBidangSemesterSnapshot(
    snapshot: Omit<BidangSemesterSnapshot, 'id' | 'updatedAt'>
): Promise<BidangSemesterSnapshot[]> {
    const localNext = saveBidangSemesterSnapshot(snapshot);
    if (!process.env.NEXT_PUBLIC_API_URL) return localNext;
    try {
        await apiClient.post('/bidang-kompetensi/semester-history', {
            bidang_id: snapshot.bidangId,
            semester_label: snapshot.semesterLabel,
            academic_year: snapshot.academicYear,
            internal_mentors: snapshot.internalMentors,
            industry_mentors: snapshot.industryMentors,
            target_kompetensi: snapshot.targetKompetensi || null,
            student_count: snapshot.studentCount,
            quota: snapshot.quota,
            note: snapshot.note || null,
        });
        return await fetchBidangSemesterHistory();
    } catch {
        return localNext;
    }
}

export async function fetchUserAuditLogs(): Promise<UserAuditLogEntry[]> {
    if (!process.env.NEXT_PUBLIC_API_URL) return getUserAuditLogs();
    try {
        const res = await apiClient.get<unknown>('/audit-logs');
        const mapped: UserAuditLogEntry[] = extractApiList(res).map((r) => ({
            id: String(r.id_audit ?? r.id ?? ''),
            timestamp: String(r.created_at ?? new Date().toISOString()),
            actorName: String(r.actor_name ?? 'Admin'),
            action: (String(r.action ?? 'update') as UserAuditLogEntry['action']),
            targetName: String(r.target_name ?? ''),
            targetRole: r.target_role ? String(r.target_role) : undefined,
            detail: String(r.detail ?? ''),
        }));
        writeStorage(USER_AUDIT_LOG_KEY, mapped);
        return mapped;
    } catch {
        return getUserAuditLogs();
    }
}
