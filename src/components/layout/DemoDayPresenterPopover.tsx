'use client';

import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { Calendar, X } from 'lucide-react';
import {
    DEMO_DAY_CHANGE_EVENT,
    DemoSimulatedDay,
    getDemoSimulatedDay,
    isDemoModeFlag,
    OPEN_DEMO_SWITCHER_EVENT,
    setDemoSimulatedDay,
} from '@/utils/demoSchedule';
import { apiRequestCache } from '@/utils/requestCache';

function subscribeDemoDay(callback: () => void): () => void {
    if (typeof window === 'undefined') return () => {};
    window.addEventListener(DEMO_DAY_CHANGE_EVENT, callback);
    window.addEventListener('storage', callback);
    return () => {
        window.removeEventListener(DEMO_DAY_CHANGE_EVENT, callback);
        window.removeEventListener('storage', callback);
    };
}

function getDemoDayServerSnapshot(): DemoSimulatedDay {
    return 'auto';
}

export default function DemoDayPresenterPopover() {
    const [open, setOpen] = useState(false);
    const selectedDay = useSyncExternalStore(
        subscribeDemoDay,
        getDemoSimulatedDay,
        getDemoDayServerSnapshot
    );

    useEffect(() => {
        const handleOpen = () => {
            if (!isDemoModeFlag()) return;
            setOpen((prev) => !prev);
        };

        const handleKeyDown = (e: KeyboardEvent) => {
            if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'd') {
                if (!isDemoModeFlag()) return;
                e.preventDefault();
                setOpen((prev) => !prev);
            } else if (e.key === 'Escape') {
                setOpen(false);
            }
        };

        window.addEventListener(OPEN_DEMO_SWITCHER_EVENT, handleOpen);
        window.addEventListener('keydown', handleKeyDown);
        return () => {
            window.removeEventListener(OPEN_DEMO_SWITCHER_EVENT, handleOpen);
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, []);

    if (!open || !isDemoModeFlag()) {
        return null;
    }

    const handleSelect = (day: DemoSimulatedDay) => {
        setDemoSimulatedDay(day);
        apiRequestCache.invalidate(['/sesi-kelas/status-hari-ini']);
        setOpen(false);
    };

    return (
        <div
            role="dialog"
            aria-label="Pengaturan Hari Simulasi Demo"
            className="fixed bottom-4 right-4 z-50 w-64 rounded-2xl border border-neutral-800 bg-neutral-950 p-3 text-white shadow-2xl"
        >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-neutral-800">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-neutral-200">
                    <Calendar className="w-3.5 h-3.5 text-[#D6001C]" />
                    Simulasi Hari Demo
                </span>
                <button
                    type="button"
                    onClick={() => setOpen(false)}
                    aria-label="Tutup panel simulasi"
                    className="p-1 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 cursor-pointer"
                >
                    <X className="w-3.5 h-3.5" />
                </button>
            </div>

            <div className="grid grid-cols-1 gap-1.5 pt-2">
                {(
                    [
                        { id: 'auto', label: 'Otomatis (Tanggal Hari Ini)' },
                        { id: 'rabu', label: 'Hari Rabu (Guru Internal)' },
                        { id: 'kamis', label: 'Hari Kamis (Mentor Industri)' },
                    ] as const
                ).map((opt) => {
                    const active = selectedDay === opt.id;
                    return (
                        <button
                            key={opt.id}
                            type="button"
                            onClick={() => handleSelect(opt.id)}
                            className={`w-full text-left px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                                active
                                    ? 'bg-[#D6001C] text-white'
                                    : 'bg-neutral-900 text-neutral-300 hover:bg-neutral-800 hover:text-white'
                            }`}
                        >
                            {opt.label}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}
