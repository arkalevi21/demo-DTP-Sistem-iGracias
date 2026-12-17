import { Briefcase, GraduationCap, Shield, UserCheck } from 'lucide-react';
import { UserRole } from '@/types/api';

export interface UserFormData {
    name: string;
    username: string;
    identifier: string;
    email: string;
    role: UserRole;
    bidang_id: string;
    class: string;
    angkatan: string;
    tarif_per_sesi: number | '';
    mitra: string;
    bank: string;
    no_rekening: string;
    status: 'active' | 'inactive';
    password?: string;
}

export interface UserAuthErrorInfo {
    title: string;
    message: string;
    actionLabel: string;
    actionUrl: string;
}

export const ROLE_LABELS: Record<UserRole, string> = {
    admin: 'Admin DTP',
    internal_mentor: 'Guru Internal',
    industry_mentor: 'Mentor Industri',
    student: 'Siswa',
};

export const ROLE_OPTIONS: {
    key: UserRole;
    label: string;
    desc: string;
    icon: typeof GraduationCap;
}[] = [
    {
        key: 'student',
        label: 'Siswa',
        desc: 'Siswa SMK Telkom program DTP (Kelas XI)',
        icon: GraduationCap,
    },
    {
        key: 'internal_mentor',
        label: 'Guru Internal',
        desc: 'Guru / Tenaga Pendidik Internal SMK Telkom',
        icon: UserCheck,
    },
    {
        key: 'industry_mentor',
        label: 'Mentor Industri',
        desc: 'Praktisi & Pengajar Tamu dari Perusahaan Mitra',
        icon: Briefcase,
    },
    {
        key: 'admin',
        label: 'Admin DTP',
        desc: 'Pengelola akun, kurikulum, dan konfigurasi sistem',
        icon: Shield,
    },
];
