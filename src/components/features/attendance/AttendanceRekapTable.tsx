'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import clsx from 'clsx';
import { ChevronRight, Eye, UserCheck } from 'lucide-react';
import { EmptyState } from '@/components/ui/EmptyState';
import { getSafeAvatarUrl } from '@/utils/imageHelper';
import {
    AcademicMonth,
    AcademicSession,
    FormattedStudentAttendance,
    getStatusConfig,
    isPendingCorrectionSession,
} from './types';

interface AttendanceRekapTableProps {
    filtered: FormattedStudentAttendance[];
    activeMonth: AcademicMonth;
    activeSessions: AcademicSession[];
    totalSessionsInMonth: number;
    periodMode?: 'monthly' | 'semester';
    onSelectStudent: (student: FormattedStudentAttendance) => void;
}

const REKAP_PAGE_SIZE = 25;

export function AttendanceRekapTable({
    filtered,
    activeMonth,
    activeSessions,
    totalSessionsInMonth,
    periodMode = 'monthly',
    onSelectStudent,
}: AttendanceRekapTableProps) {
    const [pagination, setPagination] = useState<{ count: number; firstId: string; limit: number }>({
        count: filtered.length,
        firstId: filtered[0]?.id || '',
        limit: REKAP_PAGE_SIZE,
    });

    const currentFirstId = filtered[0]?.id || '';
    const visibleLimit =
        pagination.count === filtered.length && pagination.firstId === currentFirstId
            ? pagination.limit
            : REKAP_PAGE_SIZE;
    const visibleRows = filtered.slice(0, visibleLimit);
    const remainingCount = Math.max(0, filtered.length - visibleRows.length);

    if (filtered.length === 0) {
        return (
            <EmptyState
                icon={UserCheck}
                title="Data Siswa Tidak Ditemukan"
                description="Ubah filter atau kata kunci pencarian."
            />
        );
    }

    return (
        <>
            <div className="block lg:hidden divide-y divide-neutral-100 bg-white">
                {visibleRows.map((student) => {
                    const isLowAttendance = student.percent !== null && student.percent < 75;
                    const pendingSessions = (student.rawSessions || []).filter((r) =>
                        isPendingCorrectionSession(r.status_koreksi)
                    );
                    const pendingCount = pendingSessions.length;
                    return (
                    <div
                        key={student.id}
                        onClick={() => onSelectStudent(student)}
                        className={clsx(
                            'flex items-center justify-between py-3 px-4 sm:px-6 hover:bg-neutral-50 active:bg-neutral-100/80 transition-colors gap-3 cursor-pointer',
                            (pendingCount > 0 || isLowAttendance) && 'bg-white border-l-3 border-l-[#D6001C]'
                        )}
                    >
                        <div className="flex items-center gap-2.5 min-w-0">
                            <div className="relative h-8 w-8 rounded-full overflow-hidden bg-neutral-100 shrink-0 border border-neutral-200">
                                <Image
                                    src={getSafeAvatarUrl(student.avatar, student.name)}
                                    alt={student.name}
                                    fill
                                    unoptimized
                                    className="object-cover"
                                />
                            </div>
                            <div className="min-w-0">
                                <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                                    <p className="font-bold text-neutral-900 text-[13px] sm:text-xs truncate">
                                        {student.name}
                                    </p>
                                    {pendingCount > 0 ? (
                                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-neutral-900 text-white shrink-0">
                                            Koreksi ({pendingCount})
                                        </span>
                                    ) : isLowAttendance ? (
                                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-white border border-red-300 text-[#D6001C] shrink-0">
                                            &lt;75%
                                        </span>
                                    ) : null}
                                </div>
                                <p className="text-xs text-neutral-500 font-mono truncate mt-0.5">
                                    {student.class} &bull; <span className="text-neutral-700">{student.subject}</span>
                                </p>
                            </div>
                        </div>

                        <div className="text-right shrink-0 flex items-center gap-2">
                            <div>
                                <span className={clsx(
                                    'font-mono text-xs font-bold block',
                                    student.percent === null ? 'text-neutral-400' : student.percent >= 90 ? 'text-emerald-700' : student.percent >= 75 ? 'text-neutral-900' : 'text-[#D6001C]'
                                )}>
                                    {student.percent !== null ? `${student.percent}%` : '—'}
                                </span>
                                <span className="text-[10px] font-mono text-neutral-400 block mt-0.5">
                                    {pendingCount > 0 ? 'Tap tanggapi' : `${student.stats.hadir}/${student.totalSessionsConducted > 0 ? student.totalSessionsConducted : totalSessionsInMonth} Hadir`}
                                </span>
                            </div>
                            <ChevronRight className="h-3.5 w-3.5 text-neutral-300 shrink-0" />
                        </div>
                    </div>
                    );
                })}
            </div>

            <div className="hidden lg:block overflow-x-auto bg-white">
                <table className="w-full text-left border-collapse text-xs">
                    <thead>
                        <tr className="border-b border-neutral-200 text-neutral-400 text-[11px] uppercase tracking-wider font-semibold bg-neutral-50/40">
                            <th className="py-3 pl-3.5 sm:pl-5 pr-3 min-w-[220px]">Siswa</th>
                            <th className="py-3 px-3 min-w-[160px]">Bidang Keahlian</th>
                            {periodMode === 'semester' ? (
                                <>
                                    <th className="text-center py-3 px-2 min-w-[65px]">Hadir</th>
                                    <th className="text-center py-3 px-2 min-w-[65px]">Izin</th>
                                    <th className="text-center py-3 px-2 min-w-[65px]">Sakit</th>
                                    <th className="text-center py-3 px-2 min-w-[65px]">Alpa</th>
                                </>
                            ) : (
                                activeSessions.map((s) => (
                                    <th key={s.id} className="text-center py-3 px-2 min-w-[60px]">
                                        <span className="font-mono text-neutral-800 font-semibold block">{s.title}</span>
                                        <span className="text-neutral-400 text-[10px] font-mono font-normal">{s.shortDate}</span>
                                    </th>
                                ))
                            )}
                            <th className="text-center py-3 px-3 min-w-[80px]">{periodMode === 'semester' ? 'Total' : 'Hadir'}</th>
                            <th className="text-left py-3 px-3 min-w-[120px]">Disiplin</th>
                            <th className="text-center py-3 pr-3.5 sm:pr-5 pl-3 min-w-[50px]">Aksi</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100">
                        {visibleRows.map((student) => {
                            const currentList = student.monthlyStatuses[activeMonth.key] || [null, null, null, null];
                            const isLowAttendance = student.percent !== null && student.percent < 75;
                            const rawSessions = student.rawSessions || [];
                            const pendingSessions = rawSessions.filter((r) =>
                                isPendingCorrectionSession(r.status_koreksi)
                            );
                            const pendingCount = pendingSessions.length;
                            return (
                                <tr
                                    key={student.id}
                                    className={clsx(
                                        'transition-colors group hover:bg-neutral-50/70',
                                        (pendingCount > 0 || isLowAttendance) && 'border-l-2 border-l-[#D6001C]'
                                    )}
                                >
                                    <td className="py-3 pl-3.5 sm:pl-5 pr-3 align-middle">
                                        <div className="flex items-center gap-2.5">
                                            <Image
                                                src={getSafeAvatarUrl(student.avatar, student.name)}
                                                alt={student.name}
                                                width={32}
                                                height={32}
                                                unoptimized
                                                className="w-8 h-8 rounded-full shrink-0 object-cover border border-neutral-200"
                                            />
                                            <div className="min-w-0">
                                                <span className="text-xs font-semibold text-neutral-900 group-hover:text-black transition-colors truncate block">
                                                    {student.name}
                                                </span>
                                                <span className="text-xs text-neutral-500 font-mono block">
                                                    {student.class} • {student.identifier}
                                                </span>
                                                {pendingCount > 0 && (
                                                    <button
                                                        type="button"
                                                        onClick={() => onSelectStudent(student)}
                                                        className="mt-1 inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#D6001C] hover:underline cursor-pointer"
                                                    >
                                                        <span className="w-1.5 h-1.5 rounded-full bg-[#D6001C]" />
                                                        <span>Ajuan Koreksi ({pendingCount})</span>
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    </td>

                                    <td className="py-3 px-3 align-middle">
                                        <span className="text-xs text-neutral-700 truncate block max-w-[170px]" title={student.subject}>
                                            {student.subject}
                                        </span>
                                    </td>

                                    {periodMode === 'semester' ? (
                                        <>
                                            <td className="py-3 px-2 text-center align-middle font-mono text-xs font-bold text-emerald-700">
                                                {student.stats.hadir}
                                            </td>
                                            <td className="py-3 px-2 text-center align-middle font-mono text-xs font-semibold text-blue-700">
                                                {student.stats.izin}
                                            </td>
                                            <td className="py-3 px-2 text-center align-middle font-mono text-xs font-semibold text-amber-700">
                                                {student.stats.sakit}
                                            </td>
                                            <td className="py-3 px-2 text-center align-middle font-mono text-xs font-bold text-[#D6001C]">
                                                {student.stats.alpa}
                                            </td>
                                        </>
                                    ) : (
                                        activeSessions.map((_, i) => {
                                            const status = currentList[i];
                                            const cfg = getStatusConfig(status);
                                            const matchedSes = rawSessions.find((r, idx) =>
                                                r.sesi_ke ? r.sesi_ke === i + 1 : idx === i
                                            );
                                            const hasPendingCell = isPendingCorrectionSession(matchedSes?.status_koreksi);
                                            return (
                                                <td key={i} className="py-3 px-2 text-center align-middle">
                                                    <span
                                                        title={
                                                            status
                                                                ? `${activeSessions[i].title}: ${cfg.label}${hasPendingCell ? ' (Ada ajuan koreksi)' : ''}`
                                                                : `${activeSessions[i].title}: Belum ada jurnal`
                                                        }
                                                        className={clsx(
                                                            'relative inline-flex items-center justify-center w-6 h-6 rounded font-mono text-xs select-none',
                                                            cfg.symbolClass,
                                                            hasPendingCell && 'ring-1 ring-[#D6001C]'
                                                        )}
                                                    >
                                                        {cfg.symbol}
                                                        {hasPendingCell && (
                                                            <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-[#D6001C] ring-1 ring-white" />
                                                        )}
                                                    </span>
                                                </td>
                                            );
                                        })
                                    )}

                                    <td className="py-3 px-3 text-center align-middle font-mono text-xs font-semibold text-neutral-900">
                                        {student.totalSessionsConducted > 0 ? (
                                            <span>{student.stats.hadir}/{student.totalSessionsConducted}</span>
                                        ) : (
                                            <span className="text-neutral-400 font-normal">0/{periodMode === 'semester' ? 0 : totalSessionsInMonth}</span>
                                        )}
                                    </td>

                                    <td className="py-3 px-3 align-middle">
                                        {student.percent !== null ? (
                                            <div className="w-full max-w-[110px] space-y-1">
                                                <div className="flex items-center justify-between text-xs font-mono">
                                                    <span className={clsx('font-bold', student.percent >= 75 ? 'text-neutral-900' : 'text-[#D6001C]')}>
                                                        {student.percent}%
                                                    </span>
                                                    <span className={clsx('text-[11px] font-semibold', student.percent < 75 ? 'text-[#D6001C]' : 'text-neutral-500')}>
                                                        {student.percent >= 90 ? 'Prima' : student.percent >= 75 ? 'Cukup' : 'Kritis'}
                                                    </span>
                                                </div>
                                                <div className="w-full h-1 rounded-full bg-neutral-100 overflow-hidden">
                                                    <div
                                                        className={clsx(
                                                            'h-full rounded-full transition-all duration-300',
                                                            student.percent >= 90 ? 'bg-emerald-500' : student.percent >= 75 ? 'bg-neutral-800' : 'bg-red-500'
                                                        )}
                                                        style={{ width: `${Math.min(100, Math.max(8, student.percent))}%` }}
                                                    />
                                                </div>
                                            </div>
                                        ) : (
                                            <div className="text-[11px] text-neutral-400 font-mono">
                                                Belum ada sesi
                                            </div>
                                        )}
                                    </td>

                                    <td className="py-3 pr-3.5 sm:pr-5 pl-3 text-center align-middle">
                                        {pendingCount > 0 ? (
                                            <button
                                                type="button"
                                                onClick={() => onSelectStudent(student)}
                                                className="px-2.5 py-1 rounded-lg bg-white hover:bg-neutral-100 text-neutral-900 border border-neutral-300 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
                                                title="Tanggapi koreksi presensi"
                                            >
                                                Tanggapi
                                            </button>
                                        ) : (
                                            <button
                                                type="button"
                                                onClick={() => onSelectStudent(student)}
                                                className="p-1.5 rounded hover:bg-neutral-100 text-neutral-400 hover:text-neutral-900 transition-colors cursor-pointer"
                                                title="Lihat Rincian Presensi Siswa"
                                                aria-label={`Lihat rincian presensi ${student.name}`}
                                            >
                                                <Eye className="w-4 h-4" aria-hidden="true" />
                                            </button>
                                        )}
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>

            {remainingCount > 0 && (
                <div className="flex items-center justify-between gap-3 py-3 px-3.5 sm:px-5 border-t border-neutral-100 bg-neutral-50/40 text-xs text-neutral-500">
                    <span className="font-mono">
                        Menampilkan {visibleRows.length} dari {filtered.length} siswa
                    </span>
                    <button
                        type="button"
                        onClick={() =>
                            setPagination({
                                count: filtered.length,
                                firstId: currentFirstId,
                                limit: visibleLimit + REKAP_PAGE_SIZE,
                            })
                        }
                        className="h-8 px-3.5 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-50 text-xs font-semibold text-neutral-800 cursor-pointer transition-colors"
                    >
                        Tampilkan {Math.min(REKAP_PAGE_SIZE, remainingCount)} lagi
                    </button>
                </div>
            )}
        </>
    );
}
