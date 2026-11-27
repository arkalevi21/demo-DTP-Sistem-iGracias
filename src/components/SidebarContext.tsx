'use client';

import React, { createContext, useContext, useState, useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';
import { authStorage } from '@/services/apiClient';
import { toFrontendRole } from '@/types/api';

type UserRole = 'admin' | 'industry_mentor' | 'internal_mentor' | 'student';

const VALID_ROLES: UserRole[] = ['admin', 'industry_mentor', 'internal_mentor', 'student'];
const ROLE_CHANGE_EVENT = 'dtp:role-change';

function subscribeRole(callback: () => void): () => void {
    if (typeof window === 'undefined') return () => {};
    window.addEventListener('storage', callback);
    window.addEventListener(ROLE_CHANGE_EVENT, callback);
    return () => {
        window.removeEventListener('storage', callback);
        window.removeEventListener(ROLE_CHANGE_EVENT, callback);
    };
}

function getRoleSnapshot(): UserRole {
    if (typeof window === 'undefined') return 'student';
    const sessionUser = authStorage.getUser();
    if (sessionUser?.role) {
        const normalized = toFrontendRole(sessionUser.role);
        if (VALID_ROLES.includes(normalized)) return normalized;
    }
    const saved = sessionStorage.getItem('dtp_user_role') || localStorage.getItem('dtp_user_role');
    if (saved && VALID_ROLES.includes(saved as UserRole)) {
        return saved as UserRole;
    }
    return 'student';
}

function getServerRoleSnapshot(): UserRole {
    return 'student';
}

type SidebarContextType = {
    isOpen: boolean;
    toggleSidebar: () => void;
    closeSidebar: () => void;
    userRole: UserRole;
    setUserRole: (role: UserRole) => void;
};

const SidebarContext = createContext<SidebarContextType | undefined>(undefined);

export function SidebarProvider({ children }: { children: React.ReactNode }) {
    const [openForPath, setOpenForPath] = useState<string | null>(null);
    const pathname = usePathname();
    const userRole = useSyncExternalStore(subscribeRole, getRoleSnapshot, getServerRoleSnapshot);

    const isOpen = openForPath === pathname;

    const setUserRole = (role: UserRole) => {
        if (typeof window !== 'undefined') {
            localStorage.removeItem('dtp_user_role');
            sessionStorage.removeItem('dtp_user_role');
            if (sessionStorage.getItem('dtp_auth_token') && !localStorage.getItem('dtp_auth_token')) {
                sessionStorage.setItem('dtp_user_role', role);
            } else {
                localStorage.setItem('dtp_user_role', role);
            }
            window.dispatchEvent(new Event(ROLE_CHANGE_EVENT));
        }
    };

    const toggleSidebar = () => setOpenForPath((prev) => (prev === pathname ? null : pathname));
    const closeSidebar = () => setOpenForPath(null);

    return (
        <SidebarContext.Provider value={{ isOpen, toggleSidebar, closeSidebar, userRole, setUserRole }}>
            {children}
        </SidebarContext.Provider>
    );
}

export function useSidebar() {
    const context = useContext(SidebarContext);
    if (context === undefined) {
        throw new Error('useSidebar must be used within a SidebarProvider');
    }
    return context;
}

export type { UserRole };
