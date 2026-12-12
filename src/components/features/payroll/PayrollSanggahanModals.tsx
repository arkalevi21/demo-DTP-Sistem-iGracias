'use client';

import React, { useRef } from 'react';
import {
    AlertCircle,
    Check,
    ExternalLink,
    FileText,
    Loader2,
    Upload,
    X,
} from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { FormNotice } from '@/components/ui/Toast';
import { PayrollItem } from '@/types';
import { PROOF_UPLOAD_EXTENSIONS, validateUploadFile } from '@/utils/fileValidation';

export interface SanggahanModalState {
    isOpen: boolean;
    item: PayrollItem | null;
    catatan: string;
    buktiFile: File | null;
    buktiPreview: string | null;
    isSubmitting: boolean;
    error?: string | null;
}

export interface AdminSanggahanModalState {
    isOpen: boolean;
    item: PayrollItem | null;
    penyesuaianSesi: number;
    tanggapanAdmin: string;
    isSubmitting: boolean;
    error?: string | null;
}

interface PayrollSanggahanModalProps {
    sanggahanModal: SanggahanModalState;
    setSanggahanModal: React.Dispatch<React.SetStateAction<SanggahanModalState>>;
    selectedMonth: string;
    onSubmit: () => void;
}

/**
 * Dialog allowing industry mentors to submit session count disputes with optional supporting proof.
 */
export function PayrollSanggahanModal({
    sanggahanModal,
    setSanggahanModal,
    selectedMonth,
    onSubmit,
}: PayrollSanggahanModalProps) {
    const fileInputRef = useRef<HTMLInputElement>(null);
    const item = sanggahanModal.item;

    const handleClose = () => {
        if (sanggahanModal.isSubmitting) return;
        setSanggahanModal({
            isOpen: false,
            item: null,
            catatan: '',
            buktiFile: null,
            buktiPreview: null,
            isSubmitting: false,
            error: null,
        });
    };

    return (
        <Modal
            isOpen={sanggahanModal.isOpen && Boolean(item)}
            onClose={handleClose}
            title="Sanggahan Kehadiran Sesi"
            description={`Periode: ${selectedMonth}`}
            size="sm"
            footer={
                <div className="grid grid-cols-2 gap-2 w-full">
                    <button
                        type="button"
                        onClick={handleClose}
                        disabled={sanggahanModal.isSubmitting}
                        className="h-10 sm:h-9 px-3 rounded-xl text-[13px] sm:text-xs font-semibold text-neutral-600 bg-neutral-100 hover:bg-neutral-200 cursor-pointer transition-colors text-center disabled:opacity-50"
                    >
                        Batal
                    </button>
                    <button
                        type="button"
                        onClick={onSubmit}
                        disabled={sanggahanModal.isSubmitting}
                        className="inline-flex items-center justify-center gap-1.5 h-10 sm:h-9 px-4 rounded-xl bg-neutral-900 hover:bg-black text-white text-[13px] sm:text-xs font-semibold shadow-2xs transition-all cursor-pointer disabled:opacity-50"
                    >
                        {sanggahanModal.isSubmitting ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                            <AlertCircle className="w-3.5 h-3.5" />
                        )}
                        <span>{sanggahanModal.isSubmitting ? 'Mengirim...' : 'Kirim Sanggahan'}</span>
                    </button>
                </div>
            }
        >
            {item && (
                <div className="space-y-4">
                    {sanggahanModal.error && (
                        <FormNotice variant="error">{sanggahanModal.error}</FormNotice>
                    )}
                    <div className="p-3 bg-neutral-50 rounded-xl border border-neutral-200/80 space-y-1.5 text-xs">
                        <div className="flex justify-between">
                            <span className="text-neutral-500">Pengajar:</span>
                            <span className="font-bold text-neutral-900">{item.mentor}</span>
                        </div>
                        <div className="flex justify-between">
                            <span className="text-neutral-500">Sesi Terhitung Sistem:</span>
                            <span className="font-mono font-bold text-neutral-900">
                                {item.sessions} Sesi
                            </span>
                        </div>
                        <div className="flex justify-between">
                            <span className="text-neutral-500">Tarif per Sesi:</span>
                            <span className="font-mono font-semibold text-neutral-800">
                                Rp {(item.nominal_tarif_dasar || 0).toLocaleString('id-ID')}
                            </span>
                        </div>
                        {item.tanggapan_admin_sanggahan && (
                            <div className="pt-2 border-t border-neutral-200 text-xs text-neutral-700">
                                <span className="font-semibold text-neutral-900">
                                    Tanggapan Admin Sebelumnya:
                                </span>{' '}
                                {item.tanggapan_admin_sanggahan}
                            </div>
                        )}
                    </div>

                    <div>
                        <label className="block text-xs font-bold text-neutral-800 mb-1.5">
                            Catatan Sanggahan / Koreksi Presensi <span className="text-red-500">*</span>
                        </label>
                        <textarea
                            rows={4}
                            value={sanggahanModal.catatan}
                            onChange={(e) =>
                                setSanggahanModal((prev) => ({
                                    ...prev,
                                    catatan: e.target.value,
                                    error: null,
                                }))
                            }
                            placeholder="Jelaskan ketidaksesuaian jumlah sesi mengajar yang terlaksana di bulan ini..."
                            className={`w-full p-3 rounded-xl border text-base sm:text-xs text-neutral-900 focus:outline-hidden placeholder:text-neutral-400 resize-none ${
                                sanggahanModal.error?.includes('Catatan')
                                    ? 'border-red-500 focus:border-red-600'
                                    : 'border-neutral-300 focus:border-neutral-900'
                            }`}
                        />
                        <p className="text-xs text-neutral-500 mt-1">
                            Sanggahan ini akan langsung diteruskan ke Admin DTP untuk diverifikasi
                            dengan logbook &amp; jurnal KBM.
                        </p>
                    </div>

                    <div>
                        <label className="block text-xs font-bold text-neutral-800 mb-1.5">
                            Lampiran Bukti Pendukung (Foto / Dokumen Presensi)
                        </label>
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/png,image/jpeg,image/jpg,application/pdf"
                            onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) {
                                    const fileErr = validateUploadFile(file, {
                                        allowedExtensions: PROOF_UPLOAD_EXTENSIONS,
                                        maxSizeMb: 5,
                                        label: 'Bukti pendukung',
                                    });
                                    if (fileErr) {
                                        setSanggahanModal((prev) => ({
                                            ...prev,
                                            error: fileErr,
                                        }));
                                        e.target.value = '';
                                        return;
                                    }
                                    if (sanggahanModal.buktiPreview?.startsWith('blob:')) {
                                        URL.revokeObjectURL(sanggahanModal.buktiPreview);
                                    }
                                    setSanggahanModal((prev) => ({
                                        ...prev,
                                        buktiFile: file,
                                        buktiPreview: URL.createObjectURL(file),
                                        error: null,
                                    }));
                                }
                            }}
                            className="hidden"
                        />
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                className="h-9 sm:h-8 px-3 bg-neutral-50 hover:bg-neutral-100 border border-neutral-200 text-neutral-700 text-xs font-medium rounded-lg inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                            >
                                <Upload className="w-3.5 h-3.5 text-neutral-500" />
                                <span>
                                    {sanggahanModal.buktiFile
                                        ? 'Ganti Berkas Bukti'
                                        : 'Unggah Bukti Sanggahan'}
                                </span>
                            </button>
                            {sanggahanModal.buktiFile && (
                                <div className="flex items-center gap-1.5 text-xs text-neutral-700 bg-neutral-100 px-2.5 py-1 rounded-lg">
                                    <FileText className="w-3.5 h-3.5 text-neutral-500" />
                                    <span className="font-mono text-xs truncate max-w-[180px]">
                                        {sanggahanModal.buktiFile.name}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setSanggahanModal((prev) => ({
                                                ...prev,
                                                buktiFile: null,
                                                buktiPreview: null,
                                            }));
                                            if (fileInputRef.current) {
                                                fileInputRef.current.value = '';
                                            }
                                        }}
                                        className="p-0.5 text-neutral-400 hover:text-red-600 cursor-pointer"
                                        title="Hapus berkas"
                                    >
                                        <X className="w-3 h-3" />
                                    </button>
                                </div>
                            )}
                        </div>
                        <p className="text-[11px] text-neutral-500 mt-1.5">
                            Lampirkan foto lembar presensi manual, surat izin, atau dokumentasi kelas
                            pengganti (JPG, PNG, atau PDF, maks. 5 MB).
                        </p>
                    </div>
                </div>
            )}
        </Modal>
    );
}

interface PayrollAdminSanggahanModalProps {
    adminSanggahanModal: AdminSanggahanModalState;
    setAdminSanggahanModal: React.Dispatch<React.SetStateAction<AdminSanggahanModalState>>;
    onResolve: (status: 'disetujui' | 'ditolak') => void;
}

/**
 * Admin review modal for approving or rejecting mentor session disputes and adjusting session totals.
 */
export function PayrollAdminSanggahanModal({
    adminSanggahanModal,
    setAdminSanggahanModal,
    onResolve,
}: PayrollAdminSanggahanModalProps) {
    const item = adminSanggahanModal.item;

    const handleClose = () => {
        if (adminSanggahanModal.isSubmitting) return;
        setAdminSanggahanModal({
            isOpen: false,
            item: null,
            penyesuaianSesi: 0,
            tanggapanAdmin: '',
            isSubmitting: false,
        });
    };

    return (
        <Modal
            isOpen={adminSanggahanModal.isOpen && Boolean(item)}
            onClose={handleClose}
            title="Tinjau Sanggahan Kehadiran"
            description={item ? `Pengajar: ${item.mentor}` : undefined}
            size="sm"
            footer={
                <div className="grid grid-cols-2 gap-2 w-full">
                    <button
                        type="button"
                        onClick={() => onResolve('ditolak')}
                        disabled={adminSanggahanModal.isSubmitting}
                        className="inline-flex items-center justify-center gap-1.5 h-10 sm:h-9 px-3 rounded-xl border border-red-300 bg-white hover:bg-neutral-50 text-[#D6001C] text-[13px] sm:text-xs font-semibold cursor-pointer transition-colors disabled:opacity-50"
                    >
                        <X className="w-3.5 h-3.5" />
                        <span>Tolak Sanggahan</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => onResolve('disetujui')}
                        disabled={adminSanggahanModal.isSubmitting}
                        className="inline-flex items-center justify-center gap-1.5 h-10 sm:h-9 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[13px] sm:text-xs font-semibold shadow-2xs cursor-pointer transition-colors disabled:opacity-50"
                    >
                        {adminSanggahanModal.isSubmitting ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                            <Check className="w-3.5 h-3.5" />
                        )}
                        <span>Setujui &amp; Sesuaikan</span>
                    </button>
                </div>
            }
        >
            {item && (
                <div className="space-y-4">
                    {adminSanggahanModal.error && (
                        <FormNotice variant="error">{adminSanggahanModal.error}</FormNotice>
                    )}
                    <div className="p-3 bg-neutral-50 rounded-xl border border-neutral-200 space-y-2 text-xs">
                        <div className="flex justify-between items-center text-xs text-neutral-900 font-semibold">
                            <span>Catatan dari Pengajar Industri:</span>
                            {item.tanggal_sanggahan && (
                                <span className="font-mono text-neutral-500">
                                    {String(item.tanggal_sanggahan).slice(0, 16)}
                                </span>
                            )}
                        </div>
                        <p className="text-neutral-800 bg-white p-2.5 rounded-lg border border-neutral-200 font-medium leading-relaxed">
                            {item.catatan_sanggahan || 'Tidak ada catatan sanggahan khusus.'}
                        </p>
                        <div className="flex justify-between text-xs text-neutral-600 pt-1">
                            <span>
                                Sesi Awal Tercatat:{' '}
                                <strong className="text-neutral-900 font-mono">
                                    {item.sessions} Sesi
                                </strong>
                            </span>
                            <span>
                                Tarif Dasar:{' '}
                                <strong className="text-neutral-900 font-mono">
                                    Rp {(item.nominal_tarif_dasar || 0).toLocaleString('id-ID')}
                                </strong>
                            </span>
                        </div>
                        {item.bukti_sanggahan_url && (
                            <div className="pt-2 border-t border-neutral-200 flex items-center justify-between text-xs">
                                <span className="text-neutral-800 font-semibold">
                                    Bukti Lampiran Pengajar:
                                </span>
                                <a
                                    href={item.bukti_sanggahan_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-xs font-bold text-[#D6001C] hover:underline inline-flex items-center gap-1"
                                >
                                    <FileText className="w-3.5 h-3.5" />
                                    <span>Buka Dokumen Bukti</span>
                                    <ExternalLink className="w-3 h-3" />
                                </a>
                            </div>
                        )}
                    </div>

                    <div className="space-y-3">
                        <div>
                            <label className="block text-xs font-bold text-neutral-800 mb-1">
                                Penyesuaian Total Sesi Mengajar (Jika Disetujui)
                            </label>
                            <div className="flex flex-wrap items-center gap-2">
                                <input
                                    type="number"
                                    min="0"
                                    max="50"
                                    value={adminSanggahanModal.penyesuaianSesi}
                                    onChange={(e) =>
                                        setAdminSanggahanModal((prev) => ({
                                            ...prev,
                                            penyesuaianSesi: Number(e.target.value),
                                            error: null,
                                        }))
                                    }
                                    className="w-24 h-10 sm:h-9 px-3 rounded-lg border border-neutral-300 text-base sm:text-xs font-mono font-bold text-neutral-900 focus:outline-hidden focus:border-neutral-900"
                                />
                                <span className="text-xs text-neutral-600">Sesi Pertemuan</span>
                                <div className="ml-auto text-right text-xs">
                                    <span className="text-neutral-500">Total Baru: </span>
                                    <span className="font-mono font-bold text-neutral-900">
                                        Rp{' '}
                                        {(
                                            Math.max(0, Number(adminSanggahanModal.penyesuaianSesi) || 0) *
                                            (item.nominal_tarif_dasar || 0)
                                        ).toLocaleString('id-ID')}
                                    </span>
                                </div>
                            </div>
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-neutral-800 mb-1">
                                Catatan Tanggapan Admin (Opsional)
                            </label>
                            <textarea
                                rows={2}
                                value={adminSanggahanModal.tanggapanAdmin}
                                onChange={(e) =>
                                    setAdminSanggahanModal((prev) => ({
                                        ...prev,
                                        tanggapanAdmin: e.target.value,
                                    }))
                                }
                                placeholder="Berikan alasan persetujuan atau penolakan sanggahan..."
                                className="w-full p-2.5 rounded-xl border border-neutral-300 text-base sm:text-xs text-neutral-900 focus:outline-hidden focus:border-neutral-900 placeholder:text-neutral-400 resize-none"
                            />
                        </div>
                    </div>
                </div>
            )}
        </Modal>
    );
}
