export type PortfolioMediaType = 'image' | 'video';
export type PortfolioModerationStatus = 'pending' | 'approved' | 'rejected';

export interface PortfolioMediaItem {
    type: PortfolioMediaType;
    path?: string;
    url: string;
    mime?: string;
}

export interface DtpPortofolioShowcase {
    id_portofolio: string;
    id?: string;
    siswa_id: string;
    judul_karya: string;
    deskripsi: string;
    gambar_thumbnail?: string | null;
    media_items?: Array<{
        type: PortfolioMediaType;
        path: string;
        mime?: string;
    }> | null;
    link_karya?: string | null;
    teknologi_digunakan?: string | null;
    total_likes: number;
    status?: PortfolioModerationStatus;
    catatan_admin?: string | null;
    siswa?: {
        id_user?: string;
        nama_lengkap?: string;
        username?: string;
        foto_profil?: string;
        kelas?: string;
        bidang_id?: string;
        skills?: string[];
        bidang_kompetensi?: {
            id_bidang?: string;
            nama_bidang?: string;
        };
    };
    komentar?: DtpKomentarShowcase[];
    likes?: DtpLikeShowcase[];
    is_liked?: boolean;
    created_at?: string;
    updated_at?: string;
    deleted_at?: string | null;
}

export interface DtpKomentarShowcase {
    id_komentar: string;
    id?: string;
    portofolio_id: string;
    user_id: string;
    parent_id?: string | null;
    teks_komentar: string;
    user?: {
        id_user?: string;
        nama_lengkap?: string;
        username?: string;
        foto_profil?: string;
        role?: string;
    };
    created_at?: string;
    updated_at?: string;
    deleted_at?: string | null;
}

export interface DtpLikeShowcase {
    id_like: string;
    id?: string;
    portofolio_id: string;
    user_id: string;
    created_at?: string;
    updated_at?: string;
}

export interface ProjectComment {
    id: string;
    id_komentar?: string;
    parentId?: string | null;
    author: string;
    authorUsername?: string;
    avatar: string;
    text: string;
    timestamp: string;
    isOfficial: boolean;
    subject?: string;
    role?: string;
    userId?: string;
}

export interface ProjectLinks {
    github?: string;
    demo?: string;
    figma?: string;
    drive?: string;
    link_karya?: string;
}

export interface Project {
    id: number | string;
    id_portofolio?: string;
    title: string;
    student: string;
    studentName?: string;
    studentId?: string;
    studentUsername?: string;
    studentAvatar?: string;
    studentSkills?: string[];
    studentBidangId?: string;
    class: string;
    subject: string;
    category?: string;
    description: string;
    image: string;
    imageUrl?: string;
    media?: PortfolioMediaItem[];
    status?: PortfolioModerationStatus;
    catatanAdmin?: string | null;
    tags: string[];
    links: ProjectLinks;
    likes: number;
    views: number;
    isLiked?: boolean;
    likedUserIds?: string[];
    comments: ProjectComment[];
    createdAt?: string;
}
