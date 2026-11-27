'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
    ArrowLeft, FileText, Video, Link as LinkIcon,
    Star, Users, ExternalLink, Loader2,
    Pencil, Check, X, Upload, CheckCircle2, AlertCircle
} from 'lucide-react';
import clsx from 'clsx';
import Image from 'next/image';
import { useSidebar } from '@/components/SidebarContext';
import { materialService } from '@/services/materialService';
import { Material, ComprehensionScore } from '@/types';
import { getSafeAvatarUrl } from '@/utils/imageHelper';
import { getStorageUrl } from '@/services/apiClient';

export const SCORE_LABELS: Record<number, string> = {
    1: 'Sangat Tidak Paham',
    2: 'Kurang Paham',
    3: 'Cukup Paham',
    4: 'Paham',
    5: 'Sangat Paham'
};

export const getLearnerPace = (score: number): 'Slow' | 'Middle' | 'Fast' => {
    if (score <= 2) return 'Slow';
    if (score <= 3.5) return 'Middle';
    return 'Fast';
};

export const getLearnerPaceColor = (pace: 'Slow' | 'Middle' | 'Fast') => {
    switch (pace) {
        case 'Fast': return { bg: 'bg-white', text: 'text-emerald-700', border: 'border-emerald-600/40' };
        case 'Middle': return { bg: 'bg-white', text: 'text-neutral-800', border: 'border-neutral-300' };
        case 'Slow': return { bg: 'bg-white', text: 'text-red-700', border: 'border-red-300' };
    }
};

export default function MaterialDetailPage() {
    const params = useParams();
    const { userRole } = useSidebar();
    const materialId = params.id as string;

    const [material, setMaterial] = useState<Material | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [materialScores] = useState<ComprehensionScore[]>([]);

    const isTeacher = userRole === 'internal_mentor' || userRole === 'industry_mentor' || userRole === 'admin';

    // ── In-Place Edit Mode State ──
    const [isEditing, setIsEditing] = useState(false);
    const [editTitle, setEditTitle] = useState('');
    const [editDescription, setEditDescription] = useState('');
    const [changeAttachment, setChangeAttachment] = useState(false);
    const [editAttachmentType, setEditAttachmentType] = useState<'file_berkas' | 'url_eksternal' | 'kombinasi'>('file_berkas');
    const [editAttachmentName, setEditAttachmentName] = useState('');
    const [editFile, setEditFile] = useState<File | null>(null);
    const [editUrl, setEditUrl] = useState('');
    const [isSaving, setIsSaving] = useState(false);
    const [toastMessage, setToastMessage] = useState<string | null>(null);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        let isMounted = true;
        materialService.getById(materialId).then(data => {
            if (isMounted) {
                setMaterial(data);
                setIsLoading(false);
            }
        });
        return () => { isMounted = false; };
    }, [materialId]);

    const avgScore = useMemo(() => {
        if (materialScores.length === 0) return 0;
        return materialScores.reduce((s, c) => s + c.score, 0) / materialScores.length;
    }, [materialScores]);

    const storageUrl = material?.contentUrl ? getStorageUrl(material.contentUrl) : '';

    // ── Edit Handlers ──
    const handleStartEdit = () => {
        if (!material) return;
        setEditTitle(material.title || '');
        setEditDescription(material.description || '');
        setChangeAttachment(false);

        const rawType = material.contentType;
        const initialType: 'file_berkas' | 'url_eksternal' | 'kombinasi' =
            rawType === 'link' || rawType === 'url_eksternal'
                ? 'url_eksternal'
                : 'file_berkas';

        setEditAttachmentType(initialType);
        setEditAttachmentName(material.lampiran?.[0]?.nama_lampiran || material.title || '');
        setEditFile(null);
        setEditUrl(rawType !== 'file_berkas' && rawType !== 'pdf' && rawType !== 'document' ? material.contentUrl : '');
        setErrorMessage(null);
        setIsEditing(true);
    };

    const handleCancelEdit = () => {
        setIsEditing(false);
        setErrorMessage(null);
        setEditFile(null);
        setChangeAttachment(false);
    };

    const handleSaveEdit = async () => {
        if (!material) return;
        if (!editTitle.trim()) {
            setErrorMessage('Judul materi pembelajaran wajib diisi.');
            return;
        }

        if (changeAttachment) {
            if (!editFile && !editUrl.trim()) {
                setErrorMessage('Silakan unggah berkas dokumen atau masukkan tautan URL (bisa keduanya).');
                return;
            }
        }

        setIsSaving(true);
        setErrorMessage(null);

        try {
            const formData = new FormData();
            formData.append('judul_materi', editTitle.trim());
            formData.append('deskripsi', editDescription.trim());
            formData.append('is_visible', '1');

            if (changeAttachment) {
                formData.append('tipe_lampiran', editAttachmentType);
                formData.append('nama_lampiran', editAttachmentName.trim() || editTitle.trim());
                if (editAttachmentType === 'file_berkas' && editFile) {
                    formData.append('file', editFile);
                } else if (editUrl.trim()) {
                    formData.append('url', editUrl.trim());
                }
            }

            await materialService.update(material.id, formData);

            // Refetch fresh material data from database
            const freshData = await materialService.getById(material.id);
            if (freshData) {
                setMaterial(freshData);
            } else {
                setMaterial(prev => prev ? {
                    ...prev,
                    title: editTitle.trim(),
                    description: editDescription.trim(),
                    is_visible: 1,
                } : null);
            }

            setIsEditing(false);
            setChangeAttachment(false);
            setToastMessage('Materi pembelajaran berhasil diperbarui.');
            setTimeout(() => setToastMessage(null), 3500);
        } catch (err: unknown) {
            setErrorMessage((err instanceof Error ? err.message : '') || 'Gagal menyimpan perubahan materi.');
        } finally {
            setIsSaving(false);
        }
    };

    if (isLoading) {
        return (
            <div className="w-full max-w-[1680px] mx-auto py-24 flex flex-col items-center justify-center gap-3">
                <Loader2 className="w-7 h-7 text-[#D6001C] animate-spin" />
                <p className="text-xs text-neutral-500 font-medium">Memuat rincian materi pembelajaran...</p>
            </div>
        );
    }

    if (!material) {
        return (
            <div className="w-full max-w-[1680px] mx-auto py-20 text-center space-y-3">
                <FileText className="h-12 w-12 text-neutral-300 mx-auto" />
                <h2 className="text-base font-bold text-neutral-800">Materi pembelajaran tidak ditemukan</h2>
                <Link
                    href="/materials"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D6001C] hover:text-[#A30015]"
                >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Kembali ke Daftar Materi</span>
                </Link>
            </div>
        );
    }

    // Content Preview Component
    const renderPreview = () => {
        if (!storageUrl) {
            return (
                <div className="bg-white rounded-2xl border border-dashed border-neutral-200/90 p-12 text-center space-y-2">
                    <FileText className="h-10 w-10 text-neutral-300 mx-auto" />
                    <p className="text-xs font-bold text-neutral-800">Lampiran belum diunggah</p>
                    <p className="text-[11px] text-neutral-400 max-w-sm mx-auto">
                        Pengajar belum menyertakan berkas modul ajar atau tautan video tutorial pada sesi ini.
                    </p>
                </div>
            );
        }

        if (material.contentType === 'video' || material.contentType === 'tautan_video') {
            return (
                <div className="relative w-full aspect-video rounded-2xl overflow-hidden bg-black shadow-sm border border-neutral-200">
                    <iframe
                        src={storageUrl}
                        className="absolute inset-0 w-full h-full"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                        title={material.title}
                    />
                </div>
            );
        }

        if (material.contentType === 'pdf' || material.contentType === 'document' || material.contentType === 'file_berkas') {
            return (
                <div className="w-full bg-neutral-900 rounded-2xl overflow-hidden border border-neutral-200 shadow-sm">
                    <div className="h-10 px-4 bg-neutral-900 text-white flex items-center justify-between border-b border-neutral-800 text-xs">
                        <span className="font-medium truncate flex items-center gap-2">
                            <FileText className="w-3.5 h-3.5 text-neutral-400" />
                            <span>{material.lampiran?.[0]?.nama_lampiran || material.title}</span>
                        </span>
                        <a
                            href={storageUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-neutral-300 hover:text-white inline-flex items-center gap-1 text-[11px] font-semibold transition-colors"
                        >
                            <span>Buka di Tab Baru</span>
                            <ExternalLink className="w-3 h-3" />
                        </a>
                    </div>
                    <div className="w-full aspect-[16/10] sm:aspect-[16/9] min-h-[500px]">
                        <iframe
                            src={storageUrl}
                            className="w-full h-full bg-white"
                            title={material.title}
                        />
                    </div>
                </div>
            );
        }

        // Link type
        return (
            <div className="bg-white rounded-2xl border border-neutral-200/90 p-8 text-center space-y-4 shadow-2xs">
                <div className="w-12 h-12 rounded-xl bg-neutral-100 border border-neutral-200/80 flex items-center justify-center mx-auto text-neutral-700">
                    <ExternalLink className="w-5 h-5 text-neutral-600" />
                </div>
                <div className="max-w-md mx-auto space-y-1">
                    <p className="text-sm font-bold text-neutral-900">Sumber Pembelajaran Eksternal</p>
                    <p className="text-xs text-neutral-500 truncate font-mono">{storageUrl}</p>
                </div>
                <a
                    href={storageUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 h-9 px-5 rounded-xl bg-[#D6001C] hover:bg-[#A30015] active:scale-[0.98] text-white text-xs font-bold shadow-xs transition-all cursor-pointer"
                >
                    <span>Buka Tautan Materi</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                </a>
            </div>
        );
    };

    // Score distribution
    const scoreDistribution = [5, 4, 3, 2, 1].map(score => ({
        score,
        count: materialScores.filter(s => s.score === score).length,
        percentage: materialScores.length > 0
            ? (materialScores.filter(s => s.score === score).length / materialScores.length) * 100
            : 0,
    }));

    return (
        <div className="w-full max-w-[1680px] mx-auto space-y-5 pb-20">
            {/* Toast Notification */}
            {toastMessage && (
                <div className="fixed bottom-5 right-5 z-50 bg-neutral-900 text-white text-xs font-semibold px-4 py-2.5 rounded-xl shadow-xl border border-neutral-700 animate-in fade-in duration-200 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>{toastMessage}</span>
                </div>
            )}

            {/* Error Notification */}
            {errorMessage && (
                <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center justify-between gap-2 shadow-2xs animate-in fade-in duration-200">
                    <div className="flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                        <span className="font-semibold">{errorMessage}</span>
                    </div>
                    <button
                        type="button"
                        onClick={() => setErrorMessage(null)}
                        className="text-red-500 hover:text-red-800 p-1 rounded-lg cursor-pointer"
                    >
                        <X className="w-3.5 h-3.5" />
                    </button>
                </div>
            )}

            {/* 1. Top Breadcrumb & Quick Actions Toolbar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 pt-1">
                <div className="flex items-center gap-2.5 flex-wrap">
                    <Link
                        href="/materials"
                        className="inline-flex items-center gap-2 text-xs font-semibold text-neutral-600 hover:text-neutral-900 transition-colors w-fit group"
                    >
                        <div className="w-7 h-7 rounded-lg bg-neutral-100 group-hover:bg-neutral-200 flex items-center justify-center transition-colors">
                            <ArrowLeft className="h-3.5 w-3.5" />
                        </div>
                        <span>Kembali ke Daftar Materi</span>
                    </Link>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                    {!isEditing ? (
                        <>
                            {isTeacher && (
                                <button
                                    type="button"
                                    onClick={handleStartEdit}
                                    className="inline-flex items-center gap-1.5 h-8.5 px-3.5 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-800 text-xs font-semibold shadow-2xs transition-all cursor-pointer"
                                >
                                    <Pencil className="h-3.5 w-3.5 text-neutral-600" />
                                    <span>Edit Materi</span>
                                </button>
                            )}

                            {storageUrl && (
                                <a
                                    href={storageUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 h-8.5 px-3.5 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-700 text-xs font-semibold shadow-2xs transition-all cursor-pointer"
                                >
                                    <ExternalLink className="h-3.5 w-3.5 text-neutral-500" />
                                    <span>Buka di Tab Baru</span>
                                </a>
                            )}
                        </>
                    ) : (
                        <>
                            <button
                                type="button"
                                onClick={handleCancelEdit}
                                disabled={isSaving}
                                className="inline-flex items-center gap-1.5 h-8.5 px-3.5 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-700 text-xs font-semibold shadow-2xs transition-all cursor-pointer disabled:opacity-50"
                            >
                                <X className="h-3.5 w-3.5 text-neutral-500" />
                                <span>Batal</span>
                            </button>

                            <button
                                type="button"
                                onClick={handleSaveEdit}
                                disabled={isSaving}
                                className="inline-flex items-center gap-1.5 h-8.5 px-4 rounded-xl bg-[#D6001C] hover:bg-[#B50018] active:scale-95 text-white text-xs font-bold shadow-2xs transition-all cursor-pointer disabled:opacity-50"
                            >
                                {isSaving ? (
                                    <>
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                        <span>Menyimpan...</span>
                                    </>
                                ) : (
                                    <>
                                        <Check className="h-3.5 w-3.5" />
                                        <span>Simpan Perubahan</span>
                                    </>
                                )}
                            </button>
                        </>
                    )}
                </div>
            </div>

            {/* 2. Executive 2-Column Split Layout */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
                {/* Left Column (8 cols): Header & Media Viewer (or In-Place Form) */}
                <div className="lg:col-span-8 space-y-5">
                    {/* Header: Badges, Title, Silabus */}
                    {!isEditing ? (
                        <div className="space-y-3 pb-3 border-b border-neutral-200/80">
                            <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-neutral-900 text-white">
                                    {material.subject}
                                </span>
                                <span className="text-xs font-mono font-medium px-2.5 py-1 rounded-lg bg-white border border-neutral-200 text-neutral-700 shadow-2xs">
                                    {material.dayOfWeek === 'Rabu' ? 'Sesi Rabu • Internal' : 'Sesi Kamis • Industri'}
                                </span>
                                <span className="text-xs font-medium px-2.5 py-1 rounded-lg bg-white border border-neutral-200 text-neutral-600 shadow-2xs">
                                    {material.contentType === 'video' || material.contentType === 'tautan_video'
                                        ? 'Video Tutorial'
                                        : material.contentType === 'link' || material.contentType === 'url_eksternal'
                                        ? 'Tautan Eksternal'
                                        : 'Dokumen / Modul'}
                                </span>
                            </div>

                            <h1 className="text-2xl sm:text-3xl font-extrabold text-neutral-900 tracking-tight leading-tight">
                                {material.title}
                            </h1>

                            {material.description && (
                                <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed">
                                    {material.description}
                                </p>
                            )}
                        </div>
                    ) : (
                        /* In-Place Editable Header */
                        <div className="space-y-3.5 pb-3 border-b border-neutral-200/80">
                            <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-neutral-900 text-white">
                                    {material.subject}
                                </span>
                                <span className="text-xs font-mono font-medium px-2.5 py-1 rounded-lg bg-white border border-neutral-200 text-neutral-700 shadow-2xs">
                                    {material.dayOfWeek === 'Rabu' ? 'Sesi Rabu • Internal' : 'Sesi Kamis • Industri'}
                                </span>
                                <span className="text-xs font-medium px-2.5 py-1 rounded-lg bg-white border border-neutral-200 text-neutral-600 shadow-2xs">
                                    {changeAttachment
                                        ? (editAttachmentType === 'url_eksternal'
                                            ? 'Tautan Eksternal'
                                            : editAttachmentType === 'kombinasi'
                                            ? 'Berkas & Tautan'
                                            : 'Dokumen / Modul')
                                        : (material.contentType === 'link' || material.contentType === 'url_eksternal'
                                            ? 'Tautan Eksternal'
                                            : 'Dokumen / Modul')}
                                </span>
                            </div>

                            {/* In-Place Title Input */}
                            <div className="space-y-1">
                                <label className="text-[11px] font-bold uppercase tracking-wider text-neutral-400 block">
                                    Judul Materi Pembelajaran <span className="text-red-500">*</span>
                                </label>
                                <input
                                    type="text"
                                    value={editTitle}
                                    onChange={e => setEditTitle(e.target.value)}
                                    maxLength={150}
                                    placeholder="Masukkan judul materi..."
                                    className="w-full text-xl sm:text-2xl font-extrabold text-neutral-900 border border-neutral-300 rounded-xl px-3.5 py-2.5 focus:outline-none focus:ring-2 focus:ring-[#D6001C]/20 focus:border-[#D6001C] bg-white transition-all shadow-2xs"
                                />
                                <p className="text-[10px] text-neutral-400 text-right font-mono">
                                    {editTitle.length}/150 karakter
                                </p>
                            </div>

                            {/* In-Place Description Textarea */}
                            <div className="space-y-1">
                                <label className="text-[11px] font-bold uppercase tracking-wider text-neutral-400 block">
                                    Deskripsi / Capaian Pembelajaran Sesi
                                </label>
                                <textarea
                                    rows={3}
                                    value={editDescription}
                                    onChange={e => setEditDescription(e.target.value)}
                                    placeholder="Tuliskan ringkasan modul, capaian belajar, atau instruksi praktikum untuk sesi ini..."
                                    className="w-full text-xs sm:text-sm text-neutral-800 border border-neutral-300 rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-[#D6001C]/20 focus:border-[#D6001C] bg-white transition-all leading-relaxed shadow-2xs"
                                />
                            </div>
                        </div>
                    )}

                    {/* Media Viewer OR In-Place Attachment Editor */}
                    {!isEditing ? (
                        <div className="space-y-2.5">
                            <div className="flex items-center justify-between">
                                <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-500 flex items-center gap-1.5">
                                    <FileText className="w-3.5 h-3.5 text-neutral-400" />
                                    <span>Media Pembelajaran</span>
                                </h2>
                                {material.lampiran?.[0]?.nama_lampiran && (
                                    <span className="text-[11px] text-neutral-400 font-mono truncate max-w-xs">
                                        {material.lampiran[0].nama_lampiran}
                                    </span>
                                )}
                            </div>

                            {renderPreview()}
                        </div>
                    ) : (
                        /* In-Place Attachment Manager */
                        <div className="space-y-3">
                            <div className="flex items-center justify-between">
                                <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-700 flex items-center gap-1.5">
                                    <FileText className="w-3.5 h-3.5 text-neutral-500" />
                                    <span>Lampiran &amp; Berkas Pembelajaran</span>
                                </h2>
                                <span className="text-[11px] text-neutral-400 font-mono">
                                    {changeAttachment ? 'Mode Penggantian Berkas' : 'Berkas Aktif Dipertahankan'}
                                </span>
                            </div>

                            <div className="bg-white rounded-2xl border border-neutral-200/90 p-4 sm:p-5 shadow-2xs space-y-4">
                                {/* Status Berkas Saat Ini */}
                                <div className="flex items-start sm:items-center justify-between gap-3 p-3 rounded-xl bg-neutral-50 border border-neutral-200/80">
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div className="w-10 h-10 rounded-xl bg-white border border-neutral-200/90 flex items-center justify-center shrink-0">
                                            {material.contentType === 'video' || material.contentType === 'tautan_video' ? (
                                                <Video className="w-5 h-5 text-neutral-600" />
                                            ) : material.contentType === 'link' || material.contentType === 'url_eksternal' ? (
                                                <LinkIcon className="w-5 h-5 text-neutral-600" />
                                            ) : (
                                                <FileText className="w-5 h-5 text-neutral-600" />
                                            )}
                                        </div>
                                        <div className="min-w-0">
                                            <p className="text-xs font-bold text-neutral-900 truncate">
                                                {material.lampiran?.[0]?.nama_lampiran || material.title || 'Berkas Lampiran'}
                                            </p>
                                            <p className="text-[11px] text-neutral-400 truncate font-mono">
                                                {material.contentUrl || 'Tidak ada URL berkas'}
                                            </p>
                                        </div>
                                    </div>

                                    {!changeAttachment ? (
                                        <button
                                            type="button"
                                            onClick={() => setChangeAttachment(true)}
                                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-300 hover:border-neutral-400 bg-white hover:bg-neutral-50 text-neutral-800 text-xs font-semibold shadow-2xs transition-all shrink-0 cursor-pointer"
                                        >
                                            <Upload className="w-3.5 h-3.5 text-neutral-500" />
                                            <span>Ganti Berkas / URL</span>
                                        </button>
                                    ) : (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setChangeAttachment(false);
                                                setEditFile(null);
                                            }}
                                            className="text-xs text-neutral-500 hover:text-neutral-800 underline font-semibold shrink-0 cursor-pointer"
                                        >
                                            Batal Ganti
                                        </button>
                                    )}
                                </div>

                                {/* Form Ganti Berkas / Tautan (Muncul jika changeAttachment === true) */}
                                {changeAttachment && (
                                    <div className="space-y-4 pt-2 border-t border-neutral-100 animate-in fade-in duration-200">
                                        {/* Nama Lampiran Input */}
                                        <div className="space-y-1">
                                            <label className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 block">
                                                Label / Nama Lampiran
                                            </label>
                                            <input
                                                type="text"
                                                value={editAttachmentName}
                                                onChange={e => setEditAttachmentName(e.target.value)}
                                                placeholder="Contoh: Modul Ajar Fundamental Routing - Revisi"
                                                className="w-full text-xs text-neutral-900 border border-neutral-300 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#D6001C]/20 focus:border-[#D6001C] bg-white transition-all shadow-2xs"
                                            />
                                        </div>

                                        {/* File Upload Box */}
                                        <div className="space-y-1.5">
                                            <label className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 block">
                                                Berkas Dokumen Modul (PDF, PPTX, DOCX)
                                            </label>
                                            <input
                                                ref={fileInputRef}
                                                type="file"
                                                accept=".pdf,.pptx,.docx"
                                                onChange={e => {
                                                    const file = e.target.files?.[0] || null;
                                                    setEditFile(file);
                                                    if (file && !editAttachmentName) {
                                                        setEditAttachmentName(file.name.replace(/\.[^/.]+$/, ''));
                                                    }
                                                }}
                                                className="hidden"
                                            />
                                            <div
                                                onClick={() => fileInputRef.current?.click()}
                                                className={clsx(
                                                    "p-5 rounded-2xl border-2 border-dashed text-center cursor-pointer transition-all",
                                                    editFile
                                                        ? "border-emerald-500 bg-emerald-50/30"
                                                        : "border-neutral-300 hover:border-neutral-400 bg-neutral-50/50 hover:bg-neutral-50"
                                                )}
                                            >
                                                <Upload className={clsx("w-6 h-6 mx-auto mb-1.5", editFile ? "text-emerald-600" : "text-neutral-400")} />
                                                {editFile ? (
                                                    <div className="space-y-0.5">
                                                        <p className="text-xs font-bold text-emerald-800">{editFile.name}</p>
                                                        <p className="text-[10px] text-emerald-600 font-mono">
                                                            {(editFile.size / (1024 * 1024)).toFixed(2)} MB • Berkas baru siap disimpan
                                                        </p>
                                                    </div>
                                                ) : (
                                                    <div className="space-y-0.5">
                                                        <p className="text-xs font-bold text-neutral-800">Klik untuk memilih berkas dari komputer</p>
                                                        <p className="text-[10px] text-neutral-400 font-mono">Format: PDF, PPTX, atau DOCX (maksimal 10MB)</p>
                                                    </div>
                                                )}
                                            </div>
                                        </div>

                                        {/* URL Input */}
                                        <div className="space-y-1">
                                            <label className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 block">
                                                Tautan URL Sumber Dokumen / Drive Eksternal
                                            </label>
                                            <div className="relative">
                                                <LinkIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-400" />
                                                <input
                                                    type="url"
                                                    value={editUrl}
                                                    onChange={e => setEditUrl(e.target.value)}
                                                    placeholder="https://docs.google.com/document/d/... atau https://drive.google.com/..."
                                                    className="w-full text-xs text-neutral-900 border border-neutral-300 rounded-xl pl-9 pr-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#D6001C]/20 focus:border-[#D6001C] bg-white transition-all shadow-2xs font-mono"
                                                />
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Pratinjau Tetap Tampil di Bawah (jika tidak sedang mengganti file) */}
                            {!changeAttachment && (
                                <div className="space-y-2 pt-2">
                                    <span className="text-[11px] font-semibold text-neutral-400">Pratinjau Modul Saat Ini:</span>
                                    {renderPreview()}
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* Right Column (4 cols - Sticky): Info & Student Stats */}
                <div className="lg:col-span-4 space-y-5 lg:sticky lg:top-6">
                    {/* Panel Rincian Sesi & Pengajar */}
                    <div className="bg-white rounded-2xl border border-neutral-200/80 p-5 space-y-4 shadow-2xs">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                            Informasi Pengajar &amp; Sesi
                        </h3>

                        {/* Profile Info */}
                        <div className="flex items-center gap-3 pt-1">
                            <div className="w-11 h-11 rounded-xl bg-neutral-100 overflow-hidden relative shrink-0 border border-neutral-200/80">
                                <Image
                                    src={getSafeAvatarUrl(undefined, material.teacherName)}
                                    alt={material.teacherName || 'Pengajar'}
                                    fill
                                    className="object-cover"
                                />
                            </div>
                            <div className="min-w-0">
                                <p className="text-xs font-bold text-neutral-900 truncate">
                                    {material.teacherName || 'Pengajar DTP'}
                                </p>
                                <p className="text-[11px] text-neutral-500 font-medium truncate">
                                    {material.teacherRole || (material.type === 'Internal' ? 'Pengajar Internal' : 'Mentor Industri')}
                                </p>
                            </div>
                        </div>

                        {/* Detail List */}
                        <div className="divide-y divide-neutral-100 border-t border-neutral-100 pt-1 text-xs">
                            <div className="flex items-center justify-between py-2.5">
                                <span className="text-neutral-400">Jadwal Pertemuan</span>
                                <span className="font-semibold text-neutral-800 text-right">
                                    {new Date(material.date).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' })}
                                </span>
                            </div>
                            <div className="flex items-center justify-between py-2.5">
                                <span className="text-neutral-400">Bidang Target</span>
                                <span className="font-semibold text-neutral-800">
                                    {material.subject}
                                </span>
                            </div>
                            <div className="flex items-center justify-between py-2.5">
                                <span className="text-neutral-400">Tipe Lampiran</span>
                                <span className="font-mono font-medium text-neutral-800 capitalize">
                                    {isEditing && changeAttachment
                                        ? editAttachmentType.replace('_', ' ')
                                        : material.contentType?.replace('_', ' ') || 'Berkas Modul'}
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Panel Hasil Pemahaman Siswa (Teacher/Admin View) */}
                    {isTeacher && (
                        <div className="bg-white rounded-2xl border border-neutral-200/80 p-5 space-y-4 shadow-2xs">
                            <div className="flex items-center justify-between">
                                <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-500 flex items-center gap-1.5">
                                    <Users className="w-3.5 h-3.5 text-neutral-400" />
                                    <span>Pemahaman Siswa</span>
                                </h3>
                                {avgScore > 0 && (
                                    <span className="text-xs font-bold text-neutral-900 font-mono inline-flex items-center gap-1">
                                        <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                                        {avgScore.toFixed(1)} / 5.0
                                    </span>
                                )}
                            </div>

                            {materialScores.length === 0 ? (
                                <div className="py-6 text-center text-xs text-neutral-400 bg-neutral-50/70 rounded-xl border border-neutral-200/60 p-4">
                                    <Users className="w-6 h-6 text-neutral-300 mx-auto mb-1.5" />
                                    <p className="font-medium text-neutral-700">Belum ada skor pemahaman</p>
                                    <p className="text-[11px] text-neutral-400 mt-0.5">
                                        Skor pemahaman akan otomatis tercatat saat siswa membuka dan mempelajari modul ini.
                                    </p>
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    {/* Summary Mini Cards */}
                                    <div className="grid grid-cols-3 gap-2 text-center">
                                        <div className="p-2.5 rounded-xl bg-neutral-50 border border-neutral-200/80">
                                            <p className="text-lg font-extrabold text-neutral-900 font-mono">{materialScores.length}</p>
                                            <p className="text-[10px] text-neutral-400">Siswa</p>
                                        </div>
                                        <div className="p-2.5 rounded-xl bg-white border border-emerald-600/40">
                                            <p className="text-lg font-extrabold text-emerald-700 font-mono">
                                                {materialScores.filter(s => s.score >= 4).length}
                                            </p>
                                            <p className="text-[10px] text-emerald-700 font-semibold">Paham (≥4)</p>
                                        </div>
                                        <div className="p-2.5 rounded-xl bg-white border border-neutral-200">
                                            <p className="text-lg font-extrabold text-neutral-700 font-mono">
                                                {materialScores.filter(s => s.score <= 2).length}
                                            </p>
                                            <p className="text-[10px] text-neutral-500">Bantuan (≤2)</p>
                                        </div>
                                    </div>

                                    {/* Distribution bars */}
                                    <div className="space-y-1.5 pt-1">
                                        <p className="text-[11px] font-semibold text-neutral-400">Distribusi Skor Pemahaman:</p>
                                        {scoreDistribution.map(d => (
                                            <div key={d.score} className="flex items-center gap-2 text-xs">
                                                <span className="w-5 text-neutral-500 font-mono font-bold text-[11px] inline-flex items-center gap-0.5">
                                                    {d.score}
                                                    <Star className="w-2.5 h-2.5 text-neutral-400 fill-neutral-400" />
                                                </span>
                                                <div className="flex-1 h-2 bg-neutral-100 rounded-full overflow-hidden">
                                                    <div
                                                        className={clsx(
                                                            "h-full rounded-full transition-all duration-300",
                                                            d.score >= 4 ? "bg-neutral-900" : d.score === 3 ? "bg-neutral-500" : "bg-[#D6001C]"
                                                        )}
                                                        style={{ width: `${d.percentage}%` }}
                                                    />
                                                </div>
                                                <span className="w-8 text-[10px] text-neutral-400 font-mono text-right">{d.count}</span>
                                            </div>
                                        ))}
                                    </div>

                                    {/* List of Students */}
                                    <div className="pt-2 border-t border-neutral-100">
                                        <p className="text-[11px] font-semibold text-neutral-400 mb-2">Siswa Terakhir Mengakses:</p>
                                        <div className="divide-y divide-neutral-100 max-h-48 overflow-y-auto pr-1">
                                            {materialScores.slice(0, 5).map(score => (
                                                <div key={score.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                                                    <div className="flex items-center gap-2 min-w-0">
                                                        <div className="w-6 h-6 rounded-full bg-neutral-100 overflow-hidden relative shrink-0">
                                                            <Image
                                                                src={getSafeAvatarUrl(undefined, score.studentName)}
                                                                alt={score.studentName}
                                                                fill
                                                                className="object-cover"
                                                            />
                                                        </div>
                                                        <div className="min-w-0">
                                                            <p className="font-semibold text-neutral-900 truncate text-[11px]">{score.studentName}</p>
                                                            <p className="text-[10px] text-neutral-400 truncate">{score.studentClass}</p>
                                                        </div>
                                                    </div>
                                                    <span className="font-mono font-bold text-neutral-900 shrink-0 text-xs">
                                                        {score.score}/5
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
