import { UserRole } from '@/types';

export const USER_ROLES: Record<UserRole, { label: string; badgeColor: string }> = {
    admin: { label: 'Super Admin', badgeColor: 'bg-red-50 text-brand-red border-red-200' },
    internal_mentor: { label: 'Pengajar Internal', badgeColor: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    industry_mentor: { label: 'Pengajar Industri', badgeColor: 'bg-blue-50 text-blue-700 border-blue-200' },
    student: { label: 'Siswa DTP', badgeColor: 'bg-amber-50 text-amber-700 border-amber-200' },
};

export const DTP_CLASSES = [
    'Semua Kelas',
    'XI DTP 1',
    'XI DTP 2',
    'XI DTP 3',
];
