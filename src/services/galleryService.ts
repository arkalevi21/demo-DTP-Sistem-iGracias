import { Project, ProjectComment, DtpPortofolioShowcase } from '@/types';
import { apiClient, getStorageUrl } from './apiClient';
import { asRecord, extractArray, extractRecord, optStr, RawRecord, str } from '@/utils/apiHelpers';

export interface KomentarDTO {
    id_komentar?: string;
    id: number | string;
    portofolio_id?: number | string;
    user_id?: number | string;
    author: string;
    avatar?: string;
    text: string;
    teks_komentar?: string;
    komentar?: string;
    timestamp?: string;
    created_at?: string;
    isOfficial?: boolean;
    role?: string;
}

const TEACHER_ROLES = new Set([
    'admin',
    'pengajar_internal',
    'pengajar_industri',
    'internal_mentor',
    'industry_mentor',
    'teacher',
    'guru',
]);

function mapComment(raw: unknown, idx: number): ProjectComment {
    const c = asRecord(raw);
    const user = asRecord(c.user);
    const role = str(user.role ?? c.role).toLowerCase();
    const isTeacher = TEACHER_ROLES.has(role);
    const idStr = optStr(c.id_komentar) || optStr(c.id) || `cmt-${idx}`;

    return {
        id: idStr,
        id_komentar: optStr(c.id_komentar) || optStr(c.id) || '',
        author: optStr(user.nama_lengkap) || optStr(c.author) || optStr(user.name) || 'Pengguna DTP',
        avatar: optStr(user.foto_profil) || optStr(c.avatar) || '',
        text: optStr(c.teks_komentar) || optStr(c.text) || optStr(c.komentar) || '',
        timestamp: optStr(c.created_at) || optStr(c.timestamp) || 'Baru saja',
        isOfficial: c.isOfficial !== undefined ? Boolean(c.isOfficial) : isTeacher,
        role,
        subject: optStr(user.subject) || '',
        userId: str(c.user_id ?? user.id_user),
    };
}

function mapPortfolioProject(p: RawRecord, defaultSubject = 'Bidang Keahlian'): Project {
    const siswa = asRecord(p.siswa);
    const user = asRecord(p.user);
    const bidang = asRecord(p.bidang);
    const links = asRecord(p.links);

    const tek = optStr(p.teknologi_digunakan);
    const tags = tek
        ? tek.split(',').map((t) => t.trim()).filter(Boolean)
        : Array.isArray(p.tags)
        ? (p.tags as string[])
        : [];

    const rawComments = Array.isArray(p.komentar)
        ? p.komentar
        : Array.isArray(p.comments)
        ? p.comments
        : [];
    const comments = rawComments.map((c, idx) => mapComment(c, idx));

    const thumb = optStr(p.gambar_thumbnail);
    const linkKarya = optStr(p.link_karya);
    const idVal = optStr(p.id_portofolio) || optStr(p.id) || '';

    return {
        id: idVal,
        id_portofolio: idVal,
        title: optStr(p.judul_karya) || optStr(p.title) || 'Portofolio DTP',
        student: optStr(siswa.nama_lengkap) || optStr(p.student) || optStr(user.name) || 'Siswa DTP',
        studentId: str(p.siswa_id ?? p.user_id ?? p.studentId),
        class: optStr(siswa.kelas) || optStr(p.class) || optStr(p.kelas) || 'XI DTP',
        subject: optStr(bidang.nama_bidang) || optStr(p.subject) || optStr(p.bidang) || defaultSubject,
        description: optStr(p.deskripsi) || optStr(p.description) || '',
        image: thumb ? getStorageUrl(thumb) : optStr(p.image) || '',
        tags: tags.length > 0 ? tags : ['Portofolio'],
        links: {
            github: linkKarya || optStr(links.github),
            demo: linkKarya || optStr(links.demo),
            figma: optStr(links.figma),
            link_karya: linkKarya,
        },
        likes: Number(p.total_likes ?? p.likes_count ?? p.likes ?? 0),
        views: Number(p.views_count ?? p.views ?? 0),
        comments,
        createdAt: optStr(p.created_at) || optStr(p.createdAt),
    };
}

export const galleryService = {
    async getAll(tagFilter?: string): Promise<Project[]> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            try {
                const query = tagFilter && tagFilter !== 'Semua' ? `?tag=${encodeURIComponent(tagFilter)}` : '';
                const res = await apiClient.get<unknown>(`/portofolio${query}`);
                const list = extractArray(res);
                return list.map((p) => mapPortfolioProject(p));
            } catch {
                // fallback
            }
        }
        return [];
    },

    async getById(id: number | string): Promise<Project | null> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            try {
                const res = await apiClient.get<unknown>(`/portofolio/${id}`);
                const p = extractRecord(res);
                if (!p) return null;
                return mapPortfolioProject(p, 'Teknik Telekomunikasi');
            } catch {
                // fallback
            }
        }
        return null;
    },

    async create(payload: FormData | Partial<DtpPortofolioShowcase> | RawRecord): Promise<RawRecord | unknown> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            const res = await apiClient.post('/portofolio', payload);
            return res.data || res;
        }
        return { success: true };
    },

    async update(id: number | string, payload: FormData | Partial<DtpPortofolioShowcase> | RawRecord): Promise<RawRecord | unknown> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            const res = await apiClient.post(`/portofolio/${id}`, payload);
            return res.data || res;
        }
        return { success: true };
    },

    async delete(id: number | string): Promise<boolean> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            await apiClient.delete(`/portofolio/${id}`);
            return true;
        }
        return true;
    },

    async toggleLike(id: number | string): Promise<number> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            try {
                const res = await apiClient.post<RawRecord>(`/portofolio/${id}/like`);
                const data = asRecord(res.data);
                return Number(data.total_likes ?? data.likes_count ?? data.likes ?? 0);
            } catch {
                // fallback
            }
        }
        return 0;
    },

    async addKomentar(id: number | string, text: string): Promise<KomentarDTO> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            const payload = {
                teks_komentar: text,
                komentar: text,
                text,
            };
            const res = await apiClient.post<unknown>(`/portofolio/${id}/komentar`, payload);
            const data = extractRecord(res) || {};
            const user = asRecord(data.user);
            const role = str(user.role).toLowerCase();
            const isTeacher = TEACHER_ROLES.has(role);

            return {
                id: optStr(data.id_komentar) || optStr(data.id) || Date.now(),
                id_komentar: optStr(data.id_komentar) || optStr(data.id),
                author: optStr(user.nama_lengkap) || optStr(data.author) || 'User',
                avatar: optStr(user.foto_profil) || optStr(data.avatar) || '',
                text: optStr(data.teks_komentar) || optStr(data.text) || text,
                teks_komentar: optStr(data.teks_komentar) || text,
                timestamp: optStr(data.created_at) || 'Baru saja',
                created_at: optStr(data.created_at),
                isOfficial: isTeacher,
                role,
                user_id: optStr(data.user_id) || optStr(user.id_user),
            };
        }
        return {
            id: Date.now(),
            author: 'User',
            text,
            timestamp: 'Baru saja',
        };
    },

    async deleteKomentar(komentarId: number | string): Promise<void> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            await apiClient.delete(`/komentar/${komentarId}`);
        }
    }
};
