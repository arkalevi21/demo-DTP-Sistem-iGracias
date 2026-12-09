'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import { ArrowUpRight, Plus, Trash2, X } from 'lucide-react';
import {
    MentorAttStatus,
    MentorAttendanceAggregate,
} from './mentorAttendanceHelpers';

interface MentorAttendanceSectionProps {
    aggregate: MentorAttendanceAggregate;
    periodLabel: string;
    isAdmin: boolean;
    onAddManualAttendance: (payload: {
        mentorId: string;
        dateIso: string;
        status: MentorAttStatus;
        note?: string;
    }) => void;
    onRemoveManualAttendance: (id: string) => void;
}

const STATUS_BADGE_MAP: Record<MentorAttStatus, { label: string; cls: string }> = {
    hadir: { label: 'Hadir', cls: 'bg-white text-emerald-700 border-emerald-300' },
    izin: { label: 'Izin', cls: 'bg-white text-blue-700 border-blue-300' },
    sakit: { label: 'Sakit', cls: 'bg-white text-amber-700 border-amber-300' },
    alfa: { label: 'Alpa', cls: 'bg-white text-[#D6001C] border-red-300' },
};

/**
 * Rekap presensi Guru Internal (Rabu) & Mentor Industri (Kamis) beserta input cepat & tautan ke Honor (/payroll).
 */
export function MentorAttendanceSection({
    aggregate,
    periodLabel,
    isAdmin,
    onAddManualAttendance,
    onRemoveManualAttendance,
}: MentorAttendanceSectionProps) {
    const [showQuickInput, setShowQuickInput] = useState(false);
    const [roleFilter, setRoleFilter] = useState<'all' | 'internal_mentor' | 'industry_mentor'>('all');
    const [selectedMentorId, setSelectedMentorId] = useState<string>('');
    const [dateIso, setDateIso] = useState<string>(() => new Date().toLocaleDateString('sv-SE'));
    const [status, setStatus] = useState<MentorAttStatus>('hadir');
    const [note, setNote] = useState('');
    const [formError, setFormError] = useState<string | null>(null);
    const hasApiBackend = Boolean(process.env.NEXT_PUBLIC_API_URL);

    const visibleRows = aggregate.rows.filter((r) =>
        roleFilter === 'all' ? true : r.role === roleFilter
    );

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        setFormError(null);
        const targetId = selectedMentorId || aggregate.rows[0]?.mentorId || '';
        if (!targetId) {
            setFormError('Pilih pengajar terlebih dahulu.');
            return;
        }
        if (!dateIso) {
            setFormError('Tanggal sesi pengajar wajib diisi.');
            return;
        }
        onAddManualAttendance({
            mentorId: targetId,
            dateIso,
            status,
            note: note.trim() || undefined,
        });
        setNote('');
        setShowQuickInput(false);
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
                    <span className="hidden md:inline text-xs font-mono text-neutral-500">
                        {periodLabel}
                    </span>
                    {isAdmin && aggregate.rows.length > 0 && (
                        <button
                            type="button"
                            onClick={() => {
                                if (!selectedMentorId && aggregate.rows[0]) {
                                    setSelectedMentorId(aggregate.rows[0].mentorId);
                                }
                                setShowQuickInput((v) => !v);
                            }}
                            className="h-8 px-2.5 sm:px-3 rounded-lg bg-[#D6001C] hover:bg-[#B50018] active:scale-[0.98] text-white text-[11px] sm:text-xs font-semibold inline-flex items-center gap-1 sm:gap-1.5 cursor-pointer transition-all whitespace-nowrap shrink-0"
                        >
                            {showQuickInput ? <X className="w-3.5 h-3.5 shrink-0" /> : <Plus className="w-3.5 h-3.5 shrink-0" />}
                            <span className="sm:hidden">{showQuickInput ? 'Tutup' : 'Catat Presensi'}</span>
                            <span className="hidden sm:inline">{showQuickInput ? 'Tutup Form' : 'Catat Presensi Pengajar'}</span>
                        </button>
                    )}
                </div>
            </div>

            {/* Form Input Cepat Presensi Pengajar (Admin) - Flush Edge-to-Edge */}
            {isAdmin && showQuickInput && (
                <form
                    onSubmit={handleSubmit}
                    noValidate
                    className="-mx-3.5 sm:-mx-6 lg:-mx-7 2xl:-mx-9 px-3.5 sm:px-6 lg:px-7 2xl:px-9 border-b border-neutral-200/80 bg-neutral-50/70 py-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
                >
                    {formError && (
                        <div role="alert" className="sm:col-span-2 lg:col-span-5 px-3 py-2 rounded-lg bg-red-50/70 border border-red-300 text-xs font-medium text-[#D6001C]">
                            {formError}
                        </div>
                    )}
                    <div className="space-y-1">
                        <label className="text-xs font-semibold text-neutral-700 block">Pengajar</label>
                        <select
                            value={selectedMentorId || aggregate.rows[0]?.mentorId || ''}
                            onChange={(e) => {
                                setSelectedMentorId(e.target.value);
                                if (formError) setFormError(null);
                            }}
                            className={clsx(
                                'w-full h-10 sm:h-9 px-2.5 rounded-lg border bg-white text-base sm:text-xs font-medium text-neutral-900 focus:outline-none',
                                formError?.includes('pengajar')
                                    ? 'border-red-500 focus:border-red-600'
                                    : 'border-neutral-200 focus:border-neutral-900'
                            )}
                        >
                            {aggregate.rows.map((r) => (
                                <option key={r.mentorId} value={r.mentorId}>
                                    {r.mentorName} ({r.scheduleDay})
                                </option>
                            ))}
                        </select>
                    </div>
                    <div className="space-y-1">
                        <label className="text-xs font-semibold text-neutral-700 block">Tanggal Sesi</label>
                        <input
                            type="date"
                            value={dateIso}
                            onChange={(e) => {
                                setDateIso(e.target.value);
                                if (formError) setFormError(null);
                            }}
                            className={clsx(
                                'w-full h-10 sm:h-9 px-2.5 rounded-lg border bg-white text-base sm:text-xs font-mono text-neutral-900 focus:outline-none',
                                formError?.includes('Tanggal')
                                    ? 'border-red-500 focus:border-red-600'
                                    : 'border-neutral-200 focus:border-neutral-900'
                            )}
                        />
                    </div>
                    <div className="space-y-1">
                        <label className="text-xs font-semibold text-neutral-700 block">Status</label>
                        <select
                            value={status}
                            onChange={(e) => setStatus(e.target.value as MentorAttStatus)}
                            className="w-full h-10 sm:h-9 px-2.5 rounded-lg border border-neutral-200 bg-white text-base sm:text-xs font-medium text-neutral-900 focus:outline-none focus:border-neutral-900"
                        >
                            <option value="hadir">Hadir</option>
                            <option value="izin">Izin</option>
                            <option value="sakit">Sakit</option>
                            <option value="alfa">Alpa</option>
                        </select>
                    </div>
                    <div className="space-y-1">
                        <label className="text-xs font-semibold text-neutral-700 block">Catatan</label>
                        <input
                            type="text"
                            value={note}
                            onChange={(e) => setNote(e.target.value)}
                            placeholder="Keterangan singkat..."
                            className="w-full h-10 sm:h-9 px-2.5 rounded-lg border border-neutral-200 bg-white text-base sm:text-xs text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:border-neutral-900"
                        />
                    </div>
                    <button
                        type="submit"
                        className="h-10 sm:h-9 px-4 rounded-lg bg-neutral-900 hover:bg-black text-white text-xs font-bold cursor-pointer transition-colors"
                    >
                        Simpan
                    </button>
                </form>
            )}

            {/* Daftar / Tabel Rekap Pengajar Datar (Flush Edge-to-Edge Desktop & Mobile) */}
            <div className="-mx-3.5 sm:-mx-6 lg:-mx-7 2xl:-mx-9 border-b border-neutral-200/80 bg-white">
                {visibleRows.length === 0 ? (
                    <div className="py-12 text-center text-xs text-neutral-500">
                        Belum ada data pengajar pada filter ini.
                    </div>
                ) : (
                    <>
                        {/* Mobile List */}
                        <div className="md:hidden divide-y divide-neutral-100">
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
                                        <span>
                                            Jurnal: {row.journalSessionsCount} &bull; I:{row.izinCount} S:{row.sakitCount} A:{row.alfaCount}
                                        </span>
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

                                    {isAdmin && row.sessions.some((s) => s.source === 'manual') && (
                                        <div className="flex flex-wrap gap-1.5 pt-1">
                                            {row.sessions
                                                .filter((s) => s.source === 'manual')
                                                .map((s) => (
                                                    <span
                                                        key={s.id}
                                                        className={clsx(
                                                            'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] border',
                                                            STATUS_BADGE_MAP[s.status].cls
                                                        )}
                                                    >
                                                        <span>
                                                            {s.dateIso}: {STATUS_BADGE_MAP[s.status].label}
                                                        </span>
                                                        {!hasApiBackend && (
                                                            <button
                                                                type="button"
                                                                onClick={() => onRemoveManualAttendance(s.id)}
                                                                aria-label="Hapus catatan presensi"
                                                                className="text-neutral-400 hover:text-[#D6001C]"
                                                            >
                                                                <Trash2 className="w-3 h-3" />
                                                            </button>
                                                        )}
                                                    </span>
                                                ))}
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>

                        {/* Desktop Table */}
                        <div className="hidden md:block overflow-x-auto">
                            <table className="w-full min-w-[780px] text-left text-xs border-collapse">
                                <thead>
                                    <tr className="border-b border-neutral-200 bg-neutral-50/40 text-[11px] uppercase font-semibold text-neutral-400 tracking-wider whitespace-nowrap">
                                        <th className="py-3 pl-3.5 sm:pl-6 lg:pl-7 2xl:pl-9 pr-3">Pengajar</th>
                                        <th className="py-3 px-3">Bidang &amp; Jadwal</th>
                                        <th className="py-3 px-3 text-center">Jurnal</th>
                                        <th className="py-3 px-3 text-center">H / I / S / A</th>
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
                                                <div className="inline-flex items-center gap-1.5 font-mono font-semibold">
                                                    <span className="text-emerald-700">{row.hadirCount}</span>
                                                    <span className="text-neutral-300">/</span>
                                                    <span className="text-blue-700">{row.izinCount}</span>
                                                    <span className="text-neutral-300">/</span>
                                                    <span className="text-amber-700">{row.sakitCount}</span>
                                                    <span className="text-neutral-300">/</span>
                                                    <span className="text-[#D6001C]">{row.alfaCount}</span>
                                                </div>
                                                {isAdmin && row.sessions.some((s) => s.source === 'manual') && (
                                                    <div className="flex flex-wrap justify-center gap-1 mt-1">
                                                        {row.sessions
                                                            .filter((s) => s.source === 'manual')
                                                            .slice(0, 2)
                                                            .map((s) => (
                                                                <span
                                                                    key={s.id}
                                                                    className="inline-flex items-center gap-1 text-[10px] text-neutral-600 bg-neutral-100 px-1.5 py-0.5 rounded"
                                                                >
                                                                    <span>{s.dateIso} ({s.status})</span>
                                                                    {!hasApiBackend && (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => onRemoveManualAttendance(s.id)}
                                                                            aria-label="Hapus catatan"
                                                                            className="text-neutral-400 hover:text-[#D6001C] cursor-pointer"
                                                                        >
                                                                            <X className="w-2.5 h-2.5" />
                                                                        </button>
                                                                    )}
                                                                </span>
                                                            ))}
                                                    </div>
                                                )}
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
