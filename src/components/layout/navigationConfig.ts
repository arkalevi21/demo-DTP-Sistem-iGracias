import {
    LayoutDashboard,
    BookOpen,
    Users,
    Award,
    Trophy,
    Image as ImageIcon,
    DollarSign,
    FileEdit,
    BarChart3,
    ClipboardList,
    CheckSquare,
    UserCog,
    History,
    Layers,
    LucideIcon
} from 'lucide-react';
import { UserRole } from '@/types';

export interface MenuItem {
    name: string;
    href: string;
    icon: LucideIcon;
    badge?: string;
    description?: string;
    section?: string;
}

export const NAVIGATION_MENUS: Record<UserRole, MenuItem[]> = {
    admin: [
        { name: 'Dashboard', href: '/', icon: LayoutDashboard, section: 'Manajemen Sistem' },
        { name: 'Kelola Bidang', href: '/planner', icon: FileEdit, section: 'Manajemen Sistem' },
        { name: 'Kelola User', href: '/users', icon: UserCog, section: 'Manajemen Sistem' },
        { name: 'Kelola Materi', href: '/materials', icon: BookOpen, section: 'Manajemen Sistem' },
        { name: 'Presensi', href: '/attendance', icon: CheckSquare, section: 'Manajemen Sistem' },
        { name: 'Student Mapping', href: '/students', icon: Users, section: 'Kesiswaan & Finansial' },
        { name: 'Kelola Lomba', href: '/competition', icon: Award, section: 'Kesiswaan & Finansial' },
        { name: 'Prestasi Siswa', href: '/prestasi', icon: Trophy, section: 'Kesiswaan & Finansial' },
        { name: 'Laporan Bidang', href: '/reports', icon: BarChart3, section: 'Kesiswaan & Finansial' },
        { name: 'Laporan Payroll', href: '/payroll', icon: DollarSign, section: 'Kesiswaan & Finansial' },
    ],
    industry_mentor: [
        { name: 'Dashboard', href: '/', icon: LayoutDashboard, section: 'KBM & Pembelajaran' },
        { name: 'Jadwal Mengajar', href: '/schedule', icon: ClipboardList, section: 'KBM & Pembelajaran' },
        { name: 'Jurnal Mengajar', href: '/jurnal', icon: BookOpen, section: 'KBM & Pembelajaran' },
        { name: 'Riwayat Jurnal', href: '/jurnal/history', icon: History, section: 'KBM & Pembelajaran' },
        { name: 'Materi Pembelajaran', href: '/materials', icon: FileEdit, section: 'KBM & Pembelajaran' },
        { name: 'Monitoring Siswa', href: '/students', icon: Users, section: 'Talenta & Finansial' },
        { name: 'Honorarium Saya', href: '/payroll', icon: DollarSign, section: 'Talenta & Finansial' },
        { name: 'Galeri Karya', href: '/gallery', icon: ImageIcon, section: 'Talenta & Finansial' },
    ],
    internal_mentor: [
        { name: 'Dashboard', href: '/', icon: LayoutDashboard, section: 'KBM & Pembelajaran' },
        { name: 'Jadwal Mengajar', href: '/schedule', icon: ClipboardList, section: 'KBM & Pembelajaran' },
        { name: 'Jurnal Mengajar', href: '/jurnal', icon: BookOpen, section: 'KBM & Pembelajaran' },
        { name: 'Riwayat Jurnal', href: '/jurnal/history', icon: History, section: 'KBM & Pembelajaran' },
        { name: 'Materi Pembelajaran', href: '/materials', icon: FileEdit, section: 'KBM & Pembelajaran' },
        { name: 'Monitoring Siswa', href: '/students', icon: Users, section: 'Siswa & Portofolio' },
        { name: 'Presensi Siswa', href: '/attendance', icon: CheckSquare, section: 'Siswa & Portofolio' },
        { name: 'Galeri Karya', href: '/gallery', icon: ImageIcon, section: 'Siswa & Portofolio' },
    ],
    student: [
        { name: 'Dashboard', href: '/', icon: LayoutDashboard, section: 'Akademik & Kelas' },
        { name: 'Sesi & Logbook', href: '/logbook', icon: Layers, section: 'Akademik & Kelas' },
        { name: 'Jadwal Saya', href: '/schedule', icon: ClipboardList, section: 'Akademik & Kelas' },
        { name: 'Presensi Saya', href: '/attendance', icon: CheckSquare, section: 'Akademik & Kelas' },
        { name: 'Portofolio Saya', href: '/portfolio', icon: ImageIcon, section: 'Karya & Prestasi' },
        { name: 'Galeri Sekolah', href: '/gallery', icon: ImageIcon, section: 'Karya & Prestasi' },
        { name: 'Info Lomba', href: '/competition', icon: Award, section: 'Karya & Prestasi' },
        { name: 'Klaim Prestasi', href: '/prestasi', icon: Trophy, section: 'Karya & Prestasi' },
    ]
};

export const USER_INFO: Record<UserRole, { name: string; role: string; avatar: string }> = {
    admin: { name: 'Admin DTP', role: 'Super Admin', avatar: 'https://ui-avatars.com/api/?name=Admin+DTP&background=E02424&color=fff' },
    industry_mentor: { name: 'Pengajar Industri', role: 'Pengajar Industri', avatar: 'https://ui-avatars.com/api/?name=Pengajar+Industri&background=0E9F6E&color=fff' },
    internal_mentor: { name: 'Pengajar Internal', role: 'Pengajar Internal', avatar: 'https://ui-avatars.com/api/?name=Pengajar+Internal&background=3F83F8&color=fff' },
    student: { name: 'Siswa DTP', role: 'Siswa DTP', avatar: 'https://ui-avatars.com/api/?name=Siswa+DTP&background=7E3BF2&color=fff' },
};

const ALL_ROLES: UserRole[] = ['admin', 'internal_mentor', 'industry_mentor', 'student'];

const ROUTE_RULES: Array<{ match: (pathname: string) => boolean; roles: UserRole[]; fallback?: string }> = [
    { match: (p) => p === '/' || p === '/settings' || p === '/notifications', roles: ALL_ROLES },
    { match: (p) => p.startsWith('/users'), roles: ['admin'] },
    { match: (p) => p.startsWith('/planner'), roles: ['admin'] },
    { match: (p) => p.startsWith('/reports'), roles: ['admin'] },
    { match: (p) => p.startsWith('/payroll'), roles: ['admin', 'industry_mentor'] },
    { match: (p) => p.startsWith('/jurnal/history'), roles: ['admin', 'internal_mentor', 'industry_mentor'] },
    { match: (p) => p === '/jurnal', roles: ['internal_mentor', 'industry_mentor'] },
    { match: (p) => p === '/materials', roles: ['admin', 'internal_mentor', 'industry_mentor'], fallback: '/logbook' },
    { match: (p) => p.startsWith('/materials/'), roles: ALL_ROLES },
    { match: (p) => p.startsWith('/students'), roles: ['admin', 'internal_mentor', 'industry_mentor'] },
    { match: (p) => p.startsWith('/attendance'), roles: ['admin', 'internal_mentor', 'student'] },
    { match: (p) => p.startsWith('/logbook'), roles: ['student'] },
    { match: (p) => p === '/portfolio', roles: ['student'] },
    { match: (p) => p.startsWith('/portfolio/'), roles: ALL_ROLES },
    { match: (p) => p.startsWith('/gallery'), roles: ALL_ROLES },
    { match: (p) => p.startsWith('/competition'), roles: ['admin', 'student'] },
    { match: (p) => p.startsWith('/prestasi'), roles: ['admin', 'student'] },
    { match: (p) => p.startsWith('/schedule'), roles: ALL_ROLES },
];

export function canRoleAccessPath(role: UserRole, pathname: string): { allowed: boolean; redirectTo: string } {
    const rule = ROUTE_RULES.find((r) => r.match(pathname));
    if (!rule) return { allowed: true, redirectTo: '/' };
    if (rule.roles.includes(role)) return { allowed: true, redirectTo: '/' };
    return {
        allowed: false,
        redirectTo: role === 'student' && rule.fallback ? rule.fallback : '/',
    };
}
