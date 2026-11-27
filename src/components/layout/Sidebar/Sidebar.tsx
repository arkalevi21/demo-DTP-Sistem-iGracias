'use client';

import Image from 'next/image';
import { X } from 'lucide-react';
import clsx from 'clsx';
import { useSidebar, UserRole } from '@/components/SidebarContext';
import { NAVIGATION_MENUS, USER_INFO } from '../navigationConfig';
import SidebarNav from './SidebarNav';
import SidebarProfile from './SidebarProfile';

export default function Sidebar() {
    const { isOpen, closeSidebar, userRole } = useSidebar();

    const currentRole: UserRole = userRole || 'admin';
    const currentMenus = NAVIGATION_MENUS[currentRole] || NAVIGATION_MENUS.admin;
    const currentUser = USER_INFO[currentRole] || USER_INFO.admin;

    const handleNavClick = () => {
        if (typeof window !== 'undefined' && window.innerWidth < 1024) {
            closeSidebar();
        }
    };

    return (
        <>
            {/* Mobile backdrop */}
            <div
                className={clsx(
                    'fixed inset-0 z-30 bg-black/50 backdrop-blur-xs transition-opacity duration-300 lg:hidden',
                    isOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
                )}
                onClick={closeSidebar}
                aria-hidden="true"
            />

            {/* Sidebar drawer */}
            <aside
                className={clsx(
                    'fixed left-0 top-0 z-40 h-screen w-64 border-r border-neutral-200/90 bg-white transition-transform duration-300 ease-in-out flex flex-col shadow-sm lg:shadow-none',
                    isOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
                )}
                aria-label="Sidebar Navigasi"
            >
                {/* Logo Brand Header */}
                <div className="flex h-16 items-center justify-between border-b border-neutral-200/80 px-4 shrink-0 bg-white">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <div className="relative h-8 w-8 shrink-0 flex items-center justify-center">
                            <Image
                                src="/logo-telkom.png"
                                alt="Logo Telkom"
                                fill
                                priority
                                sizes="32px"
                                className="object-contain"
                            />
                        </div>
                        <div className="min-w-0">
                            <h1 className="text-base font-extrabold text-[#D6001C] tracking-tight leading-none">
                                Sistem DTP
                            </h1>
                            <p className="text-[10px] text-neutral-400 font-medium truncate mt-0.5">
                                SMK Telkom Sidoarjo
                            </p>
                        </div>
                    </div>
                    <button
                        onClick={closeSidebar}
                        className="lg:hidden p-1.5 text-neutral-400 hover:text-[#D6001C] rounded-lg hover:bg-neutral-100 transition-colors"
                        aria-label="Tutup menu navigasi"
                    >
                        <X className="h-5 w-5" />
                    </button>
                </div>

                {/* Navigation Items */}
                <SidebarNav menus={currentMenus} onItemClick={handleNavClick} />

                {/* User Profile Footer Card */}
                <SidebarProfile user={currentUser} currentRole={currentRole} />
            </aside>
        </>
    );
}
