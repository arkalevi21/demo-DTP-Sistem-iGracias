'use client';

import React from 'react';
import { CheckCircle2, GraduationCap, X } from 'lucide-react';
import { OpsiMateriItem } from '@/services/sesiBelajarService';

interface JurnalEndClassModalProps {
    isOpen: boolean;
    materiList: OpsiMateriItem[];
    selectedMateriId: string;
    attendanceStats: { hadir: number; izin: number; sakit: number; alfa: number };
    onDecline: () => void;
    onProceedAsesmen: () => void;
}

export function JurnalEndClassModal({
    isOpen,
    materiList,
    selectedMateriId,
    attendanceStats,
    onDecline,
    onProceedAsesmen,
}: JurnalEndClassModalProps) {
    if (!isOpen) return null;

    const selectedMateriTitle =
        materiList.find((m) => String(m.id_materi || m.id) === String(selectedMateriId))?.judul_materi ||
        'Materi Pembelajaran';

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-200">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-[420px] p-4 sm:p-5 border border-neutral-200 space-y-3.5">
                <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-start gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
                            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                        </div>
                        <div className="min-w-0 space-y-0.5">
                            <h3 className="text-sm sm:text-[15px] font-bold text-neutral-900 leading-tight">
                                Jurnal &amp; Kehadiran Tersimpan
                            </h3>
                            <p className="text-xs text-neutral-600 leading-snug">
                                Data kelas berhasil disimpan. Mau lanjut isi asesmen siswa?
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onDecline}
                        className="text-neutral-400 hover:text-neutral-700 p-2 -mr-1 rounded-lg hover:bg-neutral-100 transition-colors shrink-0 cursor-pointer"
                        aria-label="Tutup"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <div className="p-3 bg-neutral-50 rounded-xl border border-neutral-200/80 text-xs space-y-1.5 font-mono">
                    <div className="flex justify-between items-center text-xs gap-2">
                        <span className="text-neutral-500 font-sans">Materi:</span>
                        <span className="font-bold text-neutral-900 font-sans truncate max-w-[220px]">
                            {selectedMateriTitle}
                        </span>
                    </div>
                    <div className="flex justify-between items-center text-xs gap-2">
                        <span className="text-neutral-500 font-sans">Jam Selesai:</span>
                        <span className="font-bold text-neutral-900 font-sans">
                            {new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB
                        </span>
                    </div>
                    <div className="flex justify-between items-center text-xs gap-2">
                        <span className="text-neutral-500 font-sans">Presensi:</span>
                        <span className="font-bold text-neutral-900 font-sans">
                            {attendanceStats.hadir} Hadir, {attendanceStats.izin} Izin, {attendanceStats.sakit} Sakit, {attendanceStats.alfa} Alpa
                        </span>
                    </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-neutral-100">
                    <button
                        type="button"
                        onClick={onDecline}
                        className="h-11 sm:h-9 px-3 text-[13px] sm:text-xs font-semibold text-neutral-800 bg-neutral-100 hover:bg-neutral-200 rounded-xl cursor-pointer transition-colors flex items-center justify-center whitespace-nowrap"
                    >
                        Tidak
                    </button>

                    <button
                        type="button"
                        onClick={onProceedAsesmen}
                        className="h-11 sm:h-9 px-3 text-[13px] sm:text-xs font-bold text-white bg-[#D6001C] hover:bg-[#B50017] rounded-xl cursor-pointer transition-all flex items-center justify-center gap-1.5 shadow-2xs whitespace-nowrap"
                    >
                        <GraduationCap className="w-3.5 h-3.5" />
                        <span>Iya, Isi Asesmen</span>
                    </button>
                </div>
            </div>
        </div>
    );
}
