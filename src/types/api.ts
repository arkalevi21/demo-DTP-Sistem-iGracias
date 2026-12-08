export interface LaravelErrorResponse {
    message: string;
    errors?: Record<string, string[]>;
    code?: string;
}

export interface ApiResponse<T = unknown> {
    success?: boolean;
    message?: string;
    data?: T;
    errors?: Record<string, string[]>;
    code?: string;
    meta?: PaginationMeta;
}

export interface PaginationMeta {
    current_page: number;
    from: number | null;
    last_page: number;
    per_page: number;
    to: number | null;
    total: number;
}

export interface PaginatedResponse<T = unknown> extends ApiResponse<T[]> {
    meta: PaginationMeta;
}

export interface QueryParams {
    page?: number;
    per_page?: number;
    search?: string;
    sort_by?: string;
    sort_order?: 'asc' | 'desc';
    [key: string]: string | number | boolean | undefined;
}

export type UserRole = 'admin' | 'internal_mentor' | 'industry_mentor' | 'student';
export type BackendUserRole = 'admin' | 'pengajar_internal' | 'pengajar_industri' | 'siswa';
export type KategoriMapping = 'fast' | 'middle' | 'slow' | 'belum_dipetakan';

export function toBackendRole(role: UserRole | string): BackendUserRole {
    if (role === 'internal_mentor' || role === 'pengajar_internal') return 'pengajar_internal';
    if (role === 'industry_mentor' || role === 'pengajar_industri') return 'pengajar_industri';
    if (role === 'student' || role === 'siswa') return 'siswa';
    return 'admin';
}

export function toFrontendRole(role: BackendUserRole | string): UserRole {
    if (role === 'pengajar_internal' || role === 'internal_mentor') return 'internal_mentor';
    if (role === 'pengajar_industri' || role === 'industry_mentor') return 'industry_mentor';
    if (role === 'siswa' || role === 'student') return 'student';
    return 'admin';
}

/**
 * Tabel: dtp_bidang_kompetensi
 * Kolom: id_bidang, kode_bidang, nama_bidang, deskripsi, created_at, updated_at, deleted_at
 */
export interface SubjectDTO {
    id_bidang?: string;
    id: string; // alias id_bidang
    kode_bidang?: string;
    code: string; // alias kode_bidang
    nama_bidang?: string;
    name: string; // alias nama_bidang
    deskripsi?: string;
    description: string; // alias deskripsi
    target_kompetensi?: string;
    kuota_siswa?: number;
    mentorId?: string | null;
    studentIds: string[];
    pengajar?: Array<{
        id_user?: string;
        id?: string;
        nama_lengkap: string;
        username?: string;
        role: string;
        foto_profil?: string | null;
        bidang_id?: string;
        kategori_mapping?: string;
    }>;
    created_at?: string;
    updated_at?: string;
    deleted_at?: string | null;
}

/**
 * Tabel: dtp_users
 * Kolom: id_user, bidang_id, nama_lengkap, username, password, foto_profil,
 *        role, kategori_mapping, tarif_per_sesi, remember_token, created_at, updated_at, deleted_at
 */
export interface AppUserDTO {
    id_user?: string;
    id: string; // alias id_user
    bidang_id?: string | null;
    bidang?: {
        id_bidang?: string;
        nama_bidang?: string;
        nama_guru?: string;
    };
    bidang_kompetensi?: {
        id_bidang?: string;
        kode_bidang?: string;
        nama_bidang?: string;
        nama_guru?: string;
    };
    siswa?: {
        bidang_id?: string | null;
        kelas?: string;
    };
    jadwal_hari?: string;
    teaching_day?: string;
    tipe_sesi?: string;
    nama_lengkap?: string;
    name: string; // alias nama_lengkap
    username: string;
    identifier?: string;
    nomor_induk?: string;
    nim?: string;
    nisn?: string;
    nip?: string;
    email?: string;
    foto_profil?: string | null;
    avatar: string; // alias foto_profil
    role: UserRole;
    kategori_mapping?: KategoriMapping;
    tarif_per_sesi?: number;
    bank?: string;
    no_rekening?: string;
    nomor_rekening?: string;
    mitra?: string;
    nama_mitra?: string;
    class?: string;
    kelas?: string;
    angkatan?: string;
    subject?: string;
    status: 'active' | 'inactive';
    catatan_perkembangan?: string;
    rekomendasi_pengembangan?: string;
    tindak_lanjut_pendampingan?: string;
    updated_by_mentor?: string;
    bio?: string;
    skills?: string[];
    password?: string;
    created_at?: string;
    updated_at?: string;
    deleted_at?: string | null;
}

export interface BulkImportResult {
    importedCount: number;
    skippedCount?: number;
    detectedRole?: string;
    autoCreatedBidangs?: string[];
    users: AppUserDTO[];
    errors?: string[];
}
