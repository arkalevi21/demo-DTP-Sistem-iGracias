import { UserRole } from '@/types';

export const USER_ROLES: Record<UserRole, { label: string; badgeColor: string }> = {
    admin: { label: 'Super Admin', badgeColor: 'bg-white text-brand-red border-red-300' },
    internal_mentor: { label: 'Pengajar Internal', badgeColor: 'bg-white text-emerald-700 border-emerald-300' },
    industry_mentor: { label: 'Pengajar Industri', badgeColor: 'bg-white text-blue-700 border-blue-300' },
    student: { label: 'Siswa DTP', badgeColor: 'bg-white text-amber-700 border-amber-300' },
};

export const DTP_CLASSES = [
    'Semua Kelas',
    'XI DTP 1',
    'XI DTP 2',
    'XI DTP 3',
];
