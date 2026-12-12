'use client';

import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import clsx from 'clsx';
import { AlertCircle, ArrowUpRight, Loader2, Save, Search, Trophy } from 'lucide-react';
import { SiswaSesiItem } from '@/services/sesiBelajarService';
import { getSafeAvatarUrl } from '@/utils/imageHelper';
import { ASESMEN_PERIODS } from './types';

interface MappingCategoryResult {
    key: string;
    label: string;
    dotClass: string;
}

interface JurnalAsesmenTabProps {
    selectedPeriod: string;
    setSelectedPeriod: (period: string) => void;
    sesiOptions: Array<{ id: string; label: string }>;
    selectedSesiId: string;
    onSelectSesiId: (id: string) => void;
    mappingStats: {
        fast: number;
        middle: number;
        slow: number;
        unassessed: number;
        candidates: number;
        recovery: number;
    };
    mappingFilter: 'all' | 'fast' | 'middle' | 'slow';
    setMappingFilter: (filter: 'all' | 'fast' | 'middle' | 'slow') => void;
    asesmenSearch: string;
    setAsesmenSearch: (value: string) => void;
    students: SiswaSesiItem[];
    filteredAsesmenStudents: SiswaSesiItem[];
    competency: Record<string, '' | 'tercapai' | 'proses' | 'pendampingan'>;
    setCompetency: React.Dispatch<React.SetStateAction<Record<string, '' | 'tercapai' | 'proses' | 'pendampingan'>>>;
    portfolio: Record<string, '' | 'selesai' | 'proses' | 'belum'>;
    setPortfolio: React.Dispatch<React.SetStateAction<Record<string, '' | 'selesai' | 'proses' | 'belum'>>>;
    candidates: Record<string, boolean>;
    setCandidates: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
    recovery: Record<string, boolean>;
    setRecovery: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
    assessmentNotes: Record<string, string>;
    setAssessmentNotes: React.Dispatch<React.SetStateAction<Record<string, string>>>;
    asesmenRowErrors: Record<string, string>;
    clearRowError: (sid: string) => void;
    savedHistoryUrl: string | null;
    isSavingAsesmen: boolean;
    computeMappingCategory: (sid: string) => MappingCategoryResult;
    onSaveAsesmen: () => void;
}

/**
 * Tab Jurnal Asesmen berkala untuk evaluasi kompetensi, portofolio, dan pemetaan talenta siswa.
 */
export function JurnalAsesmenTab({
    selectedPeriod,
    setSelectedPeriod,
    sesiOptions,
    selectedSesiId,
    onSelectSesiId,
    mappingStats,
    mappingFilter,
    setMappingFilter,
    asesmenSearch,
    setAsesmenSearch,
    students,
    filteredAsesmenStudents,
    competency,
    setCompetency,
    portfolio,
    setPortfolio,
    candidates,
    setCandidates,
    recovery,
    setRecovery,
    assessmentNotes,
    setAssessmentNotes,
    asesmenRowErrors,
    clearRowError,
    savedHistoryUrl,
    isSavingAsesmen,
    computeMappingCategory,
    onSaveAsesmen,
}: JurnalAsesmenTabProps) {
    return (
        <div className="space-y-4">
            {/* Header Kontrol Asesmen: Pemilih Periode & Ringkasan Pemetaan */}
            <div className="bg-white rounded-xl border border-neutral-200/90 shadow-2xs p-4 sm:p-5 space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-neutral-100 pb-3">
                    <div>
                        <h2 className="text-sm font-bold text-neutral-900">
                            Penilaian &amp; Pemetaan Siswa
                        </h2>
                        <p className="text-xs text-neutral-500 mt-0.5">
                            Evaluasi kompetensi &amp; pemetaan siswa.
                        </p>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center gap-2 min-w-0">
                        <div className="flex items-center gap-2 min-w-0">
                            <span className="text-xs font-semibold text-neutral-600 shrink-0">Sesi:</span>
                            <select
                                id="asesmen-field-sesi"
                                value={selectedSesiId}
                                onChange={(e) => onSelectSesiId(e.target.value)}
                                className="min-w-0 flex-1 sm:flex-initial sm:w-auto sm:max-w-[260px] h-11 sm:h-9 px-3 rounded-lg border border-neutral-300 text-base sm:text-xs font-semibold text-neutral-900 bg-white focus:outline-none focus:border-neutral-900 cursor-pointer"
                            >
                                {sesiOptions.length === 0 ? (
                                    <option value="">Belum ada sesi KBM</option>
                                ) : (
                                    sesiOptions.map((opt) => (
                                        <option key={opt.id} value={opt.id}>
                                            {opt.label}
                                        </option>
                                    ))
                                )}
                            </select>
                        </div>

                        <div className="flex items-center gap-2 min-w-0">
                            <span className="text-xs font-semibold text-neutral-600 shrink-0">Periode:</span>
                            <select
                                value={selectedPeriod}
                                onChange={(e) => setSelectedPeriod(e.target.value)}
                                className="min-w-0 flex-1 sm:flex-initial sm:w-auto h-11 sm:h-9 px-3 rounded-lg border border-neutral-300 text-base sm:text-xs font-semibold text-neutral-900 bg-white focus:outline-none focus:border-neutral-900 cursor-pointer"
                            >
                                {ASESMEN_PERIODS.map((p) => (
                                    <option key={p.key} value={p.key}>
                                        {p.label}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>
                </div>

                {sesiOptions.length === 0 && (
                    <div className="border-l-2 border-l-[#D6001C] bg-neutral-50/70 px-3.5 py-2.5 text-xs text-neutral-700">
                        Mulai dan simpan <strong>Jurnal Kelas</strong> terlebih dahulu sebelum mengisi penilaian siswa.
                    </div>
                )}

                {savedHistoryUrl && (
                    <div className="border-l-2 border-l-neutral-900 bg-neutral-50/70 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-700">
                        <span>
                            Penilaian tersimpan ke sesi KBM dan diperbarui pada pemetaan siswa.
                        </span>
                        <Link
                            href={savedHistoryUrl}
                            className="inline-flex items-center gap-1 font-semibold text-neutral-900 hover:text-[#D6001C] transition-colors shrink-0"
                        >
                            <span>Buka Riwayat Jurnal</span>
                            <ArrowUpRight className="w-3.5 h-3.5" />
                        </Link>
                    </div>
                )}

                {/* Strip Ringkasan Pemetaan (Real-Time Stats) */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
                    <div className="p-3 rounded-xl border border-neutral-200 bg-neutral-50/70">
                        <span className="text-[11px] font-semibold text-neutral-500 uppercase tracking-wider block">
                            Melampaui Target
                        </span>
                        <span className="font-mono font-black text-base sm:text-lg text-neutral-900 mt-0.5 block">
                            {mappingStats.fast} <span className="text-xs font-normal text-neutral-500">Siswa</span>
                        </span>
                    </div>
                    <div className="p-3 rounded-xl border border-neutral-200 bg-neutral-50/70">
                        <span className="text-[11px] font-semibold text-neutral-500 uppercase tracking-wider block">
                            Sesuai Target
                        </span>
                        <span className="font-mono font-black text-base sm:text-lg text-neutral-900 mt-0.5 block">
                            {mappingStats.middle} <span className="text-xs font-normal text-neutral-500">Siswa</span>
                        </span>
                    </div>
                    <div className="p-3 rounded-xl border border-neutral-200 bg-neutral-50/70">
                        <span className="text-[11px] font-semibold text-neutral-500 uppercase tracking-wider block">
                            Perlu Pendampingan
                        </span>
                        <span className="font-mono font-black text-base sm:text-lg text-neutral-900 mt-0.5 block">
                            {mappingStats.slow} <span className="text-xs font-normal text-neutral-500">Siswa</span>
                        </span>
                    </div>
                    <div className="p-3 rounded-xl border border-neutral-200 bg-neutral-50/70">
                        <span className="text-[11px] font-semibold text-neutral-500 uppercase tracking-wider block">
                            Kandidat Lomba
                        </span>
                        <span className="font-mono font-black text-base sm:text-lg text-neutral-900 mt-0.5 block">
                            {mappingStats.candidates} <span className="text-xs font-normal text-neutral-500">Siswa</span>
                        </span>
                    </div>
                    <div className="p-3 rounded-xl border border-neutral-200 bg-neutral-50/70 col-span-2 sm:col-span-1">
                        <span className="text-[11px] font-semibold text-neutral-500 uppercase tracking-wider block">
                            Catatan Khusus
                        </span>
                        <span className="font-mono font-black text-base sm:text-lg text-neutral-900 mt-0.5 block">
                            {mappingStats.recovery} <span className="text-xs font-normal text-neutral-500">Siswa</span>
                        </span>
                    </div>
                </div>

                {/* Search & Filter Kategori */}
                <div className="flex flex-col sm:flex-row items-center justify-between gap-2.5 pt-1">
                    <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto pb-0.5 sm:pb-0">
                        {[
                            { key: 'all' as const, label: 'Semua' },
                            { key: 'fast' as const, label: 'Melampaui Target' },
                            { key: 'middle' as const, label: 'Sesuai Target' },
                            { key: 'slow' as const, label: 'Perlu Pendampingan' },
                        ].map((tab) => (
                            <button
                                key={tab.key}
                                type="button"
                                onClick={() => setMappingFilter(tab.key)}
                                className={clsx(
                                    'min-h-[40px] sm:min-h-0 px-3.5 py-2 sm:py-1.5 rounded-lg text-[13px] sm:text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer',
                                    mappingFilter === tab.key
                                        ? 'bg-neutral-900 text-white'
                                        : 'text-neutral-600 hover:bg-neutral-100'
                                )}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>

                    <div className="relative w-full sm:w-64">
                        <Search className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                            type="text"
                            placeholder="Cari siswa / NIS..."
                            value={asesmenSearch}
                            onChange={(e) => setAsesmenSearch(e.target.value)}
                            className="w-full h-11 sm:h-9 pl-9 sm:pl-8.5 pr-3 text-base sm:text-xs bg-white border border-neutral-200 rounded-lg focus:outline-none focus:border-neutral-900"
                        />
                    </div>
                </div>
            </div>

            {/* Tabel Master Asesmen Siswa (Desktop) */}
            <div className="hidden md:block overflow-x-auto border border-neutral-200/90 rounded-xl bg-white shadow-2xs">
                <table className="w-full text-left border-collapse text-xs whitespace-nowrap">
                    <thead>
                        <tr className="border-b border-neutral-200 bg-neutral-50/75 text-[11px] uppercase font-bold text-neutral-500 tracking-wider">
                            <th className="py-2.5 px-3 min-w-[200px]">Siswa</th>
                            <th className="py-2.5 px-2 text-center w-52">Capaian Kompetensi</th>
                            <th className="py-2.5 px-2 text-center w-48">Status Portofolio</th>
                            <th className="py-2.5 px-2 text-center w-32">Kategori Siswa</th>
                            <th className="py-2.5 px-2 text-center w-24">Rekomendasi</th>
                            <th className="py-2.5 px-3 min-w-[240px]">Komentar / Masukan Evaluasi</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-200/70">
                        {filteredAsesmenStudents.length === 0 ? (
                            <tr>
                                <td colSpan={6} className="py-10 text-center text-neutral-400">
                                    Tidak ada data siswa ditemukan.
                                </td>
                            </tr>
                        ) : (
                            filteredAsesmenStudents.map((s) => {
                                const sid = String(s.id_user || s.id);
                                const currentComp = competency[sid] || '';
                                const currentPorto = portfolio[sid] || '';
                                const isCand = Boolean(candidates[sid]);
                                const isRec = Boolean(recovery[sid]);
                                const rowError = asesmenRowErrors[sid];
                                const mapping = computeMappingCategory(sid);

                                return (
                                    <tr
                                        key={sid}
                                        id={`asesmen-row-desktop-${sid}`}
                                        className={clsx(
                                            'transition-colors',
                                            rowError ? 'bg-neutral-50/80 ring-1 ring-inset ring-[#D6001C]/40' : 'hover:bg-neutral-50/60'
                                        )}
                                    >
                                        <td className="py-2.5 px-3 align-middle">
                                            <div className="flex items-center gap-2.5">
                                                <div className="w-7 h-7 rounded-full bg-neutral-100 border border-neutral-200 overflow-hidden shrink-0">
                                                    <Image
                                                        src={getSafeAvatarUrl(undefined, s.name || s.nama_lengkap)}
                                                        alt={s.name}
                                                        width={28}
                                                        height={28}
                                                        unoptimized
                                                        className="w-full h-full object-cover"
                                                    />
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="font-bold text-neutral-900 truncate">
                                                        {s.name || s.nama_lengkap}
                                                    </p>
                                                    <p className="text-[11px] text-neutral-500 font-mono truncate">
                                                        {s.identifier || s.username || '-'} • {s.class || s.kelas || 'XI DTP'}
                                                    </p>
                                                </div>
                                            </div>
                                        </td>

                                        {/* Capaian Kompetensi */}
                                        <td className="py-2.5 px-2 align-middle text-center">
                                            <div
                                                className={clsx(
                                                    'inline-flex items-center bg-neutral-100 p-0.5 rounded-lg border gap-0.5',
                                                    rowError && !currentComp ? 'border-[#D6001C]' : 'border-neutral-200'
                                                )}
                                            >
                                                {[
                                                    { key: 'tercapai' as const, label: 'Tercapai' },
                                                    { key: 'proses' as const, label: 'Proses' },
                                                    { key: 'pendampingan' as const, label: 'Pendampingan' },
                                                ].map((opt) => (
                                                    <button
                                                        key={opt.key}
                                                        type="button"
                                                        onClick={() => {
                                                            setCompetency((prev) => ({ ...prev, [sid]: opt.key }));
                                                            clearRowError(sid);
                                                        }}
                                                        className={clsx(
                                                            'px-2 py-1 rounded text-[11px] font-medium transition-all cursor-pointer',
                                                            currentComp === opt.key
                                                                ? 'bg-neutral-900 text-white font-bold shadow-2xs'
                                                                : 'text-neutral-600 hover:text-neutral-900 hover:bg-neutral-200/60'
                                                        )}
                                                    >
                                                        {opt.label}
                                                    </button>
                                                ))}
                                            </div>
                                        </td>

                                        {/* Status Portofolio */}
                                        <td className="py-2.5 px-2 align-middle text-center">
                                            <div
                                                className={clsx(
                                                    'inline-flex items-center bg-neutral-100 p-0.5 rounded-lg border gap-0.5',
                                                    rowError && !currentPorto ? 'border-[#D6001C]' : 'border-neutral-200'
                                                )}
                                            >
                                                {[
                                                    { key: 'selesai' as const, label: 'Selesai' },
                                                    { key: 'proses' as const, label: 'Proses' },
                                                    { key: 'belum' as const, label: 'Belum' },
                                                ].map((opt) => (
                                                    <button
                                                        key={opt.key}
                                                        type="button"
                                                        onClick={() => {
                                                            setPortfolio((prev) => ({ ...prev, [sid]: opt.key }));
                                                            clearRowError(sid);
                                                        }}
                                                        className={clsx(
                                                            'px-2 py-1 rounded text-[11px] font-medium transition-all cursor-pointer',
                                                            currentPorto === opt.key
                                                                ? 'bg-neutral-900 text-white font-bold shadow-2xs'
                                                                : 'text-neutral-600 hover:text-neutral-900 hover:bg-neutral-200/60'
                                                        )}
                                                    >
                                                        {opt.label}
                                                    </button>
                                                ))}
                                            </div>
                                        </td>

                                        {/* Student Mapping Badge */}
                                        <td className="py-2.5 px-2 align-middle text-center font-mono">
                                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded border border-neutral-200 bg-neutral-50 text-[11px] font-bold text-neutral-800">
                                                <span className={clsx('w-1.5 h-1.5 rounded-full shrink-0', mapping.dotClass)} />
                                                <span>{mapping.label}</span>
                                            </span>
                                        </td>

                                        {/* Flags: Lomba / Recovery */}
                                        <td className="py-2.5 px-2 align-middle text-center">
                                            <div className="flex items-center justify-center gap-1">
                                                <button
                                                    type="button"
                                                    onClick={() => setCandidates((prev) => ({ ...prev, [sid]: !prev[sid] }))}
                                                    className={clsx(
                                                        'p-1.5 rounded border transition-all cursor-pointer',
                                                        isCand
                                                            ? 'bg-neutral-900 text-amber-400 border-neutral-900 font-bold'
                                                            : 'bg-white text-neutral-400 border-neutral-200 hover:text-neutral-800'
                                                    )}
                                                    title="Kandidat Lomba"
                                                >
                                                    <Trophy className="w-3 h-3" />
                                                </button>

                                                <button
                                                    type="button"
                                                    onClick={() => setRecovery((prev) => ({ ...prev, [sid]: !prev[sid] }))}
                                                    className={clsx(
                                                        'p-1.5 rounded border transition-all cursor-pointer',
                                                        isRec
                                                            ? 'bg-neutral-900 text-red-400 border-neutral-900 font-bold'
                                                            : 'bg-white text-neutral-400 border-neutral-200 hover:text-[#D6001C]'
                                                    )}
                                                    title="Perlu Pendampingan"
                                                >
                                                    <AlertCircle className="w-3 h-3" />
                                                </button>
                                            </div>
                                        </td>

                                        {/* Catatan / Masukan Guru */}
                                        <td className="py-2.5 px-3 align-middle">
                                            <input
                                                type="text"
                                                placeholder="Masukan evaluasi..."
                                                value={assessmentNotes[sid] || ''}
                                                onChange={(e) => {
                                                    setAssessmentNotes((prev) => ({ ...prev, [sid]: e.target.value }));
                                                    clearRowError(sid);
                                                }}
                                                className={clsx(
                                                    'w-full h-8 px-2.5 text-xs bg-white border rounded-lg focus:outline-none focus:border-neutral-900 transition-colors placeholder:text-neutral-400',
                                                    rowError ? 'border-[#D6001C]' : 'border-neutral-200'
                                                )}
                                            />
                                            {rowError && (
                                                <p className="text-[11px] font-medium text-[#D6001C] mt-1 whitespace-normal">
                                                    {rowError}
                                                </p>
                                            )}
                                        </td>
                                    </tr>
                                );
                            })
                        )}
                    </tbody>
                </table>
            </div>

            {/* List Master Asesmen Siswa (Mobile - Flush edge-to-edge tanpa card bersarang) */}
            <div className="block md:hidden -mx-3.5 sm:-mx-6 md:mx-0 divide-y divide-neutral-200/80 border-y border-neutral-200/90 overflow-hidden bg-white">
                {filteredAsesmenStudents.length === 0 ? (
                    <div className="py-8 text-center text-xs text-neutral-400">
                        Tidak ada data siswa ditemukan.
                    </div>
                ) : (
                    filteredAsesmenStudents.map((s) => {
                        const sid = String(s.id_user || s.id);
                        const currentComp = competency[sid] || '';
                        const currentPorto = portfolio[sid] || '';
                        const isCand = Boolean(candidates[sid]);
                        const isRec = Boolean(recovery[sid]);
                        const rowError = asesmenRowErrors[sid];
                        const mapping = computeMappingCategory(sid);

                        return (
                            <div
                                key={sid}
                                id={`asesmen-row-mobile-${sid}`}
                                className={clsx('p-3.5 space-y-3', rowError && 'bg-neutral-50/80 ring-1 ring-inset ring-[#D6001C]/40')}
                            >
                                <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2.5 min-w-0">
                                        <div className="w-8 h-8 rounded-full bg-neutral-100 border border-neutral-200 overflow-hidden shrink-0">
                                            <Image
                                                src={getSafeAvatarUrl(undefined, s.name || s.nama_lengkap)}
                                                alt={s.name}
                                                width={32}
                                                height={32}
                                                unoptimized
                                                className="w-full h-full object-cover"
                                            />
                                        </div>
                                        <div className="min-w-0">
                                            <p className="font-bold text-[13px] text-neutral-900 truncate">
                                                {s.name || s.nama_lengkap}
                                            </p>
                                            <p className="text-xs text-neutral-500 font-mono">
                                                {s.identifier || s.username || '-'}
                                            </p>
                                        </div>
                                    </div>

                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-neutral-200 bg-neutral-50 text-[11px] font-mono font-bold text-neutral-800 shrink-0">
                                        <span className={clsx('w-1.5 h-1.5 rounded-full shrink-0', mapping.dotClass)} />
                                        <span>{mapping.label}</span>
                                    </span>
                                </div>

                                <div className="grid grid-cols-2 gap-2.5 text-xs pt-0.5">
                                    <div className="space-y-1">
                                        <span className="text-[11px] font-bold text-neutral-500 uppercase">Capaian</span>
                                        <select
                                            value={currentComp}
                                            onChange={(e) => {
                                                setCompetency((prev) => ({ ...prev, [sid]: e.target.value as '' | 'tercapai' | 'proses' | 'pendampingan' }));
                                                clearRowError(sid);
                                            }}
                                            className={clsx(
                                                'w-full h-10 px-2.5 text-base sm:text-xs bg-neutral-50 border rounded-lg font-medium',
                                                rowError && !currentComp ? 'border-[#D6001C]' : 'border-neutral-200'
                                            )}
                                        >
                                            <option value="">Pilih Capaian...</option>
                                            <option value="tercapai">Tercapai</option>
                                            <option value="proses">Proses</option>
                                            <option value="pendampingan">Pendampingan</option>
                                        </select>
                                    </div>

                                    <div className="space-y-1">
                                        <span className="text-[11px] font-bold text-neutral-500 uppercase">Portofolio</span>
                                        <select
                                            value={currentPorto}
                                            onChange={(e) => {
                                                setPortfolio((prev) => ({ ...prev, [sid]: e.target.value as '' | 'selesai' | 'proses' | 'belum' }));
                                                clearRowError(sid);
                                            }}
                                            className={clsx(
                                                'w-full h-10 px-2.5 text-base sm:text-xs bg-neutral-50 border rounded-lg font-medium',
                                                rowError && !currentPorto ? 'border-[#D6001C]' : 'border-neutral-200'
                                            )}
                                        >
                                            <option value="">Pilih Portofolio...</option>
                                            <option value="selesai">Selesai</option>
                                            <option value="proses">Proses</option>
                                            <option value="belum">Belum</option>
                                        </select>
                                    </div>
                                </div>

                                <div className="flex items-center gap-2 pt-0.5">
                                    <button
                                        type="button"
                                        onClick={() => setCandidates((prev) => ({ ...prev, [sid]: !prev[sid] }))}
                                        className={clsx(
                                            'flex-1 h-10 rounded-lg text-xs font-semibold border flex items-center justify-center gap-1.5 cursor-pointer',
                                            isCand ? 'bg-neutral-900 text-amber-400 border-neutral-900' : 'bg-white text-neutral-600 border-neutral-200'
                                        )}
                                    >
                                        <Trophy className="w-3.5 h-3.5" />
                                        <span>Lomba</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setRecovery((prev) => ({ ...prev, [sid]: !prev[sid] }))}
                                        className={clsx(
                                            'flex-1 h-10 rounded-lg text-xs font-semibold border flex items-center justify-center gap-1.5 cursor-pointer',
                                            isRec ? 'bg-neutral-900 text-red-400 border-neutral-900' : 'bg-white text-neutral-600 border-neutral-200'
                                        )}
                                    >
                                        <AlertCircle className="w-3.5 h-3.5" />
                                        <span>Pendampingan</span>
                                    </button>
                                </div>

                                <input
                                    type="text"
                                    placeholder="Masukan evaluasi..."
                                    value={assessmentNotes[sid] || ''}
                                    onChange={(e) => {
                                        setAssessmentNotes((prev) => ({ ...prev, [sid]: e.target.value }));
                                        clearRowError(sid);
                                    }}
                                    className={clsx(
                                        'w-full h-10 px-3 text-base sm:text-xs bg-neutral-50 border rounded-lg focus:outline-none focus:border-neutral-900',
                                        rowError ? 'border-[#D6001C]' : 'border-neutral-200'
                                    )}
                                />
                                {rowError && (
                                    <p className="text-[11px] font-medium text-[#D6001C]">{rowError}</p>
                                )}
                            </div>
                        );
                    })
                )}
            </div>

            {/* Bar Bawah Simpan Asesmen */}
            <div className="sticky bottom-22 md:bottom-4 z-20 bg-white/95 backdrop-blur-md rounded-xl border border-neutral-200 p-3 flex flex-col sm:flex-row items-center justify-between gap-2.5 shadow-lg">
                <div className="text-xs text-neutral-600 font-mono">
                    <span className="font-bold text-neutral-900">Total {students.length} Siswa:</span>{' '}
                    {mappingStats.fast} Melampaui Target • {mappingStats.middle} Sesuai Target • {mappingStats.slow} Perlu Pendampingan
                    {mappingStats.unassessed > 0 && ` • ${mappingStats.unassessed} Belum Dinilai`}
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
                    {savedHistoryUrl && (
                        <Link
                            href={savedHistoryUrl}
                            className="h-11 sm:h-9 px-4 bg-white border border-neutral-200 hover:border-neutral-900 text-neutral-800 text-[13px] sm:text-xs font-semibold rounded-xl sm:rounded-lg transition-all inline-flex items-center justify-center gap-1.5"
                        >
                            <span>Lihat Riwayat</span>
                            <ArrowUpRight className="w-3.5 h-3.5" />
                        </Link>
                    )}

                    <button
                        type="button"
                        onClick={onSaveAsesmen}
                        disabled={isSavingAsesmen}
                        className="w-full sm:w-auto h-11 sm:h-9 px-5 bg-neutral-900 hover:bg-black text-white text-[13px] sm:text-xs font-bold rounded-xl sm:rounded-lg shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                        {isSavingAsesmen ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                        <span>Simpan Penilaian</span>
                    </button>
                </div>
            </div>
        </div>
    );
}
