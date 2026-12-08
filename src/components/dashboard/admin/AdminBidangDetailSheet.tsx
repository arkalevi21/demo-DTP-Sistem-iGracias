'use client';

import React from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import {
    BookOpen,
    Briefcase,
    ChevronRight,
    FileText,
    GraduationCap,
    UserCheck,
    Users,
    X,
} from 'lucide-react';
import type { AdminBidangRow } from './adminDashboardHelpers';

interface AdminBidangDetailSheetProps {
    bidang: AdminBidangRow | null;
    onClose: () => void;
}

const STATUS_BADGE: Record<
    AdminBidangRow['status'],
    { label: string; classes: string }
> = {
    ready: {
        label: 'Siap Belajar',
        classes: 'bg-neutral-900 text-white',
    },
    needs_mentor: {
        label: 'Butuh Pengajar',
        classes: 'bg-[#D6001C] text-white',
    },
    needs_material: {
        label: 'Belum Ada Modul',
        classes: 'bg-neutral-200 text-neutral-800',
    },
    needs_students: {
        label: 'Belum Ada Siswa',
        classes: 'bg-neutral-100 text-neutral-700',
    },
    active: {
        label: 'Aktif',
        classes: 'bg-neutral-100 text-neutral-700',
    },
};

/**
 * Bottom-sheet native di mobile dan dialog ringkas di desktop saat admin meninjau detail satu bidang DTP.
 */
export function AdminBidangDetailSheet({ bidang, onClose }: AdminBidangDetailSheetProps) {
    if (!bidang) return null;

    const statusMeta = STATUS_BADGE[bidang.status];
    const totalStudents = bidang.studentsCount || 1;
    const fastPct = Math.round((bidang.fastCount / totalStudents) * 100);
    const middlePct = Math.round((bidang.middleCount / totalStudents) * 100);
    const slowPct = Math.round((bidang.slowCount / totalStudents) * 100);

    return (
        <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4 animate-in fade-in duration-150"
            onClick={onClose}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-label={`Detail bidang ${bidang.name}`}
                className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl border-t sm:border border-neutral-200 max-h-[90vh] flex flex-col overflow-hidden animate-in slide-in-from-bottom sm:slide-in-from-bottom-0 duration-200"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="w-12 h-1.5 rounded-full bg-neutral-300 mx-auto mt-3 sm:hidden shrink-0" />

                <div className="px-5 py-4 border-b border-neutral-100 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-neutral-100 text-neutral-700 border border-neutral-200 whitespace-nowrap shrink-0">
                                {bidang.code}
                            </span>
                            <span
                                className={clsx(
                                    'text-[11px] font-bold px-2.5 py-0.5 rounded-full border whitespace-nowrap shrink-0',
                                    statusMeta.classes
                                )}
                            >
                                {statusMeta.label}
                            </span>
                        </div>
                        <h3 className="text-lg font-extrabold text-neutral-900 mt-1.5 leading-snug">
                            {bidang.name}
                        </h3>
                        {bidang.description && (
                            <p className="text-xs text-neutral-600 mt-1 line-clamp-2">
                                {bidang.description}
                            </p>
                        )}
                    </div>

                    <button
                        type="button"
                        onClick={onClose}
                        className="p-2 text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 rounded-xl transition-colors cursor-pointer shrink-0"
                        aria-label="Tutup detail bidang"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <div className="p-5 space-y-4 overflow-y-auto">
                    {/* Pasangan Pengajar Rabu & Kamis */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200/80 space-y-1">
                            <div className="flex items-center gap-1.5 text-xs font-semibold text-neutral-600">
                                <UserCheck className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                                <span>Rabu • Guru Internal</span>
                            </div>
                            <p className="text-sm font-bold text-neutral-900 truncate">
                                {bidang.internalMentorName || 'Belum Ditentukan'}
                            </p>
                        </div>

                        <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200/80 space-y-1">
                            <div className="flex items-center gap-1.5 text-xs font-semibold text-neutral-600">
                                <Briefcase className="w-3.5 h-3.5 text-[#D6001C] shrink-0" />
                                <span>Kamis • Mentor Industri</span>
                            </div>
                            <p className="text-sm font-bold text-neutral-900 truncate">
                                {bidang.industryMentorName || 'Belum Ditentukan'}
                            </p>
                        </div>
                    </div>

                    {/* 4 Ringkasan Angka */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        <div className="p-3 rounded-xl border border-neutral-200 bg-white text-center">
                            <span className="text-[11px] font-semibold text-neutral-500 block">Siswa</span>
                            <span className="text-lg font-extrabold font-mono text-neutral-900">
                                {bidang.studentsCount}
                            </span>
                        </div>
                        <div className="p-3 rounded-xl border border-neutral-200 bg-white text-center">
                            <span className="text-[11px] font-semibold text-neutral-500 block">Presensi</span>
                            <span className="text-lg font-extrabold font-mono text-neutral-900">
                                {bidang.avgAttendance !== null ? `${bidang.avgAttendance}%` : '—'}
                            </span>
                        </div>
                        <div className="p-3 rounded-xl border border-neutral-200 bg-white text-center">
                            <span className="text-[11px] font-semibold text-neutral-500 block">Modul</span>
                            <span className="text-lg font-extrabold font-mono text-neutral-900">
                                {bidang.materialsCount}
                            </span>
                        </div>
                        <div className="p-3 rounded-xl border border-neutral-200 bg-white text-center">
                            <span className="text-[11px] font-semibold text-neutral-500 block">Jurnal</span>
                            <span className="text-lg font-extrabold font-mono text-neutral-900">
                                {bidang.journalsCount}
                            </span>
                        </div>
                    </div>

                    {/* Sebaran Pemetaan Siswa */}
                    <div className="p-4 rounded-xl border border-neutral-200 bg-neutral-50/70 space-y-2.5">
                        <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-neutral-900 flex items-center gap-1.5">
                                <GraduationCap className="w-4 h-4 text-[#D6001C]" />
                                Sebaran Pemetaan Siswa
                            </span>
                            <span className="text-xs font-mono text-neutral-600">
                                {bidang.studentsCount} siswa
                            </span>
                        </div>

                        {bidang.studentsCount > 0 ? (
                            <>
                                <div className="w-full h-2.5 rounded-full bg-neutral-200/80 overflow-hidden flex">
                                    {fastPct > 0 && (
                                        <div style={{ width: `${fastPct}%` }} className="bg-emerald-600 h-full" />
                                    )}
                                    {middlePct > 0 && (
                                        <div style={{ width: `${middlePct}%` }} className="bg-neutral-700 h-full" />
                                    )}
                                    {slowPct > 0 && (
                                        <div style={{ width: `${slowPct}%` }} className="bg-[#D6001C] h-full" />
                                    )}
                                </div>
                                <div className="grid grid-cols-2 gap-1.5 text-xs text-neutral-700">
                                    <span>Melampaui Target: <strong>{bidang.fastCount}</strong></span>
                                    <span>Sesuai Target: <strong>{bidang.middleCount}</strong></span>
                                    <span className="text-[#D6001C]">Perlu Pendampingan: <strong>{bidang.slowCount}</strong></span>
                                    <span className="text-neutral-500">Belum Dinilai: <strong>{bidang.unmappedCount}</strong></span>
                                </div>
                            </>
                        ) : (
                            <p className="text-xs text-neutral-500">
                                Belum ada siswa yang terdaftar pada bidang ini.
                            </p>
                        )}
                    </div>
                </div>

                {/* Aksi Footer */}
                <div className="p-4 border-t border-neutral-100 bg-white grid grid-cols-1 sm:grid-cols-3 gap-2 shrink-0">
                    <Link
                        href={`/planner?subjectId=${bidang.id}`}
                        className="h-10 px-3 rounded-xl bg-[#D6001C] hover:bg-[#B50018] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>Kelola Bidang</span>
                    </Link>
                    <Link
                        href={`/reports/${bidang.id}`}
                        className="h-10 px-3 rounded-xl bg-neutral-900 hover:bg-black text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Laporan Bidang</span>
                    </Link>
                    <Link
                        href="/jurnal/history"
                        className="h-10 px-3 rounded-xl bg-white border border-neutral-300 hover:bg-neutral-50 text-neutral-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                        <Users className="w-3.5 h-3.5" />
                        <span>Riwayat Jurnal</span>
                        <ChevronRight className="w-3.5 h-3.5 text-neutral-400" />
                    </Link>
                </div>
            </div>
        </div>
    );
}
