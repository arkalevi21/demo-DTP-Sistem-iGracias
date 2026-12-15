'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { ArrowUpRight, Download, FileText, X } from 'lucide-react';
import { Material } from '@/types';
import { getStorageUrl } from '@/services/apiClient';
import { getFileExtensionLabel, isInlineImageUrl, isInlinePdfUrl } from '@/utils/urlHelper';

interface LogbookModalsProps {
    previewMaterialModal: Material | null;
    onCloseMaterial: () => void;
    previewPhotoModal: string | null;
    onClosePhoto: () => void;
    showResetConfirm: boolean;
    onCloseReset: () => void;
    onConfirmReset: () => void;
}

// Pengecekan jenis lampiran memakai '@/utils/urlHelper' agar file non-PDF di /storage/ tidak memicu auto-download di iframe.

/**
 * Kumpulan modal pendukung halaman logbook: pratinjau modul, pratinjau foto, dan konfirmasi bersihkan draf.
 */
export function LogbookModals({
    previewMaterialModal,
    onCloseMaterial,
    previewPhotoModal,
    onClosePhoto,
    showResetConfirm,
    onCloseReset,
    onConfirmReset,
}: LogbookModalsProps) {
    const [failedUrl, setFailedUrl] = useState<string | null>(null);
    const [activeAttachmentIdx, setActiveAttachmentIdx] = useState(0);

    const attachmentList = previewMaterialModal
        ? previewMaterialModal.lampiran && previewMaterialModal.lampiran.length > 0
            ? previewMaterialModal.lampiran
            : previewMaterialModal.contentUrl && previewMaterialModal.contentUrl !== '#'
            ? [
                  {
                      nama_lampiran: previewMaterialModal.title || 'Lampiran',
                      tipe_lampiran: previewMaterialModal.contentType || 'file_berkas',
                      file_path_url: previewMaterialModal.contentUrl,
                  },
              ]
            : []
        : [];
    const safeIdx =
        activeAttachmentIdx >= 0 && activeAttachmentIdx < attachmentList.length
            ? activeAttachmentIdx
            : 0;
    const activeAttachment = attachmentList[safeIdx];
    const resolvedMaterialUrl = activeAttachment?.file_path_url
        ? getStorageUrl(activeAttachment.file_path_url)
        : previewMaterialModal?.contentUrl
        ? getStorageUrl(previewMaterialModal.contentUrl)
        : '';
    const iframeFailed = Boolean(resolvedMaterialUrl && failedUrl === resolvedMaterialUrl);
    const isImagePreview = Boolean(resolvedMaterialUrl) && isInlineImageUrl(resolvedMaterialUrl);
    const canEmbed = Boolean(resolvedMaterialUrl) && isInlinePdfUrl(resolvedMaterialUrl) && !iframeFailed;
    const extLabel = resolvedMaterialUrl ? getFileExtensionLabel(resolvedMaterialUrl) : '';

    return (
        <>
            {/* ── MODAL: PRATINJAU MODUL AJAR ── */}
            {previewMaterialModal && (
                <div
                    className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
                    onClick={onCloseMaterial}
                >
                    <div
                        className="bg-white rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl border border-neutral-200 animate-in fade-in zoom-in-95 duration-150"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="p-4 border-b border-neutral-200 flex items-center justify-between gap-3 bg-neutral-50/80">
                            <div className="min-w-0">
                                <h3 className="text-sm sm:text-base font-bold text-neutral-900 truncate">
                                    {previewMaterialModal.title}
                                </h3>
                                <p className="text-xs sm:text-[11px] text-neutral-500">
                                    Pengajar: {previewMaterialModal.teacherName}
                                </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                                {resolvedMaterialUrl && (
                                    <a
                                        href={resolvedMaterialUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="h-9 sm:h-8 px-3 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                                    >
                                        <Download className="w-3.5 h-3.5" />
                                        <span>Buka Dokumen</span>
                                    </a>
                                )}
                                <button
                                    type="button"
                                    onClick={() => {
                                        setActiveAttachmentIdx(0);
                                        onCloseMaterial();
                                    }}
                                    className="p-2 sm:p-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 hover:bg-neutral-200 transition-colors cursor-pointer"
                                    title="Tutup Pratinjau"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>
                        </div>

                        {attachmentList.length > 1 && (
                            <div className="px-4 py-2 border-b border-neutral-200 bg-white flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                                {attachmentList.map((att, idx) => (
                                    <button
                                        key={att.id_lampiran || `lb-att-${idx}`}
                                        type="button"
                                        onClick={() => setActiveAttachmentIdx(idx)}
                                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap border transition-colors cursor-pointer shrink-0 ${
                                            idx === safeIdx
                                                ? 'bg-neutral-900 text-white border-neutral-900'
                                                : 'bg-neutral-50 text-neutral-700 border-neutral-200 hover:bg-neutral-100'
                                        }`}
                                    >
                                        {idx + 1}. {att.nama_lampiran || `Lampiran ${idx + 1}`}
                                    </button>
                                ))}
                            </div>
                        )}

                        <div className="flex-1 bg-neutral-100 p-2 sm:p-4 h-[65vh] sm:h-[75vh] flex items-center justify-center overflow-hidden">
                            {resolvedMaterialUrl ? (
                                isImagePreview ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                        src={resolvedMaterialUrl}
                                        alt={previewMaterialModal.title}
                                        className="max-w-full max-h-full rounded-lg border border-neutral-200 bg-white object-contain"
                                    />
                                ) : canEmbed ? (
                                    <div className="w-full h-full flex flex-col gap-2">
                                        <iframe
                                            src={resolvedMaterialUrl}
                                            onError={() => setFailedUrl(resolvedMaterialUrl)}
                                            className="w-full flex-1 rounded-lg border border-neutral-300 bg-white"
                                            title="Pratinjau Modul"
                                        />
                                        <div className="flex items-center justify-end gap-2 px-1 text-[11px] text-neutral-500">
                                            <a
                                                href={resolvedMaterialUrl}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="font-semibold text-neutral-800 hover:text-[#D6001C] inline-flex items-center gap-1"
                                            >
                                                <span>Buka di Tab Baru</span>
                                                <ArrowUpRight className="w-3 h-3" />
                                            </a>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="text-center p-6 sm:p-8 max-w-md space-y-3 bg-white rounded-xl border border-neutral-200 shadow-2xs">
                                        <FileText className="w-9 h-9 text-neutral-400 mx-auto" />
                                        <p className="text-sm font-bold text-neutral-900">
                                            {extLabel ? `Berkas ${extLabel} — Pratinjau tidak tersedia` : 'Pratinjau tidak tersedia'}
                                        </p>
                                        <a
                                            href={resolvedMaterialUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-bold transition-colors"
                                        >
                                            <span>Buka / Unduh Dokumen</span>
                                            <ArrowUpRight className="w-3.5 h-3.5" />
                                        </a>
                                    </div>
                                )
                            ) : (
                                <div className="text-center p-8 space-y-2">
                                    <FileText className="w-8 h-8 text-neutral-400 mx-auto" />
                                    <p className="text-xs text-neutral-600">Dokumen modul belum terlampir.</p>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* ── MODAL: PRATINJAU FOTO DOKUMENTASI ── */}
            {previewPhotoModal && (
                <div
                    className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
                    onClick={onClosePhoto}
                >
                    <div
                        className="relative max-w-3xl max-h-[90vh] bg-neutral-900 rounded-2xl overflow-hidden shadow-2xl p-2"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <button
                            type="button"
                            onClick={onClosePhoto}
                            className="absolute top-4 right-4 p-2 rounded-full bg-black/60 text-white hover:bg-black/90 transition-colors z-10 cursor-pointer"
                            title="Tutup"
                        >
                            <X className="w-4 h-4" />
                        </button>
                        <Image
                            src={previewPhotoModal}
                            alt="Pratinjau Foto"
                            width={1000}
                            height={800}
                            unoptimized
                            className="max-h-[85vh] w-auto mx-auto object-contain rounded-xl"
                        />
                    </div>
                </div>
            )}

            {/* ── MODAL: KONFIRMASI BERSIHKAN DRAF ── */}
            {showResetConfirm && (
                <div
                    className="fixed inset-0 z-50 bg-black/50 backdrop-blur-2xs flex items-center justify-center p-4"
                    onClick={onCloseReset}
                >
                    <div
                        className="bg-white rounded-2xl p-5 max-w-sm w-full space-y-4 shadow-xl border border-neutral-200"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="space-y-1">
                            <h3 className="text-sm font-bold text-neutral-900">Bersihkan Draf?</h3>
                            <p className="text-xs text-neutral-500 leading-relaxed">
                                Isian teks dan foto draf akan dihapus.
                            </p>
                        </div>
                        <div className="flex items-center justify-end gap-2 pt-1">
                            <button
                                type="button"
                                onClick={onCloseReset}
                                className="px-3 py-1.5 rounded-lg border border-neutral-200 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                            >
                                Batal
                            </button>
                            <button
                                type="button"
                                onClick={onConfirmReset}
                                className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-xs font-bold text-white cursor-pointer"
                            >
                                Ya, Bersihkan
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}
