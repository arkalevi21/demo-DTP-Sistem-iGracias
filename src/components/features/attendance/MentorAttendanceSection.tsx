'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import { ArrowUpRight, Download } from 'lucide-react';
import { MentorAttendanceAggregate } from './mentorAttendanceHelpers';
import { downloadExcel } from '@/utils/excelExport';

interface MentorAttendanceSectionProps {
    aggregate: MentorAttendanceAggregate;
    periodLabel: string;
}

/**
 * Rekap otomatis presensi Guru Internal (Rabu) & Mentor Industri (Kamis) dari sesi kelas selesai
 * beserta keterhubungannya ke Honor (/payroll).
 */
export function MentorAttendanceSection({
    aggregate,
    periodLabel,
}: MentorAttendanceSectionProps) {
    const [roleFilter, setRoleFilter] = useState<'all' | 'internal_mentor' | 'industry_mentor'>('all');

    const visibleRows = aggregate.rows.filter((r) =>
        roleFilter === 'all' ? true : r.role === roleFilter
    );

    const handleExportExcel = async () => {
        if (visibleRows.length === 0) return;
        const headers = [
            'Nama Pengajar',
            'Peran',
            'Bidang DTP',
            'Jadwal Rutin',
            'Jurnal Selesai',
            'Kehadiran (Otomatis)',
            'Sesi Hitung Honor',
            'Estimasi Honor (Rp)',
            'Status Honor',
        ];
        const rows = visibleRows.map((row) => [
            row.mentorName,
            row.roleLabel,
            row.bidangName,
            row.scheduleDay,
            row.journalSessionsCount,
            row.hadirCount,
            row.role === 'industry_mentor' ? row.payrollSessionsCount : '-',
            row.role === 'industry_mentor' ? row.estimatedHonor : 0,
            row.role === 'industry_mentor'
                ? row.payrollStatus === 'paid'
                    ? 'Dibayar'
                    : row.payrollStatus === 'validated'
                      ? 'Tervalidasi'
                      : 'Menunggu Payroll'
                : 'Guru Internal Sekolah',
        ]);
        const safePeriod = periodLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'dtp';
        await downloadExcel(
            `rekap-presensi-pengajar-${safePeriod}.xlsx`,
            headers,
            rows,
            'Presensi Pengajar'
        );
    };

    return (
        <div className="!mt-0">
            {/* Ringkasan 4 Kolom Datar (Flush Edge-to-Edge konsisten Desktop & Mobile) */}
            <div className="-mx-3.5 sm:-mx-6 lg:-mx-7 2xl:-mx-9 px-3.5 sm:px-6 lg:px-7 2xl:px-9 border-b border-neutral-200/80 bg-white py-2.5 sm:py-3.5 select-none">
                <div className="grid grid-cols-4 divide-x divide-neutral-200 text-left">
                    <div className="px-1.5 sm:px-4 first:pl-0 min-w-0">
                        <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-neutral-700 block truncate">
                            <span className="sm:hidden">Pengajar</span>
                            <span className="hidden sm:inline">Total Pengajar</span>
                        </span>
                        <span className="text-base sm:text-2xl font-black font-mono text-neutral-900 mt-0.5 sm:mt-1 block">
                            {aggregate.totalMentors}
                        </span>
                    </div>
                    <div className="px-1.5 sm:px-4 min-w-0">
                        <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-neutral-700 block truncate">
                            <span className="sm:hidden">Internal</span>
                            <span className="hidden sm:inline">Hadir Internal (Rabu)</span>
                        </span>
                        <span className="text-base sm:text-2xl font-black font-mono text-neutral-900 mt-0.5 sm:mt-1 block">
                            {aggregate.internalHadirSessions}
                        </span>
                    </div>
                    <div className="px-1.5 sm:px-4 min-w-0">
                        <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-neutral-700 block truncate">
                            <span className="sm:hidden">Industri</span>
                            <span className="hidden sm:inline">Hadir Industri (Kamis)</span>
                        </span>
                        <span className="text-base sm:text-2xl font-black font-mono text-neutral-900 mt-0.5 sm:mt-1 block">
                            {aggregate.industryHadirSessions}
                        </span>
                    </div>
                    <div className="px-1.5 sm:px-4 last:pr-0 min-w-0">
                        <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-neutral-700 block truncate">
                            <span className="sm:hidden">Honor</span>
                            <span className="hidden sm:inline">Sesi Hitung Honor</span>
                        </span>
                        <span className="text-base sm:text-2xl font-black font-mono text-[#D6001C] mt-0.5 sm:mt-1 block">
                            {aggregate.payrollLinkedSessions}
                        </span>
                    </div>
                </div>
            </div>

            {/* Bar Filter Peran & Input Cepat: Flush Edge-to-Edge & 1 Baris Sejajar di Mobile maupun Desktop */}
            <div className="-mx-3.5 sm:-mx-6 lg:-mx-7 2xl:-mx-9 px-3.5 sm:px-6 lg:px-7 2xl:px-9 border-b border-neutral-200/80 bg-white py-2 sm:py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1 flex items-center">
                    <div className="inline-flex items-center p-0.5 bg-neutral-100 border border-neutral-200 rounded-lg max-w-full overflow-x-auto no-scrollbar">
                        {(
                            [
                                { key: 'all', label: 'Semua', shortLabel: 'Semua' },
                                { key: 'internal_mentor', label: 'Guru Internal', shortLabel: 'Internal' },
                                { key: 'industry_mentor', label: 'Mentor Industri', shortLabel: 'Industri' },
                            ] as const
                        ).map((opt) => (
                            <button
                                key={opt.key}
                                type="button"
                                onClick={() => setRoleFilter(opt.key)}
                                className={clsx(
                                    'h-7 sm:h-8 px-2 sm:px-3 rounded-md text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0',
                                    roleFilter === opt.key
                                        ? 'bg-white text-neutral-900 shadow-2xs font-bold'
                                        : 'text-neutral-600 hover:text-neutral-900'
                                )}
                            >
                                <span className="sm:hidden">{opt.shortLabel}</span>
                                <span className="hidden sm:inline">{opt.label}</span>
                            </button>
                        ))}
                    </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                    <span className="hidden sm:inline text-xs font-mono text-neutral-500">
                        {periodLabel}
                    </span>
                    <button
                        type="button"
                        onClick={handleExportExcel}
                        disabled={visibleRows.length === 0}
                        className="h-7 sm:h-8 px-2.5 sm:px-3 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-800 text-[11px] sm:text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
                        title="Unduh rekap presensi pengajar (.xlsx)"
                    >
                        <Download className="w-3.5 h-3.5 text-neutral-600" />
                        <span>Export Excel</span>
                    </button>
                </div>
            </div>

            {/* Keterangan sumber data otomatis */}
            <div className="-mx-3.5 sm:-mx-6 lg:-mx-7 2xl:-mx-9 px-3.5 sm:px-6 lg:px-7 2xl:px-9 border-b border-neutral-200/80 bg-neutral-50/70 py-2 text-[11px] sm:text-xs text-neutral-600">
                Rekap hadir pengajar dihitung otomatis dari sesi KBM berstatus selesai (Jurnal Akhiri Kelas).
            </div>

            {/* Daftar / Tabel Rekap Pengajar Datar (Flush Edge-to-Edge Desktop & Mobile) */}
            <div className="-mx-3.5 sm:-mx-6 lg:-mx-7 2xl:-mx-9 border-b border-neutral-200/80 bg-white">
                {visibleRows.length === 0 ? (
                    <div className="py-12 text-center text-xs text-neutral-500">
                        Belum ada data pengajar pada filter ini.
                    </div>
                ) : (
                    <>
                        {/* Mobile & Tablet List */}
                        <div className="lg:hidden divide-y divide-neutral-100">
                            {visibleRows.map((row) => (
                                <div key={row.mentorId} className="px-3.5 sm:px-6 py-3 space-y-1.5 text-xs">
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0">
                                            <p className="font-bold text-sm text-neutral-900 truncate">
                                                {row.mentorName}
                                            </p>
                                            <p className="text-xs text-neutral-600 mt-0.5">
                                                {row.roleLabel} ({row.scheduleDay}) &bull; {row.bidangName}
                                            </p>
                                        </div>
                                        <span className="font-mono font-bold text-neutral-900 shrink-0">
                                            {row.hadirCount} Hadir
                                        </span>
                                    </div>

                                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-neutral-600">
                                        <span>Jurnal Selesai: {row.journalSessionsCount} sesi</span>
                                        {row.role === 'industry_mentor' && (
                                            <Link
                                                href="/payroll"
                                                className="font-sans font-semibold text-[#D6001C] inline-flex items-center gap-0.5"
                                            >
                                                <span>
                                                    Honor: Rp {row.estimatedHonor.toLocaleString('id-ID')}
                                                </span>
                                                <ArrowUpRight className="w-3 h-3" />
                                            </Link>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>

                        {/* Desktop Table */}
                        <div className="hidden lg:block overflow-x-auto">
                            <table className="w-full min-w-[780px] text-left text-xs border-collapse">
                                <thead>
                                    <tr className="border-b border-neutral-200 bg-neutral-50/40 text-[11px] uppercase font-semibold text-neutral-400 tracking-wider whitespace-nowrap">
                                        <th className="py-3 pl-3.5 sm:pl-6 lg:pl-7 2xl:pl-9 pr-3">Pengajar</th>
                                        <th className="py-3 px-3">Bidang &amp; Jadwal</th>
                                        <th className="py-3 px-3 text-center">Jurnal Selesai</th>
                                        <th className="py-3 px-3 text-center">Kehadiran (Otomatis)</th>
                                        <th className="py-3 pr-3.5 sm:pr-6 lg:pr-7 2xl:pr-9 pl-3">Keterhubungan Honor</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-neutral-100">
                                    {visibleRows.map((row) => (
                                        <tr key={row.mentorId} className="hover:bg-neutral-50/60 transition-colors">
                                            <td className="py-3 pl-3.5 sm:pl-6 lg:pl-7 2xl:pl-9 pr-3">
                                                <p className="font-bold text-neutral-900">{row.mentorName}</p>
                                                <p className="text-[11px] text-neutral-500">{row.roleLabel}</p>
                                            </td>
                                            <td className="py-3 px-3">
                                                <p className="font-medium text-neutral-800">{row.bidangName}</p>
                                                <p className="text-[11px] text-neutral-500">Setiap {row.scheduleDay}</p>
                                            </td>
                                            <td className="py-3 px-3 text-center font-mono font-semibold text-neutral-900 whitespace-nowrap">
                                                {row.journalSessionsCount} sesi
                                            </td>
                                            <td className="py-3 px-3 text-center">
                                                <span className="font-mono font-bold text-emerald-700 whitespace-nowrap">
                                                    {row.hadirCount} Hadir
                                                </span>
                                            </td>
                                            <td className="py-3 pr-3.5 sm:pr-6 lg:pr-7 2xl:pr-9 pl-3">
                                                {row.role === 'industry_mentor' ? (
                                                    <div className="flex items-center justify-between gap-2">
                                                        <div>
                                                            <p className="font-mono font-bold text-neutral-900 whitespace-nowrap">
                                                                {row.payrollSessionsCount} sesi &bull; Rp{' '}
                                                                {row.estimatedHonor.toLocaleString('id-ID')}
                                                            </p>
                                                            <p className="text-[11px] text-neutral-500">
                                                                Status:{' '}
                                                                {row.payrollStatus === 'paid'
                                                                    ? 'Dibayar'
                                                                    : row.payrollStatus === 'validated'
                                                                      ? 'Tervalidasi'
                                                                      : 'Menunggu Payroll'}
                                                            </p>
                                                        </div>
                                                        <Link
                                                            href="/payroll"
                                                            className="text-xs font-semibold text-[#D6001C] hover:underline inline-flex items-center gap-0.5 shrink-0"
                                                        >
                                                            <span>Honor</span>
                                                            <ArrowUpRight className="w-3.5 h-3.5" />
                                                        </Link>
                                                    </div>
                                                ) : (
                                                    <span className="text-neutral-500">Guru Internal Sekolah</span>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
}
