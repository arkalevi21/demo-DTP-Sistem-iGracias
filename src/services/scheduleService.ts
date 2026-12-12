import { CreateSchedulePayload, Mentor, ScheduleItem } from '@/types';
import { apiClient } from './apiClient';
import { asRecord, extractArray, extractRecord, optStr, str } from '@/utils/apiHelpers';

const SCHEDULE_STORAGE_KEY = 'dtp_schedules_data';
const EMPTY_SCHEDULE: Record<string, ScheduleItem[]> = {};

function getLocalSchedules(): Record<string, ScheduleItem[]> {
    if (typeof window === 'undefined') return EMPTY_SCHEDULE;
    const raw = localStorage.getItem(SCHEDULE_STORAGE_KEY);
    if (!raw) {
        localStorage.setItem(SCHEDULE_STORAGE_KEY, JSON.stringify(EMPTY_SCHEDULE));
        return EMPTY_SCHEDULE;
    }
    try {
        const parsed: unknown = JSON.parse(raw);
        return parsed && typeof parsed === 'object' ? (parsed as Record<string, ScheduleItem[]>) : EMPTY_SCHEDULE;
    } catch {
        return EMPTY_SCHEDULE;
    }
}

export const scheduleService = {
    /**
     * Mengambil daftar mentor pengajar dari dtp_users (role pengajar_internal & pengajar_industri)
     */
    async getMentors(): Promise<Mentor[]> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            try {
                const res = await apiClient.get<unknown>('/users');
                const list = extractArray(res);
                return list
                    .filter((u) =>
                        u.role === 'pengajar_internal' ||
                        u.role === 'pengajar_industri' ||
                        u.role === 'internal_mentor' ||
                        u.role === 'industry_mentor'
                    )
                    .map((u) => {
                        const bidangObj = asRecord(u.bidang);
                        return {
                            id: str(u.id_user ?? u.id),
                            name: optStr(u.nama_lengkap) || optStr(u.name) || 'Mentor',
                            role: (u.role === 'pengajar_industri' || u.role === 'industry_mentor') ? 'Industri' : 'Internal',
                            type: (u.role === 'pengajar_industri' || u.role === 'industry_mentor') ? 'industry' : 'internal',
                            bidang_id: optStr(u.bidang_id) || optStr(bidangObj.id_bidang) || null,
                            subject: optStr(bidangObj.nama_bidang) || optStr(u.subject),
                            company: optStr(u.mitra) || optStr(u.instansi) || (u.role === 'pengajar_industri' ? 'Industri Partner' : 'SMK Telkom'),
                            avatar: optStr(u.foto_profil) || optStr(u.avatar) || '',
                        };
                    });
            } catch {
                // fallback
            }
        }
        return [];
    },

    async getMonthlySchedule(month: string): Promise<ScheduleItem[]> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            try {
                const res = await apiClient.get<unknown>(`/materi-pembelajaran?month=${encodeURIComponent(month)}`);
                const list = extractArray(res);
                return list.map((m) => {
                    const bidang = asRecord(m.bidang);
                    const pembuat = asRecord(m.pembuat);
                    const lampiran = Array.isArray(m.lampiran) ? asRecord(m.lampiran[0]) : {};
                    const matType = optStr(lampiran.tipe_lampiran) || optStr(m.materialType) || 'doc';

                    return {
                        id: str(m.id_materi ?? m.id),
                        code: optStr(bidang.kode_bidang) || 'DTP',
                        topic: optStr(m.judul_materi) || optStr(m.topic) || 'Materi',
                        goal: optStr(m.deskripsi) || optStr(m.goal) || '',
                        assessment: optStr(m.assessment) || 'Praktik & Portofolio',
                        teacher: optStr(pembuat.nama_lengkap) || optStr(m.teacher) || 'Pengajar',
                        type: pembuat.role === 'pengajar_industri' ? 'industry' : 'internal',
                        weeks: [1, 2],
                        materialUrl: optStr(lampiran.file_path_url) || optStr(m.materialUrl),
                        materialType: (['pdf', 'slide', 'video', 'doc'].includes(matType) ? matType : 'doc') as ScheduleItem['materialType'],
                    };
                });
            } catch {
                // fallback
            }
        }

        const schedules = getLocalSchedules();
        return schedules[month] || [];
    },

    async getAllSchedules(): Promise<Record<string, ScheduleItem[]>> {
        return getLocalSchedules();
    },

    async createItem(payload: CreateSchedulePayload): Promise<ScheduleItem> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            try {
                const res = await apiClient.post<unknown>('/materi-pembelajaran/store', {
                    judul_materi: payload.topic,
                    deskripsi: payload.goal,
                    tanggal_sesi: new Date().toISOString().split('T')[0],
                    is_visible: 1,
                });
                const m = extractRecord(res) || {};
                return {
                    id: str(m.id_materi ?? m.id ?? Date.now()),
                    code: payload.code,
                    topic: payload.topic,
                    goal: payload.goal,
                    assessment: payload.assessment,
                    teacher: payload.teacher,
                    type: payload.type,
                    weeks: payload.weeks,
                    materialUrl: payload.materialUrl,
                    materialType: payload.materialType,
                };
            } catch (err) {
                throw err;
            }
        }

        const schedules = getLocalSchedules();
        const newItem: ScheduleItem = {
            id: `sch-${Date.now()}`,
            code: payload.code,
            topic: payload.topic,
            goal: payload.goal,
            assessment: payload.assessment,
            teacher: payload.teacher,
            type: payload.type,
            weeks: payload.weeks,
            materialUrl: payload.materialUrl,
            materialType: payload.materialType,
        };

        const monthItems = schedules[payload.month] || [];
        schedules[payload.month] = [...monthItems, newItem];

        if (typeof window !== 'undefined') {
            localStorage.setItem(SCHEDULE_STORAGE_KEY, JSON.stringify(schedules));
        }

        return newItem;
    }
};
