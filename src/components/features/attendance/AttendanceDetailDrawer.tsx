'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import clsx from 'clsx';
import { X } from 'lucide-react';
import { getSafeAvatarUrl } from '@/utils/imageHelper';
import {
    AcademicMonth,
    AcademicSession,
    FormattedStudentAttendance,
    getStatusConfig,
} from './types';

interface AttendanceDetailDrawerProps {
    student: FormattedStudentAttendance | null;
    activeMonth: AcademicMonth;
    activeSessions: AcademicSession[];
    canRespondCorrection?: boolean;
    onRespondCorrection?: (
        presensiId: string,
        payload: {
            status_koreksi: 'disetujui' | 'ditolak';
            status_kehadiran?: 'hadir' | 'izin' | 'sakit' | 'alfa';
            tanggapan_koreksi?: string;
        }
    ) => Promise<boolean>;
    onClose: () => void;
}

/**
 * Slide-over drawer rincian presensi siswa per periode bulan.
 */
export function AttendanceDetailDrawer({
    student,
    activeMonth,
    activeSessions,
    canRespondCorrection,
    onRespondCorrection,
    onClose,
}: AttendanceDetailDrawerProps) {
    const [tanggapanNote, setTanggapanNote] = useState<Record<string, string>>({});
    const [newStatusChoice, setNewStatusChoice] = useState<Record<string, 'hadir' | 'izin' | 'sakit' | 'alfa'>>({});
    const [submittingId, setSubmittingId] = useState<string | null>(null);

    if (!student) return null;

    const recordedSessions = student.rawSessions || [];

    return (
        <div
            onClick={onClose}
            className="fixed inset-0 z-50 overflow-hidden bg-black/40 backdrop-blur-xs flex items-center sm:items-stretch justify-center sm:justify-end p-3.5 sm:p-0 animate-in fade-in duration-150 cursor-pointer"
        >
            <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-[calc(100vw-1.75rem)] sm:max-w-md bg-white rounded-2xl sm:rounded-none max-h-[86vh] sm:max-h-screen h-auto sm:h-full shadow-xl flex flex-col justify-between border sm:border-t-0 sm:border-l border-neutral-200 animate-in zoom-in-95 sm:slide-in-from-right duration-200 cursor-default overflow-hidden"
            >
                {/* Drawer Header */}
                <div className="px-4 sm:px-5 py-4 border-b border-neutral-200 flex items-center justify-between">
                    <div>
                        <h3 className="text-sm font-bold text-neutral-900">Detail Presensi Siswa</h3>
                        <p className="text-[11px] text-neutral-400 font-mono">Periode {activeMonth.label}</p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1 rounded-md hover:bg-neutral-100 text-neutral-400 hover:text-neutral-700 transition-colors cursor-pointer"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                {/* Drawer Content */}
                <div className="px-4 sm:px-5 py-5 sm:py-6 overflow-y-auto overflow-x-hidden touch-pan-y overscroll-x-none space-y-6 flex-1">
                    {/* Profile Section */}
                    <div className="flex items-center gap-3">
                        <div className="relative h-11 w-11 rounded-full overflow-hidden shrink-0 border border-neutral-200">
                            <Image
                                src={getSafeAvatarUrl(student.avatar, student.name)}
                                alt=""
                                fill
                                unoptimized
                                className="object-cover"
                            />
                        </div>
                        <div className="min-w-0">
                            <h4 className="text-sm font-bold text-neutral-900 truncate">{student.name}</h4>
                            <p className="text-xs text-neutral-500 font-mono mt-0.5">
                                {student.class} • {student.identifier}
                            </p>
                            <p className="text-xs text-neutral-700 font-medium mt-0.5">
                                Bidang: {student.subject}
                            </p>
                        </div>
                    </div>

                    {/* Qualification Status */}
                    <div className="py-3.5 border-y border-neutral-200 flex items-center justify-between text-xs">
                        <div>
                            <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 block">
                                Status Kualifikasi DTP
                            </span>
                            <span className={clsx('font-semibold text-[13px] sm:text-xs block mt-0.5', student.percent === null ? 'text-neutral-500' : student.percent >= 85 ? 'text-neutral-900' : 'text-[#D6001C]')}>
                                {student.percent === null
                                    ? 'Belum Ada Sesi Terlaksana'
                                    : student.percent >= 85
                                        ? 'Memenuhi Standar Kelulusan'
                                        : 'Di Bawah Standar Kelulusan'}
                            </span>
                            <span className="text-xs text-neutral-500 mt-0.5 block">
                                {student.percent === null
                                    ? 'Kehadiran dihitung otomatis saat guru mengisi Jurnal Mengajar di setiap sesi.'
                                    : student.percent >= 85
                                        ? 'Kehadiran telah memenuhi ambang batas minimal DTP (≥85%).'
                                        : 'Kehadiran di bawah 85%. Perlu pemantauan wali kelas & guru.'}
                            </span>
                        </div>
                        <div className="text-right shrink-0 pl-3">
                            <span className={clsx('font-mono font-bold text-xl block', student.percent === null ? 'text-neutral-400' : student.percent >= 85 ? 'text-neutral-900' : 'text-[#D6001C]')}>
                                {student.percent !== null ? `${student.percent}%` : '—'}
                            </span>
                            <span className="text-[11px] text-neutral-500 font-mono">
                                {student.totalSessionsConducted} Sesi
                            </span>
                        </div>
                    </div>

                    {/* Flat 4-Column Metric Strip */}
                    <div>
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 block mb-2">
                            Rekap Sesi Kehadiran (Riil)
                        </span>
                        <div className="grid grid-cols-4 divide-x divide-neutral-200 border-y border-neutral-200 py-3 text-center">
                            <div>
                                <p className="text-lg font-bold font-mono text-neutral-900">{student.stats.hadir}</p>
                                <p className="text-[11px] text-neutral-500 font-medium">Hadir</p>
                            </div>
                            <div>
                                <p className="text-lg font-bold font-mono text-blue-700">{student.stats.izin}</p>
                                <p className="text-[11px] text-neutral-500 font-medium">Izin</p>
                            </div>
                            <div>
                                <p className="text-lg font-bold font-mono text-amber-700">{student.stats.sakit}</p>
                                <p className="text-[11px] text-neutral-500 font-medium">Sakit</p>
                            </div>
                            <div>
                                <p className="text-lg font-bold font-mono text-red-700">{student.stats.alpa}</p>
                                <p className="text-[11px] text-neutral-500 font-medium">Alpa</p>
                            </div>
                        </div>
                    </div>

                    {/* Session Detail List */}
                    <div>
                        <h5 className="text-[11px] font-semibold text-neutral-500 uppercase tracking-wider mb-2">
                            Agenda Sesi {activeMonth.label}
                        </h5>
                        <div className="divide-y divide-neutral-100 border-t border-b border-neutral-200">
                            {recordedSessions.length > 0 ? (
                                recordedSessions.map((ses, idx) => {
                                    const cfg = getStatusConfig(ses.status);
                                    const pId = ses.id_presensi || '';
                                    const chosenSt = newStatusChoice[pId] || 'hadir';
                                    return (
                                        <div key={ses.id_presensi || ses.sesi_id || idx} className="py-3 space-y-2 text-xs">
                                            <div className="flex items-center justify-between gap-2">
                                                <div className="min-w-0">
                                                    <span className="font-semibold text-[13px] sm:text-xs text-neutral-900 block truncate">
                                                        {ses.judul_materi} • S{ses.sesi_ke}
                                                    </span>
                                                    <span className="text-xs text-neutral-500 font-mono">
                                                        {ses.tanggal}
                                                        {ses.is_terlambat ? ` • Terlambat ${ses.menit_terlambat || ''} mnt` : ''}
                                                    </span>
                                                </div>
                                                <div className="flex items-center gap-1.5 text-xs font-medium text-neutral-700 shrink-0">
                                                    <span className={clsx('w-1.5 h-1.5 rounded-full', cfg.dotClass)} />
                                                    <span className={clsx(!ses.status && 'text-neutral-400')}>{cfg.label}</span>
                                                </div>
                                            </div>

                                            {ses.alasan_koreksi && (
                                                <div className="bg-neutral-50/70 border border-neutral-200 rounded-xl p-3 space-y-2.5">
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span className="text-xs font-bold text-neutral-800">
                                                            Pengajuan Koreksi Siswa
                                                        </span>
                                                        <span
                                                            className={clsx(
                                                                'px-2.5 py-0.5 rounded-full text-[11px] font-semibold border bg-white',
                                                                ses.status_koreksi === 'disetujui'
                                                                    ? 'text-emerald-700 border-emerald-300'
                                                                    : ses.status_koreksi === 'ditolak'
                                                                    ? 'text-[#D6001C] border-red-300'
                                                                    : 'text-amber-700 border-amber-300'
                                                            )}
                                                        >
                                                            {ses.status_koreksi === 'disetujui'
                                                                ? 'Disetujui'
                                                                : ses.status_koreksi === 'ditolak'
                                                                ? 'Ditolak'
                                                                : 'Menunggu'}
                                                        </span>
                                                    </div>
                                                    <p className="text-xs text-neutral-700">{ses.alasan_koreksi}</p>
                                                    {ses.tanggapan_koreksi && (
                                                        <p className="text-xs text-neutral-500 italic">
                                                            Tanggapan: {ses.tanggapan_koreksi}
                                                        </p>
                                                    )}

                                                    {canRespondCorrection && onRespondCorrection && pId && (ses.status_koreksi === 'diajukan' || ses.status_koreksi === 'menunggu') && (
                                                        <div className="space-y-2.5 pt-2 border-t border-neutral-200/80">
                                                            <div className="flex items-center gap-2.5">
                                                                <label className="text-xs text-neutral-600 shrink-0 font-medium">Ubah jadi:</label>
                                                                <select
                                                                    value={chosenSt}
                                                                    onChange={(e) =>
                                                                        setNewStatusChoice((prev) => ({
                                                                            ...prev,
                                                                            [pId]: e.target.value as 'hadir' | 'izin' | 'sakit' | 'alfa',
                                                                        }))
                                                                    }
                                                                    className="h-9 sm:h-8 px-2.5 rounded-lg border border-neutral-300 bg-white text-base sm:text-xs font-semibold text-neutral-900"
                                                                >
                                                                    <option value="hadir">Hadir</option>
                                                                    <option value="izin">Izin</option>
                                                                    <option value="sakit">Sakit</option>
                                                                    <option value="alfa">Alpa</option>
                                                                </select>
                                                            </div>
                                                            <input
                                                                type="text"
                                                                placeholder="Catatan tanggapan (opsional)..."
                                                                value={tanggapanNote[pId] || ''}
                                                                onChange={(e) =>
                                                                    setTanggapanNote((prev) => ({ ...prev, [pId]: e.target.value }))
                                                                }
                                                                className="w-full h-9 sm:h-8 px-3 rounded-lg border border-neutral-300 bg-white text-base sm:text-xs text-neutral-900 focus:outline-none focus:border-neutral-900"
                                                            />
                                                            <div className="flex items-center gap-2">
                                                                <button
                                                                    type="button"
                                                                    disabled={submittingId === pId}
                                                                    onClick={async () => {
                                                                        setSubmittingId(pId);
                                                                        try {
                                                                            await onRespondCorrection(pId, {
                                                                                status_koreksi: 'disetujui',
                                                                                status_kehadiran: chosenSt,
                                                                                tanggapan_koreksi: tanggapanNote[pId] || undefined,
                                                                            });
                                                                        } finally {
                                                                            setSubmittingId(null);
                                                                        }
                                                                    }}
                                                                    className="flex-1 h-9 sm:h-8 bg-neutral-900 hover:bg-black text-white rounded-lg text-[13px] sm:text-xs font-semibold cursor-pointer disabled:opacity-50"
                                                                >
                                                                    Setujui
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    disabled={submittingId === pId}
                                                                    onClick={async () => {
                                                                        setSubmittingId(pId);
                                                                        try {
                                                                            await onRespondCorrection(pId, {
                                                                                status_koreksi: 'ditolak',
                                                                                tanggapan_koreksi: tanggapanNote[pId] || undefined,
                                                                            });
                                                                        } finally {
                                                                            setSubmittingId(null);
                                                                        }
                                                                    }}
                                                                    className="flex-1 h-9 sm:h-8 bg-white hover:bg-neutral-100 text-[#D6001C] border border-red-300 rounded-lg text-[13px] sm:text-xs font-semibold cursor-pointer disabled:opacity-50"
                                                                >
                                                                    Tolak
                                                                </button>
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })
                            ) : (
                                activeSessions.map((s, idx) => {
                                    const currentList = student.monthlyStatuses[activeMonth.key] || [null, null, null, null];
                                    const status = currentList[idx];
                                    const cfg = getStatusConfig(status);
                                    return (
                                        <div key={s.id} className="py-3 flex items-center justify-between text-xs">
                                            <div>
                                                <span className="font-semibold text-[13px] sm:text-xs text-neutral-900 block">{s.title} • {s.weekLabel}</span>
                                                <span className="text-xs text-neutral-500 font-mono">{s.shortDate} • 08:00 - 15:00 WIB</span>
                                            </div>
                                            <div className="flex items-center gap-1.5 text-xs font-medium text-neutral-700 shrink-0">
                                                <span className={clsx('w-1.5 h-1.5 rounded-full', cfg.dotClass)} />
                                                <span className={clsx(!status && 'text-neutral-400')}>{cfg.label}</span>
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>
                </div>

                {/* Drawer Footer */}
                <div className="px-5 py-3.5 border-t border-neutral-200 flex items-center justify-between">
                    <span className="text-xs text-neutral-500 font-mono">DTP SMK Telkom Sidoarjo</span>
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-4 py-2 sm:py-1.5 bg-neutral-900 hover:bg-black text-white text-[13px] sm:text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                    >
                        Tutup
                    </button>
                </div>
            </div>
        </div>
    );
}
