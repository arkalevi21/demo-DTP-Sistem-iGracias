import { Project, ProjectComment, DtpPortofolioShowcase } from '@/types';
import { apiClient, apiFetch, authStorage, getStorageUrl } from './apiClient';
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
        avatar: optStr(user.foto_profil) || optStr(user.avatar) || optStr(c.avatar) || '',
        text: optStr(c.teks_komentar) || optStr(c.text) || optStr(c.komentar) || '',
        timestamp: optStr(c.created_at) || optStr(c.timestamp) || 'Baru saja',
        isOfficial: c.isOfficial !== undefined ? Boolean(c.isOfficial) : isTeacher,
        role,
        subject: optStr(user.subject) || '',
        userId: str(c.user_id ?? user.id_user),
    };
}

function parseOptionalBool(val: unknown): boolean | undefined {
    if (typeof val === 'boolean') return val;
    if (typeof val === 'number') {
        if (val === 1) return true;
        if (val === 0) return false;
        return undefined;
    }
    if (typeof val === 'string') {
        const lower = val.trim().toLowerCase();
        if (lower === 'true' || lower === '1' || lower === 'liked') return true;
        if (lower === 'false' || lower === '0' || lower === 'unliked') return false;
    }
    return undefined;
}

function mapPortfolioProject(
    p: RawRecord,
    defaultSubject = 'Bidang Keahlian',
    currentUserId = ''
): Project {
    const siswa = asRecord(p.siswa);
    const user = asRecord(p.user);
    const bidang = asRecord(p.bidang);
    const siswaBidang = asRecord(siswa.bidang_kompetensi ?? siswa.bidangKompetensi ?? siswa.bidang);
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

    const likesArray = Array.isArray(p.likes) ? p.likes : null;
    const likedUserIds = likesArray
        ? likesArray
              .map((entry) => {
                  const rec = asRecord(entry);
                  const nestedUser = asRecord(rec.user);
                  return str(rec.user_id ?? rec.siswa_id ?? nestedUser.id_user ?? nestedUser.id);
              })
              .filter(Boolean)
        : undefined;

    const rawLikesCount =
        p.total_likes ??
        p.likes_count ??
        p.jumlah_like ??
        (likesArray ? likesArray.length : p.likes);
    const parsedLikes = Number(rawLikesCount ?? 0);
    const totalLikes = Number.isFinite(parsedLikes) ? Math.max(0, Math.floor(parsedLikes)) : 0;

    const explicitLiked = parseOptionalBool(
        p.is_liked ??
            p.is_liked_by_me ??
            p.liked_by_me ??
            p.user_liked ??
            p.has_liked ??
            p.sudah_like ??
            p.liked ??
            p.isLiked
    );

    const effectiveUid =
        currentUserId ||
        String(authStorage.getUser()?.id_user || authStorage.getUser()?.id || '');

    let isLiked: boolean | undefined = explicitLiked;
    if (isLiked === undefined && likedUserIds && likedUserIds.length > 0 && effectiveUid) {
        isLiked = likedUserIds.includes(effectiveUid);
    } else if (isLiked === undefined && totalLikes === 0) {
        isLiked = false;
    }

    const thumb = optStr(p.gambar_thumbnail);
    const linkKarya = optStr(p.link_karya);
    const linkDemo = optStr(p.link_demo) || optStr(links.demo);
    const linkGithub = optStr(p.link_github) || optStr(links.github);
    const isGithubPrimary = Boolean(linkKarya && linkKarya.toLowerCase().includes('github.com'));
    const idVal = optStr(p.id_portofolio) || optStr(p.id) || '';
    const studentAvatar =
        optStr(siswa.foto_profil) ||
        optStr(siswa.avatar) ||
        optStr(user.foto_profil) ||
        optStr(user.avatar) ||
        optStr(p.studentAvatar) ||
        optStr(p.avatar) ||
        '';
    const rawSkills = siswa.skills ?? user.skills ?? p.studentSkills;
    const studentSkills = Array.isArray(rawSkills)
        ? rawSkills.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        : undefined;
    const studentBidangId = optStr(siswa.bidang_id) || optStr(siswaBidang.id_bidang) || optStr(p.bidang_id) || '';

    return {
        id: idVal,
        id_portofolio: idVal,
        title: optStr(p.judul_karya) || optStr(p.title) || 'Portofolio DTP',
        student: optStr(siswa.nama_lengkap) || optStr(siswa.name) || optStr(p.student) || optStr(user.nama_lengkap) || optStr(user.name) || 'Siswa DTP',
        studentId: str(p.siswa_id ?? p.user_id ?? siswa.id_user ?? siswa.id ?? user.id_user ?? user.id ?? p.studentId),
        studentAvatar,
        studentSkills,
        studentBidangId,
        class: optStr(siswa.kelas) || optStr(p.class) || optStr(p.kelas) || 'XI DTP',
        subject:
            optStr(bidang.nama_bidang) ||
            optStr(siswaBidang.nama_bidang) ||
            optStr(p.subject) ||
            optStr(p.bidang) ||
            defaultSubject,
        description: optStr(p.deskripsi) || optStr(p.description) || '',
        image: thumb ? getStorageUrl(thumb) : optStr(p.image) || '',
        tags: tags.length > 0 ? tags : ['Portofolio'],
        links: {
            github: linkGithub || (isGithubPrimary ? linkKarya : ''),
            demo: linkDemo || (!isGithubPrimary ? linkKarya : ''),
            figma: optStr(links.figma),
            link_karya: linkKarya || linkDemo || linkGithub,
        },
        likes: totalLikes,
        views: Number(p.views_count ?? p.views ?? 0),
        isLiked,
        likedUserIds,
        comments,
        createdAt: optStr(p.created_at) || optStr(p.createdAt),
    };
}

export const galleryService = {
    async getAll(tagFilter?: string, currentUserId?: string): Promise<Project[]> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            try {
                const query = tagFilter && tagFilter !== 'Semua' ? `?tag=${encodeURIComponent(tagFilter)}` : '';
                const res = await apiFetch<unknown>(`/portofolio${query}`, { cache: 'no-store' });
                const list = extractArray(res);
                return list.map((p) => mapPortfolioProject(p, 'Bidang Keahlian', currentUserId));
            } catch {
                // fallback
            }
        }
        return [];
    },

    async getById(id: number | string, currentUserId?: string): Promise<Project | null> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            try {
                const res = await apiFetch<unknown>(`/portofolio/${id}`, { cache: 'no-store' });
                const p = extractRecord(res);
                if (!p) return null;
                return mapPortfolioProject(p, 'Teknik Telekomunikasi', currentUserId);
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

    async toggleLike(id: number | string): Promise<{ totalLikes?: number; isLiked?: boolean }> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            const res = await apiClient.post<unknown>(`/portofolio/${id}/like`);
            const data = extractRecord(res) || asRecord(res);
            const rawCount = data.total_likes ?? data.likes_count ?? data.jumlah_like ?? (!Array.isArray(data.likes) ? data.likes : undefined);
            const parsedCount = rawCount !== undefined ? Number(rawCount) : NaN;
            const totalLikes = Number.isFinite(parsedCount) ? Math.max(0, Math.floor(parsedCount)) : undefined;
            const isLiked = parseOptionalBool(
                data.is_liked ??
                    data.is_liked_by_me ??
                    data.liked_by_me ??
                    data.user_liked ??
                    data.has_liked ??
                    data.sudah_like ??
                    data.liked ??
                    data.isLiked ??
                    data.status ??
                    data.action
            );
            return { totalLikes, isLiked };
        }
        return {};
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
