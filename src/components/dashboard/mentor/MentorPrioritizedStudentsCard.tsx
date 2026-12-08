'use client';

import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import clsx from 'clsx';
import { ChevronRight, Users } from 'lucide-react';
import { getSafeAvatarUrl } from '@/utils/imageHelper';
import { PrioritizedStudentItem } from './mentorDashboardHelpers';

interface MentorPrioritizedStudentsCardProps {
    title: string;
    subtitle: string;
    items: PrioritizedStudentItem[];
    emptyDescription?: string;
    summaryBar?: {
        fastCount: number;
        middleCount: number;
        attentionCount: number;
    };
}

/**
 * Daftar siswa binaan yang diurutkan otomatis agar siswa yang butuh pendampingan muncul paling atas.
 */
export function MentorPrioritizedStudentsCard({
    title,
    subtitle,
    items,
    emptyDescription = 'Belum ada siswa di bidang ini.',
    summaryBar,
}: MentorPrioritizedStudentsCardProps) {
    const displayed = items.slice(0, 4);
    const totalSummary = summaryBar
        ? summaryBar.fastCount + summaryBar.middleCount + summaryBar.attentionCount
        : 0;
    const fastPct = totalSummary > 0 ? Math.round((summaryBar!.fastCount / totalSummary) * 100) : 0;
    const middlePct = totalSummary > 0 ? Math.round((summaryBar!.middleCount / totalSummary) * 100) : 0;
    const attentionPct = totalSummary > 0 ? Math.max(0, 100 - fastPct - middlePct) : 0;

    return (
        <div className="bg-white rounded-2xl border border-neutral-200 p-4 sm:p-5 shadow-2xs space-y-3">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-neutral-100">
                <div className="min-w-0">
                    <h3 className="text-sm font-bold text-neutral-900 truncate">{title}</h3>
                    <p className="text-xs text-neutral-600 mt-0.5 truncate">{subtitle}</p>
                </div>
                <Link
                    href="/students"
                    className="text-xs font-semibold text-[#D6001C] hover:text-[#B50018] inline-flex items-center gap-0.5 shrink-0"
                >
                    <span>Lihat Semua</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                </Link>
            </div>

            {summaryBar && totalSummary > 0 && (
                <div className="space-y-1.5 pb-2 border-b border-neutral-100">
                    <div className="w-full bg-neutral-100 h-2 rounded-full overflow-hidden flex">
                        {fastPct > 0 && (
                            <div style={{ width: `${fastPct}%` }} className="h-full bg-emerald-500" />
                        )}
                        {middlePct > 0 && (
                            <div style={{ width: `${middlePct}%` }} className="h-full bg-neutral-700" />
                        )}
                        {attentionPct > 0 && (
                            <div style={{ width: `${attentionPct}%` }} className="h-full bg-[#D6001C]" />
                        )}
                    </div>
                    <div className="flex items-center justify-between text-xs text-neutral-600 font-medium flex-wrap gap-2">
                        <span>{summaryBar.fastCount} Siap Lanjut</span>
                        <span>{summaryBar.middleCount} Sesuai Target</span>
                        <span className={summaryBar.attentionCount > 0 ? 'text-[#D6001C] font-semibold' : ''}>
                            {summaryBar.attentionCount} Perlu Bimbingan
                        </span>
                    </div>
                </div>
            )}

            {displayed.length === 0 ? (
                <div className="py-6 text-center space-y-1.5">
                    <Users className="w-6 h-6 text-neutral-300 mx-auto" />
                    <p className="text-xs font-medium text-neutral-600">{emptyDescription}</p>
                </div>
            ) : (
                <div className="divide-y divide-neutral-100">
                    {displayed.map(({ student, priority, reason }) => {
                        const rightLabel =
                            priority === 'attention'
                                ? 'Perlu Bimbingan'
                                : priority === 'fast'
                                ? 'Siap Lanjut'
                                : reason === 'Belum dinilai'
                                ? 'Belum Dinilai'
                                : 'Sesuai Target';
                        const isDuplicateReason =
                            reason.trim().toLowerCase() === rightLabel.toLowerCase();
                        const subText = !isDuplicateReason
                            ? `${student.class || 'XI DTP'} • ${reason}`
                            : typeof student.attendance === 'number'
                            ? `${student.class || 'XI DTP'} • Hadir ${student.attendance}%`
                            : student.class || 'XI DTP';

                        return (
                        <Link
                            key={student.id}
                            href={`/students/${student.id}`}
                            className="py-2.5 first:pt-1 last:pb-1 hover:bg-neutral-50/80 -mx-2 px-2 rounded-xl transition-colors flex items-center justify-between gap-3 group"
                        >
                            <div className="flex items-center gap-3 min-w-0">
                                <div className="w-8 h-8 rounded-full bg-neutral-100 overflow-hidden relative shrink-0 border border-neutral-200">
                                    <Image
                                        src={getSafeAvatarUrl(student.avatar, student.name)}
                                        alt={student.name}
                                        fill
                                        unoptimized
                                        className="object-cover"
                                    />
                                </div>
                                <div className="min-w-0">
                                    <p className="text-xs sm:text-sm font-bold text-neutral-900 group-hover:text-[#D6001C] transition-colors truncate">
                                        {student.name}
                                    </p>
                                    <p className="text-xs text-neutral-600 truncate">
                                        {subText}
                                    </p>
                                </div>
                            </div>

                            <span
                                className={clsx(
                                    'inline-flex items-center gap-1.5 text-xs font-semibold shrink-0 whitespace-nowrap',
                                    priority === 'attention'
                                        ? 'text-[#D6001C]'
                                        : priority === 'fast'
                                        ? 'text-emerald-700'
                                        : 'text-neutral-600'
                                )}
                            >
                                <span
                                    className={clsx(
                                        'w-1.5 h-1.5 rounded-full shrink-0',
                                        priority === 'attention'
                                            ? 'bg-[#D6001C]'
                                            : priority === 'fast'
                                            ? 'bg-emerald-600'
                                            : 'bg-neutral-400'
                                    )}
                                />
                                <span>{rightLabel}</span>
                            </span>
                        </Link>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
