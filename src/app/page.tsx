'use client';

import { useSidebar } from '@/components/SidebarContext';
import {
    AdminDashboard,
    IndustryMentorDashboard,
    InternalMentorDashboard,
    StudentDashboard
} from '@/components/dashboard';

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
            return <StudentDashboard />;
        default:
            return <StudentDashboard />;
    }
}
