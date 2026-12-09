'use client';

import React from 'react';
import { Check, GraduationCap, Loader2, X } from 'lucide-react';
import { OpsiMateriItem } from '@/services/sesiBelajarService';

interface JurnalEndClassModalProps {
    isOpen: boolean;
    materiList: OpsiMateriItem[];
    selectedMateriId: string;
    attendanceStats: { hadir: number; izin: number; sakit: number; alfa: number };
    submitting: boolean;
    submittingTarget: 'dashboard' | 'asesmen' | null;
    isRevisionMode?: boolean;
    onClose: () => void;
    onConfirm: (target: 'dashboard' | 'asesmen') => void;
}

/**
 * Dialog konfirmasi akhir sesi KBM dan transisi opsional ke Jurnal Asesmen.
 */
export function JurnalEndClassModal({
    isOpen,
    materiList,
    selectedMateriId,
    attendanceStats,
    submitting,
    submittingTarget,
    isRevisionMode = false,
    onClose,
    onConfirm,
}: JurnalEndClassModalProps) {
    if (!isOpen) return null;

    const selectedMateriTitle =
        materiList.find((m) => String(m.id_materi || m.id) === String(selectedMateriId))?.judul_materi ||
        'Materi Pembelajaran';

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-200">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-[420px] p-4 sm:p-5 border border-neutral-200 space-y-3">
                <div className="flex items-start justify-between gap-2.5">
                    <div className="min-w-0 space-y-0.5">
                        <h3 className="text-sm sm:text-[15px] font-bold text-neutral-900 leading-tight">
                            {isRevisionMode ? 'Kirim Revisi Jurnal KBM' : 'Akhiri Kelas & Simpan Jurnal'}
                        </h3>
                        <p className="text-xs text-neutral-600 leading-snug">
                            {isRevisionMode
                                ? 'Revisi jurnal akan dikirim ke Admin untuk validasi ulang. Lanjut ke penilaian?'
                                : 'Lanjut isi penilaian siswa setelah menyimpan?'}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="text-neutral-400 hover:text-neutral-700 p-2 -mr-1 rounded-lg hover:bg-neutral-100 transition-colors shrink-0 cursor-pointer"
                        aria-label="Tutup"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <div className="p-3 bg-neutral-50 rounded-xl border border-neutral-200/80 text-xs space-y-1.5 font-mono">
                    <div className="flex justify-between items-center text-xs">
                        <span className="text-neutral-500 font-sans">Materi:</span>
                        <span className="font-bold text-neutral-900 font-sans truncate max-w-[210px]">
                            {selectedMateriTitle}
                        </span>
                    </div>
                    <div className="flex justify-between items-center text-xs">
                        <span className="text-neutral-500 font-sans">Jam Selesai:</span>
                        <span className="font-bold text-neutral-900 font-sans">
                            {new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB
                        </span>
                    </div>
                    <div className="flex justify-between items-center text-xs">
                        <span className="text-neutral-500 font-sans">Presensi:</span>
                        <span className="font-bold text-neutral-900 font-sans">
                            {attendanceStats.hadir} Hadir, {attendanceStats.izin} Izin, {attendanceStats.sakit} Sakit, {attendanceStats.alfa} Alfa
                        </span>
                    </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-neutral-100">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <button
                            type="button"
                            onClick={() => onConfirm('dashboard')}
                            disabled={submitting}
                            className="h-11 sm:h-9 px-3 text-[13px] sm:text-xs font-semibold text-neutral-800 bg-neutral-100 hover:bg-neutral-200 rounded-xl cursor-pointer transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-60"
                        >
                            {submitting && submittingTarget === 'dashboard' ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                                <Check className="w-3.5 h-3.5 text-neutral-600" />
                            )}
                            <span>Simpan &amp; Selesai</span>
                        </button>

                        <button
                            type="button"
                            onClick={() => onConfirm('asesmen')}
                            disabled={submitting}
                            className="h-11 sm:h-9 px-3 text-[13px] sm:text-xs font-bold text-white bg-[#D6001C] hover:bg-[#B50017] rounded-xl cursor-pointer transition-all flex items-center justify-center gap-1.5 shadow-2xs whitespace-nowrap disabled:opacity-60"
                        >
                            {submitting && submittingTarget === 'asesmen' ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                                <GraduationCap className="w-3.5 h-3.5" />
                            )}
                            <span>Simpan &amp; Penilaian</span>
                        </button>
                    </div>

                    <button
                        type="button"
                        onClick={onClose}
                        disabled={submitting}
                        className="w-full text-center py-2.5 sm:py-1.5 text-xs font-medium text-neutral-500 hover:text-neutral-800 transition-colors cursor-pointer"
                    >
                        Periksa Kembali
                    </button>
                </div>
            </div>
        </div>
    );
}
