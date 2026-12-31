'use client';

import React, { RefObject, useState } from 'react';
import Image from 'next/image';
import {
    ArrowUpRight,
    CalendarClock,
    Check,
    Clock,
    Download,
    Edit3,
    Eye,
    FileText,
    ImageIcon,
    Link2,
    Loader2,
    Mic,
    MicOff,
    RotateCcw,
    Camera,
    Trash2,
    UploadCloud,
} from 'lucide-react';
import { LogbookEntryDTO } from '@/services/logbookService';
import { getStorageUrl } from '@/services/apiClient';
import { AppUserDTO, Material } from '@/types';
import {
    formatLogbookSubmitTime,
    getArtifactMeta,
    hasDistinctUpdatedTime,
    parseStructuredReflection,
} from './types';

interface SessionWindowMeta {
    reasonCode: 'OPEN' | 'WINDOW_EXPIRED' | 'NO_SESSION';
    teacherName?: string | null;
    startedLabel?: string | null;
    deadlineLabel?: string | null;
    remainingLabel?: string | null;
    urgencyLevel?: 'green' | 'yellow' | 'red';
}

interface LogbookActiveSessionProps {
    mobileTab: 'today' | 'archive';
    isWindowOpen: boolean;
    sessionWindowMeta?: SessionWindowMeta;
    formattedActiveSessionDate: string;
    todayLogbook: LogbookEntryDTO | null;
    isEditing: boolean;
    startEditing: () => void;
    cancelEditing: () => void;
    todayMaterial: Material | null;
    referenceMaterial: { material: Material; formattedDate: string } | null;
    bidangName?: string | null;
    user: (AppUserDTO & { siswa?: { bidang_id?: string | null }; bidang?: { nama_bidang?: string; nama_guru?: string } }) | null;
    statusCapaian: 'hijau' | 'kuning' | 'merah';
    setStatusCapaian: (value: 'hijau' | 'kuning' | 'merah') => void;
    capaianPraktik: string;
    setCapaianPraktik: (value: string) => void;
    capaianError: string | null;
    capaianTextareaRef: RefObject<HTMLTextAreaElement | null>;
    kendalaPraktik: string;
    setKendalaPraktik: (value: string) => void;
    solusiPraktik: string;
    setSolusiPraktik: (value: string) => void;
    refleksiPraktik: string;
    setRefleksiPraktik: (value: string) => void;
    speechSupported: boolean;
    isListeningCapaian: boolean;
    speechError?: string | null;
    speechInterimText?: string;
    toggleSpeechRecognition: () => void;
    buktiType: 'url' | 'photo' | 'file';
    setBuktiType: (value: 'url' | 'photo' | 'file') => void;
    cameraInputRef: RefObject<HTMLInputElement | null>;
    galleryInputRef: RefObject<HTMLInputElement | null>;
    practiceFileInputRef: RefObject<HTMLInputElement | null>;
    handlePhotoUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
    handlePhotoFile: (file: File) => void | Promise<void>;
    handlePracticeFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
    photoDataUrl: string | null;
    photoFileName: string;
    removePhoto: () => void;
    practiceFileDataUrl: string | null;
    practiceFileName: string;
    removePracticeFile: () => void;
    isCompressingPhoto: boolean;
    linkBuktiKarya: string;
    setLinkBuktiKarya: (value: string) => void;
    handleUrlBlur: () => void;
    liveArtifactMeta: { label: string; color: string; isPhoto?: boolean; isRepo?: boolean; isFile?: boolean; fileName?: string } | null;
    draftRestored: boolean;
    submitting: boolean;
    handleSubmit: (e?: React.FormEvent) => void;
    nextSessionInfo: { label: string; formatted: string };
    scheduleDay: 'Rabu' | 'Kamis';
    upcomingMaterialForTrack: Material | null;
    onOpenPreviewMaterial: (mat: Material) => void;
    onOpenPreviewPhoto: (url: string) => void;
    onOpenResetConfirm: () => void;
}

export function LogbookActiveSession({
    mobileTab,
    isWindowOpen,
    sessionWindowMeta,
    formattedActiveSessionDate,
    todayLogbook,
    isEditing,
    startEditing,
    cancelEditing,
    todayMaterial,
    referenceMaterial,
    bidangName,
    user,
    statusCapaian,
    setStatusCapaian,
    capaianPraktik,
    setCapaianPraktik,
    capaianError,
    capaianTextareaRef,
    kendalaPraktik,
    setKendalaPraktik,
    solusiPraktik,
    setSolusiPraktik,
    refleksiPraktik,
    setRefleksiPraktik,
    speechSupported,
    isListeningCapaian,
    speechError,
    speechInterimText,
    toggleSpeechRecognition,
    buktiType,
    setBuktiType,
    cameraInputRef,
    galleryInputRef,
    practiceFileInputRef,
    handlePhotoUpload,
    handlePhotoFile,
    handlePracticeFileUpload,
    photoDataUrl,
    photoFileName,
    removePhoto,
    practiceFileDataUrl,
    practiceFileName,
    removePracticeFile,
    isCompressingPhoto,
    linkBuktiKarya,
    setLinkBuktiKarya,
    handleUrlBlur,
    liveArtifactMeta,
    draftRestored,
    submitting,
    handleSubmit,
    nextSessionInfo,
    upcomingMaterialForTrack,
    onOpenPreviewMaterial,
    onOpenPreviewPhoto,
    onOpenResetConfirm,
}: LogbookActiveSessionProps) {
    const [isDraggingPhoto, setIsDraggingPhoto] = useState(false);
    const [showOptionalNotes, setShowOptionalNotes] = useState(false);

    const hasOptionalNoteContent = Boolean(
        kendalaPraktik.trim() || solusiPraktik.trim() || refleksiPraktik.trim()
    );
    const shouldShowReflectionFields =
        showOptionalNotes || statusCapaian !== 'hijau' || hasOptionalNoteContent;

    const handleFormPaste = (e: React.ClipboardEvent) => {
        const items = e.clipboardData?.items;
        if (!items) return;
        for (let i = 0; i < items.length; i++) {
            const item = items[i];
            if (item.type.startsWith('image/')) {
                const file = item.getAsFile();
                if (file) {
                    e.preventDefault();
                    setBuktiType('photo');
                    void handlePhotoFile(file);
                    break;
                }
            }
        }
    };

    const handleDropPhoto = (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        setIsDraggingPhoto(false);
        const file = e.dataTransfer.files?.[0];
        if (file) {
            void handlePhotoFile(file);
        }
    };

    return (
        <div className={`${mobileTab === 'archive' ? 'hidden md:block' : 'block'}`}>
            {isWindowOpen ? (
                <div className="bg-transparent md:bg-white rounded-none md:rounded-2xl border-0 md:border md:border-neutral-200/90 shadow-none md:shadow-xs">
                    <div className="bg-transparent md:bg-neutral-50/80 md:rounded-t-2xl px-0 md:px-6 py-2.5 md:py-3 border-b border-neutral-200/80 flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-2.5 h-2.5 rounded-full shrink-0 bg-emerald-500 animate-pulse" />
                            <div className="min-w-0">
                                <h2 className="text-sm font-bold text-neutral-900 tracking-tight truncate">
                                    Sesi Logbook Terbuka (24 Jam)
                                </h2>
                                <p className="text-xs text-neutral-500 truncate">
                                    {sessionWindowMeta?.teacherName ? `Dimulai oleh ${sessionWindowMeta.teacherName}` : `Sesi ${formattedActiveSessionDate}`}
                                    {sessionWindowMeta?.deadlineLabel ? ` • Batas: ${sessionWindowMeta.deadlineLabel}` : ''}
                                </p>
                            </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0 flex-wrap">
                            {sessionWindowMeta?.remainingLabel && (
                                <span
                                    className={`inline-flex items-center gap-1.5 text-xs font-mono font-semibold ${
                                        sessionWindowMeta.urgencyLevel === 'red'
                                            ? 'text-[#D6001C]'
                                            : sessionWindowMeta.urgencyLevel === 'yellow'
                                            ? 'text-amber-600'
                                            : 'text-emerald-700'
                                    }`}
                                >
                                    <Clock className="w-3.5 h-3.5 shrink-0" />
                                    <span>Sisa {sessionWindowMeta.remainingLabel}</span>
                                </span>
                            )}

                            {todayLogbook && !isEditing && (
                                <button
                                    type="button"
                                    onClick={startEditing}
                                    className="inline-flex items-center gap-1.5 min-h-[38px] md:min-h-0 px-3.5 py-2 md:py-1 rounded-lg text-[13px] md:text-xs font-semibold bg-white border border-neutral-200 hover:bg-neutral-50 text-neutral-800 transition-colors shadow-2xs cursor-pointer"
                                >
                                    <Edit3 className="w-3.5 h-3.5 text-neutral-600" />
                                    <span>Perbarui Logbook</span>
                                </button>
                            )}
                        </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-neutral-200/80">
                        <div className="lg:col-span-5 py-4 px-0 md:p-6 space-y-4 bg-transparent md:bg-neutral-50/20 md:rounded-bl-2xl lg:sticky lg:top-20 lg:self-start">
                            {todayMaterial ? (
                                <>
                                    <div className="space-y-1">
                                        <span className="text-[11px] md:text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-400">
                                            Modul Sesi Ini
                                        </span>
                                        <h3 className="text-base sm:text-lg font-extrabold text-neutral-900 leading-snug">
                                            {todayMaterial.title}
                                        </h3>
                                        {todayMaterial.description && (
                                            <p className="text-[13px] md:text-xs text-neutral-600 leading-relaxed pt-0.5">
                                                {todayMaterial.description}
                                            </p>
                                        )}
                                    </div>

                                    <div className="py-2.5 border-y border-neutral-200/70 divide-y divide-neutral-100 text-[13px] md:text-xs">
                                        <div className="flex items-center justify-between gap-2 py-1.5 min-w-0">
                                            <span className="text-neutral-500 shrink-0">Pengajar</span>
                                            <span className="font-semibold text-neutral-900 truncate text-right">
                                                {sessionWindowMeta?.teacherName || todayMaterial.teacherName || user?.bidang?.nama_guru || 'Instruktur DTP'}
                                            </span>
                                        </div>
                                        <div className="flex items-center justify-between gap-2 py-1.5 min-w-0">
                                            <span className="text-neutral-500 shrink-0">Bidang</span>
                                            <span className="font-semibold text-neutral-800 truncate text-right">
                                                {todayMaterial.subject || bidangName || 'Bidang Keahlian DTP'}
                                            </span>
                                        </div>
                                    </div>

                                    {todayMaterial.contentUrl ? (
                                        <div className="space-y-2.5 md:space-y-2 pt-1">
                                            <a
                                                href={getStorageUrl(todayMaterial.contentUrl)}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="w-full h-11 md:h-10 px-4 rounded-xl bg-neutral-900 hover:bg-neutral-800 active:scale-[0.99] text-white text-[13px] md:text-xs font-bold inline-flex items-center justify-center gap-2 shadow-2xs transition-all cursor-pointer"
                                            >
                                                <Download className="w-4 h-4 text-neutral-300" />
                                                <span>Unduh Modul (PDF)</span>
                                                <ArrowUpRight className="w-3.5 h-3.5 text-neutral-400" />
                                            </a>

                                            <button
                                                type="button"
                                                onClick={() => onOpenPreviewMaterial(todayMaterial)}
                                                className="w-full h-11 md:h-9 rounded-xl bg-white border border-neutral-200 hover:bg-neutral-50 text-neutral-700 text-[13px] md:text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors shadow-2xs cursor-pointer"
                                            >
                                                <Eye className="w-4 h-4 md:w-3.5 md:h-3.5 text-neutral-500" />
                                                <span>Pratinjau Modul</span>
                                            </button>
                                        </div>
                                    ) : (
                                        <p className="text-xs text-neutral-500 leading-relaxed">
                                            Berkas modul belum dilampirkan.
                                        </p>
                                    )}
                                </>
                            ) : (
                                <>
                                    <div className="space-y-1">
                                        <span className="text-[11px] md:text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-400">
                                            Modul Pembelajaran
                                        </span>
                                        <h3 className="text-base font-bold text-neutral-900 leading-snug">
                                            Belum Ada Modul Khusus Tanggal Ini
                                        </h3>
                                        <p className="text-[13px] md:text-xs text-neutral-500 leading-relaxed">
                                            Belum ada modul untuk {formattedActiveSessionDate}.
                                        </p>
                                    </div>

                                    <div className="py-2.5 border-y border-neutral-200/70 divide-y divide-neutral-100 text-[13px] md:text-xs">
                                        <div className="flex items-center justify-between gap-2 py-1.5 min-w-0">
                                            <span className="text-neutral-500 shrink-0">Pengajar</span>
                                            <span className="font-semibold text-neutral-900 truncate text-right">
                                                {sessionWindowMeta?.teacherName || user?.bidang?.nama_guru || referenceMaterial?.material.teacherName || 'Instruktur DTP'}
                                            </span>
                                        </div>
                                        <div className="flex items-center justify-between gap-2 py-1.5 min-w-0">
                                            <span className="text-neutral-500 shrink-0">Bidang</span>
                                            <span className="font-semibold text-neutral-800 truncate text-right">
                                                {bidangName || 'Bidang Keahlian DTP'}
                                            </span>
                                        </div>
                                    </div>

                                    {referenceMaterial && (
                                        <div className="pt-1 space-y-2">
                                            <div className="flex items-center justify-between gap-2 text-[11px] text-neutral-500">
                                                <span className="font-semibold uppercase tracking-wider text-neutral-400">
                                                    Referensi Modul Terbaru
                                                </span>
                                                <span className="font-mono">{referenceMaterial.formattedDate}</span>
                                            </div>
                                            <div className="flex items-center justify-between gap-2 py-2 px-3 rounded-xl bg-neutral-100/70 md:bg-white border-0 md:border md:border-neutral-200/80">
                                                <div className="min-w-0">
                                                    <p className="text-xs font-semibold text-neutral-800 truncate">
                                                        {referenceMaterial.material.title}
                                                    </p>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => onOpenPreviewMaterial(referenceMaterial.material)}
                                                    className="shrink-0 inline-flex items-center gap-1 text-xs font-semibold text-[#D6001C] hover:underline cursor-pointer"
                                                >
                                                    <Eye className="w-3.5 h-3.5" />
                                                    <span>Lihat</span>
                                                </button>
                                            </div>
                                        </div>
                                    )}
                                </>
                            )}
                        </div>

                        <div className="lg:col-span-7 py-4 px-0 md:p-6 space-y-4 bg-transparent md:bg-white md:rounded-br-2xl">
                            {todayLogbook && !isEditing ? (
                                <div className="space-y-4">
                                    <div className="space-y-2 pb-2.5 border-b border-neutral-100">
                                        <div className="flex items-center justify-between gap-2 flex-wrap">
                                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold bg-white text-emerald-700 border border-emerald-300 whitespace-nowrap shrink-0">
                                                <Check className="w-3.5 h-3.5 text-emerald-700" />
                                                Logbook Terkirim
                                            </span>

                                            <div className="flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-lg border border-neutral-200 bg-white">
                                                <span
                                                    className={`w-2 h-2 rounded-full ${
                                                        (todayLogbook.status_capaian || '').toLowerCase().includes('merah')
                                                            ? 'bg-[#D6001C]'
                                                            : (todayLogbook.status_capaian || '').toLowerCase().includes('kuning')
                                                            ? 'bg-amber-600'
                                                            : 'bg-emerald-600'
                                                    }`}
                                                />
                                                <span className="text-neutral-800">
                                                    {(todayLogbook.status_capaian || '').toLowerCase().includes('merah')
                                                        ? 'Butuh Arahan'
                                                        : (todayLogbook.status_capaian || '').toLowerCase().includes('kuning')
                                                        ? 'Dalam Proses'
                                                        : 'Tuntas Mandiri'}
                                                </span>
                                            </div>
                                        </div>

                                        {(() => {
                                            const submittedLabel = formatLogbookSubmitTime(todayLogbook.created_at);
                                            const updatedLabel = hasDistinctUpdatedTime(
                                                todayLogbook.created_at,
                                                todayLogbook.updated_at
                                            )
                                                ? formatLogbookSubmitTime(todayLogbook.updated_at)
                                                : null;
                                            if (!submittedLabel) return null;
                                            return (
                                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono text-neutral-500">
                                                    <span className="inline-flex items-center gap-1.5">
                                                        <Clock className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                                                        <span>Dikirim: {submittedLabel}</span>
                                                    </span>
                                                    {updatedLabel && (
                                                        <span className="text-neutral-400">
                                                            • Diperbarui: {updatedLabel}
                                                        </span>
                                                    )}
                                                </div>
                                            );
                                        })()}
                                    </div>

                                    <div className="divide-y divide-neutral-100">
                                        {(() => {
                                            const { capaian, kendala, solusi, refleksi } = parseStructuredReflection(
                                                todayLogbook.ringkasan_aktivitas || todayLogbook.kegiatan
                                            );
                                            const submittedMeta = getArtifactMeta(todayLogbook.link_bukti_karya);
                                            return (
                                                <>
                                                    <div className="py-3 space-y-1">
                                                        <span className="text-xs font-bold text-neutral-600">Hasil Praktikum</span>
                                                        <p className="text-sm text-neutral-900 whitespace-pre-line leading-relaxed">
                                                            {capaian || '-'}
                                                        </p>
                                                    </div>

                                                    {kendala && (
                                                        <div className="py-3 space-y-1">
                                                            <span className="text-xs font-bold text-neutral-600">Kendala</span>
                                                            <p className="text-sm text-neutral-800 whitespace-pre-line leading-relaxed">
                                                                {kendala}
                                                            </p>
                                                        </div>
                                                    )}

                                                    {solusi && (
                                                        <div className="py-3 space-y-1">
                                                            <span className="text-xs font-bold text-neutral-600">Solusi yang Dilakukan</span>
                                                            <p className="text-sm text-neutral-800 whitespace-pre-line leading-relaxed">
                                                                {solusi}
                                                            </p>
                                                        </div>
                                                    )}

                                                    {refleksi && (
                                                        <div className="py-3 space-y-1">
                                                            <span className="text-xs font-bold text-neutral-600">Refleksi Pembelajaran</span>
                                                            <p className="text-sm text-neutral-800 whitespace-pre-line leading-relaxed">
                                                                {refleksi}
                                                            </p>
                                                        </div>
                                                    )}

                                                    {todayLogbook.link_bukti_karya && (
                                                        <div className="pt-3">
                                                            {submittedMeta?.isPhoto ? (
                                                                <div className="flex items-center gap-3 py-2">
                                                                    <Image
                                                                        src={getStorageUrl(todayLogbook.link_bukti_karya)}
                                                                        alt="Dokumentasi Praktikum"
                                                                        width={56}
                                                                        height={56}
                                                                        unoptimized
                                                                        onClick={() => onOpenPreviewPhoto(getStorageUrl(todayLogbook.link_bukti_karya!))}
                                                                        className="w-14 h-14 rounded-lg object-cover border border-neutral-200 cursor-pointer hover:opacity-90"
                                                                    />
                                                                    <div className="min-w-0">
                                                                        <p className="text-[13px] md:text-xs font-bold text-neutral-900 truncate">Foto Dokumentasi Lab</p>
                                                                        <span className="text-xs md:text-[11px] text-neutral-500">Klik untuk perbesar</span>
                                                                    </div>
                                                                </div>
                                                            ) : submittedMeta?.isFile ? (
                                                                <a
                                                                    href={getStorageUrl(todayLogbook.link_bukti_karya)}
                                                                    target="_blank"
                                                                    rel="noopener noreferrer"
                                                                    download={submittedMeta.fileName}
                                                                    className="inline-flex items-center gap-2 min-h-[42px] md:min-h-0 text-[13px] md:text-xs font-semibold px-3.5 py-2 rounded-xl bg-neutral-100/80 md:bg-neutral-50 hover:bg-neutral-100 border-0 md:border md:border-neutral-200 text-neutral-800 transition-colors"
                                                                >
                                                                    <Download className="w-4 h-4 text-[#D6001C]" />
                                                                    <span className="truncate max-w-xs">Unduh {submittedMeta.fileName}</span>
                                                                </a>
                                                            ) : (
                                                                <a
                                                                    href={todayLogbook.link_bukti_karya}
                                                                    target="_blank"
                                                                    rel="noopener noreferrer"
                                                                    className="inline-flex items-center gap-2 min-h-[42px] md:min-h-0 text-[13px] md:text-xs font-semibold px-3.5 py-2 rounded-xl bg-neutral-100/80 md:bg-neutral-50 hover:bg-neutral-100 border-0 md:border md:border-neutral-200 text-neutral-800 transition-colors"
                                                                >
                                                                    <Link2 className="w-4 h-4 text-neutral-500" />
                                                                    <span className="truncate max-w-xs">{todayLogbook.link_bukti_karya}</span>
                                                                    <ArrowUpRight className="w-3.5 h-3.5 text-neutral-400" />
                                                                </a>
                                                            )}
                                                        </div>
                                                    )}
                                                </>
                                            );
                                        })()}
                                    </div>
                                </div>
                            ) : (
                                <form onSubmit={handleSubmit} onPaste={handleFormPaste} noValidate className="space-y-5 md:space-y-4">
                                    <div className="flex items-center justify-between pb-1.5 border-b border-neutral-100">
                                        <h3 className="text-sm font-bold text-neutral-900">
                                            {isEditing ? 'Perbarui Logbook' : `Catatan Logbook (${formattedActiveSessionDate})`}
                                        </h3>

                                        {(!todayLogbook && !isEditing) && (
                                            <button
                                                type="button"
                                                onClick={onOpenResetConfirm}
                                                className="min-h-[32px] md:min-h-0 px-2 md:px-0 text-xs md:text-[11px] text-neutral-400 hover:text-neutral-700 inline-flex items-center gap-1 cursor-pointer"
                                            >
                                                <RotateCcw className="w-3.5 h-3.5 md:w-3 md:h-3" />
                                                <span>Bersihkan</span>
                                            </button>
                                        )}
                                    </div>

                                    <div className="space-y-2 md:space-y-1.5">
                                        <label className="text-[13px] md:text-xs font-bold text-neutral-800 block">
                                            Status Pengerjaan
                                        </label>
                                        <div className="flex flex-wrap sm:grid sm:grid-cols-3 gap-2">
                                            <button
                                                type="button"
                                                onClick={() => setStatusCapaian('hijau')}
                                                className={`flex-1 min-w-[calc(50%-4px)] sm:min-w-0 min-h-[44px] md:min-h-[40px] py-2 px-3 rounded-xl border text-[13px] md:text-xs font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer ${
                                                    statusCapaian === 'hijau'
                                                        ? 'bg-white text-emerald-700 border-emerald-400 shadow-2xs'
                                                        : 'bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-50'
                                                }`}
                                            >
                                                <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                                                <span>Tuntas Mandiri</span>
                                            </button>

                                            <button
                                                type="button"
                                                onClick={() => setStatusCapaian('kuning')}
                                                className={`flex-1 min-w-[calc(50%-4px)] sm:min-w-0 min-h-[44px] md:min-h-[40px] py-2 px-3 rounded-xl border text-[13px] md:text-xs font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer ${
                                                    statusCapaian === 'kuning'
                                                        ? 'bg-white text-amber-700 border-amber-400 shadow-2xs'
                                                        : 'bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-50'
                                                }`}
                                            >
                                                <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                                                <span>Dalam Proses</span>
                                            </button>

                                            <button
                                                type="button"
                                                onClick={() => setStatusCapaian('merah')}
                                                className={`w-full sm:w-auto min-h-[44px] md:min-h-[40px] py-2 px-3 rounded-xl border text-[13px] md:text-xs font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer ${
                                                    statusCapaian === 'merah'
                                                        ? 'bg-white text-[#D6001C] border-red-400 shadow-2xs'
                                                        : 'bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-50'
                                                }`}
                                            >
                                                <span className="w-2 h-2 rounded-full bg-[#D6001C] shrink-0" />
                                                <span>Butuh Arahan</span>
                                            </button>
                                        </div>
                                    </div>

                                    <div className="space-y-2 md:space-y-1.5">
                                        <div className="flex items-center justify-between">
                                            <label htmlFor="capaian" className="text-[13px] md:text-xs font-bold text-neutral-900 block">
                                                Hasil Praktikum <span className="text-[#D6001C]">*</span>
                                            </label>

                                            <div className="flex items-center gap-2">
                                                {speechSupported && (
                                                    <button
                                                        type="button"
                                                        onClick={toggleSpeechRecognition}
                                                        className={`px-2.5 py-1.5 md:px-2.5 md:py-1 rounded-lg md:rounded-md text-xs md:text-[11px] inline-flex items-center gap-1 cursor-pointer transition-colors ${
                                                            isListeningCapaian
                                                                ? 'bg-[#D6001C] text-white animate-pulse font-bold'
                                                                : 'bg-neutral-100 hover:bg-neutral-200 text-neutral-700 font-medium'
                                                        }`}
                                                        title={isListeningCapaian ? 'Ketuk untuk berhenti' : 'Dikte suara'}
                                                    >
                                                        {isListeningCapaian ? <MicOff className="w-3.5 h-3.5 md:w-3 md:h-3" /> : <Mic className="w-3.5 h-3.5 md:w-3 md:h-3" />}
                                                        <span>
                                                            {isListeningCapaian ? 'Berhenti' : 'Dikte'}
                                                        </span>
                                                    </button>
                                                )}
                                                <span className="text-[11px] md:text-[10px] font-mono text-neutral-400">
                                                    {capaianPraktik.length} karakter
                                                </span>
                                            </div>
                                        </div>

                                        <textarea
                                            ref={capaianTextareaRef}
                                            id="capaian"
                                            rows={3}
                                            maxLength={1000}
                                            value={capaianPraktik}
                                            onChange={(e) => setCapaianPraktik(e.target.value)}
                                            placeholder="Catat hasil praktikum hari ini..."
                                            className={`w-full rounded-xl border px-3.5 py-3 text-base md:text-sm text-neutral-900 placeholder:text-neutral-400 shadow-2xs focus:outline-hidden ${
                                                capaianError
                                                    ? 'border-[#D6001C] focus:border-[#D6001C]'
                                                    : 'border-neutral-200 focus:border-[#D6001C]'
                                            }`}
                                        />
                                        {isListeningCapaian && (
                                            <p className="text-xs text-neutral-600 italic">
                                                {speechInterimText ? `Mendengarkan: "${speechInterimText}"` : 'Silakan berbicara... ketuk Berhenti setelah selesai.'}
                                            </p>
                                        )}
                                        {speechError && (
                                            <p className="text-xs text-[#D6001C] leading-relaxed">
                                                {speechError}
                                            </p>
                                        )}
                                        {capaianError && (
                                            <p className="text-xs font-semibold text-[#D6001C]">
                                                {capaianError}
                                            </p>
                                        )}
                                    </div>

                                    {!shouldShowReflectionFields ? (
                                        <div>
                                            <button
                                                type="button"
                                                onClick={() => setShowOptionalNotes(true)}
                                                className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-600 hover:text-neutral-900 bg-neutral-50 hover:bg-neutral-100 border border-neutral-200/90 px-3 py-1.5 rounded-xl transition-colors cursor-pointer"
                                            >
                                                <span>+ Tambah kendala, solusi &amp; refleksi (opsional)</span>
                                            </button>
                                        </div>
                                    ) : (
                                        <div className="space-y-3 rounded-2xl border border-neutral-200/80 bg-neutral-50/40 p-3.5">
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                                                    Catatan Tambahan
                                                </span>
                                                {statusCapaian === 'hijau' && !hasOptionalNoteContent && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setShowOptionalNotes(false)}
                                                        className="text-[11px] font-semibold text-neutral-500 hover:text-neutral-800 cursor-pointer"
                                                    >
                                                        Sembunyikan
                                                    </button>
                                                )}
                                            </div>

                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                <div className="space-y-1.5">
                                                    <label htmlFor="kendala" className="text-[13px] md:text-xs font-bold text-neutral-800 block">
                                                        Kendala {statusCapaian !== 'hijau' ? '' : '(Opsional)'}
                                                    </label>
                                                    <input
                                                        id="kendala"
                                                        type="text"
                                                        maxLength={500}
                                                        value={kendalaPraktik}
                                                        onChange={(e) => setKendalaPraktik(e.target.value)}
                                                        placeholder="Hambatan saat praktik..."
                                                        className="w-full h-11 md:h-9.5 rounded-xl border border-neutral-200 bg-white px-3 text-base md:text-sm text-neutral-900 placeholder:text-neutral-400 shadow-2xs focus:border-[#D6001C] focus:outline-hidden"
                                                    />
                                                </div>

                                                <div className="space-y-1.5">
                                                    <label htmlFor="solusi" className="text-[13px] md:text-xs font-bold text-neutral-800 block">
                                                        Solusi yang Dilakukan (Opsional)
                                                    </label>
                                                    <input
                                                        id="solusi"
                                                        type="text"
                                                        maxLength={500}
                                                        value={solusiPraktik}
                                                        onChange={(e) => setSolusiPraktik(e.target.value)}
                                                        placeholder="Cara mengatasi kendala..."
                                                        className="w-full h-11 md:h-9.5 rounded-xl border border-neutral-200 bg-white px-3 text-base md:text-sm text-neutral-900 placeholder:text-neutral-400 shadow-2xs focus:border-[#D6001C] focus:outline-hidden"
                                                    />
                                                </div>
                                            </div>

                                            <div className="space-y-1.5">
                                                <label htmlFor="refleksi" className="text-[13px] md:text-xs font-bold text-neutral-800 block">
                                                    Refleksi Pembelajaran (Opsional)
                                                </label>
                                                <input
                                                    id="refleksi"
                                                    type="text"
                                                    maxLength={500}
                                                    value={refleksiPraktik}
                                                    onChange={(e) => setRefleksiPraktik(e.target.value)}
                                                    placeholder="Poin penting yang dipahami hari ini..."
                                                    className="w-full h-11 md:h-9.5 rounded-xl border border-neutral-200 bg-white px-3 text-base md:text-sm text-neutral-900 placeholder:text-neutral-400 shadow-2xs focus:border-[#D6001C] focus:outline-hidden"
                                                />
                                            </div>
                                        </div>
                                    )}

                                    <div className="space-y-2.5 md:space-y-2">
                                        <div className="flex items-center justify-between gap-2 flex-wrap">
                                            <label className="text-[13px] md:text-xs font-bold text-neutral-800 block">
                                                Bukti Praktik (Foto / Berkas / Tautan)
                                            </label>
                                            <div className="inline-flex rounded-xl md:rounded-lg border border-neutral-200 bg-neutral-50 p-1 md:p-0.5 text-xs md:text-[11px]">
                                                <button
                                                    type="button"
                                                    onClick={() => setBuktiType('photo')}
                                                    className={`px-2.5 py-1.5 md:px-2.5 md:py-0.5 rounded-lg md:rounded transition-all cursor-pointer ${
                                                        buktiType === 'photo' ? 'bg-white text-neutral-900 shadow-2xs font-bold' : 'text-neutral-500 hover:text-neutral-800'
                                                    }`}
                                                >
                                                    Foto Lab
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setBuktiType('file')}
                                                    className={`px-2.5 py-1.5 md:px-2.5 md:py-0.5 rounded-lg md:rounded transition-all cursor-pointer ${
                                                        buktiType === 'file' ? 'bg-white text-neutral-900 shadow-2xs font-bold' : 'text-neutral-500 hover:text-neutral-800'
                                                    }`}
                                                >
                                                    Berkas
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setBuktiType('url')}
                                                    className={`px-2.5 py-1.5 md:px-2.5 md:py-0.5 rounded-lg md:rounded transition-all cursor-pointer ${
                                                        buktiType === 'url' ? 'bg-white text-neutral-900 shadow-2xs font-bold' : 'text-neutral-500 hover:text-neutral-800'
                                                    }`}
                                                >
                                                    Tautan
                                                </button>
                                            </div>
                                        </div>

                                        {buktiType === 'file' ? (
                                            <div className="space-y-2">
                                                    <input
                                                        type="file"
                                                        ref={practiceFileInputRef}
                                                        accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.webp"
                                                        onChange={handlePracticeFileUpload}
                                                        className="hidden"
                                                    />
                                                {practiceFileDataUrl ? (
                                                    <div className="rounded-xl border border-neutral-200 p-3 bg-neutral-50 flex items-center justify-between gap-3">
                                                        <div className="flex items-center gap-2.5 min-w-0">
                                                            <FileText className="w-5 h-5 text-[#D6001C] shrink-0" />
                                                            <div className="min-w-0">
                                                                <p className="text-[13px] md:text-xs font-bold text-neutral-900 truncate">
                                                                    {practiceFileName}
                                                                </p>
                                                                <span className="text-[11px] text-emerald-700 font-medium">
                                                                    Berkas praktik siap dilampirkan
                                                                </span>
                                                            </div>
                                                        </div>
                                                        <button
                                                            type="button"
                                                            onClick={removePracticeFile}
                                                            className="min-w-[40px] min-h-[40px] p-2 rounded-lg text-neutral-400 hover:text-red-600 flex items-center justify-center transition-colors cursor-pointer"
                                                            title="Hapus berkas"
                                                        >
                                                            <Trash2 className="w-4 h-4" />
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        onClick={() => practiceFileInputRef.current?.click()}
                                                        className="w-full py-4 px-4 rounded-xl border border-dashed border-neutral-300 hover:border-neutral-400 hover:bg-neutral-50/70 flex flex-col items-center justify-center gap-1 text-center cursor-pointer transition-colors"
                                                    >
                                                        <UploadCloud className="w-5 h-5 text-neutral-500" />
                                                        <span className="text-xs font-bold text-neutral-800">
                                                            Pilih Berkas Praktik
                                                        </span>
                                                        <span className="text-[11px] text-neutral-400">
                                                            PDF, DOC/DOCX, atau gambar JPG/PNG/WebP (Maks. 5 MB)
                                                        </span>
                                                    </button>
                                                )}
                                            </div>
                                        ) : buktiType === 'photo' ? (
                                            <div className="space-y-2">
                                                <input
                                                    type="file"
                                                    ref={cameraInputRef}
                                                    accept="image/*"
                                                    capture="environment"
                                                    onChange={handlePhotoUpload}
                                                    className="hidden"
                                                />
                                                <input
                                                    type="file"
                                                    ref={galleryInputRef}
                                                    accept="image/*"
                                                    onChange={handlePhotoUpload}
                                                    className="hidden"
                                                />

                                                {photoDataUrl ? (
                                                    <div className="relative rounded-xl border border-neutral-200 p-3 bg-neutral-50 flex items-center justify-between gap-3 shadow-2xs">
                                                        <div className="flex items-center gap-3 min-w-0">
                                                            <Image
                                                                src={getStorageUrl(photoDataUrl)}
                                                                alt="Preview"
                                                                width={48}
                                                                height={48}
                                                                unoptimized
                                                                onClick={() => onOpenPreviewPhoto(getStorageUrl(photoDataUrl))}
                                                                className="w-12 h-12 rounded-lg object-cover border border-neutral-200 cursor-pointer shrink-0"
                                                            />
                                                            <div className="min-w-0">
                                                                <p className="text-[13px] md:text-xs font-bold text-neutral-900 truncate">
                                                                    {photoFileName}
                                                                </p>
                                                                <span className="text-[11px] md:text-[10px] text-emerald-700 font-medium inline-flex items-center gap-1">
                                                                    <Check className="w-3 h-3" />
                                                                    Foto siap dilampirkan
                                                                </span>
                                                            </div>
                                                        </div>
                                                        <button
                                                            type="button"
                                                            onClick={removePhoto}
                                                            className="min-w-[40px] min-h-[40px] p-2 rounded-lg text-neutral-400 hover:text-red-600 hover:bg-neutral-100 flex items-center justify-center transition-colors cursor-pointer"
                                                            title="Hapus foto"
                                                        >
                                                            <Trash2 className="w-4 h-4" />
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <>
                                                        <div className="grid grid-cols-2 gap-2.5 md:hidden">
                                                            <button
                                                                type="button"
                                                                onClick={() => cameraInputRef.current?.click()}
                                                                disabled={isCompressingPhoto}
                                                                className="min-h-[84px] p-3.5 rounded-xl border border-neutral-200 hover:border-neutral-300 hover:bg-neutral-50 flex flex-col items-center justify-center gap-1 text-center cursor-pointer transition-all bg-white shadow-2xs"
                                                            >
                                                                <Camera className="w-5 h-5 text-[#D6001C]" />
                                                                <span className="text-[13px] font-bold text-neutral-800">Jepret Kamera</span>
                                                            </button>

                                                            <button
                                                                type="button"
                                                                onClick={() => galleryInputRef.current?.click()}
                                                                disabled={isCompressingPhoto}
                                                                className="min-h-[84px] p-3.5 rounded-xl border border-neutral-200 hover:border-neutral-300 hover:bg-neutral-50 flex flex-col items-center justify-center gap-1 text-center cursor-pointer transition-all bg-white shadow-2xs"
                                                            >
                                                                <ImageIcon className="w-5 h-5 text-neutral-700" />
                                                                <span className="text-[13px] font-bold text-neutral-800">Pilih Galeri</span>
                                                            </button>
                                                        </div>

                                                        <div
                                                            onClick={() => galleryInputRef.current?.click()}
                                                            onDragOver={(e) => {
                                                                e.preventDefault();
                                                                setIsDraggingPhoto(true);
                                                            }}
                                                            onDragLeave={() => setIsDraggingPhoto(false)}
                                                            onDrop={handleDropPhoto}
                                                            className={`hidden md:flex flex-col items-center justify-center gap-1.5 p-5 rounded-xl border border-dashed text-center cursor-pointer transition-colors ${
                                                                isDraggingPhoto
                                                                    ? 'border-[#D6001C] bg-neutral-50'
                                                                    : 'border-neutral-300 hover:border-neutral-400 hover:bg-neutral-50/70'
                                                            }`}
                                                        >
                                                            <UploadCloud className={`w-6 h-6 ${isDraggingPhoto ? 'text-[#D6001C]' : 'text-neutral-400'}`} />
                                                            <p className="text-xs font-bold text-neutral-800">
                                                                {isCompressingPhoto
                                                                    ? 'Memproses gambar...'
                                                                    : 'Klik untuk unggah, seret file, atau tempel screenshot (Ctrl+V)'}
                                                            </p>
                                                            <p className="text-[11px] text-neutral-400">
                                                                JPG, PNG, atau WebP
                                                            </p>
                                                        </div>
                                                    </>
                                                )}
                                            </div>
                                        ) : (
                                            <div className="space-y-1.5">
                                                <div className="relative">
                                                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-neutral-400">
                                                        <Link2 className="w-4 h-4" />
                                                    </div>
                                                    <input
                                                        type="text"
                                                        inputMode="url"
                                                        value={linkBuktiKarya}
                                                        onChange={(e) => setLinkBuktiKarya(e.target.value)}
                                                        onBlur={handleUrlBlur}
                                                        placeholder="Tempel tautan bukti karya..."
                                                        className="w-full min-h-[44px] md:min-h-0 pl-10 pr-3.5 py-2.5 md:py-2 rounded-xl border border-neutral-200 text-base md:text-sm text-neutral-900 placeholder:text-neutral-400 font-mono shadow-2xs focus:border-[#D6001C] focus:outline-hidden"
                                                    />
                                                </div>
                                                {liveArtifactMeta && (
                                                    <div className="flex items-center pt-0.5 text-xs md:text-[11px]">
                                                        <span className={`px-2 py-0.5 rounded border font-semibold ${liveArtifactMeta.color}`}>
                                                            {liveArtifactMeta.label}
                                                        </span>
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>

                                    {draftRestored && (
                                        <div className="flex items-center justify-between text-xs md:text-[11px] pt-2 border-t border-neutral-100">
                                            <span className="inline-flex items-center gap-1 text-emerald-700 font-mono">
                                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                                                Draf dipulihkan otomatis
                                            </span>
                                            <button
                                                type="button"
                                                onClick={onOpenResetConfirm}
                                                className="text-neutral-500 hover:text-red-600 underline cursor-pointer py-1"
                                            >
                                                Bersihkan
                                            </button>
                                        </div>
                                    )}

                                    <div className="space-y-2.5 md:space-y-2 pt-2">
                                        <button
                                            type="submit"
                                            disabled={submitting}
                                            className="w-full h-12 md:h-10 px-5 rounded-xl bg-[#D6001C] hover:bg-[#B50018] active:scale-[0.99] text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-xs transition-all cursor-pointer disabled:opacity-50"
                                        >
                                            {submitting ? (
                                                <>
                                                    <Loader2 className="w-4 h-4 animate-spin" />
                                                    <span>Menyimpan Jurnal...</span>
                                                </>
                                            ) : (
                                                <>
                                                    <Check className="w-4 h-4" />
                                                    <span>{isEditing ? 'Simpan Pembaruan' : 'Kirim Logbook'}</span>
                                                </>
                                            )}
                                        </button>

                                        {isEditing && (
                                            <button
                                                type="button"
                                                onClick={cancelEditing}
                                                className="w-full h-11 md:h-9 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-neutral-700 text-[13px] md:text-xs font-semibold inline-flex items-center justify-center transition-colors cursor-pointer"
                                            >
                                                Batal
                                            </button>
                                        )}
                                    </div>
                                </form>
                            )}
                        </div>
                    </div>
                </div>
            ) : (
                <div className="bg-transparent md:bg-white rounded-none md:rounded-2xl border-0 md:border md:border-neutral-200/90 py-3 px-0 md:p-6 shadow-none md:shadow-xs space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-neutral-200/80 md:border-neutral-100">
                        <div className="flex items-center gap-3.5 min-w-0 flex-1">
                            <div className="w-10 h-10 rounded-xl bg-neutral-100 border border-neutral-200 text-neutral-600 flex items-center justify-center shrink-0">
                                <CalendarClock className="w-5 h-5 text-neutral-600" />
                            </div>
                            <div className="min-w-0 flex-1 space-y-0.5">
                                <h2 className="text-[15px] sm:text-base font-bold text-neutral-900 tracking-tight">
                                    {sessionWindowMeta?.reasonCode === 'WINDOW_EXPIRED'
                                        ? 'Batas Pengisian Logbook Berakhir (24 Jam)'
                                        : 'Menunggu Pengajar Memulai Sesi Kelas'}
                                </h2>
                                <p className="text-[13px] md:text-xs text-neutral-500 leading-relaxed">
                                    {sessionWindowMeta?.reasonCode === 'WINDOW_EXPIRED' && sessionWindowMeta.deadlineLabel
                                        ? `Sesi terakhir${sessionWindowMeta.teacherName ? ` (${sessionWindowMeta.teacherName})` : ''} ditutup pada ${sessionWindowMeta.deadlineLabel}. `
                                        : 'Logbook otomatis terbuka selama 24 jam sejak Guru Internal (Rabu) atau Mentor Industri (Kamis) memulai kelas. '}
                                    Sesi berikutnya: <span className="font-semibold text-neutral-800">{nextSessionInfo.formatted} ({nextSessionInfo.label})</span> • 13:00 - 15:30 WIB
                                </p>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
                            <span className="text-xs font-mono font-semibold px-3 py-1.5 rounded-lg bg-neutral-100 md:bg-neutral-50 border-0 md:border md:border-neutral-200 text-neutral-700 whitespace-nowrap shrink-0">
                                Jadwal: Rabu &amp; Kamis
                            </span>
                        </div>
                    </div>

                    {upcomingMaterialForTrack && (
                        <div className="py-2 px-0 md:py-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="min-w-0 space-y-0.5">
                                <span className="text-[11px] md:text-[10px] font-mono font-bold uppercase text-neutral-400">
                                    Modul Sesi Mendatang
                                </span>
                                <p className="text-sm font-bold text-neutral-900 truncate">
                                    {upcomingMaterialForTrack.title}
                                </p>
                                <p className="text-xs md:text-[11px] text-neutral-500">
                                    Pengajar: {upcomingMaterialForTrack.teacherName}
                                </p>
                            </div>

                            {upcomingMaterialForTrack.contentUrl && (
                                <a
                                    href={getStorageUrl(upcomingMaterialForTrack.contentUrl)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center justify-center gap-2 h-11 md:h-9 px-4 md:px-3.5 rounded-xl md:rounded-lg bg-neutral-900 hover:bg-neutral-800 text-white text-[13px] md:text-xs font-semibold shadow-2xs transition-colors shrink-0"
                                >
                                    <Download className="w-4 h-4 md:w-3.5 md:h-3.5" />
                                    <span>Unduh Modul</span>
                                </a>
                            )}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
