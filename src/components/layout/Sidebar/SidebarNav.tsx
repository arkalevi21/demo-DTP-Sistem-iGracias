'use client';

import React, { useMemo, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import clsx from 'clsx';
import { authStorage } from '@/services/apiClient';
import { MenuItem, isMenuItemActive } from '../navigationConfig';

function subscribeStorage(cb: () => void): () => void {
    if (typeof window === 'undefined') return () => {};
    window.addEventListener('storage', cb);
    return () => window.removeEventListener('storage', cb);
}

function getCurrentUserIdSnapshot(): string {
    const u = authStorage.getUser();
    return u ? String(u.id_user || u.id || '') : '';
}

interface SidebarNavProps {
    menus: MenuItem[];
    onItemClick?: () => void;
}

export default function SidebarNav({ menus, onItemClick }: SidebarNavProps) {
    const pathname = usePathname();
    const currentUserId = useSyncExternalStore(subscribeStorage, getCurrentUserIdSnapshot, () => '');

    const groupedMenus = useMemo(() => {
        const groups: { [key: string]: MenuItem[] } = {};
        menus.forEach((item) => {
            const section = item.section || 'Menu Utama';
            if (!groups[section]) groups[section] = [];
            groups[section].push(item);
        });
        return Object.entries(groups);
    }, [menus]);

    const isItemActive = (itemHref: string) => isMenuItemActive(pathname, itemHref, menus, currentUserId);

    const renderMenuItem = (item: MenuItem) => {
        const Icon = item.icon;
        const isActive = isItemActive(item.href);

        return (
            <li key={item.name} className="relative">
                <Link
                    href={item.href}
                    onClick={onItemClick}
                    aria-current={isActive ? 'page' : undefined}
                    className={clsx(
                        'group relative flex items-center gap-3 rounded-xl px-3 py-2 text-xs font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6001C]/40',
                        isActive
                            ? 'bg-[#D6001C] text-white shadow-xs'
                            : 'text-neutral-600 hover:bg-neutral-100/80 hover:text-neutral-900'
                    )}
                >
                    {isActive && (
                        <span className="absolute -left-3 top-1/2 -translate-y-1/2 w-1.5 h-5 rounded-r-full bg-[#A30015]" />
                    )}

                    <div
                        className={clsx(
                            'w-6.5 h-6.5 rounded-lg flex items-center justify-center shrink-0 transition-colors',
                            isActive
                                ? 'bg-white/20 text-white'
                                : 'bg-neutral-100 text-neutral-500 group-hover:bg-neutral-200/70 group-hover:text-neutral-900'
                        )}
                    >
                        <Icon className="h-4 w-4 transition-transform group-hover:scale-105" aria-hidden="true" />
                    </div>

                    <span className="flex-1 truncate tracking-tight">{item.name}</span>

                    {item.badge && (
                        <span
                            className={clsx(
                                'rounded-full px-2 py-0.5 text-[10px] font-mono font-bold shrink-0',
                                isActive
                                    ? 'bg-white text-[#D6001C]'
                                    : 'bg-white text-[#D6001C] border border-red-300/80'
                            )}
                        >
                            {item.badge}
                        </span>
                    )}
                </Link>
            </li>
        );
    };

    return (
        <div className="flex-1 overflow-y-auto px-3.5 py-3.5 pb-6 min-h-0 space-y-4 no-scrollbar">
            {groupedMenus.map(([sectionTitle, items]) => (
                <div key={sectionTitle}>
                    <div className="mb-1.5 px-2.5 text-[10px] font-bold uppercase tracking-wider text-neutral-400 font-mono flex items-center justify-between">
                        <span>{sectionTitle}</span>
                        <span className="w-8 h-px bg-neutral-200" />
                    </div>
                    <ul className="space-y-0.5">{items.map(renderMenuItem)}</ul>
                </div>
            ))}
        </div>
    );
}
