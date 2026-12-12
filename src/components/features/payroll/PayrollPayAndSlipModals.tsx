'use client';

import React, { useRef } from 'react';
import Image from 'next/image';
import {
    AlertCircle,
    CheckCircle2,
    ExternalLink,
    FileCheck,
    FileText,
    Loader2,
    Printer,
    ShieldCheck,
    Upload,
    X,
} from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { FormNotice } from '@/components/ui/Toast';
import { getStorageUrl } from '@/services/apiClient';
import { PayrollItem } from '@/types';

export interface PayModalState {
    isOpen: boolean;
    item: PayrollItem | null;
    file: File | null;
    filePreview: string | null;
    refNo: string;
    transferDate: string;
    paymentNotes: string;
    isSubmitting: boolean;
    error?: string | null;
}

interface PayrollPayModalProps {
    payModal: PayModalState;
    setPayModal: React.Dispatch<React.SetStateAction<PayModalState>>;
    onClose: () => void;
    onFileSelect: (e: React.ChangeEvent<HTMLInputElement>) => void;
    onConfirmPayment: () => void;
}

/**
 * Modal for admins to upload transfer proof and settle a mentor's payroll row.
 */
export function PayrollPayModal({
    payModal,
    setPayModal,
    onClose,
    onFileSelect,
    onConfirmPayment,
}: PayrollPayModalProps) {
    const fileInputRef = useRef<HTMLInputElement>(null);
    const item = payModal.item;

    const totalHonor = item
        ? item.total_honor ?? item.total ?? item.sessions * (item.nominal_tarif_dasar || 0)
        : 0;

    return (
        <Modal
            isOpen={payModal.isOpen && Boolean(item)}
            onClose={() => {
                if (!payModal.isSubmitting) onClose();
            }}
            title="Selesaikan Pembayaran Honorarium"
            description="Unggah bukti transfer bank untuk menyelesaikan pembayaran."
            size="sm"
            footer={
                <div className="grid grid-cols-2 gap-2 w-full">
                    <button
                        type="button"
                        disabled={payModal.isSubmitting}
                        onClick={onClose}
                        className="h-9 px-3 rounded-xl text-xs font-semibold text-neutral-600 bg-neutral-100 hover:bg-neutral-200 cursor-pointer transition-colors text-center disabled:opacity-50"
                    >
                        Batal
                    </button>
                    <button
                        type="button"
                        onClick={onConfirmPayment}
                        disabled={payModal.isSubmitting}
                        className="inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-2xs transition-all cursor-pointer disabled:opacity-50"
                    >
                        {payModal.isSubmitting ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                        )}
                        <span>{payModal.isSubmitting ? 'Mengunggah...' : 'Konfirmasi Bayar'}</span>
                    </button>
                </div>
            }
        >
            {item && (
                <div className="space-y-4">
                    {payModal.error && (
                        <FormNotice variant="error">{payModal.error}</FormNotice>
                    )}
                    <div className="divide-y divide-neutral-100 py-1 text-xs">
                        <div className="flex justify-between py-1.5">
                            <span className="text-neutral-500">Penerima Honor:</span>
                            <span className="font-bold text-neutral-900">{item.mentor}</span>
                        </div>
                        <div className="flex justify-between py-1.5">
                            <span className="text-neutral-500">Jumlah Sesi:</span>
                            <span className="font-mono font-semibold text-neutral-900">
                                {item.sessions} Sesi
                            </span>
                        </div>
                        <div className="flex justify-between py-1.5">
                            <span className="text-neutral-500">Rekening Tujuan:</span>
                            <span className="font-mono text-neutral-700">
                                {item.bank || 'BCA'} - {item.rekening || 'Transfer'}
                            </span>
                        </div>
                        <div className="py-2 flex justify-between font-bold text-neutral-900">
                            <span>Nominal Transfer:</span>
                            <span className="text-[#D6001C] font-mono text-sm">
                                Rp {totalHonor.toLocaleString('id-ID')}
                            </span>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs pt-1 border-t border-neutral-100">
                        <div>
                            <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
                                No. Referensi Bank (Opsional)
                            </label>
                            <input
                                type="text"
                                value={payModal.refNo}
                                onChange={(e) =>
                                    setPayModal((prev) => ({ ...prev, refNo: e.target.value }))
                                }
                                placeholder="Contoh: TRX-BCA-202611-098"
                                className="w-full h-8 px-2.5 rounded-lg border border-neutral-300 text-xs font-mono focus:outline-hidden focus:border-neutral-900"
                            />
                        </div>
                        <div>
                            <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
                                Tanggal Transfer <span className="text-[#D6001C]">*</span>
                            </label>
                            <input
                                type="date"
                                value={payModal.transferDate}
                                onChange={(e) =>
                                    setPayModal((prev) => ({
                                        ...prev,
                                        transferDate: e.target.value,
                                        error: null,
                                    }))
                                }
                                className={`w-full h-8 px-2.5 rounded-lg border text-xs font-mono focus:outline-hidden ${
                                    payModal.error?.includes('Tanggal')
                                        ? 'border-[#D6001C] focus:border-[#D6001C]'
                                        : 'border-neutral-300 focus:border-neutral-900'
                                }`}
                            />
                        </div>
                        <div className="sm:col-span-2">
                            <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
                                Catatan Pembayaran (Opsional)
                            </label>
                            <input
                                type="text"
                                value={payModal.paymentNotes}
                                onChange={(e) =>
                                    setPayModal((prev) => ({
                                        ...prev,
                                        paymentNotes: e.target.value,
                                    }))
                                }
                                placeholder="Berita transfer / keterangan kas sekolah"
                                className="w-full h-8 px-2.5 rounded-lg border border-neutral-300 text-xs focus:outline-hidden focus:border-neutral-900"
                            />
                        </div>
                    </div>

                    <div className="space-y-2">
                        <label className="block text-xs font-bold text-neutral-700">
                            Berkas Bukti Transfer Bank <span className="text-red-500">*</span>
                        </label>

                        <input
                            type="file"
                            ref={fileInputRef}
                            accept="image/jpeg,image/png,image/jpg,application/pdf"
                            onChange={onFileSelect}
                            className="hidden"
                        />

                        {payModal.file ? (
                            <div className="p-3 border border-neutral-200 rounded-xl bg-neutral-50 space-y-2">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2 min-w-0">
                                        <FileCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                                        <span className="text-xs font-semibold text-neutral-900 truncate">
                                            {payModal.file.name}
                                        </span>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setPayModal((prev) => ({
                                                ...prev,
                                                file: null,
                                                filePreview: null,
                                            }));
                                            if (fileInputRef.current) fileInputRef.current.value = '';
                                        }}
                                        className="p-1 text-neutral-400 hover:text-neutral-700 rounded hover:bg-neutral-200/60 cursor-pointer"
                                    >
                                        <X className="w-3.5 h-3.5" />
                                    </button>
                                </div>
                                {payModal.filePreview && (
                                    <div className="relative w-full h-36 rounded-lg overflow-hidden border border-neutral-200 bg-black/5">
                                        <Image
                                            src={payModal.filePreview}
                                            alt="Preview Bukti Transfer"
                                            fill
                                            unoptimized
                                            className="object-contain"
                                        />
                                    </div>
                                )}
                                <p className="text-[10px] text-neutral-400 font-mono">
                                    Ukuran: {(payModal.file.size / 1024 / 1024).toFixed(2)} MB
                                </p>
                            </div>
                        ) : (
                            <div
                                onClick={() => fileInputRef.current?.click()}
                                className={`border-2 border-dashed rounded-xl p-5 sm:p-6 text-center cursor-pointer transition-colors ${
                                    payModal.error?.includes('bukti') || payModal.error?.includes('Format') || payModal.error?.includes('Ukuran')
                                        ? 'border-[#D6001C] bg-neutral-50/60'
                                        : 'border-neutral-200 hover:border-neutral-400 bg-neutral-50/50'
                                }`}
                            >
                                <Upload className="w-6 h-6 text-neutral-400 mx-auto mb-2" />
                                <p className="text-xs font-semibold text-neutral-700">
                                    Klik untuk memilih berkas bukti transfer
                                </p>
                                <p className="text-[10px] text-neutral-400 mt-1">
                                    Format: JPG, JPEG, PNG, atau PDF (Maks. 5 MB)
                                </p>
                            </div>
                        )}
                    </div>
                </div>
            )}
        </Modal>
    );
}

interface PayrollPreviewProofModalProps {
    isOpen: boolean;
    item: PayrollItem | null;
    selectedMonth: string;
    onClose: () => void;
    onReplaceProof: (item: PayrollItem) => void;
}

/**
 * Modal for viewing uploaded bank transfer proof (image or PDF) and transaction metadata.
 */
export function PayrollPreviewProofModal({
    isOpen,
    item,
    selectedMonth,
    onClose,
    onReplaceProof,
}: PayrollPreviewProofModalProps) {
    const fullUrl = item?.bukti_transfer_url ? getStorageUrl(item.bukti_transfer_url) : '';
    const isPdf = Boolean(item?.bukti_transfer_url?.toLowerCase().endsWith('.pdf'));

    return (
        <Modal
            isOpen={isOpen && Boolean(item)}
            onClose={onClose}
            title="Bukti Transfer Honorarium"
            description={item ? `Pengajar: ${item.mentor} • Periode ${selectedMonth}` : undefined}
            size="md"
        >
            {item?.bukti_transfer_url ? (
                <div className="space-y-3">
                    <div className="relative w-full h-64 sm:h-80 rounded-xl overflow-hidden border border-neutral-200 bg-neutral-100 flex items-center justify-center">
                        {isPdf ? (
                            <div className="text-center p-6 space-y-3">
                                <FileText className="w-12 h-12 text-neutral-400 mx-auto" />
                                <p className="text-xs font-semibold text-neutral-700">
                                    Berkas Bukti Transfer (PDF)
                                </p>
                                <a
                                    href={fullUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 h-8 px-3.5 bg-neutral-900 hover:bg-neutral-800 text-white rounded-lg text-xs font-semibold cursor-pointer"
                                >
                                    <span>Buka Dokumen PDF</span>
                                    <ExternalLink className="w-3.5 h-3.5" />
                                </a>
                            </div>
                        ) : (
                            <Image
                                src={fullUrl}
                                alt="Bukti Transfer"
                                fill
                                unoptimized={fullUrl.startsWith('data:') || fullUrl.startsWith('blob:')}
                                className="object-contain"
                            />
                        )}
                    </div>

                    <div className="flex items-center justify-between pt-1">
                        <a
                            href={fullUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs text-neutral-600 hover:text-neutral-900 underline font-semibold"
                        >
                            <span>Buka di tab baru</span>
                            <ExternalLink className="w-3 h-3" />
                        </a>
                        <button
                            type="button"
                            onClick={() => onReplaceProof(item)}
                            className="inline-flex items-center gap-1 h-8 px-3 rounded-lg border border-neutral-200 hover:bg-neutral-50 text-neutral-700 text-xs font-medium cursor-pointer"
                        >
                            <Upload className="w-3 h-3" />
                            <span>Unggah Bukti Baru</span>
                        </button>
                    </div>

                    {(item.nomor_referensi_bank || item.tanggal_transfer) && (
                        <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200 text-xs space-y-1.5 font-mono">
                            {item.nomor_referensi_bank && (
                                <div className="flex justify-between items-center">
                                    <span className="text-neutral-500 font-sans">No. Ref Bank:</span>
                                    <span className="font-bold text-neutral-900">
                                        {item.nomor_referensi_bank}
                                    </span>
                                </div>
                            )}
                            {item.tanggal_transfer && (
                                <div className="flex justify-between items-center">
                                    <span className="text-neutral-500 font-sans">
                                        Tanggal Transfer:
                                    </span>
                                    <span className="text-neutral-800 font-semibold">
                                        {item.tanggal_transfer}
                                    </span>
                                </div>
                            )}
                            {item.catatan_pembayaran && (
                                <div className="pt-1 border-t border-neutral-200/60 text-[11px] font-sans text-neutral-600">
                                    <span className="font-semibold text-neutral-700">Catatan:</span>{' '}
                                    {item.catatan_pembayaran}
                                </div>
                            )}
                        </div>
                    )}
                </div>
            ) : (
                <div className="py-8 text-center text-xs text-neutral-400">
                    Berkas bukti transfer belum diunggah untuk baris payroll ini.
                </div>
            )}
        </Modal>
    );
}

interface PayrollSlipModalProps {
    activeSlip: PayrollItem | null;
    monthCode: string;
    isAdmin: boolean;
    onClose: () => void;
    onOpenSanggahan: (item: PayrollItem) => void;
}

/**
 * Print-ready honorarium slip modal for mentors and administrators.
 */
export function PayrollSlipModal({
    activeSlip,
    monthCode,
    isAdmin,
    onClose,
    onOpenSanggahan,
}: PayrollSlipModalProps) {
    const totalHonor = activeSlip
        ? activeSlip.total_honor ??
          activeSlip.total ??
          activeSlip.sessions * (activeSlip.nominal_tarif_dasar || 0)
        : 0;

    return (
        <Modal
            isOpen={Boolean(activeSlip)}
            onClose={onClose}
            title="Slip Pembayaran Honorarium"
            description={
                activeSlip
                    ? `REF: SLIP/DTP/${monthCode}/${String(activeSlip.id).slice(0, 6)}`
                    : undefined
            }
            size="md"
            footer={
                activeSlip && (
                    <div className="flex gap-2 w-full">
                        {!isAdmin && (activeSlip.sessions > 0 || totalHonor > 0) && (
                            <button
                                type="button"
                                onClick={() => {
                                    onClose();
                                    onOpenSanggahan(activeSlip);
                                }}
                                className="h-10 sm:h-9 px-3.5 bg-white text-amber-700 border border-amber-300 font-semibold rounded-xl text-xs hover:bg-neutral-50 flex items-center justify-center gap-1.5 cursor-pointer transition-colors shrink-0"
                                title="Ajukan Sanggahan Sesi"
                            >
                                <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
                                <span>Sanggahan</span>
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={onClose}
                            className="flex-1 h-10 sm:h-9 bg-neutral-100 text-neutral-700 font-semibold rounded-xl text-xs hover:bg-neutral-200 cursor-pointer transition-colors"
                        >
                            Tutup
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                void (async () => {
                                    const { default: confetti } = await import('canvas-confetti');
                                    confetti({
                                        particleCount: 50,
                                        spread: 50,
                                        origin: { y: 0.7 },
                                    });
                                })();
                                window.print();
                            }}
                            className="flex-1 h-10 sm:h-9 bg-neutral-900 text-white font-semibold rounded-xl text-xs hover:bg-neutral-800 flex items-center justify-center gap-1.5 shadow-2xs cursor-pointer transition-colors"
                        >
                            <Printer className="h-3.5 w-3.5" />
                            <span>Cetak Slip</span>
                        </button>
                    </div>
                )
            }
        >
            {activeSlip && (
                <div className="space-y-4">
                    <div className="flex items-center gap-3 pb-3 border-b border-neutral-200">
                        <div className="relative h-10 w-10 shrink-0">
                            <Image
                                src="/logo-telkom.png"
                                alt="SMK Telkom"
                                fill
                                sizes="40px"
                                className="object-contain"
                            />
                        </div>
                        <div>
                            <h4 className="font-extrabold text-xs text-neutral-900 uppercase tracking-tight">
                                SMK Telkom Sidoarjo
                            </h4>
                            <p className="text-[11px] text-neutral-500">
                                Bukti Pembayaran Honor Mengajar DTP
                            </p>
                        </div>
                    </div>

                    <div className="space-y-3.5">
                        <div className="grid grid-cols-2 gap-3 p-3 bg-neutral-50 rounded-xl border border-neutral-100 text-xs">
                            <div>
                                <p className="text-[10px] text-neutral-400 uppercase font-semibold">
                                    Nama Penerima
                                </p>
                                <p className="font-bold text-neutral-900 truncate">
                                    {activeSlip.mentor}
                                </p>
                            </div>
                            <div>
                                <p className="text-[10px] text-neutral-400 uppercase font-semibold">
                                    Role Pengajar
                                </p>
                                <p className="font-bold text-neutral-900">Mentor Industri DTP</p>
                            </div>
                        </div>

                        <div className="border border-neutral-200 rounded-xl p-3.5 space-y-2 text-xs">
                            <div className="flex justify-between">
                                <span className="text-neutral-600">Program Penugasan</span>
                                <span className="font-semibold text-neutral-900">
                                    Digital Talent Program (DTP)
                                </span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-neutral-600">Jumlah Sesi Selesai</span>
                                <span className="font-bold text-neutral-900 font-mono">
                                    {activeSlip.sessions} Sesi Pertemuan
                                </span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-neutral-600">Tarif Dasar per Sesi</span>
                                <span className="font-mono font-bold text-neutral-900">
                                    Rp {(activeSlip.nominal_tarif_dasar || 0).toLocaleString('id-ID')}
                                </span>
                            </div>
                            <div className="pt-2 border-t border-neutral-200 flex justify-between text-xs font-bold text-neutral-900">
                                <span>Total Diterima (Netto)</span>
                                <span className="text-[#D6001C] font-mono text-sm">
                                    Rp {totalHonor.toLocaleString('id-ID')}
                                </span>
                            </div>
                        </div>

                        <div className="text-[11px] text-neutral-500 flex items-center justify-between px-1">
                            <span>
                                Rekening: <strong>{activeSlip.bank} {activeSlip.rekening}</strong>
                            </span>
                            <span className="flex items-center gap-1 text-emerald-600 font-medium">
                                <ShieldCheck className="h-3.5 w-3.5" /> Terverifikasi Digital
                            </span>
                        </div>

                        {(activeSlip.nomor_referensi_bank ||
                            activeSlip.tanggal_transfer ||
                            activeSlip.catatan_pembayaran) && (
                            <div className="p-3 bg-neutral-50 rounded-xl border border-neutral-200/80 space-y-1.5 text-xs font-mono">
                                {activeSlip.nomor_referensi_bank && (
                                    <div className="flex justify-between">
                                        <span className="text-neutral-500 font-sans">
                                            No. Ref Bank:
                                        </span>
                                        <span className="font-bold text-neutral-900">
                                            {activeSlip.nomor_referensi_bank}
                                        </span>
                                    </div>
                                )}
                                {activeSlip.tanggal_transfer && (
                                    <div className="flex justify-between">
                                        <span className="text-neutral-500 font-sans">
                                            Tanggal Transfer:
                                        </span>
                                        <span className="text-neutral-800 font-semibold">
                                            {activeSlip.tanggal_transfer}
                                        </span>
                                    </div>
                                )}
                                {activeSlip.catatan_pembayaran && (
                                    <div className="pt-1 border-t border-neutral-200/60 text-[11px] font-sans text-neutral-600">
                                        <span className="font-semibold text-neutral-700">
                                            Catatan:
                                        </span>{' '}
                                        {activeSlip.catatan_pembayaran}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            )}
        </Modal>
    );
}
