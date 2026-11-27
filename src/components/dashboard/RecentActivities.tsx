import React from 'react';
import Link from 'next/link';
import { Clock, ArrowRight } from 'lucide-react';

export interface ActivityItem {
    initials: string;
    name: string;
    time: string;
    kelas: string;
    role?: string;
}

export const RecentActivities: React.FC<{ activities?: ActivityItem[] }> = ({
    activities = [],
}) => {
    return (
        <div className="bg-white p-5 sm:p-6 rounded-xl border border-neutral-200/90 shadow-2xs">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-neutral-100">
                <div>
                    <h3 className="font-bold text-neutral-900 text-sm tracking-tight">Log Aktivitas Pembelajaran</h3>
                    <p className="text-xs text-neutral-500">Sesi kelas dan jurnal asesmen terbaru</p>
                </div>
                <Link
                    href="/jurnal/history"
                    className="inline-flex items-center gap-1 h-6 px-2 rounded-md border border-neutral-200/80 bg-white hover:bg-neutral-50 text-[11px] font-medium text-neutral-600 hover:text-neutral-900 shadow-2xs transition-colors shrink-0"
                >
                    <span>Riwayat</span>
                    <ArrowRight className="h-3 w-3 text-neutral-400" />
                </Link>
            </div>

            {activities.length === 0 ? (
                <div className="py-10 text-center flex flex-col items-center justify-center">
                    <Clock className="w-6 h-6 text-neutral-300 stroke-[1.5] mb-2" />
                    <p className="text-sm font-semibold text-neutral-700">Belum Ada Aktivitas Sesi</p>
                    <p className="text-xs text-neutral-400 mt-0.5 max-w-xs">
                        Aktivitas sesi kelas, presensi, dan penilaian asesmen pengajar akan otomatis tercatat di sini.
                    </p>
                </div>
            ) : (
                <div className="divide-y divide-neutral-100">
                    {activities.map((activity, i) => (
                        <div
                            key={i}
                            className="py-3 first:pt-0 last:pb-0 flex items-start gap-3"
                        >
                            <span className="text-xs font-bold text-neutral-500 bg-neutral-100 px-2 py-1 rounded text-center shrink-0 min-w-[2.25rem]">
                                {activity.initials}
                            </span>
                            <div className="min-w-0 flex-1">
                                <p className="text-xs sm:text-sm font-medium text-neutral-900 leading-snug">
                                    {activity.name}
                                </p>
                                <p className="text-[11px] text-neutral-400 mt-0.5">
                                    {activity.time} {activity.kelas ? `• ${activity.kelas}` : ''}
                                </p>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

