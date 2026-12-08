'use client';

import { useEffect } from 'react';
import Image from 'next/image';
import { Calculator, Loader2, Save, X } from 'lucide-react';
import { AppUserDTO } from '@/types/api';
import { getSafeAvatarUrl } from '@/utils/imageHelper';

interface PayrollRateDrawerProps {
    isOpen: boolean;
    industryMentors: AppUserDTO[];
    mentorRates: Record<string, number>;
    savingMentorId: string | null;
    onClose: () => void;
    onRateChange: (mentorId: string, rate: number) => void;
    onSaveRate: (mentorId: string) => void;
}

/**
 * Slide-over admin drawer to configure individual session honor rates for industry mentors.
 */
export function PayrollRateDrawer({
    isOpen,
    industryMentors,
    mentorRates,
    savingMentorId,
    onClose,
    onRateChange,
    onSaveRate,
}: PayrollRateDrawerProps) {
    useEffect(() => {
        if (!isOpen) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [isOpen, onClose]);

    if (!isOpen) return null;

    return (
        <div
            className="fixed inset-0 z-50 flex items-center sm:items-stretch justify-center sm:justify-end p-3.5 sm:p-0 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200 overflow-hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Atur Tarif Pengajar Industri"
            onClick={onClose}
        >
            <div
                className="bg-white rounded-2xl sm:rounded-none sm:rounded-l-2xl shadow-2xl w-full max-w-[calc(100vw-1.75rem)] sm:max-w-md max-h-[86vh] sm:max-h-screen h-auto sm:h-full flex flex-col border sm:border-t-0 sm:border-l border-neutral-200 animate-in zoom-in-95 sm:slide-in-from-right duration-200 overflow-hidden"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-neutral-200">
                    <div>
                        <h3 className="text-base font-bold text-neutral-900 flex items-center gap-2">
                            <Calculator className="w-4 h-4 text-[#D6001C]" />
                            <span>Atur Tarif Pengajar Industri</span>
                        </h3>
                        <p className="text-xs text-neutral-500 mt-0.5">
                            Atur tarif honor per pertemuan untuk masing-masing mentor
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1.5 text-neutral-400 hover:text-neutral-700 rounded-lg hover:bg-neutral-100 cursor-pointer transition-colors"
                        aria-label="Tutup panel"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto overflow-x-hidden touch-pan-y overscroll-x-none p-4 sm:p-6 space-y-3">
                    {industryMentors.length === 0 ? (
                        <div className="py-12 text-center text-xs text-neutral-400">
                            Tidak ada data pengajar industri yang terdaftar.
                        </div>
                    ) : (
                        industryMentors.map((mentor) => (
                            <div
                                key={mentor.id}
                                className="p-3.5 rounded-xl border border-neutral-200/90 bg-neutral-50/50 hover:bg-white hover:border-neutral-300 transition-all space-y-2.5"
                            >
                                <div className="flex items-center justify-between gap-3">
                                    <div className="flex items-center gap-2.5 min-w-0">
                                        <div className="relative w-8 h-8 rounded-full overflow-hidden bg-neutral-200 shrink-0 border border-neutral-300/60">
                                            <Image
                                                src={getSafeAvatarUrl(mentor.avatar, mentor.name)}
                                                alt={mentor.name}
                                                fill
                                                className="object-cover"
                                            />
                                        </div>
                                        <div className="min-w-0">
                                            <p className="text-xs font-bold text-neutral-900 truncate">
                                                {mentor.name}
                                            </p>
                                            <p className="text-[11px] text-neutral-400 font-mono truncate">
                                                {mentor.bank || 'BCA'} •{' '}
                                                {mentor.no_rekening || mentor.email || '-'}
                                            </p>
                                        </div>
                                    </div>
                                </div>

                                <div className="flex items-center gap-2 pt-1 border-t border-neutral-200/60">
                                    <div className="relative flex-1">
                                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono font-bold text-neutral-400">
                                            Rp
                                        </span>
                                        <input
                                            type="number"
                                            value={
                                                mentorRates[mentor.id] ??
                                                Number(mentor.tarif_per_sesi ?? 0)
                                            }
                                            onChange={(e) =>
                                                onRateChange(mentor.id, Number(e.target.value))
                                            }
                                            placeholder="0"
                                            step="10000"
                                            min="0"
                                            className="w-full h-8.5 pl-9 pr-3 rounded-lg border border-neutral-300 bg-white text-xs font-mono font-semibold text-neutral-900 focus:outline-none focus:ring-1 focus:ring-neutral-900 focus:border-neutral-900"
                                        />
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => onSaveRate(mentor.id)}
                                        disabled={savingMentorId === mentor.id}
                                        className="h-8.5 px-3.5 bg-neutral-900 hover:bg-black text-white text-xs font-semibold rounded-lg shadow-2xs transition-all active:scale-[0.98] cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5 shrink-0"
                                    >
                                        {savingMentorId === mentor.id ? (
                                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        ) : (
                                            <Save className="w-3.5 h-3.5" />
                                        )}
                                        <span>Simpan</span>
                                    </button>
                                </div>
                            </div>
                        ))
                    )}
                </div>

                <div className="p-4 sm:p-5 border-t border-neutral-200 bg-neutral-50 flex items-center justify-between">
                    <p className="text-[11px] text-neutral-500 max-w-[220px]">
                        Tarif per sesi tersimpan ke profil mentor di backend.
                    </p>
                    <button
                        type="button"
                        onClick={onClose}
                        className="h-9 px-4 bg-neutral-900 hover:bg-black text-white text-xs font-semibold rounded-xl cursor-pointer transition-colors"
                    >
                        Selesai
                    </button>
                </div>
            </div>
        </div>
    );
}
