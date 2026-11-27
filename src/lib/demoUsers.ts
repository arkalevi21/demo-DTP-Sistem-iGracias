import type { UserRole } from '@/types/api';

export interface DemoAccountRecord {
    id: string;
    username: string;
    password: string;
    name: string;
    role: UserRole;
    desc: string;
    subject?: string;
    kelas?: string;
}

/**
 * Daftar akun demo lokal terpusat (dipakai oleh /api/auth/login dan fallback offline authService).
 */
export const DEMO_USERS: DemoAccountRecord[] = [
    {
        id: 'local-admin',
        username: 'admin',
        password: 'password123',
        name: 'Admin DTP',
        role: 'admin',
        desc: 'Super Administrator',
    },
    {
        id: 'local-industry-1',
        username: 'bagus.santoso',
        password: 'password123',
        name: 'Bagus Santoso',
        role: 'industry_mentor',
        desc: 'Mentor PT Telkom Akses',
        subject: 'Jaringan Akses',
    },
    {
        id: 'local-internal-1',
        username: 'rina.wati',
        password: 'password123',
        name: 'Bu Rina Wati',
        role: 'internal_mentor',
        desc: 'Guru Produktif Web Dev',
        subject: 'Web Development',
    },
    {
        id: 'local-student-1',
        username: 'arka.levi',
        password: 'password123',
        name: 'Arka Levi',
        role: 'student',
        desc: 'Siswa XI RPL 1',
        subject: 'Web Development',
        kelas: 'XI DTP 1',
    },
    {
        id: 'local-internal-2',
        username: 'adi.nugroho',
        password: 'password123',
        name: 'Pak Adi Nugroho',
        role: 'internal_mentor',
        desc: 'Guru Produktif TKJ',
        subject: 'Jaringan Akses',
    },
];
