'use client';

import React from 'react';
import { Loader2, Play, X } from 'lucide-react';
import { Material } from '@/types';

interface MentorCheckInModalProps {
    isOpen: boolean;
    roleLabel: string;
    mentorName: string;
    mentorBidang: string;
    scheduleText: string;
    materials: Material[];
    selectedMaterialId: string;
    onSelectMaterialId: (id: string) => void;
    isCheckingIn: boolean;
    errorMessage?: string | null;
    onClose: () => void;
    onConfirm: () => void;
}

/**
 * Dialog konfirmasi Check-In kelas yang ringkas, kontras tinggi, dan mudah dipahami lintas usia.
 */
export function MentorCheckInModal({
    isOpen,
    roleLabel,
    mentorName,
    mentorBidang,
    scheduleText,
    materials,
    selectedMaterialId,
    onSelectMaterialId,
    isCheckingIn,
    errorMessage,
    onClose,
    onConfirm,
}: MentorCheckInModalProps) {
    if (!isOpen) return null;

    return (
        <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4 animate-in fade-in duration-150"
            onClick={() => {
                if (!isCheckingIn) onClose();
            }}
        >
            <div
                className="bg-white rounded-t-3xl sm:rounded-2xl max-w-md w-full p-5 sm:p-6 shadow-2xl border-t sm:border border-neutral-200 space-y-4 max-h-[92vh] overflow-y-auto animate-in slide-in-from-bottom sm:slide-in-from-bottom-0 duration-200"
                role="dialog"
                aria-modal="true"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="w-10 h-1 rounded-full bg-neutral-300 mx-auto -mt-1 mb-1 sm:hidden" />

                <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-red-50 text-[#D6001C] flex items-center justify-center shrink-0">
                            <Play className="w-4 h-4 fill-current" />
                        </div>
                        <div>
                            <h3 className="font-extrabold text-neutral-900 text-base">Mulai Kelas</h3>
                            <p className="text-xs text-neutral-600">Catat jam masuk &amp; buka presensi</p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={isCheckingIn}
                        className="text-neutral-500 hover:text-neutral-800 p-1.5 rounded-lg hover:bg-neutral-100 transition-colors cursor-pointer disabled:opacity-50"
                        aria-label="Tutup dialog"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <div className="p-3.5 bg-neutral-50 rounded-xl border border-neutral-200 text-xs space-y-2">
                    <div className="flex justify-between items-center gap-2">
                        <span className="text-neutral-600">{roleLabel}:</span>
                        <span className="font-bold text-neutral-900 text-right">{mentorName}</span>
                    </div>
                    <div className="flex justify-between items-center gap-2">
                        <span className="text-neutral-600">Bidang:</span>
                        <span className="font-bold text-neutral-900 text-right">{mentorBidang}</span>
                    </div>
                    <div className="flex justify-between items-center gap-2">
                        <span className="text-neutral-600">Jadwal:</span>
                        <span className="font-bold text-neutral-900 text-right">{scheduleText}</span>
                    </div>
                    <div className="flex justify-between items-center gap-2">
                        <span className="text-neutral-600">Waktu Mulai:</span>
                        <span className="font-mono font-bold text-[#D6001C]">
                            {new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB
                        </span>
                    </div>
                </div>

                <div className="space-y-1.5">
                    <label className="text-xs font-bold text-neutral-800 block">
                        Materi Sesi Ini:
                    </label>
                    {materials.length > 0 ? (
                        <select
                            value={selectedMaterialId || materials[0]?.id || ''}
                            onChange={(e) => onSelectMaterialId(e.target.value)}
                            className="w-full text-xs sm:text-sm font-medium text-neutral-900 bg-white border border-neutral-300 rounded-xl px-3 py-2.5 focus:outline-hidden focus:border-[#D6001C]"
                        >
                            {materials.map((m) => (
                                <option key={m.id} value={m.id}>
                                    {m.title}
                                </option>
                            ))}
                        </select>
                    ) : (
                        <p className="text-xs text-neutral-600 p-3 bg-neutral-50 rounded-xl border border-neutral-200">
                            Belum ada materi. Topik bisa diisi di halaman Jurnal.
                        </p>
                    )}
                </div>

                {errorMessage && (
                    <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-[#D6001C] font-medium">
                        {errorMessage}
                    </div>
                )}

                <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-neutral-100">
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={isCheckingIn}
                        className="px-4 py-2.5 text-xs font-semibold text-neutral-700 hover:text-neutral-900 bg-white border border-neutral-300 rounded-xl transition-all cursor-pointer disabled:opacity-50"
                    >
                        Batal
                    </button>
                    <button
                        type="button"
                        onClick={onConfirm}
                        disabled={isCheckingIn}
                        className="flex-1 sm:flex-initial px-5 py-2.5 text-xs font-bold text-white bg-[#D6001C] hover:bg-[#B50018] active:scale-[0.98] rounded-xl transition-all shadow-2xs inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                    >
                        {isCheckingIn && <Loader2 className="w-4 h-4 animate-spin" />}
                        <span>Mulai Kelas</span>
                    </button>
                </div>
            </div>
        </div>
    );
}
