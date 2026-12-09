'use client';

import { useState, useEffect, useRef } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
    ArrowLeft, FileText, Video, Link as LinkIcon,
    ExternalLink, Loader2, Users,
    Pencil, Check, X, Upload, CheckCircle2, AlertCircle
} from 'lucide-react';
import clsx from 'clsx';
import Image from 'next/image';
import { useSidebar } from '@/components/SidebarContext';
import { materialService } from '@/services/materialService';
import { userService } from '@/services/userService';
import { Material } from '@/types';
import { AppUserDTO } from '@/types/api';
import { getSafeAvatarUrl } from '@/utils/imageHelper';
import { getStorageUrl } from '@/services/apiClient';
import { normalizeHttpUrlInput } from '@/utils/urlHelper';

function isEmbeddableDoc(url: string): boolean {
    const cleanUrl = url.split('?')[0].toLowerCase();
    return cleanUrl.endsWith('.pdf') || cleanUrl.includes('/storage/') || cleanUrl.startsWith('blob:') || cleanUrl.startsWith('data:application/pdf');
}

function getHumanContentTypeLabel(rawType?: string | null): string {
    const lower = (rawType || '').toLowerCase();
    if (lower.includes('video')) return 'Video Tutorial';
    if (lower.includes('url') || lower === 'link') return 'Tautan Eksternal';
    if (lower === 'kombinasi') return 'Berkas & Tautan';
    if (lower.includes('pdf')) return 'Dokumen PDF';
    return 'Dokumen / Modul';
}

function formatLocalIndonesianDate(dateStr?: string | null): string {
    if (!dateStr) return '-';
    const match = String(dateStr).trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    const dt = match
        ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
        : new Date(dateStr);
    if (Number.isNaN(dt.getTime())) return String(dateStr);
    return dt.toLocaleDateString('id-ID', {
        weekday: 'long',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
    });
}

function isDirectVideoFile(url: string): boolean {
    const cleanUrl = url.split('?')[0].toLowerCase();
    return cleanUrl.endsWith('.mp4') || cleanUrl.endsWith('.webm') || cleanUrl.endsWith('.ogg');
}

function resolveVideoSource(url: string): { kind: 'video' | 'iframe'; src: string } {
    if (isDirectVideoFile(url)) {
        return { kind: 'video', src: url };
    }
    try {
        const parsed = new URL(url);
        const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
        if (host === 'youtube.com' || host === 'm.youtube.com') {
            const v = parsed.searchParams.get('v');
            if (v) return { kind: 'iframe', src: `https://www.youtube.com/embed/${v}` };
            if (parsed.pathname.startsWith('/shorts/')) {
                const id = parsed.pathname.split('/')[2];
                if (id) return { kind: 'iframe', src: `https://www.youtube.com/embed/${id}` };
            }
        }
        if (host === 'youtu.be') {
            const id = parsed.pathname.replace('/', '');
            if (id) return { kind: 'iframe', src: `https://www.youtube.com/embed/${id}` };
        }
        if (host === 'vimeo.com') {
            const id = parsed.pathname.replace('/', '');
            if (id) return { kind: 'iframe', src: `https://player.vimeo.com/video/${id}` };
        }
    } catch {
        // use raw url
    }
    return { kind: 'iframe', src: url };
}

function extractDomainLabel(url: string): string {
    try {
        return new URL(url).hostname.replace(/^www\./, '');
    } catch {
        return url;
    }
}

export default function MaterialDetailPage() {
    const params = useParams();
    const { userRole } = useSidebar();
    const materialId = params.id as string;

    const [material, setMaterial] = useState<Material | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    const isTeacher = userRole === 'internal_mentor' || userRole === 'industry_mentor' || userRole === 'admin';
    const isStudent = userRole === 'student';

    // ── In-Place Edit Mode State ──
    const [isEditing, setIsEditing] = useState(false);
    const [editTitle, setEditTitle] = useState('');
    const [editDescription, setEditDescription] = useState('');
    const [editChallenge, setEditChallenge] = useState('');
    const [editLearningMode, setEditLearningMode] = useState<'teori' | 'praktik'>('teori');
    const [isTogglingProgress, setIsTogglingProgress] = useState(false);
    const [changeAttachment, setChangeAttachment] = useState(false);
    const [editAttachmentType, setEditAttachmentType] = useState<'file_berkas' | 'tautan_video' | 'url_eksternal' | 'kombinasi'>('file_berkas');
    const [editAttachmentName, setEditAttachmentName] = useState('');
    const [editFile, setEditFile] = useState<File | null>(null);
    const [editUrl, setEditUrl] = useState('');
    const [isSaving, setIsSaving] = useState(false);
    const [bidangStudents, setBidangStudents] = useState<AppUserDTO[]>([]);
    const [toastMessage, setToastMessage] = useState<string | null>(null);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [failedEmbedUrl, setFailedEmbedUrl] = useState<string | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const showToast = (msg: string) => {
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        setToastMessage(msg);
        toastTimerRef.current = setTimeout(() => setToastMessage(null), 3200);
    };

    useEffect(() => {
        let isMounted = true;
        materialService.getById(materialId).then(data => {
            if (!isMounted) return;
            setMaterial(data);
            setIsLoading(false);
            if (isTeacher && data) {
                userService.getAll().then((users) => {
                    if (!isMounted) return;
                    const mBidangId = data.bidang_id ? String(data.bidang_id) : '';
                    const mSubject = (data.subject || '').toLowerCase();
                    const scoped = (users || []).filter((u) => {
                        if (u.role !== 'student') return false;
                        const uBidangId = u.bidang_id ? String(u.bidang_id) : '';
                        const uSub = (u.subject || u.bidang?.nama_bidang || '').toLowerCase();
                        return (
                            (mBidangId && uBidangId === mBidangId) ||
                            (mSubject && uSub && (uSub.includes(mSubject) || mSubject.includes(uSub)))
                        );
                    });
                    setBidangStudents(scoped);
                }).catch(() => {});
            }
        });
        return () => {
            isMounted = false;
            if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        };
    }, [materialId, isTeacher]);

    const handleToggleCompleted = async () => {
        if (!material || isTogglingProgress) return;
        setIsTogglingProgress(true);
        setErrorMessage(null);
        try {
            const res = await materialService.toggleCompleted(material.id);
            setMaterial((prev) =>
                prev
                    ? {
                          ...prev,
                          is_completed_by_me: res.is_completed_by_me,
                          progres_siswas_count: res.progres_siswas_count,
                      }
                    : null
            );
            showToast(
                res.is_completed_by_me
                    ? 'Materi ditandai sudah dipelajari.'
                    : 'Status dipelajari dibatalkan.'
            );
        } catch {
            setErrorMessage('Gagal memperbarui progres belajar.');
        } finally {
            setIsTogglingProgress(false);
        }
    };

    const storageUrl = material?.contentUrl ? getStorageUrl(material.contentUrl) : '';

    // ── Edit Handlers ──
    const handleStartEdit = () => {
        if (!material) return;
        setEditTitle(material.title || '');
        setEditDescription(material.description || '');
        setEditChallenge(material.latihan_challenge || '');
        setEditLearningMode(material.learningMode || (material.type === 'Industrial' ? 'praktik' : 'teori'));
        setChangeAttachment(false);

        const rawType = material.contentType;
        const initialType: 'file_berkas' | 'tautan_video' | 'url_eksternal' | 'kombinasi' =
            rawType === 'video' || rawType === 'tautan_video'
                ? 'tautan_video'
                : rawType === 'link' || rawType === 'url_eksternal'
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

        let normalizedEditUrl = '';
        if (changeAttachment) {
            if (editAttachmentType === 'file_berkas' && !editFile) {
                setErrorMessage('Silakan pilih berkas modul atau praktik untuk diunggah.');
                return;
            }
            if (editAttachmentType === 'url_eksternal' || editAttachmentType === 'tautan_video') {
                if (!editUrl.trim()) {
                    setErrorMessage('Tautan URL lampiran wajib diisi.');
                    return;
                }
                const parsed = normalizeHttpUrlInput(editUrl.trim());
                if (!parsed) {
                    setErrorMessage('Format tautan URL tidak valid. Awali dengan http:// atau https://.');
                    return;
                }
                normalizedEditUrl = parsed;
            } else if (!editFile && !editUrl.trim()) {
                setErrorMessage('Silakan unggah berkas dokumen atau masukkan tautan URL.');
                return;
            }
        }

        setIsSaving(true);
        setErrorMessage(null);

        try {
            const formData = new FormData();
            formData.append('judul_materi', editTitle.trim());
            formData.append('deskripsi', editDescription.trim());
            formData.append('latihan_challenge', editChallenge.trim());
            formData.append('mode_pembelajaran', editLearningMode);
            formData.append('is_visible', '1');

            if (changeAttachment) {
                formData.append('tipe_lampiran', editAttachmentType);
                formData.append('nama_lampiran', editAttachmentName.trim() || editTitle.trim());
                if (editAttachmentType === 'file_berkas' && editFile) {
                    formData.append('file', editFile);
                } else if ((editAttachmentType === 'url_eksternal' || editAttachmentType === 'tautan_video') && normalizedEditUrl) {
                    formData.append('url', normalizedEditUrl);
                } else {
                    if (editFile) formData.append('file', editFile);
                    if (editUrl.trim()) formData.append('url', normalizedEditUrl || editUrl.trim());
                }
            }

            await materialService.update(material.id, formData);

            const freshData = await materialService.getById(material.id);
            if (freshData) {
                setMaterial(freshData);
            } else {
                setMaterial(prev => prev ? {
                    ...prev,
                    title: editTitle.trim(),
                    description: editDescription.trim(),
                    latihan_challenge: editChallenge.trim(),
                    is_visible: 1,
                } : null);
            }

            setIsEditing(false);
            setChangeAttachment(false);
            showToast('Materi pembelajaran berhasil diperbarui.');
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
                    className="inline-flex items-center gap-1.5 text-sm sm:text-xs font-semibold text-[#D6001C] hover:text-[#A30015]"
                >
                    <ArrowLeft className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                    <span>Kembali ke Daftar Materi</span>
                </Link>
            </div>
        );
    }

    const typeLabel = getHumanContentTypeLabel(
        isEditing && changeAttachment ? editAttachmentType : material.contentType
    );

    const renderTeacherSessionInfo = () => (
        <div className="space-y-4">
            <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-neutral-100 overflow-hidden relative shrink-0 border border-neutral-200/80">
                    <Image
                        src={getSafeAvatarUrl(undefined, material.teacherName)}
                        alt={material.teacherName || 'Pengajar'}
                        fill
                        className="object-cover"
                    />
                </div>
                <div className="min-w-0">
                    <p className="text-sm font-bold text-neutral-900 truncate">
                        {material.teacherName || 'Pengajar DTP'}
                    </p>
                    <p className="text-xs text-neutral-500 truncate">
                        {material.teacherRole || (material.type === 'Internal' ? 'Pengajar Internal' : 'Mentor Industri')}
                    </p>
                </div>
            </div>

            <div className="divide-y divide-neutral-100 border-y border-neutral-200/70 text-[13px] sm:text-xs">
                <div className="flex items-center justify-between py-2.5 gap-3">
                    <span className="text-neutral-500">Jadwal Pertemuan</span>
                    <span className="font-semibold text-neutral-800 text-right">
                        {formatLocalIndonesianDate(material.date || material.tanggal_sesi)}
                    </span>
                </div>
                <div className="flex items-center justify-between py-2.5 gap-3">
                    <span className="text-neutral-500">Bidang Target</span>
                    <span className="font-semibold text-neutral-800 text-right">
                        {material.subject}
                    </span>
                </div>
                <div className="flex items-center justify-between py-2.5 gap-3">
                    <span className="text-neutral-500">Format Sesi</span>
                    <span className="font-semibold text-neutral-800 text-right">
                        {material.learningMode === 'praktik' ? 'Praktik & Studi Kasus' : 'Teori & Konsep'}
                    </span>
                </div>
                <div className="flex items-center justify-between py-2.5 gap-3">
                    <span className="text-neutral-500">Tipe Lampiran</span>
                    <span className="font-medium text-neutral-800 text-right">
                        {typeLabel}
                    </span>
                </div>
                {typeof material.progres_siswas_count === 'number' && (
                    <div className="flex items-center justify-between py-2.5 gap-3">
                        <span className="text-neutral-500">Siswa Selesai Belajar</span>
                        <span className="font-mono font-bold text-emerald-700">
                            {material.progres_siswas_count} Siswa
                        </span>
                    </div>
                )}
            </div>
        </div>
    );

    const renderPreview = () => {
        if (!storageUrl) {
            return (
                <div className="py-10 text-center space-y-2 border-y border-neutral-200/80">
                    <FileText className="h-9 w-9 text-neutral-300 mx-auto" />
                    <p className="text-sm font-bold text-neutral-800">Lampiran belum diunggah</p>
                    <p className="text-xs text-neutral-500 max-w-sm mx-auto leading-relaxed">
                        Pengajar belum menyertakan berkas modul ajar atau tautan pada sesi ini.
                    </p>
                </div>
            );
        }

        if (material.contentType === 'video' || material.contentType === 'tautan_video' || isDirectVideoFile(storageUrl)) {
            const vid = resolveVideoSource(storageUrl);
            if (vid.kind === 'video') {
                return (
                    <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-black border border-neutral-200">
                        <video src={vid.src} controls className="w-full h-full object-contain" />
                    </div>
                );
            }
            return (
                <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-black border border-neutral-200">
                    <iframe
                        src={vid.src}
                        className="absolute inset-0 w-full h-full"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                        title={material.title}
                    />
                </div>
            );
        }

        if (material.contentType === 'pdf' || material.contentType === 'document' || material.contentType === 'file_berkas') {
            const canEmbed = isEmbeddableDoc(storageUrl) && failedEmbedUrl !== storageUrl;
            return (
                <div className="w-full rounded-xl overflow-hidden border border-neutral-200 bg-white">
                    <div className="min-h-[44px] px-3.5 sm:px-4 py-2 bg-neutral-50 text-neutral-800 flex items-center justify-between gap-3 border-b border-neutral-200 text-xs">
                        <span className="font-semibold truncate flex items-center gap-2 min-w-0">
                            <FileText className="w-4 h-4 text-[#D6001C] shrink-0" />
                            <span className="truncate">{material.lampiran?.[0]?.nama_lampiran || material.title}</span>
                        </span>
                        <a
                            href={storageUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-neutral-800 hover:text-[#D6001C] inline-flex items-center gap-1.5 text-xs font-bold transition-colors shrink-0 py-1"
                        >
                            <span>Buka di Tab Baru</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                    </div>
                    {canEmbed ? (
                        <div className="w-full h-[46vh] sm:h-[600px] bg-white">
                            <iframe
                                src={storageUrl}
                                onError={() => setFailedEmbedUrl(storageUrl)}
                                className="w-full h-full bg-white"
                                title={material.title}
                            />
                        </div>
                    ) : (
                        <div className="p-8 text-center space-y-3">
                            <FileText className="w-9 h-9 text-neutral-400 mx-auto" />
                            <div className="max-w-md mx-auto space-y-1">
                                <p className="text-sm font-bold text-neutral-900">Pratinjau Tersemat Tidak Tersedia</p>
                                <p className="text-xs text-neutral-500 leading-relaxed">
                                    Format berkas ini perlu dibuka langsung atau diunduh untuk dibaca dengan nyaman.
                                </p>
                            </div>
                            <a
                                href={storageUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center justify-center gap-2 h-11 sm:h-9.5 px-5 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white text-sm sm:text-xs font-bold transition-colors"
                            >
                                <span>Buka Dokumen</span>
                                <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                        </div>
                    )}
                </div>
            );
        }

        // Link type (datar bersih tanpa card bertumpuk)
        return (
            <div className="py-6 sm:py-8 border-y border-neutral-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-neutral-100 border border-neutral-200/80 flex items-center justify-center shrink-0">
                        <ExternalLink className="w-4.5 h-4.5 text-neutral-700" />
                    </div>
                    <div className="min-w-0 space-y-0.5">
                        <p className="text-sm font-bold text-neutral-900">
                            Sumber Pembelajaran ({extractDomainLabel(storageUrl)})
                        </p>
                        <p className="text-xs text-neutral-500 truncate font-mono">{storageUrl}</p>
                    </div>
                </div>
                <a
                    href={storageUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 h-11 sm:h-9.5 px-5 rounded-xl bg-[#D6001C] hover:bg-[#A30015] active:scale-[0.98] text-white text-sm sm:text-xs font-bold transition-all cursor-pointer shrink-0"
                >
                    <span>Buka Tautan Materi</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                </a>
            </div>
        );
    };

    const renderEditActionButtons = () => (
        <div className="flex items-center gap-2.5 flex-wrap">
            <button
                type="button"
                onClick={handleCancelEdit}
                disabled={isSaving}
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 h-11 sm:h-9.5 px-4 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-700 text-sm sm:text-xs font-semibold transition-all cursor-pointer disabled:opacity-50"
            >
                <X className="h-4 w-4 sm:h-3.5 sm:w-3.5 text-neutral-500" />
                <span>Batal</span>
            </button>

            <button
                type="button"
                onClick={handleSaveEdit}
                disabled={isSaving}
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 h-11 sm:h-9.5 px-5 rounded-xl bg-[#D6001C] hover:bg-[#B50018] active:scale-95 text-white text-sm sm:text-xs font-bold transition-all cursor-pointer disabled:opacity-50"
            >
                {isSaving ? (
                    <>
                        <Loader2 className="h-4 w-4 sm:h-3.5 sm:w-3.5 animate-spin" />
                        <span>Menyimpan...</span>
                    </>
                ) : (
                    <>
                        <Check className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                        <span>Simpan Perubahan</span>
                    </>
                )}
            </button>
        </div>
    );

    const renderStudentProgressButton = (visibilityClass = '') => (
        <button
            type="button"
            onClick={handleToggleCompleted}
            disabled={isTogglingProgress}
            className={clsx(
                'w-fit shrink-0 items-center justify-center gap-1.5 h-9 px-3.5 rounded-xl border text-xs font-semibold transition-all active:scale-[0.98] cursor-pointer disabled:opacity-50',
                material?.is_completed_by_me
                    ? 'bg-emerald-600 hover:bg-emerald-700 border-emerald-600 text-white'
                    : 'bg-neutral-100 hover:bg-neutral-200 border-neutral-200 text-neutral-700',
                visibilityClass
            )}
        >
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            <span>
                {material?.is_completed_by_me ? 'Sudah Dipelajari' : 'Tandai Dipelajari'}
            </span>
        </button>
    );

    return (
        <div className="w-full max-w-[1680px] mx-auto space-y-5 pb-20">
            {/* Toast Notification (Auto-dismiss + tombol tutup) */}
            {toastMessage && (
                <div className="fixed bottom-22 left-4 right-4 sm:left-auto sm:right-6 md:bottom-6 z-50 bg-neutral-900 text-white text-[13px] sm:text-xs font-semibold px-4 py-3 sm:py-2.5 rounded-xl shadow-xl border border-neutral-700 animate-in fade-in duration-200 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 min-w-0">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span className="truncate">{toastMessage}</span>
                    </div>
                    <button
                        type="button"
                        onClick={() => setToastMessage(null)}
                        className="text-neutral-400 hover:text-white p-0.5 cursor-pointer shrink-0"
                        aria-label="Tutup notifikasi"
                    >
                        <X className="w-3.5 h-3.5" />
                    </button>
                </div>
            )}

            {/* Error Notification */}
            {errorMessage && (
                <div className="p-3.5 rounded-xl bg-white border border-neutral-200 border-l-4 border-l-[#D6001C] text-neutral-900 text-[13px] sm:text-xs flex items-center justify-between gap-2 shadow-2xs animate-in fade-in duration-200">
                    <div className="flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 text-[#D6001C] shrink-0" />
                        <span className="font-semibold">{errorMessage}</span>
                    </div>
                    <button
                        type="button"
                        onClick={() => setErrorMessage(null)}
                        className="text-neutral-500 hover:text-neutral-900 p-1.5 rounded-lg cursor-pointer"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>
            )}

            {/* 1. Top Breadcrumb & Primary Action Toolbar */}
            <div
                className={clsx(
                    'flex items-center justify-end md:justify-between gap-3 pt-0.5 md:pt-1',
                    !isTeacher && !isEditing && 'hidden md:flex'
                )}
            >
                <div className="hidden md:flex items-center gap-2.5 flex-wrap">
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

                {(isStudent || isTeacher) && (
                    <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto justify-end">
                        {!isEditing ? (
                            <>
                                {isStudent && renderStudentProgressButton('hidden md:inline-flex')}

                                {isTeacher && (
                                    <button
                                        type="button"
                                        onClick={handleStartEdit}
                                        className="w-fit inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-800 text-xs font-semibold transition-all cursor-pointer"
                                    >
                                        <Pencil className="h-3.5 w-3.5 text-neutral-600" />
                                        <span>Edit Materi</span>
                                    </button>
                                )}
                            </>
                        ) : (
                            renderEditActionButtons()
                        )}
                    </div>
                )}
            </div>

            {/* 2. Split Layout (Flat & Clean tanpa Card Bertumpuk) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
                {/* Main Column (8 cols) */}
                <div className="lg:col-span-8 space-y-5">
                    {!isEditing ? (
                        <>
                            {/* Header Konten: 1 Baris Metadata Bersih + Judul + Ringkasan + Challenge */}
                            <div className="space-y-3 pb-4 border-b border-neutral-200/80">
                                <p className="text-xs font-medium text-neutral-500 flex flex-wrap items-center gap-x-2 gap-y-1">
                                    <span className="font-semibold text-neutral-800">{material.subject}</span>
                                    <span className="text-neutral-300">·</span>
                                    <span>{material.dayOfWeek === 'Rabu' ? 'Sesi Rabu (Internal)' : 'Sesi Kamis (Industri)'}</span>
                                    <span className="text-neutral-300">·</span>
                                    <span>{material.learningMode === 'praktik' ? 'Praktik' : 'Teori'}</span>
                                    <span className="text-neutral-300">·</span>
                                    <span>{typeLabel}</span>
                                </p>

                                <h1 className="text-xl sm:text-2xl lg:text-3xl font-extrabold text-neutral-900 tracking-tight leading-tight">
                                    {material.title}
                                </h1>

                                {material.description && (
                                    <p className="text-sm sm:text-[15px] text-neutral-700 leading-relaxed">
                                        {material.description}
                                    </p>
                                )}

                                {material.latihan_challenge && (
                                    <div className="pt-1 pl-3.5 border-l-2 border-l-[#D6001C] space-y-1">
                                        <span className="text-xs font-bold uppercase tracking-wider text-neutral-500 block">
                                            Latihan / Challenge Praktik
                                        </span>
                                        <p className="text-sm sm:text-[15px] text-neutral-800 leading-relaxed whitespace-pre-line">
                                            {material.latihan_challenge}
                                        </p>
                                    </div>
                                )}
                            </div>

                            {/* Mobile Only: Ringkasan Pengajar & Sesi sebelum Viewer PDF */}
                            <div className="block lg:hidden pb-4 border-b border-neutral-200/80">
                                {renderTeacherSessionInfo()}
                            </div>

                            {/* Media Viewer */}
                            <div className="space-y-2.5">
                                <div className="flex items-center justify-between gap-2">
                                    <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-500 flex items-center gap-1.5 shrink-0">
                                        <FileText className="w-3.5 h-3.5 text-neutral-400" />
                                        <span>Media Pembelajaran</span>
                                    </h2>
                                    <div className="flex items-center gap-2 min-w-0">
                                        {material.lampiran?.[0]?.nama_lampiran && (
                                            <span className="hidden md:inline text-xs text-neutral-500 font-mono truncate max-w-xs">
                                                {material.lampiran[0].nama_lampiran}
                                            </span>
                                        )}
                                        {isStudent && renderStudentProgressButton('inline-flex md:hidden')}
                                    </div>
                                </div>

                                {renderPreview()}
                            </div>

                            {/* Monitoring Akses & Progres Siswa (khusus Pengajar/Admin) */}
                            {isTeacher && (bidangStudents.length > 0 || (material.completedStudents && material.completedStudents.length > 0)) && (
                                <div className="pt-4 border-t border-neutral-200/80 space-y-3">
                                    <div className="flex items-center justify-between gap-2">
                                        <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-600 flex items-center gap-1.5">
                                            <Users className="w-3.5 h-3.5 text-neutral-500" />
                                            <span>Akses &amp; Progres Siswa ({bidangStudents.length || material.completedStudents?.length})</span>
                                        </h2>
                                        <span className="text-xs font-mono font-bold text-neutral-800">
                                            {material.progres_siswas_count ?? 0}
                                            {bidangStudents.length > 0 ? `/${bidangStudents.length}` : ''} selesai
                                        </span>
                                    </div>

                                    {bidangStudents.length > 0 && (
                                        <div className="w-full h-1.5 rounded-full bg-neutral-100 overflow-hidden">
                                            <div
                                                className="h-full bg-emerald-500 transition-all duration-300"
                                                style={{
                                                    width: `${Math.min(
                                                        100,
                                                        Math.round(((material.progres_siswas_count ?? 0) / bidangStudents.length) * 100)
                                                    )}%`,
                                                }}
                                            />
                                        </div>
                                    )}

                                    <div className="divide-y divide-neutral-100 border-y border-neutral-200/80">
                                        {bidangStudents.length > 0 ? (
                                            bidangStudents.map((st) => {
                                                const sid = String(st.id_user || st.id || '');
                                                const stName = st.nama_lengkap || st.name || 'Siswa DTP';
                                                const hasExplicitList = Boolean(material.completedStudents && material.completedStudents.length > 0);
                                                const isDone = hasExplicitList
                                                    ? material.completedStudents!.some(
                                                          (cs) => (cs.id && cs.id === sid) || cs.name.toLowerCase() === stName.toLowerCase()
                                                      )
                                                    : null;

                                                return (
                                                    <div key={sid} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                                                        <div className="min-w-0">
                                                            <p className="font-semibold text-neutral-900 truncate">{stName}</p>
                                                            <p className="text-[11px] text-neutral-500 font-mono">
                                                                {st.class || st.kelas || 'XI DTP'}
                                                            </p>
                                                        </div>
                                                        {isDone === true ? (
                                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-emerald-300 text-emerald-700 text-[11px] font-semibold shrink-0">
                                                                <CheckCircle2 className="w-3 h-3" />
                                                                <span>Selesai</span>
                                                            </span>
                                                        ) : isDone === false ? (
                                                            <span className="text-xs text-neutral-400 font-medium shrink-0">
                                                                Belum
                                                            </span>
                                                        ) : (
                                                            <span className="text-xs text-neutral-500 shrink-0">
                                                                Terdaftar
                                                            </span>
                                                        )}
                                                    </div>
                                                );
                                            })
                                        ) : (
                                            material.completedStudents?.map((cs, i) => (
                                                <div key={cs.id || i} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                                                    <span className="font-semibold text-neutral-900 truncate">{cs.name}</span>
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-emerald-300 text-emerald-700 text-[11px] font-semibold shrink-0">
                                                        <CheckCircle2 className="w-3 h-3" />
                                                        <span>Selesai</span>
                                                    </span>
                                                </div>
                                            ))
                                        )}
                                    </div>
                                </div>
                            )}
                        </>
                    ) : (
                        /* In-Place Edit Form */
                        <div className="space-y-5">
                            <div className="space-y-4 pb-4 border-b border-neutral-200/80">
                                <p className="text-xs font-medium text-neutral-500 flex flex-wrap items-center gap-x-2 gap-y-1">
                                    <span className="font-semibold text-neutral-800">{material.subject}</span>
                                    <span className="text-neutral-300">·</span>
                                    <span>{material.dayOfWeek === 'Rabu' ? 'Sesi Rabu (Internal)' : 'Sesi Kamis (Industri)'}</span>
                                    <span className="text-neutral-300">·</span>
                                    <span>{material.learningMode === 'praktik' ? 'Praktik' : 'Teori'}</span>
                                    <span className="text-neutral-300">·</span>
                                    <span>{typeLabel}</span>
                                </p>

                                <div className="space-y-1.5">
                                    <label className="text-xs font-bold uppercase tracking-wider text-neutral-600 block">
                                        Judul Materi Pembelajaran <span className="text-[#D6001C]">*</span>
                                    </label>
                                    <input
                                        type="text"
                                        value={editTitle}
                                        onChange={(e) => {
                                            setEditTitle(e.target.value);
                                            if (errorMessage?.includes('Judul')) setErrorMessage(null);
                                        }}
                                        maxLength={150}
                                        placeholder="Judul materi..."
                                        className={clsx(
                                            'w-full text-lg sm:text-xl font-extrabold text-neutral-900 border rounded-xl px-3.5 py-3 sm:py-2.5 focus:outline-none bg-white transition-colors',
                                            errorMessage?.includes('Judul')
                                                ? 'border-red-500 focus:border-red-600'
                                                : 'border-neutral-300 focus:border-[#D6001C]'
                                        )}
                                    />
                                    <p className="text-xs text-neutral-400 text-right font-mono">
                                        {editTitle.length}/150 karakter
                                    </p>
                                </div>

                                <div className="space-y-1.5">
                                    <label className="text-xs font-bold uppercase tracking-wider text-neutral-600 block">
                                        Format Pembelajaran
                                    </label>
                                    <div className="grid grid-cols-2 gap-1.5 p-1 bg-neutral-100 rounded-xl max-w-sm">
                                        {[
                                            { key: 'teori' as const, label: 'Teori & Konsep' },
                                            { key: 'praktik' as const, label: 'Praktik & Studi Kasus' },
                                        ].map((opt) => (
                                            <button
                                                key={opt.key}
                                                type="button"
                                                onClick={() => setEditLearningMode(opt.key)}
                                                className={clsx(
                                                    'min-h-[40px] sm:min-h-[34px] py-2 sm:py-1.5 px-3 rounded-lg text-[13px] sm:text-xs font-semibold transition-all cursor-pointer',
                                                    editLearningMode === opt.key
                                                        ? 'bg-white text-neutral-900 shadow-2xs font-bold'
                                                        : 'text-neutral-500 hover:text-neutral-800'
                                                )}
                                            >
                                                {opt.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div className="space-y-1.5">
                                    <label className="text-xs font-bold uppercase tracking-wider text-neutral-600 block">
                                        Deskripsi / Capaian Pembelajaran Sesi
                                    </label>
                                    <textarea
                                        rows={3}
                                        value={editDescription}
                                        onChange={e => setEditDescription(e.target.value)}
                                        placeholder="Ringkasan materi atau capaian belajar..."
                                        className="w-full text-base sm:text-sm text-neutral-800 border border-neutral-300 rounded-xl p-3.5 sm:p-3 focus:outline-none focus:border-[#D6001C] bg-white transition-colors leading-relaxed"
                                    />
                                </div>

                                <div className="space-y-1.5">
                                    <label className="text-xs font-bold uppercase tracking-wider text-neutral-600 block">
                                        Latihan / Challenge Siswa (Opsional)
                                    </label>
                                    <textarea
                                        rows={2}
                                        value={editChallenge}
                                        onChange={e => setEditChallenge(e.target.value)}
                                        placeholder="Instruksi latihan (jika ada)..."
                                        className="w-full text-base sm:text-sm text-neutral-800 border border-neutral-300 rounded-xl p-3.5 sm:p-3 focus:outline-none focus:border-[#D6001C] bg-white transition-colors leading-relaxed"
                                    />
                                </div>
                            </div>

                            {/* Lampiran & Berkas Editor (Flat, tanpa nested card border) */}
                            <div className="space-y-4">
                                <div className="flex items-center justify-between gap-2">
                                    <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-700 flex items-center gap-1.5">
                                        <FileText className="w-3.5 h-3.5 text-neutral-500" />
                                        <span>Lampiran Pembelajaran</span>
                                    </h2>
                                    <span className="text-xs text-neutral-500 font-mono">
                                        {changeAttachment ? 'Mengganti berkas' : 'Berkas saat ini'}
                                    </span>
                                </div>

                                <div className="flex items-start sm:items-center justify-between gap-3 py-3 border-y border-neutral-200/80">
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div className="w-10 h-10 rounded-xl bg-neutral-100 border border-neutral-200/80 flex items-center justify-center shrink-0">
                                            {material.contentType === 'video' || material.contentType === 'tautan_video' ? (
                                                <Video className="w-5 h-5 text-neutral-600" />
                                            ) : material.contentType === 'link' || material.contentType === 'url_eksternal' ? (
                                                <LinkIcon className="w-5 h-5 text-neutral-600" />
                                            ) : (
                                                <FileText className="w-5 h-5 text-neutral-600" />
                                            )}
                                        </div>
                                        <div className="min-w-0">
                                            <p className="text-sm sm:text-xs font-bold text-neutral-900 truncate">
                                                {material.lampiran?.[0]?.nama_lampiran || material.title || 'Berkas Lampiran'}
                                            </p>
                                            <p className="text-xs text-neutral-500 truncate font-mono">
                                                {material.contentUrl || 'Tidak ada URL berkas'}
                                            </p>
                                        </div>
                                    </div>

                                    {!changeAttachment ? (
                                        <button
                                            type="button"
                                            onClick={() => setChangeAttachment(true)}
                                            className="inline-flex items-center gap-1.5 h-10 sm:h-9 px-3.5 rounded-xl border border-neutral-300 hover:border-neutral-400 bg-white hover:bg-neutral-50 text-neutral-800 text-xs font-semibold transition-all shrink-0 cursor-pointer"
                                        >
                                            <Upload className="w-3.5 h-3.5 text-neutral-500" />
                                            <span>Ganti Berkas</span>
                                        </button>
                                    ) : (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setChangeAttachment(false);
                                                setEditFile(null);
                                            }}
                                            className="text-xs text-neutral-600 hover:text-neutral-900 underline font-semibold shrink-0 cursor-pointer py-1.5"
                                        >
                                            Batal Ganti
                                        </button>
                                    )}
                                </div>

                                {changeAttachment && (
                                    <div className="space-y-4 pt-1 animate-in fade-in duration-200">
                                        <div className="grid grid-cols-3 gap-1.5 p-1 bg-neutral-100 rounded-xl max-w-md">
                                            <button
                                                type="button"
                                                onClick={() => setEditAttachmentType('file_berkas')}
                                                className={clsx(
                                                    'min-h-[40px] sm:min-h-0 py-2 sm:py-1.5 px-3 rounded-lg text-[13px] sm:text-xs font-semibold transition-all cursor-pointer',
                                                    editAttachmentType === 'file_berkas'
                                                        ? 'bg-white text-neutral-900 shadow-2xs font-bold'
                                                        : 'text-neutral-500 hover:text-neutral-800'
                                                )}
                                            >
                                                Berkas
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setEditAttachmentType('tautan_video')}
                                                className={clsx(
                                                    'min-h-[40px] sm:min-h-0 py-2 sm:py-1.5 px-3 rounded-lg text-[13px] sm:text-xs font-semibold transition-all cursor-pointer',
                                                    editAttachmentType === 'tautan_video'
                                                        ? 'bg-white text-neutral-900 shadow-2xs font-bold'
                                                        : 'text-neutral-500 hover:text-neutral-800'
                                                )}
                                            >
                                                Video
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setEditAttachmentType('url_eksternal')}
                                                className={clsx(
                                                    'min-h-[40px] sm:min-h-0 py-2 sm:py-1.5 px-3 rounded-lg text-[13px] sm:text-xs font-semibold transition-all cursor-pointer',
                                                    editAttachmentType === 'url_eksternal'
                                                        ? 'bg-white text-neutral-900 shadow-2xs font-bold'
                                                        : 'text-neutral-500 hover:text-neutral-800'
                                                )}
                                            >
                                                Tautan
                                            </button>
                                        </div>

                                        <div className="space-y-1.5">
                                            <label className="text-xs font-bold uppercase tracking-wider text-neutral-600 block">
                                                Label / Nama Lampiran
                                            </label>
                                            <input
                                                type="text"
                                                value={editAttachmentName}
                                                onChange={e => setEditAttachmentName(e.target.value)}
                                                placeholder="Nama berkas atau lampiran..."
                                                className="w-full h-11 sm:h-10 text-base sm:text-sm text-neutral-900 border border-neutral-300 rounded-xl px-3.5 py-2 focus:outline-none focus:border-[#D6001C] bg-white transition-colors"
                                            />
                                        </div>

                                        {editAttachmentType === 'file_berkas' && (
                                            <div className="space-y-1.5">
                                                <label className="text-xs font-bold uppercase tracking-wider text-neutral-600 block">
                                                    Berkas Modul / Video MP4 / File Praktik
                                                </label>
                                                <input
                                                    ref={fileInputRef}
                                                    type="file"
                                                    accept=".pdf,.doc,.docx,.ppt,.pptx,.zip,.rar,.sql,.pkt,.txt,.csv,.mp4,.webm"
                                                    onChange={e => {
                                                        const file = e.target.files?.[0] || null;
                                                        if (file && file.size > 15 * 1024 * 1024) {
                                                            setErrorMessage('Ukuran berkas maksimal 15MB.');
                                                            if (fileInputRef.current) fileInputRef.current.value = '';
                                                            return;
                                                        }
                                                        setErrorMessage(null);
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
                                                        'p-5 rounded-xl border-2 border-dashed text-center cursor-pointer transition-all',
                                                        editFile
                                                            ? 'border-emerald-500 bg-neutral-50'
                                                            : 'border-neutral-300 hover:border-neutral-400 bg-neutral-50/50 hover:bg-neutral-50'
                                                    )}
                                                >
                                                    <Upload className={clsx('w-6 h-6 mx-auto mb-1.5', editFile ? 'text-emerald-600' : 'text-neutral-400')} />
                                                    {editFile ? (
                                                        <div className="space-y-0.5">
                                                            <p className="text-sm sm:text-xs font-bold text-emerald-700">{editFile.name}</p>
                                                            <p className="text-xs text-neutral-500 font-mono">
                                                                {(editFile.size / (1024 * 1024)).toFixed(2)} MB • Siap disimpan
                                                            </p>
                                                        </div>
                                                    ) : (
                                                        <div className="space-y-0.5">
                                                            <p className="text-sm sm:text-xs font-bold text-neutral-800">Pilih berkas modul atau praktik</p>
                                                            <p className="text-xs text-neutral-400 font-mono">PDF, PPTX, DOCX, ZIP/SQL/PKT, MP4 (maks 15MB)</p>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        )}

                                        {(editAttachmentType === 'url_eksternal' || editAttachmentType === 'tautan_video') && (
                                            <div className="space-y-1.5">
                                                <label className="text-xs font-bold uppercase tracking-wider text-neutral-600 block">
                                                    {editAttachmentType === 'tautan_video' ? 'Tautan URL Video Pembelajaran' : 'Tautan URL Sumber Dokumen'}
                                                </label>
                                                <div className="relative">
                                                    <LinkIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400" />
                                                    <input
                                                        type="text"
                                                        inputMode="url"
                                                        value={editUrl}
                                                        onChange={(e) => {
                                                            setEditUrl(e.target.value);
                                                            if (errorMessage?.includes('URL') || errorMessage?.includes('tautan')) setErrorMessage(null);
                                                        }}
                                                        placeholder={
                                                            editAttachmentType === 'tautan_video'
                                                                ? 'https://youtube.com/watch?v=...'
                                                                : 'https://drive.google.com/...'
                                                        }
                                                        className={clsx(
                                                            'w-full h-11 sm:h-10 text-base sm:text-sm text-neutral-900 border rounded-xl pl-10 pr-3.5 py-2 focus:outline-none bg-white transition-colors font-mono',
                                                            errorMessage?.includes('URL') || errorMessage?.includes('tautan')
                                                                ? 'border-red-500 focus:border-red-600'
                                                                : 'border-neutral-300 focus:border-[#D6001C]'
                                                        )}
                                                    />
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                )}

                                {!changeAttachment && (
                                    <div className="space-y-2 pt-2">
                                        <span className="text-xs font-semibold text-neutral-500 block">Pratinjau Modul Saat Ini:</span>
                                        {renderPreview()}
                                    </div>
                                )}

                                {/* Tombol Simpan/Batal di bawah form edit agar tidak perlu scroll ke atas */}
                                <div className="pt-4 border-t border-neutral-200/80">
                                    {renderEditActionButtons()}
                                </div>
                            </div>
                        </div>
                    )}
                </div>

                {/* Desktop Sidebar Column (4 cols - Sticky, Datar Tanpa Card) */}
                <div className="hidden lg:block lg:col-span-4 lg:sticky lg:top-20 lg:border-l lg:border-neutral-200/80 lg:pl-7 space-y-4">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                        Informasi Pengajar &amp; Sesi
                    </h3>
                    {renderTeacherSessionInfo()}
                </div>
            </div>
        </div>
    );
}
