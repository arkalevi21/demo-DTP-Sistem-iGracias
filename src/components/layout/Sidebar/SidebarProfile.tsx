'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Settings, LogOut } from 'lucide-react';
import { UserRole } from '@/types';
import { authService } from '@/services/authService';
import { getSafeAvatarUrl } from '@/utils/imageHelper';
import { openDemoPresenterSwitcher } from '@/utils/demoSchedule';

interface SidebarProfileProps {
    user: { name: string; role: string; avatar: string };
    currentRole: UserRole;
}

export default function SidebarProfile({ user }: SidebarProfileProps) {
    const router = useRouter();
    const [profile, setProfile] = useState<{ name: string; role: string; avatar?: string }>({
        name: user.name,
        role: user.role,
        avatar: user.avatar,
    });

    useEffect(() => {
        let isMounted = true;

        const refreshProfile = () => {
            authService.getCurrentUser().then((currentUser) => {
                if (!isMounted || !currentUser) return;
                const roleLabel =
                    currentUser.role === 'admin'
                        ? 'Admin DTP'
                        : currentUser.role === 'internal_mentor'
                        ? 'Guru Internal'
                        : currentUser.role === 'industry_mentor'
                        ? 'Mentor Industri'
                        : 'Siswa DTP';
                setProfile({
                    name: currentUser.nama_lengkap || currentUser.name || user.name,
                    role: roleLabel,
                    avatar: currentUser.foto_profil || currentUser.avatar || undefined,
                });
            });
        };

        refreshProfile();

        const handleUserUpdated = () => {
            refreshProfile();
        };

        window.addEventListener('auth:user-updated', handleUserUpdated);
        return () => {
            isMounted = false;
            window.removeEventListener('auth:user-updated', handleUserUpdated);
        };
    }, [user.name, user.role]);

    const avatarUrl = getSafeAvatarUrl(profile.avatar, profile.name);

    const handleLogout = async () => {
        try {
            await authService.logout();
        } finally {
            router.push('/login');
        }
    };

    return (
        <div className="border-t border-neutral-200/90 bg-neutral-50/50 p-3 shrink-0">
            <div className="bg-white border border-neutral-200/80 rounded-2xl p-2.5 shadow-2xs hover:border-neutral-300 transition-all">
                <div className="flex items-center gap-2.5">
                    <div className="relative h-9 w-9 rounded-full overflow-hidden shrink-0 border border-neutral-200/80 bg-neutral-100">
                        <Image
                            src={avatarUrl}
                            alt={profile.name}
                            fill
                            unoptimized
                            className="object-cover"
                        />
                        <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white" />
                    </div>

                    <div className="flex-1 min-w-0">
                        <p className="text-xs font-bold text-neutral-900 truncate">
                            {profile.name}
                        </p>
                        <div className="flex items-center gap-1 mt-0.5">
                            <span className="text-[10px] font-mono font-medium px-1.5 py-0.2 rounded bg-neutral-100 text-neutral-600 truncate">
                                {profile.role}
                            </span>
                        </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                        <Link
                            href="/settings"
                            title="Pengaturan Akun"
                            aria-label="Pengaturan Akun"
                            className="w-7 h-7 rounded-lg flex items-center justify-center text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6001C]/40"
                        >
                            <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                        <button
                            type="button"
                            onClick={handleLogout}
                            title="Keluar dari Akun"
                            aria-label="Keluar dari Akun"
                            className="w-7 h-7 rounded-lg flex items-center justify-center text-neutral-400 hover:text-[#D6001C] hover:bg-neutral-100 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6001C]/40"
                        >
                            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                    </div>
                </div>
            </div>

            <div
                onClick={(e) => {
                    if (e.detail >= 3) {
                        openDemoPresenterSwitcher();
                    }
                }}
                className="flex items-center justify-center px-2 pt-2 text-[10px] text-neutral-400 font-mono select-none"
            >
                <span className="flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#D6001C]" />
                    SMK Telkom Sidoarjo
                </span>
            </div>
        </div>
    );
}
