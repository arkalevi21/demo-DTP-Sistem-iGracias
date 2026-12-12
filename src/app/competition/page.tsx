'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import {
    Trophy,
    ArrowRight,
    Plus,
    Loader2,
    X,
    ExternalLink,
    Medal,
    Edit2,
    Trash2,
    Calendar,
    UploadCloud,
    Link as LinkIcon,
    Award,
    Search,
    Sparkles,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import clsx from 'clsx';
import { Toast, FormNotice } from '@/components/ui/Toast';
import { validateUploadFile } from '@/utils/fileValidation';
import { useSidebar } from '@/components/SidebarContext';
import { competitionService } from '@/services/competitionService';
import { authService, authStorage } from '@/services/authService';
import { subjectService } from '@/services/subjectService';
import { getSafeImageUrl } from '@/utils/imageHelper';
import { getSafeExternalUrl, normalizeHttpUrlInput } from '@/utils/urlHelper';
import { Competition } from '@/types';
import { EmptyState } from '@/components/ui/EmptyState';
import {
    formatTingkatLabel as formatTingkat,
    normalizeTingkatKey,
    prioritizeCompetitionsByBidang,
    TINGKAT_OPTIONS,
} from '@/utils/competitionHelpers';

interface LombaFormData {
    judul_lomba: string;
    tingkat_lomba: string;
    deskripsi: string;
    tanggal_deadline: string;
    link_pendaftaran: string;
    poster_url: string;
    poster_file: File | null;
}

const initialLombaForm: LombaFormData = {
    judul_lomba: '',
    tingkat_lomba: 'nasional',
    deskripsi: '',
    tanggal_deadline: '',
    link_pendaftaran: '',
    poster_url: '',
    poster_file: null,
};

export default function CompetitionPage() {
    const { userRole } = useSidebar();
    const isAdmin = userRole === 'admin';

    const [challenges, setChallenges] = useState<Competition[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'closed'>('all');
    const [userBidang, setUserBidang] = useState<{ id: string; name: string; code?: string } | null>(null);
    const [onlyRelevantBidang, setOnlyRelevantBidang] = useState(false);

    // Modal state for Lomba CRUD
    const [modalState, setModalState] = useState<{
        isOpen: boolean;
        mode: 'create' | 'edit';
        id?: string;
    }>({ isOpen: false, mode: 'create' });

    const [deleteModal, setDeleteModal] = useState<{
        isOpen: boolean;
        id?: string;
        title?: string;
    }>({ isOpen: false });

    const [lombaForm, setLombaForm] = useState<LombaFormData>(initialLombaForm);
    const [formError, setFormError] = useState<string | null>(null);
    const [isSaving, setIsSaving] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);

    // Toast State
    const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
    const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const posterFileInputRef = useRef<HTMLInputElement>(null);

    const showToast = (message: string, type: 'success' | 'error' = 'success') => {
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        setToast({ message, type });
        toastTimerRef.current = setTimeout(() => setToast(null), 3500);
    };

    const loadData = async () => {
        setIsLoading(true);
        setLoadError(null);
        try {
            const [lombaData, currentUser, subjects] = await Promise.all([
                competitionService.getAll(),
                authService.getCurrentUser().catch(() => authStorage.getUser()),
                subjectService.getAll().catch(() => []),
            ]);
            setChallenges(lombaData || []);

            const effectiveUser = currentUser || authStorage.getUser();
            if (effectiveUser) {
                const userIdStr = String(effectiveUser.id_user ?? effectiveUser.id ?? '');
                const userBidangIdStr = effectiveUser.bidang_id ? String(effectiveUser.bidang_id) : '';
                const matchedSubject = (subjects || []).find((s) => {
                    const sId = String(s.id_bidang ?? s.id ?? '');
                    if (userBidangIdStr && sId === userBidangIdStr) return true;
                    if (
                        (effectiveUser.role === 'internal_mentor' || effectiveUser.role === 'industry_mentor') &&
                        Array.isArray(s.pengajar) &&
                        s.pengajar.some((p) => String(p.id_user ?? p.id ?? '') === userIdStr)
                    ) {
                        return true;
                    }
                    return userIdStr !== '' && String(s.mentorId ?? '') === userIdStr;
                });

                const resolvedName =
                    matchedSubject?.nama_bidang ||
                    matchedSubject?.name ||
                    (effectiveUser.subject && effectiveUser.subject !== 'Bidang Keahlian'
                        ? effectiveUser.subject
                        : '');

                if (resolvedName) {
                    setUserBidang({
                        id: String(matchedSubject?.id_bidang ?? matchedSubject?.id ?? userBidangIdStr),
                        name: resolvedName,
                        code: matchedSubject?.kode_bidang || matchedSubject?.code || '',
                    });
                } else {
                    setUserBidang(null);
                }
            }
        } catch {
            setChallenges([]);
            setLoadError('Gagal memuat informasi lomba dari server. Periksa koneksi lalu muat ulang.');
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        loadData();
        return () => {
            if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        };
    }, []);

    // Check if competition deadline is active
    const isDeadlineActive = (deadlineStr?: string) => {
        if (!deadlineStr) return true;
        const d = new Date(deadlineStr);
        if (isNaN(d.getTime())) return true;
        d.setHours(23, 59, 59, 999);
        return d.getTime() >= Date.now();
    };

    // Prioritaskan kompetisi sesuai bidang pengguna lebih dulu
    const prioritizedChallenges = useMemo(
        () => prioritizeCompetitionsByBidang(challenges, userBidang?.name, userBidang?.code),
        [challenges, userBidang]
    );

    const relevantBidangCount = useMemo(
        () => prioritizedChallenges.filter((c) => c.isRelevantBidang).length,
        [prioritizedChallenges]
    );

    // Filtered challenges
    const filteredChallenges = useMemo(() => {
        return prioritizedChallenges.filter((c) => {
            if (onlyRelevantBidang && !c.isRelevantBidang) return false;

            const matchesSearch =
                (c.title || c.judul_lomba || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                (c.description || c.deskripsi || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                (c.level || c.tingkat_lomba || '').toLowerCase().includes(searchQuery.toLowerCase());

            if (!matchesSearch) return false;

            const active = isDeadlineActive(c.deadline || c.tanggal_deadline);
            if (statusFilter === 'active') return active;
            if (statusFilter === 'closed') return !active;
            return true;
        });
    }, [prioritizedChallenges, searchQuery, statusFilter, onlyRelevantBidang]);

    // Open Modal Handlers
    const [filePreviewUrl, setFilePreviewUrl] = useState<string | null>(null);

    useEffect(() => {
        if (!lombaForm.poster_file) {
            setFilePreviewUrl(null);
            return;
        }
        const url = URL.createObjectURL(lombaForm.poster_file);
        setFilePreviewUrl(url);
        return () => URL.revokeObjectURL(url);
    }, [lombaForm.poster_file]);

    const effectivePosterPreview = filePreviewUrl || getSafeImageUrl(lombaForm.poster_url);

    const openCreateModal = () => {
        setLombaForm(initialLombaForm);
        setFormError(null);
        setModalState({ isOpen: true, mode: 'create' });
    };

    const openEditModal = (c: Competition) => {
        const rawDeadline = c.deadline || c.tanggal_deadline || '';
        const cleanDeadline = rawDeadline.includes('T') ? rawDeadline.split('T')[0] : rawDeadline;

        setLombaForm({
            judul_lomba: c.title || c.judul_lomba || '',
            tingkat_lomba: normalizeTingkatKey(c.tingkat_lomba || c.level),
            deskripsi: c.description || c.deskripsi || '',
            tanggal_deadline: cleanDeadline,
            link_pendaftaran: c.link_pendaftaran || '',
            poster_url: c.image || c.poster_url || '',
            poster_file: null,
        });
        setFormError(null);
        setModalState({
            isOpen: true,
            mode: 'edit',
            id: String(c.id_lomba || c.id),
        });
    };

    const openDeleteModal = (c: Competition) => {
        setDeleteModal({
            isOpen: true,
            id: String(c.id_lomba || c.id),
            title: c.title || c.judul_lomba || 'Kompetisi',
        });
    };

    // Save Lomba (Create / Update)
    const handleSaveLomba = async (e: React.FormEvent) => {
        e.preventDefault();
        setFormError(null);

        const judul = lombaForm.judul_lomba.trim();
        const deskripsi = lombaForm.deskripsi.trim();
        const deadline = lombaForm.tanggal_deadline;

        const rawRegLink = lombaForm.link_pendaftaran.trim();
        const rawPosterUrl = lombaForm.poster_url.trim();

        if (!judul) {
            const msg = 'Judul lomba wajib diisi';
            setFormError(msg);
            showToast(msg, 'error');
            return;
        }
        if (judul.length > 150) {
            const msg = 'Judul lomba maksimal 150 karakter';
            setFormError(msg);
            showToast(msg, 'error');
            return;
        }
        if (!deadline) {
            const msg = 'Batas deadline pendaftaran wajib diisi';
            setFormError(msg);
            showToast(msg, 'error');
            return;
        }
        if (!deskripsi) {
            const msg = 'Deskripsi lomba wajib diisi';
            setFormError(msg);
            showToast(msg, 'error');
            return;
        }

        let normalizedRegLink: string | null = null;
        if (rawRegLink) {
            normalizedRegLink = normalizeHttpUrlInput(rawRegLink);
            if (!normalizedRegLink) {
                const msg = 'Link pendaftaran tidak valid. Gunakan URL lengkap (contoh: https://...)';
                setFormError(msg);
                showToast(msg, 'error');
                return;
            }
        }

        let normalizedPosterUrl: string | null = null;
        if (!lombaForm.poster_file && rawPosterUrl) {
            normalizedPosterUrl = rawPosterUrl.startsWith('/storage/')
                ? rawPosterUrl
                : normalizeHttpUrlInput(rawPosterUrl);
            if (!normalizedPosterUrl) {
                const msg = 'URL poster tidak valid. Gunakan URL gambar yang lengkap (contoh: https://...)';
                setFormError(msg);
                showToast(msg, 'error');
                return;
            }
        }

        try {
            setIsSaving(true);

            let body: FormData | Record<string, string | null>;
            if (lombaForm.poster_file) {
                const fd = new FormData();
                fd.append('judul_lomba', judul);
                fd.append('tingkat_lomba', lombaForm.tingkat_lomba);
                fd.append('deskripsi', deskripsi);
                fd.append('tanggal_deadline', deadline);
                if (normalizedRegLink) {
                    fd.append('link_pendaftaran', normalizedRegLink);
                }
                fd.append('poster', lombaForm.poster_file);
                body = fd;
            } else {
                body = {
                    judul_lomba: judul,
                    tingkat_lomba: lombaForm.tingkat_lomba,
                    deskripsi: deskripsi,
                    tanggal_deadline: deadline,
                    link_pendaftaran: normalizedRegLink,
                    poster_url: normalizedPosterUrl,
                };
            }

            if (modalState.mode === 'create') {
                await competitionService.store(body);
                showToast('Informasi lomba berhasil ditambahkan');
            } else if (modalState.mode === 'edit' && modalState.id) {
                await competitionService.update(modalState.id, body);
                showToast('Informasi lomba berhasil diperbarui');
            }

            setModalState({ isOpen: false, mode: 'create' });
            await loadData();
        } catch (err: unknown) {
            const rawMsg = err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan informasi lomba';
            const lower = rawMsg.toLowerCase();
            let friendlyMsg = rawMsg;

            if (lower.includes('sqlstate[22001]') || lower.includes('data too long') || lower.includes('1406')) {
                if (lower.includes('poster_url')) {
                    friendlyMsg = 'URL poster terlalu panjang untuk batas kolom server. Perpendek URL atau unggah file gambar poster langsung.';
                } else if (lower.includes('link_pendaftaran')) {
                    friendlyMsg = 'Tautan pendaftaran terlalu panjang untuk batas kolom server. Gunakan URL yang lebih ringkas.';
                } else if (lower.includes('judul_lomba')) {
                    friendlyMsg = 'Judul lomba terlalu panjang. Mohon ringkas judul lomba.';
                } else if (lower.includes('deskripsi')) {
                    friendlyMsg = 'Deskripsi lomba melebihi batas panjang karakter server. Mohon ringkas deskripsi.';
                } else {
                    friendlyMsg = 'Ada isian teks/URL yang terlalu panjang untuk disimpan ke server. Mohon periksa kembali input Anda.';
                }
            } else if (lower.includes('sqlstate')) {
                friendlyMsg = 'Gagal menyimpan data ke server. Periksa kembali isian formulir Anda.';
            }

            setFormError(friendlyMsg);
            showToast(friendlyMsg, 'error');
        } finally {
            setIsSaving(false);
        }
    };

    // Confirm Delete
    const handleConfirmDelete = async () => {
        if (!deleteModal.id) return;
        try {
            setIsDeleting(true);
            await competitionService.delete(deleteModal.id);
            setChallenges((prev) => prev.filter((c) => String(c.id_lomba || c.id) !== deleteModal.id));
            setDeleteModal({ isOpen: false });
            showToast('Informasi lomba berhasil dihapus');
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : 'Gagal menghapus informasi lomba';
            showToast(msg, 'error');
        } finally {
            setIsDeleting(false);
        }
    };

    // Metrics calculation
    const nationalCount = challenges.filter(
        (c) =>
            (c.level || c.tingkat_lomba || '').toLowerCase().includes('nasional') ||
            (c.level || c.tingkat_lomba || '').toLowerCase().includes('inter')
    ).length;

    const activeCount = challenges.filter((c) => isDeadlineActive(c.deadline || c.tanggal_deadline)).length;

    if (isLoading) {
        return (
            <div className="w-full max-w-[1680px] mx-auto py-24 flex flex-col items-center justify-center gap-3">
                <Loader2 className="w-8 h-8 text-[#D6001C] animate-spin" />
                <p className="text-sm text-neutral-500 font-medium">Memuat info lomba &amp; kompetisi...</p>
            </div>
        );
    }

    return (
        <div className="w-full max-w-[1680px] mx-auto pb-16">
            {/* Toast Notification */}
            <Toast
                message={toast?.message ?? null}
                variant={toast?.type}
                onClose={() => setToast(null)}
            />

            {loadError && (
                <FormNotice
                    variant="error"
                    className="mb-3"
                    onClose={() => setLoadError(null)}
                    action={
                        <button
                            type="button"
                            onClick={loadData}
                            className="text-xs font-bold text-[#D6001C] hover:underline cursor-pointer"
                        >
                            Muat Ulang
                        </button>
                    }
                >
                    {loadError}
                </FormNotice>
            )}

            {/* Header: Clean & Integrated (judul disembunyikan di mobile karena tampil di app bar) */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 pt-0.5 sm:pt-1 pb-1.5 sm:pb-3">
                <div className="hidden md:block">
                    <h1 className="text-xl sm:text-2xl lg:text-3xl font-extrabold text-neutral-900 tracking-tight">
                        {isAdmin ? 'Kelola Info Lomba' : 'Info Kompetisi & Lomba'}
                    </h1>
                    <p className="text-[11px] sm:text-xs text-neutral-500 mt-0.5 line-clamp-1 sm:line-clamp-none">
                        Pusat informasi kompetisi teknologi, Hackathon, dan sertifikasi keahlian industri
                    </p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                    {isAdmin && (
                        <button
                            type="button"
                            onClick={openCreateModal}
                            className="inline-flex items-center gap-1.5 h-8 sm:h-8.5 px-3 sm:px-3.5 bg-neutral-900 hover:bg-black active:scale-[0.98] rounded-xl text-white text-xs font-semibold shadow-2xs transition-all cursor-pointer"
                        >
                            <Plus className="h-3.5 w-3.5" />
                            <span>Tambah Info Lomba</span>
                        </button>
                    )}
                    <Link
                        href="/prestasi"
                        className="inline-flex items-center gap-1.5 h-8 sm:h-8.5 px-3 sm:px-3.5 bg-white border border-neutral-200 hover:border-neutral-900 active:scale-[0.98] rounded-xl text-neutral-800 hover:text-neutral-900 text-xs font-semibold shadow-2xs transition-all cursor-pointer"
                    >
                        <Trophy className="h-3.5 w-3.5 text-neutral-500" />
                        <span>Lihat Prestasi Siswa</span>
                    </Link>
                </div>
            </div>

            {/* Edge-to-Edge Flat Seamless Metric Strip (Ultra Compact on Mobile: 1 Baris Horizontal, Divide-X) */}
            <div className="-mx-3.5 sm:-mx-6 lg:-mx-7 2xl:-mx-9 px-3.5 sm:px-6 lg:px-7 2xl:px-9 border-t border-b border-neutral-200/80 bg-white py-2 sm:py-3.5 mt-1 sm:mt-1.5 !mb-0 select-none">
                <div className="grid grid-cols-3 divide-x divide-neutral-200">
                    <div className="px-2 sm:px-4 first:pl-0">
                        <div className="flex items-center justify-between">
                            <span className="text-[10px] sm:text-[11px] font-bold text-neutral-800 uppercase tracking-tight sm:tracking-wider block truncate">
                                <span className="sm:hidden">Total</span>
                                <span className="hidden sm:inline">Total Kompetisi</span>
                            </span>
                            <Award className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-neutral-500 sm:text-neutral-600 shrink-0 hidden sm:block" />
                        </div>
                        <div className="mt-0.5 sm:mt-1 flex items-baseline">
                            <span className="text-base sm:text-2xl lg:text-3xl font-black font-mono text-neutral-900 tracking-tight">
                                {challenges.length}
                            </span>
                            <span className="text-[10px] sm:text-xs text-neutral-500 ml-1 sm:ml-1.5 font-medium">Lomba</span>
                        </div>
                        <p className="hidden sm:block text-[11px] text-neutral-500 mt-0.5">Terdaftar pada sistem DTP</p>
                    </div>

                    <div className="px-2 sm:px-4">
                        <div className="flex items-center justify-between">
                            <span className="text-[10px] sm:text-[11px] font-bold text-neutral-800 uppercase tracking-tight sm:tracking-wider block truncate">
                                <span className="sm:hidden">Aktif</span>
                                <span className="hidden sm:inline">Pendaftaran Aktif</span>
                            </span>
                            <Calendar className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-neutral-500 sm:text-neutral-600 shrink-0 hidden sm:block" />
                        </div>
                        <div className="mt-0.5 sm:mt-1 flex items-baseline">
                            <span className="text-base sm:text-2xl lg:text-3xl font-black font-mono text-neutral-900 tracking-tight">
                                {activeCount}
                            </span>
                            <span className="text-[10px] sm:text-xs text-neutral-500 ml-1 sm:ml-1.5 font-medium">Lomba</span>
                        </div>
                        <p className="hidden sm:block text-[11px] text-neutral-500 mt-0.5">Batas waktu belum berakhir</p>
                    </div>

                    <div className="px-2 sm:px-4 last:pr-0">
                        <div className="flex items-center justify-between">
                            <span className="text-[10px] sm:text-[11px] font-bold text-neutral-800 uppercase tracking-tight sm:tracking-wider block truncate">
                                <span className="sm:hidden">Nasional</span>
                                <span className="hidden sm:inline">Nasional &amp; Internasional</span>
                            </span>
                            <Medal className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-neutral-500 sm:text-neutral-600 shrink-0 hidden sm:block" />
                        </div>
                        <div className="mt-0.5 sm:mt-1 flex items-baseline">
                            <span className="text-base sm:text-2xl lg:text-3xl font-black font-mono text-neutral-900 tracking-tight">
                                {nationalCount}
                            </span>
                            <span className="text-[10px] sm:text-xs text-neutral-500 ml-1 sm:ml-1.5 font-medium">Lomba</span>
                        </div>
                        <p className="hidden sm:block text-[11px] text-neutral-500 mt-0.5">Tingkat provinsi, nasional &amp; global</p>
                    </div>
                </div>
            </div>

            {/* -- SEARCH & FILTER BAR: Flush Edge-to-Edge (Nempel dengan Kotak-Kotak) -- */}
            <div className="-mx-3.5 sm:-mx-6 lg:-mx-7 2xl:-mx-9 border-b border-neutral-200/80 bg-white flex items-stretch justify-between !mt-0">
                {/* Left: Input Pencarian Luas & Lapang */}
                <div className="relative flex-1 min-w-0 flex items-center pl-3.5 sm:pl-6 lg:pl-7 2xl:pl-9 pr-2 sm:pr-3 py-2 sm:py-2.5">
                    <Search className="h-3.5 w-3.5 text-neutral-400 shrink-0 pointer-events-none" />
                    <input
                        type="text"
                        placeholder="Cari info lomba, kompetisi, atau bidang..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full h-8 pl-2.5 pr-2 text-xs bg-transparent border-0 focus:outline-none text-neutral-900 placeholder:text-neutral-400"
                    />
                    {searchQuery && (
                        <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            className="p-1 text-neutral-400 hover:text-neutral-700 rounded-full cursor-pointer shrink-0"
                            title="Hapus pencarian"
                        >
                            <X className="h-3 w-3" />
                        </button>
                    )}
                </div>

                {/* 1. DESKTOP ONLY: Seamless Integrated Status Filter Tabs */}
                <div className="hidden md:flex items-stretch border-l border-neutral-200/80 shrink-0">
                    {[
                        { key: 'all' as const, label: 'Semua Lomba' },
                        { key: 'active' as const, label: 'Pendaftaran Dibuka' },
                        { key: 'closed' as const, label: 'Ditutup' },
                    ].map((tab) => {
                        const isSelected = statusFilter === tab.key;
                        return (
                            <button
                                key={tab.key}
                                type="button"
                                onClick={() => setStatusFilter(tab.key)}
                                className={clsx(
                                    'px-3.5 lg:px-4 text-xs font-semibold whitespace-nowrap transition-all cursor-pointer relative shrink-0 flex items-center gap-1.5 focus:outline-none',
                                    isSelected
                                        ? 'text-neutral-900 bg-white after:absolute after:bottom-0 after:left-0 after:right-0 after:h-0.5 after:bg-[#D6001C]'
                                        : 'text-neutral-500 hover:text-neutral-900 hover:bg-neutral-50/70'
                                )}
                            >
                                <span>{tab.label}</span>
                            </button>
                        );
                    })}
                </div>

                {/* 2. MOBILE ONLY: Native Dropdown Filter (Hemat Ruang & Responsif) */}
                <div className="flex md:hidden items-center border-l border-neutral-200/80 px-2 shrink-0">
                    <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'closed')}
                        className="h-8 px-2 text-xs font-semibold text-neutral-800 bg-transparent border-0 focus:outline-none cursor-pointer"
                    >
                        <option value="all">Semua Lomba</option>
                        <option value="active">Pendaftaran Dibuka</option>
                        <option value="closed">Ditutup</option>
                    </select>
                </div>
            </div>

            {/* Strip Relevansi Bidang Pengguna (Aktif jika akun terhubung ke bidang kompetensi DTP) */}
            {userBidang && (
                <div className="-mx-3.5 sm:-mx-6 lg:-mx-7 2xl:-mx-9 px-3.5 sm:px-6 lg:px-7 2xl:px-9 py-2 border-b border-neutral-200/80 bg-neutral-50/70 flex items-center justify-between gap-2 !mt-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                        <Sparkles className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span className="text-[11px] sm:text-xs text-neutral-600 truncate">
                            Bidang: <strong className="text-neutral-900 font-semibold">{userBidang.name}</strong>
                            <span className="hidden sm:inline text-neutral-400"> • Lomba relevan diprioritaskan di atas</span>
                        </span>
                    </div>
                    <button
                        type="button"
                        onClick={() => setOnlyRelevantBidang((prev) => !prev)}
                        className={clsx(
                            'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-all cursor-pointer shrink-0',
                            onlyRelevantBidang
                                ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                                : 'bg-white text-neutral-700 border-neutral-200 hover:border-emerald-400 hover:text-emerald-700'
                        )}
                    >
                        <span>Sesuai Bidang</span>
                        <span
                            className={clsx(
                                'px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold',
                                onlyRelevantBidang ? 'bg-white/20 text-white' : 'bg-neutral-100 text-neutral-700'
                            )}
                        >
                            {relevantBidangCount}
                        </span>
                    </button>
                </div>
            )}

            {/* -- CARD GRID: Langsung nempel di bawah bar filter, compact dan rapi pada mobile -- */}
            <div className="pt-3 sm:pt-4">
                {filteredChallenges.length === 0 ? (
                    <EmptyState
                        icon={Trophy}
                        title="Belum Ada Info Lomba"
                        description={
                            onlyRelevantBidang
                                ? `Belum ada info lomba yang cocok dengan bidang ${userBidang?.name || 'Anda'}. Matikan filter "Sesuai Bidang" untuk melihat semua kompetisi.`
                                : searchQuery || statusFilter !== 'all'
                                ? 'Tidak ada kompetisi yang cocok dengan kriteria pencarian.'
                                : isAdmin
                                ? 'Tambahkan informasi kompetisi baru melalui tombol "Tambah Info Lomba".'
                                : 'Belum ada informasi lomba aktif saat ini dari pengajar atau admin.'
                        }
                    />
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4.5">
                        {filteredChallenges.map((c) => {
                            const active = isDeadlineActive(c.deadline || c.tanggal_deadline);
                            const posterSrc = getSafeImageUrl(c.image || c.poster_url);
                            const detailHref = `/competition/${c.id || c.id_lomba}`;
                            const descText = (c.description || c.deskripsi || '').trim();

                            return (
                                <div
                                    key={c.id || c.id_lomba}
                                    className={clsx(
                                        'bg-white rounded-xl sm:rounded-2xl border overflow-hidden shadow-2xs transition-all flex flex-col justify-between group',
                                        c.isRelevantBidang
                                            ? 'border-emerald-300/90 ring-1 ring-emerald-500/10 hover:border-emerald-400'
                                            : 'border-neutral-200/90 hover:border-neutral-300'
                                    )}
                                >
                                    {/* ── MOBILE HORIZONTAL CARD (Poster Portrait di Kiri, Info di Kanan) ── */}
                                    <div className="flex md:hidden p-3.5 gap-3.5">
                                        <Link
                                            href={detailHref}
                                            className="relative w-24 aspect-[3/4] rounded-xl bg-neutral-50 border border-neutral-200/80 overflow-hidden shrink-0"
                                        >
                                            {posterSrc ? (
                                                <Image
                                                    src={posterSrc}
                                                    alt={c.title}
                                                    fill
                                                    unoptimized
                                                    className="object-cover object-top"
                                                />
                                            ) : (
                                                <div className="w-full h-full flex flex-col items-center justify-center text-neutral-400 gap-1">
                                                    <Trophy className="w-5 h-5 text-neutral-300" />
                                                    <span className="text-[10px] font-semibold">Poster</span>
                                                </div>
                                            )}
                                        </Link>

                                        <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                                            <div className="space-y-1.5">
                                                <div className="flex items-start justify-between gap-1.5">
                                                    <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-neutral-900 text-white whitespace-nowrap">
                                                            {formatTingkat(c.level || c.tingkat_lomba)}
                                                        </span>
                                                        {c.isRelevantBidang && (
                                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-white text-emerald-700 border border-emerald-300 whitespace-nowrap">
                                                                <Sparkles className="w-2.5 h-2.5" />
                                                                <span>Sesuai Bidang</span>
                                                            </span>
                                                        )}
                                                    </div>

                                                    {isAdmin && (
                                                        <div className="flex items-center gap-0.5 shrink-0 -mr-1 -mt-0.5">
                                                            <button
                                                                type="button"
                                                                onClick={() => openEditModal(c)}
                                                                className="p-1.5 text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer"
                                                                title="Edit Info Lomba"
                                                                aria-label="Edit Info Lomba"
                                                            >
                                                                <Edit2 className="w-3.5 h-3.5" />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => openDeleteModal(c)}
                                                                className="p-1.5 text-neutral-400 hover:text-[#D6001C] hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer"
                                                                title="Hapus Info Lomba"
                                                                aria-label="Hapus Info Lomba"
                                                            >
                                                                <Trash2 className="w-3.5 h-3.5" />
                                                            </button>
                                                        </div>
                                                    )}
                                                </div>

                                                <Link href={detailHref} className="block">
                                                    <h3 className="font-bold text-neutral-900 text-sm leading-snug line-clamp-2">
                                                        {c.title}
                                                    </h3>
                                                </Link>

                                                {descText && (
                                                    <p className="text-xs text-neutral-500 line-clamp-2 leading-relaxed">
                                                        {descText}
                                                    </p>
                                                )}
                                            </div>

                                            <div className="space-y-2 pt-1">
                                                <div className="flex items-center justify-between gap-2 text-xs">
                                                    <span className={clsx('inline-flex items-center gap-1.5 font-semibold', active ? 'text-emerald-700' : 'text-neutral-500')}>
                                                        <span className={clsx('w-1.5 h-1.5 rounded-full', active ? 'bg-emerald-500' : 'bg-neutral-400')} />
                                                        <span>{active ? 'Dibuka' : 'Ditutup'}</span>
                                                    </span>
                                                    <span className="font-mono font-semibold text-neutral-700 truncate">
                                                        {c.deadline ? `s.d. ${c.deadline}` : 'Fleksibel'}
                                                    </span>
                                                </div>

                                                <div className="flex items-center gap-1.5">
                                                    <Link
                                                        href={detailHref}
                                                        className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-3 bg-neutral-100 hover:bg-neutral-900 hover:text-white text-neutral-800 text-xs font-semibold rounded-lg transition-all cursor-pointer"
                                                    >
                                                        <span>Rincian</span>
                                                        <ArrowRight className="h-3.5 w-3.5" />
                                                    </Link>
                                                    {getSafeExternalUrl(c.link_pendaftaran) && (
                                                        <a
                                                            href={getSafeExternalUrl(c.link_pendaftaran)!}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="p-1.5 bg-white border border-neutral-200 hover:border-neutral-900 text-neutral-700 hover:text-neutral-900 rounded-lg transition-colors cursor-pointer"
                                                            title="Buka Tautan Registrasi Eksternal"
                                                        >
                                                            <ExternalLink className="h-3.5 w-3.5" />
                                                        </a>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* ── DESKTOP VERTICAL CARD (Poster Full-Bleed aspect-[4/5] object-cover) ── */}
                                    <div className="hidden md:flex md:flex-col md:justify-between md:h-full">
                                        <div>
                                            <div className="relative aspect-[4/5] w-full bg-neutral-100 border-b border-neutral-100 overflow-hidden">
                                                {posterSrc ? (
                                                    <Image
                                                        src={posterSrc}
                                                        alt={c.title}
                                                        fill
                                                        unoptimized
                                                        className="object-cover object-top group-hover:scale-[1.03] transition-transform duration-300"
                                                    />
                                                ) : (
                                                    <div className="w-full h-full flex flex-col items-center justify-center text-neutral-400 gap-1.5">
                                                        <Trophy className="w-9 h-9 text-neutral-300" />
                                                        <span className="text-xs font-semibold">Poster Kompetisi</span>
                                                    </div>
                                                )}

                                                {/* Tingkat Lomba & Relevansi Bidang Pills */}
                                                <div className="absolute top-3 left-3 right-16 flex items-center gap-1.5 flex-wrap">
                                                    <span className="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold bg-neutral-900 text-white shadow-2xs">
                                                        {formatTingkat(c.level || c.tingkat_lomba)}
                                                    </span>
                                                    {c.isRelevantBidang && (
                                                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-700 text-white shadow-2xs">
                                                            <Sparkles className="w-3 h-3" />
                                                            <span>Sesuai Bidang</span>
                                                        </span>
                                                    )}
                                                </div>

                                                {/* Admin Action Buttons (Edit & Delete) */}
                                                {isAdmin && (
                                                    <div className="absolute top-3 right-3 flex items-center gap-1 bg-white rounded-xl p-1 shadow-xs border border-neutral-200/80">
                                                        <button
                                                            type="button"
                                                            onClick={(e) => {
                                                                e.preventDefault();
                                                                openEditModal(c);
                                                            }}
                                                            className="p-1.5 text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer"
                                                            title="Edit Info Lomba"
                                                            aria-label="Edit Info Lomba"
                                                        >
                                                            <Edit2 className="w-3.5 h-3.5" />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={(e) => {
                                                                e.preventDefault();
                                                                openDeleteModal(c);
                                                            }}
                                                            className="p-1.5 text-neutral-400 hover:text-[#D6001C] hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer"
                                                            title="Hapus Info Lomba"
                                                            aria-label="Hapus Info Lomba"
                                                        >
                                                            <Trash2 className="w-3.5 h-3.5" />
                                                        </button>
                                                    </div>
                                                )}
                                            </div>

                                            <div className="p-4">
                                                <h3 className="font-bold text-neutral-900 text-sm lg:text-base mb-1 line-clamp-1">
                                                    {c.title}
                                                </h3>
                                                {descText && (
                                                    <p className="text-xs text-neutral-500 line-clamp-2 leading-relaxed mb-2.5">
                                                        {descText}
                                                    </p>
                                                )}
                                                <div className="flex items-center justify-between text-xs pt-2 border-t border-neutral-100 mt-2">
                                                    <div className="flex items-center gap-1.5">
                                                        <span
                                                            className={clsx(
                                                                'w-1.5 h-1.5 rounded-full',
                                                                active ? 'bg-emerald-500' : 'bg-neutral-400'
                                                            )}
                                                        />
                                                        <span
                                                            className={clsx(
                                                                'font-semibold',
                                                                active ? 'text-emerald-700' : 'text-neutral-500'
                                                            )}
                                                        >
                                                            {active ? 'Pendaftaran Dibuka' : 'Ditutup'}
                                                        </span>
                                                    </div>
                                                    <span className="font-mono font-bold text-neutral-800">
                                                        {c.deadline ? `s.d. ${c.deadline}` : 'Fleksibel'}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="p-4 pt-0 flex items-center gap-2">
                                            <Link
                                                href={detailHref}
                                                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 bg-neutral-100 hover:bg-neutral-900 hover:text-white text-neutral-800 text-xs font-semibold rounded-xl transition-all cursor-pointer"
                                            >
                                                <span>Rincian &amp; Pendaftaran</span>
                                                <ArrowRight className="h-3.5 w-3.5" />
                                            </Link>
                                            {getSafeExternalUrl(c.link_pendaftaran) && (
                                                <a
                                                    href={getSafeExternalUrl(c.link_pendaftaran)!}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="p-2 bg-white border border-neutral-200 hover:border-neutral-900 text-neutral-700 hover:text-neutral-900 rounded-xl transition-colors cursor-pointer"
                                                    title="Buka Tautan Registrasi Eksternal"
                                                >
                                                    <ExternalLink className="h-4 w-4" />
                                                </a>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Modal Tambah / Edit Lomba (Admin) */}
            {modalState.isOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-3.5 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200 overflow-hidden">
                    <div className="bg-white rounded-2xl max-w-lg w-full max-h-[86vh] overflow-y-auto overflow-x-hidden touch-pan-y overscroll-x-none p-4 sm:p-6 shadow-2xl border border-neutral-200 animate-in zoom-in-95 duration-150">
                        <div className="flex items-center justify-between pb-3 border-b border-neutral-100 mb-4">
                            <div>
                                <h3 className="font-bold text-base text-neutral-900">
                                    {modalState.mode === 'create'
                                        ? 'Tambah Info Lomba Baru'
                                        : 'Edit Informasi Lomba'}
                                </h3>
                                <p className="text-xs text-neutral-500 mt-0.5">
                                    {modalState.mode === 'create'
                                        ? 'Lengkapi data kompetisi resmi untuk siswa talenta DTP'
                                        : 'Perbarui detail data kompetisi yang terdaftar'}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setModalState({ isOpen: false, mode: 'create' })}
                                className="text-neutral-400 hover:text-neutral-600 p-1 rounded-lg hover:bg-neutral-100 transition-colors cursor-pointer"
                                aria-label="Tutup modal"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        {formError && (
                            <FormNotice
                                variant="error"
                                className="mb-4"
                                onClose={() => setFormError(null)}
                            >
                                {formError}
                            </FormNotice>
                        )}

                        <form onSubmit={handleSaveLomba} noValidate className="space-y-3.5 text-xs">
                            {/* Judul Lomba */}
                            <div>
                                <label className="font-semibold text-neutral-700 block mb-1">
                                    Judul Lomba <span className="text-[#D6001C]">*</span>
                                </label>
                                <input
                                    type="text"
                                    maxLength={150}
                                    value={lombaForm.judul_lomba}
                                    onChange={(e) => {
                                        setLombaForm({ ...lombaForm, judul_lomba: e.target.value });
                                        if (formError?.includes('Judul')) setFormError(null);
                                    }}
                                    className={clsx(
                                        'w-full h-9 px-3 bg-white border rounded-xl outline-none focus:ring-2 text-xs text-neutral-900 shadow-2xs transition-all',
                                        formError?.includes('Judul')
                                            ? 'border-red-500 focus:border-red-600 focus:ring-red-500/15'
                                            : 'border-neutral-200 focus:border-neutral-900 focus:ring-neutral-900/15'
                                    )}
                                    placeholder="Contoh: LKS Web Technologies 2026"
                                />
                            </div>

                            {/* Tingkat & Deadline */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="font-semibold text-neutral-700 block mb-1">
                                        Tingkat Lomba <span className="text-[#D6001C]">*</span>
                                    </label>
                                    <select
                                        value={lombaForm.tingkat_lomba}
                                        onChange={(e) => setLombaForm({ ...lombaForm, tingkat_lomba: e.target.value })}
                                        className="w-full h-9 px-3 bg-white border border-neutral-200 rounded-xl outline-none focus:border-neutral-900 focus:ring-2 focus:ring-neutral-900/15 text-xs text-neutral-900 cursor-pointer shadow-2xs transition-all"
                                    >
                                        {TINGKAT_OPTIONS.map((opt) => (
                                            <option key={opt.value} value={opt.value}>
                                                {opt.label}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="font-semibold text-neutral-700 block mb-1">
                                        Batas Deadline <span className="text-[#D6001C]">*</span>
                                    </label>
                                    <input
                                        type="date"
                                        value={lombaForm.tanggal_deadline}
                                        onChange={(e) => {
                                            setLombaForm({ ...lombaForm, tanggal_deadline: e.target.value });
                                            if (formError?.includes('deadline')) setFormError(null);
                                        }}
                                        className={clsx(
                                            'w-full h-9 px-3 bg-white border rounded-xl outline-none focus:ring-2 text-xs text-neutral-900 font-mono shadow-2xs transition-all',
                                            formError?.includes('deadline')
                                                ? 'border-red-500 focus:border-red-600 focus:ring-red-500/15'
                                                : 'border-neutral-200 focus:border-neutral-900 focus:ring-neutral-900/15'
                                        )}
                                    />
                                </div>
                            </div>

                            {/* Deskripsi */}
                            <div>
                                <label className="font-semibold text-neutral-700 block mb-1">
                                    Deskripsi Singkat <span className="text-[#D6001C]">*</span>
                                </label>
                                <textarea
                                    rows={3}
                                    maxLength={1000}
                                    value={lombaForm.deskripsi}
                                    onChange={(e) => {
                                        setLombaForm({ ...lombaForm, deskripsi: e.target.value });
                                        if (formError?.includes('Deskripsi')) setFormError(null);
                                    }}
                                    className={clsx(
                                        'w-full p-2.5 bg-white border rounded-xl outline-none focus:ring-2 text-xs text-neutral-900 resize-none shadow-2xs transition-all',
                                        formError?.includes('Deskripsi')
                                            ? 'border-red-500 focus:border-red-600 focus:ring-red-500/15'
                                            : 'border-neutral-200 focus:border-neutral-900 focus:ring-neutral-900/15'
                                    )}
                                    placeholder="Ketentuan umum lomba, kriteria talenta, dan benefit..."
                                />
                            </div>

                            {/* Link Pendaftaran */}
                            <div>
                                <label className="font-semibold text-neutral-700 block mb-1">Link Pendaftaran (Opsional)</label>
                                <div className="relative">
                                    <LinkIcon className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                    <input
                                        type="text"
                                        inputMode="url"
                                        value={lombaForm.link_pendaftaran}
                                        onChange={(e) => {
                                            setLombaForm({ ...lombaForm, link_pendaftaran: e.target.value });
                                            if (formError?.includes('Link pendaftaran')) setFormError(null);
                                        }}
                                        className={clsx(
                                            'w-full h-9 pl-8.5 pr-3 bg-white border rounded-xl outline-none focus:ring-2 text-xs text-neutral-900 shadow-2xs transition-all',
                                            formError?.includes('Link pendaftaran')
                                                ? 'border-red-500 focus:border-red-600 focus:ring-red-500/15'
                                                : 'border-neutral-200 focus:border-neutral-900 focus:ring-neutral-900/15'
                                        )}
                                        placeholder="https://smktelkom-sda.sch.id/pendaftaran"
                                    />
                                </div>
                            </div>

                            {/* Upload Poster File / URL + Live Preview */}
                            <div>
                                <label className="font-semibold text-neutral-700 block mb-1">Poster Lomba (Berkas Gambar / URL)</label>
                                <div className="flex items-start gap-3">
                                    {effectivePosterPreview && (
                                        <div className="relative w-16 aspect-[3/4] rounded-lg border border-neutral-200 bg-neutral-50 overflow-hidden shrink-0">
                                            <Image
                                                src={effectivePosterPreview}
                                                alt="Preview poster"
                                                fill
                                                unoptimized
                                                className="object-contain"
                                            />
                                        </div>
                                    )}
                                    <div className="flex-1 min-w-0 space-y-2">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <label className="flex-1 flex items-center justify-center gap-2 h-9 px-3 border border-dashed border-neutral-300 hover:border-neutral-900 rounded-xl bg-neutral-50/50 hover:bg-neutral-100/60 cursor-pointer transition-colors">
                                                <UploadCloud className="w-4 h-4 text-neutral-500 shrink-0" />
                                                <span className="text-xs text-neutral-600 truncate">
                                                    {lombaForm.poster_file
                                                        ? lombaForm.poster_file.name
                                                        : 'Unggah file gambar poster'}
                                                </span>
                                                <input
                                                    ref={posterFileInputRef}
                                                    type="file"
                                                    accept="image/jpeg,image/png,image/webp,image/gif"
                                                    className="hidden"
                                                    onChange={(e) => {
                                                        const file = e.target.files?.[0] || null;
                                                        if (file) {
                                                            const fileErr = validateUploadFile(file, {
                                                                allowedExtensions: ['jpg', 'jpeg', 'png', 'webp', 'gif'],
                                                                maxSizeMb: 5,
                                                                label: 'Poster lomba',
                                                            });
                                                            if (fileErr) {
                                                                setFormError(fileErr);
                                                                showToast(fileErr, 'error');
                                                                e.target.value = '';
                                                                return;
                                                            }
                                                        }
                                                        if (formError?.includes('poster') || formError?.includes('MB') || formError?.includes('Format')) {
                                                            setFormError(null);
                                                        }
                                                        setLombaForm({ ...lombaForm, poster_file: file });
                                                    }}
                                                />
                                            </label>
                                            {lombaForm.poster_file && (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        if (posterFileInputRef.current) posterFileInputRef.current.value = '';
                                                        setLombaForm({ ...lombaForm, poster_file: null });
                                                    }}
                                                    className="p-2 text-neutral-400 hover:text-red-600 transition-colors cursor-pointer"
                                                    title="Hapus file"
                                                >
                                                    <X className="w-4 h-4" />
                                                </button>
                                            )}
                                        </div>
                                        {!lombaForm.poster_file && (
                                            <input
                                                type="text"
                                                inputMode="url"
                                                value={lombaForm.poster_url}
                                                onChange={(e) => {
                                                    setLombaForm({ ...lombaForm, poster_url: e.target.value });
                                                    if (formError?.includes('poster')) setFormError(null);
                                                }}
                                                className={clsx(
                                                    'w-full h-8 px-3 bg-white border rounded-xl outline-none text-[11px] text-neutral-900 shadow-2xs transition-colors',
                                                    formError?.includes('poster')
                                                        ? 'border-red-500 focus:border-red-600'
                                                        : 'border-neutral-200 focus:border-neutral-900'
                                                )}
                                                placeholder="Atau tempel URL gambar poster eksternal..."
                                            />
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* Submit Buttons */}
                            <div className="pt-3 border-t border-neutral-100 flex items-center justify-end gap-2">
                                <button
                                    type="button"
                                    onClick={() => setModalState({ isOpen: false, mode: 'create' })}
                                    className="px-4 py-2 font-semibold text-neutral-600 hover:bg-neutral-100 rounded-xl text-xs transition-colors cursor-pointer"
                                >
                                    Batal
                                </button>
                                <button
                                    type="submit"
                                    disabled={isSaving}
                                    className="inline-flex items-center gap-1.5 px-5 py-2 bg-neutral-900 hover:bg-black active:scale-[0.98] text-white font-semibold rounded-xl text-xs shadow-2xs transition-all disabled:opacity-50 cursor-pointer"
                                >
                                    {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                                    <span>
                                        {modalState.mode === 'create'
                                            ? isSaving
                                                ? 'Menyimpan...'
                                                : 'Simpan Lomba'
                                            : isSaving
                                            ? 'Memperbarui...'
                                            : 'Perbarui Lomba'}
                                    </span>
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Modal Konfirmasi Hapus Lomba (Admin) */}
            {deleteModal.isOpen && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-2xs animate-in fade-in duration-150 cursor-pointer"
                    onClick={() => !isDeleting && setDeleteModal({ isOpen: false })}
                >
                    <div
                        className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-5 border border-neutral-200/90 space-y-3.5 animate-in zoom-in-95 duration-150 cursor-default"
                        role="dialog"
                        aria-modal="true"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-2 flex-wrap">
                                <Trash2 className="w-5 h-5 text-[#D6001C] shrink-0" />
                                <h3 className="font-bold text-sm sm:text-base text-neutral-900 leading-tight">
                                    Hapus Lomba?
                                </h3>
                            </div>
                            <button
                                type="button"
                                onClick={() => !isDeleting && setDeleteModal({ isOpen: false })}
                                className="p-1 text-neutral-400 hover:text-neutral-700 rounded-lg hover:bg-neutral-100 transition-colors cursor-pointer"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <p className="text-xs text-neutral-600 leading-relaxed">
                            Yakin ingin menghapus <strong className="font-semibold text-neutral-900">{deleteModal.title}</strong>? Tindakan ini tidak dapat dibatalkan.
                        </p>

                        <div className="flex items-center justify-end gap-2 pt-1">
                            <button
                                type="button"
                                disabled={isDeleting}
                                onClick={() => setDeleteModal({ isOpen: false })}
                                className="h-9 px-4 rounded-xl text-xs font-semibold text-neutral-700 bg-neutral-100 hover:bg-neutral-200 transition-colors cursor-pointer"
                            >
                                Batal
                            </button>
                            <button
                                type="button"
                                disabled={isDeleting}
                                onClick={handleConfirmDelete}
                                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl text-xs font-bold text-white bg-[#D6001C] hover:bg-[#A30015] active:scale-[0.98] transition-all disabled:opacity-50 cursor-pointer"
                            >
                                {isDeleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                                <span>{isDeleting ? 'Menghapus...' : 'Hapus'}</span>
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
