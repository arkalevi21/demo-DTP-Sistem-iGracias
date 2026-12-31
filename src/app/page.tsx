'use client';

import dynamic from 'next/dynamic';
import { useSidebar } from '@/components/SidebarContext';
import { LoadingState } from '@/components/ui/LoadingState';

const DashboardLoader = () => (
    <LoadingState message="Memuat dashboard…" className="min-h-[60vh] border-0 bg-transparent" />
);

const AdminDashboard = dynamic(
    () => import('@/components/dashboard/AdminDashboard').then((m) => m.AdminDashboard),
    { loading: DashboardLoader }
);
const IndustryMentorDashboard = dynamic(
    () => import('@/components/dashboard/IndustryMentorDashboard').then((m) => m.IndustryMentorDashboard),
    { loading: DashboardLoader }
);
const InternalMentorDashboard = dynamic(
    () => import('@/components/dashboard/InternalMentorDashboard').then((m) => m.InternalMentorDashboard),
    { loading: DashboardLoader }
);
const StudentDashboard = dynamic(
    () => import('@/components/dashboard/StudentDashboard').then((m) => m.StudentDashboard),
    { loading: DashboardLoader }
);

export default function Home() {
    const { userRole } = useSidebar();

    switch (userRole) {
        case 'admin':
            return <AdminDashboard />;
        case 'industry_mentor':
            return <IndustryMentorDashboard />;
        case 'internal_mentor':
            return <InternalMentorDashboard />;
        case 'student':
        default:
            return <StudentDashboard />;
    }
}
