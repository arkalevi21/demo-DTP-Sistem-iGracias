'use client';

import React, { RefObject } from 'react';
import { X, AlertCircle, Upload, Loader2 } from 'lucide-react';
import clsx from 'clsx';
import { SubjectDTO, UserRole } from '@/types/api';

interface MaterialFormDrawerProps {
    isOpen: boolean;
    isAdmin: boolean;
    userRole: UserRole;
    teacherBidang?: { id: string; name: string; code?: string };
    subjects: SubjectDTO[];
    formSubjectId: string;
    setFormSubjectId: (value: string) => void;
    formDate: string;
    onDateChange: (value: string) => void;
    formTeachingType: 'Internal' | 'Industrial';
    setFormTeachingType: (value: 'Internal' | 'Industrial') => void;
    formLearningMode: 'teori' | 'praktik';
    setFormLearningMode: (value: 'teori' | 'praktik') => void;
    formTitle: string;
    setFormTitle: (value: string) => void;
    formDescription: string;
    setFormDescription: (value: string) => void;
    formChallenge: string;
    setFormChallenge: (value: string) => void;
    formAttachmentMode: 'file' | 'video' | 'link';
    setFormAttachmentMode: (value: 'file' | 'video' | 'link') => void;
    formFile: File | null;
    formUrl: string;
    setFormUrl: (value: string) => void;
    formError: string | null;
    isSubmitting: boolean;
    fileInputRef: RefObject<HTMLInputElement | null>;
    onClose: () => void;
    onFileSelect: (e: React.ChangeEvent<HTMLInputElement>) => void;
    onSubmit: (e: React.FormEvent) => void;
}

/**
 * Slide-over drawer form untuk menambahkan materi pembelajaran per sesi KBM.
 */
export function MaterialFormDrawer({
    isOpen,
    isAdmin,
    userRole,
    teacherBidang,
    subjects,
    formSubjectId,
    setFormSubjectId,
    formDate,
    onDateChange,
    formTeachingType,
    setFormTeachingType,
    formLearningMode,
    setFormLearningMode,
    formTitle,
    setFormTitle,
    formDescription,
    setFormDescription,
    formChallenge,
    setFormChallenge,
    formAttachmentMode,
    setFormAttachmentMode,
    formFile,
    formUrl,
    setFormUrl,
    formError,
    isSubmitting,
    fileInputRef,
    onClose,
    onFileSelect,
    onSubmit,
}: MaterialFormDrawerProps) {
    if (!isOpen) return null;

    return (
        <div
            className="fixed inset-0 z-50 flex items-center md:items-stretch justify-center md:justify-end p-3.5 md:p-0 bg-black/45 backdrop-blur-2xs animate-in fade-in duration-150 cursor-pointer overflow-hidden"
            onClick={onClose}
        >
            <div
                className="bg-white w-full max-w-[calc(100vw-1.75rem)] md:max-w-md rounded-2xl md:rounded-none max-h-[86vh] md:max-h-none md:h-full shadow-2xl border md:border-t-0 md:border-l border-neutral-200 flex flex-col justify-between animate-in zoom-in-95 md:slide-in-from-right duration-200 cursor-default overflow-hidden"
                role="dialog"
                aria-modal="true"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Drawer / Modal Header */}
                <div className="px-4 py-3.5 sm:p-5 border-b border-neutral-100 flex items-center justify-between gap-3 shrink-0">
                    <h3 className="text-base font-bold text-neutral-900 leading-tight">
                        Tambah Materi
                    </h3>
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={isSubmitting}
                        className="min-w-[40px] min-h-[40px] sm:min-w-0 sm:min-h-0 p-2 sm:p-1.5 text-neutral-400 hover:text-neutral-700 rounded-xl sm:rounded-lg hover:bg-neutral-100 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
                        aria-label="Tutup form"
                    >
                        <X className="w-4.5 h-4.5 sm:w-4 sm:h-4" />
                    </button>
                </div>

                {/* Drawer Body (Formulir) */}
                <form id="material-form" onSubmit={onSubmit} noValidate className="p-4 sm:p-5 space-y-4 overflow-y-auto overflow-x-hidden touch-pan-y overscroll-x-none flex-1 text-[13px] md:text-xs">
                    {formError && (
                        <div className="p-3.5 rounded-xl bg-white border border-neutral-200 border-l-4 border-l-[#D6001C] text-neutral-900 flex items-center gap-2.5 shadow-2xs">
                            <AlertCircle className="w-4 h-4 shrink-0 text-[#D6001C]" />
                            <span className="font-medium text-[13px] md:text-xs">{formError}</span>
                        </div>
                    )}

                    {/* Bidang Keahlian */}
                    <div>
                        <label className="block text-[13px] md:text-xs font-bold text-neutral-700 mb-1.5">
                            Bidang Keahlian <span className="text-[#D6001C]">*</span>
                        </label>
                        {isAdmin ? (
                            <select
                                value={formSubjectId}
                                onChange={(e) => setFormSubjectId(e.target.value)}
                                className={clsx(
                                    'w-full h-11 md:h-10 px-3.5 md:px-3 rounded-xl border bg-white text-base md:text-xs font-semibold text-neutral-900 focus:outline-none transition-colors',
                                    formError?.includes('Bidang')
                                        ? 'border-red-500 focus:border-red-600'
                                        : 'border-neutral-200 focus:border-[#D6001C]'
                                )}
                            >
                                {subjects.map((s) => (
                                    <option key={s.id} value={s.id}>
                                        {s.name} ({s.code || 'DTP'})
                                    </option>
                                ))}
                            </select>
                        ) : (
                            <div className="flex items-center justify-between min-h-[44px] md:min-h-[40px] px-3.5 rounded-xl border border-neutral-200 bg-neutral-50/80 gap-2">
                                <div className="flex items-center gap-2 min-w-0">
                                    <span className="w-2 h-2 rounded-full bg-[#D6001C] shrink-0" />
                                    <span className="font-bold text-[13px] md:text-xs text-neutral-800 truncate">
                                        {teacherBidang?.name || 'Bidang Keahlian DTP'}
                                    </span>
                                </div>
                                <span className="text-[11px] md:text-[10px] font-semibold text-neutral-500 bg-neutral-200/60 px-2 py-0.5 rounded-md shrink-0">
                                    Terkunci
                                </span>
                            </div>
                        )}
                    </div>

                    {/* Tanggal Sesi & Tipe */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-3">
                        <div>
                            <label className="block text-[13px] md:text-xs font-bold text-neutral-700 mb-1.5">
                                Tanggal Sesi KBM <span className="text-[#D6001C]">*</span>
                            </label>
                            <input
                                type="date"
                                value={formDate}
                                onChange={(e) => onDateChange(e.target.value)}
                                className={clsx(
                                    'w-full h-11 md:h-10 px-3.5 md:px-3 rounded-xl border bg-white text-base md:text-xs font-mono font-semibold text-neutral-900 focus:outline-none transition-colors',
                                    formError?.includes('Tanggal')
                                        ? 'border-red-500 focus:border-red-600'
                                        : 'border-neutral-200 focus:border-[#D6001C]'
                                )}
                            />
                        </div>

                        <div>
                            <label className="block text-[13px] md:text-xs font-bold text-neutral-700 mb-1.5">
                                Tipe Pengajaran
                            </label>
                            <select
                                value={formTeachingType}
                                onChange={(e) => setFormTeachingType(e.target.value as 'Internal' | 'Industrial')}
                                disabled={userRole !== 'admin'}
                                className="w-full h-11 md:h-10 px-3.5 md:px-3 rounded-xl border border-neutral-200 bg-white text-base md:text-xs font-semibold text-neutral-900 focus:outline-none focus:border-[#D6001C] transition-colors disabled:bg-neutral-100 disabled:text-neutral-500"
                            >
                                <option value="Internal">Internal (Sesi Rabu)</option>
                                <option value="Industrial">Industri (Sesi Kamis)</option>
                            </select>
                        </div>
                    </div>

                    {/* Format Pembelajaran: Teori vs Praktik */}
                    <div>
                        <label className="block text-[13px] md:text-xs font-bold text-neutral-700 mb-1.5">
                            Format Pembelajaran
                        </label>
                        <div className="grid grid-cols-2 gap-1.5 p-1 bg-neutral-100 rounded-xl">
                            {[
                                { key: 'teori' as const, label: 'Teori & Konsep' },
                                { key: 'praktik' as const, label: 'Praktik & Studi Kasus' },
                            ].map((opt) => (
                                <button
                                    key={opt.key}
                                    type="button"
                                    onClick={() => setFormLearningMode(opt.key)}
                                    className={clsx(
                                        'min-h-[40px] md:min-h-[34px] py-2 md:py-1.5 rounded-lg text-[13px] md:text-xs font-semibold transition-all cursor-pointer text-center',
                                        formLearningMode === opt.key
                                            ? 'bg-white text-neutral-900 shadow-2xs font-bold'
                                            : 'text-neutral-500 hover:text-neutral-800'
                                    )}
                                >
                                    {opt.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Judul Materi */}
                    <div>
                        <label className="block text-[13px] md:text-xs font-bold text-neutral-700 mb-1.5">
                            Judul Pokok Materi <span className="text-[#D6001C]">*</span>
                        </label>
                        <input
                            type="text"
                            placeholder="Judul materi..."
                            value={formTitle}
                            onChange={(e) => setFormTitle(e.target.value)}
                            className={clsx(
                                'w-full h-11 md:h-10 px-3.5 md:px-3 rounded-xl border bg-white text-base md:text-xs font-semibold text-neutral-900 placeholder:text-neutral-400 focus:outline-none transition-colors',
                                formError?.includes('Judul')
                                    ? 'border-red-500 focus:border-red-600'
                                    : 'border-neutral-200 focus:border-[#D6001C]'
                            )}
                        />
                    </div>

                    {/* Deskripsi / Silabus */}
                    <div>
                        <label className="block text-[13px] md:text-xs font-bold text-neutral-700 mb-1.5">
                            Silabus / Ringkasan Materi
                        </label>
                        <textarea
                            rows={3}
                            placeholder="Ringkasan materi..."
                            value={formDescription}
                            onChange={(e) => setFormDescription(e.target.value)}
                            className="w-full p-3.5 md:p-3 rounded-xl border border-neutral-200 bg-white text-base md:text-xs text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:border-[#D6001C] transition-colors resize-none"
                        />
                    </div>

                    {/* Latihan / Challenge Praktik */}
                    <div>
                        <label className="block text-[13px] md:text-xs font-bold text-neutral-700 mb-1.5">
                            Latihan / Challenge
                        </label>
                        <textarea
                            rows={2}
                            placeholder="Instruksi latihan (jika ada)..."
                            value={formChallenge}
                            onChange={(e) => setFormChallenge(e.target.value)}
                            className="w-full p-3.5 md:p-3 rounded-xl border border-neutral-200 bg-white text-base md:text-xs text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:border-[#D6001C] transition-colors resize-none"
                        />
                    </div>

                    {/* Lampiran Dokumen: Berkas, Video, atau Tautan */}
                    <div className="space-y-2.5 pt-2 border-t border-neutral-100">
                        <label className="block text-[13px] md:text-xs font-bold text-neutral-700">
                            Lampiran Pembelajaran <span className="text-[#D6001C]">*</span>
                        </label>

                        <div className="grid grid-cols-3 gap-1.5 p-1 bg-neutral-100 rounded-xl">
                            <button
                                type="button"
                                onClick={() => setFormAttachmentMode('file')}
                                className={clsx(
                                    'min-h-[40px] md:min-h-[34px] py-2 md:py-1.5 rounded-lg text-[13px] md:text-xs font-semibold transition-all cursor-pointer text-center',
                                    formAttachmentMode === 'file'
                                        ? 'bg-white text-neutral-900 shadow-2xs font-bold'
                                        : 'text-neutral-500 hover:text-neutral-800'
                                )}
                            >
                                Berkas
                            </button>
                            <button
                                type="button"
                                onClick={() => setFormAttachmentMode('video')}
                                className={clsx(
                                    'min-h-[40px] md:min-h-[34px] py-2 md:py-1.5 rounded-lg text-[13px] md:text-xs font-semibold transition-all cursor-pointer text-center',
                                    formAttachmentMode === 'video'
                                        ? 'bg-white text-neutral-900 shadow-2xs font-bold'
                                        : 'text-neutral-500 hover:text-neutral-800'
                                )}
                            >
                                Video
                            </button>
                            <button
                                type="button"
                                onClick={() => setFormAttachmentMode('link')}
                                className={clsx(
                                    'min-h-[40px] md:min-h-[34px] py-2 md:py-1.5 rounded-lg text-[13px] md:text-xs font-semibold transition-all cursor-pointer text-center',
                                    formAttachmentMode === 'link'
                                        ? 'bg-white text-neutral-900 shadow-2xs font-bold'
                                        : 'text-neutral-500 hover:text-neutral-800'
                                )}
                            >
                                Tautan
                            </button>
                        </div>

                        {formAttachmentMode === 'file' ? (
                            <div className="space-y-1.5">
                                <div
                                    onClick={() => fileInputRef.current?.click()}
                                    className={clsx(
                                        'p-5 md:p-4 border-2 border-dashed rounded-xl text-center cursor-pointer transition-colors',
                                        formError?.includes('berkas') || formError?.includes('MB')
                                            ? 'border-red-400 hover:border-red-500 bg-red-50/30'
                                            : 'border-neutral-200 hover:border-neutral-400 bg-neutral-50/50'
                                    )}
                                >
                                    <Upload className="w-5 h-5 text-neutral-400 mx-auto mb-1.5" />
                                    {formFile ? (
                                        <p className="text-[13px] md:text-xs font-semibold text-neutral-800 truncate">
                                            {formFile.name}
                                        </p>
                                    ) : (
                                        <>
                                            <p className="text-[13px] md:text-xs font-semibold text-neutral-700">
                                                Pilih PDF, PPTX, DOCX, Video MP4, atau ZIP/SQL/PKT
                                            </p>
                                            <p className="text-xs md:text-[11px] text-neutral-500 mt-0.5">Maksimal 15 MB</p>
                                        </>
                                    )}
                                </div>
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept=".pdf,.doc,.docx,.ppt,.pptx,.zip,.rar,.sql,.pkt,.txt,.csv,.mp4,.webm"
                                    onChange={onFileSelect}
                                    className="hidden"
                                />
                            </div>
                        ) : (
                            <div className="space-y-1.5">
                                <input
                                    type="text"
                                    inputMode="url"
                                    placeholder={
                                        formAttachmentMode === 'video'
                                            ? 'https://youtube.com/watch?v=... atau tautan video'
                                            : 'https://drive.google.com/...'
                                    }
                                    value={formUrl}
                                    onChange={(e) => setFormUrl(e.target.value)}
                                    className={clsx(
                                        'w-full h-11 md:h-10 px-3.5 md:px-3 rounded-xl border bg-white text-base md:text-xs font-mono text-neutral-900 placeholder:text-neutral-400 focus:outline-none transition-colors',
                                        formError?.includes('URL') || formError?.includes('Tautan')
                                            ? 'border-red-500 focus:border-red-600'
                                            : 'border-neutral-200 focus:border-[#D6001C]'
                                    )}
                                />
                                {formAttachmentMode === 'video' && (
                                    <p className="text-xs text-neutral-500">
                                        Mendukung tautan YouTube, Vimeo, atau Google Drive video.
                                    </p>
                                )}
                            </div>
                        )}
                    </div>
                </form>

                {/* Drawer Footer Actions */}
                <div className="p-4 pb-6 sm:pb-4 border-t border-neutral-100 flex items-center justify-end gap-2.5 shrink-0 bg-neutral-50/70">
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={isSubmitting}
                        className="flex-1 md:flex-none h-11 md:h-9.5 px-4 rounded-xl text-[13px] md:text-xs font-semibold text-neutral-700 bg-white border border-neutral-200 hover:bg-neutral-100 transition-colors cursor-pointer disabled:opacity-50"
                    >
                        Batal
                    </button>
                    <button
                        type="submit"
                        form="material-form"
                        disabled={isSubmitting}
                        className="flex-1 md:flex-none inline-flex items-center justify-center gap-1.5 h-11 md:h-9.5 px-5 rounded-xl text-[13px] md:text-xs font-bold text-white bg-[#D6001C] hover:bg-[#B50018] active:scale-95 transition-all cursor-pointer shadow-2xs disabled:opacity-50"
                    >
                        {isSubmitting ? (
                            <>
                                <Loader2 className="w-4 h-4 md:w-3.5 md:h-3.5 animate-spin" />
                                <span>Menyimpan...</span>
                            </>
                        ) : (
                            <span>Simpan Materi</span>
                        )}
                    </button>
                </div>
            </div>
        </div>
    );
}
