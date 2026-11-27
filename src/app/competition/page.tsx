'use client';

import { useState, useEffect, useMemo } from 'react';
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
    AlertTriangle,
    CheckCircle2,
    UploadCloud,
    Link as LinkIcon,
    Award,
    Search,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import clsx from 'clsx';
import { useSidebar } from '@/components/SidebarContext';
import { competitionService } from '@/services/competitionService';
import { Competition } from '@/types';
import { EmptyState } from '@/components/ui/EmptyState';

export const TINGKAT_OPTIONS = [
    { value: 'sekolah', label: 'Tingkat Sekolah' },
    { value: 'kabupaten_kota', label: 'Kota / Kabupaten' },
    { value: 'provinsi', label: 'Tingkat Provinsi' },
    { value: 'nasional', label: 'Tingkat Nasional' },
    { value: 'internasional', label: 'Tingkat Internasional' },
];

export function formatTingkat(val?: string): string {
    if (!val) return 'Nasional';
    const s = val.toLowerCase();
    if (s.includes('kab') || s.includes('kota')) return 'Kota / Kabupaten';
    if (s.includes('sek')) return 'Sekolah';
    if (s.includes('prov')) return 'Provinsi';
    if (s.includes('inter')) return 'Internasional';
    return 'Nasional';
}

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

    const showToast = (message: string, type: 'success' | 'error' = 'success') => {
        setToast({ message, type });
        setTimeout(() => setToast(null), 3500);
    };

    const loadData = async () => {
        setIsLoading(true);
        try {
            const lombaData = await competitionService.getAll();
            setChallenges(lombaData || []);
        } catch {
            setChallenges([]);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        loadData();
    }, []);

    // Check if competition deadline is active
    const isDeadlineActive = (deadlineStr?: string) => {
        if (!deadlineStr) return true;
        const d = new Date(deadlineStr);
        if (isNaN(d.getTime())) return true;
        d.setHours(23, 59, 59, 999);
        return d.getTime() >= Date.now();
    };

    // Filtered challenges
    const filteredChallenges = useMemo(() => {
        return challenges.filter((c) => {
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
    }, [challenges, searchQuery, statusFilter]);

    // Open Modal Handlers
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
            tingkat_lomba: c.tingkat_lomba || c.level?.toLowerCase() || 'nasional',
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

        if (!judul) {
            setFormError('Judul lomba wajib diisi');
            return;
        }
        if (!deadline) {
            setFormError('Batas deadline pendaftaran wajib diisi');
            return;
        }
        if (!deskripsi) {
            setFormError('Deskripsi lomba wajib diisi');
            return;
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
                if (lombaForm.link_pendaftaran.trim()) {
                    fd.append('link_pendaftaran', lombaForm.link_pendaftaran.trim());
                }
                fd.append('poster', lombaForm.poster_file);
                body = fd;
            } else {
                body = {
                    judul_lomba: judul,
                    tingkat_lomba: lombaForm.tingkat_lomba,
                    deskripsi: deskripsi,
                    tanggal_deadline: deadline,
                    link_pendaftaran: lombaForm.link_pendaftaran.trim() || null,
                    poster_url: lombaForm.poster_url.trim() || null,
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
            const msg = err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan informasi lomba';
            setFormError(msg);
            showToast(msg, 'error');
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
            {toast && (
                <div
                    className={clsx(
                        'fixed bottom-6 right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl text-xs font-semibold shadow-xl border animate-in slide-in-from-bottom-2 duration-200',
                        toast.type === 'success'
                            ? 'bg-neutral-900 text-white border-neutral-800'
                            : 'bg-[#D6001C] text-white border-red-700'
                    )}
                >
                    {toast.type === 'success' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : (
                        <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
                    )}
                    <span>{toast.message}</span>
                </div>
            )}

            {/* Header: Clean & Integrated */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 pt-0.5 sm:pt-1 pb-1.5 sm:pb-3">
                <div>
                    <h1 className="text-xl sm:text-2xl lg:text-3xl font-extrabold text-neutral-900 tracking-tight">
                        {isAdmin ? 'Kelola Info Lomba' : 'Info Kompetisi & Lomba'}
                    </h1>
                    <p className="text-[11px] sm:text-xs text-neutral-500 mt-0.5 line-clamp-1 sm:line-clamp-none">
                        Pusat informasi kompetisi teknologi, Hackathon, dan sertifikasi keahlian industri
                    </p>
                </div>
                <div className="flex items-center gap-2">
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
            <div className="-mx-4 sm:-mx-6 lg:-mx-7 2xl:-mx-9 px-3 sm:px-6 lg:px-7 2xl:px-9 border-t border-b border-neutral-200/80 bg-white py-2 sm:py-3.5 mt-1 sm:mt-1.5 !mb-0 select-none">
                <div className="grid grid-cols-3 divide-x divide-neutral-200">
                    <div className="px-2 sm:px-4 first:pl-0">
                        <div className="flex items-center justify-between">
                            <span className="text-[10px] sm:text-[11px] font-bold text-neutral-800 uppercase tracking-tight sm:tracking-wider block truncate">
                                <span className="sm:hidden">Total</span>
                                <span className="hidden sm:inline">Total Kompetisi</span>
                            </span>
                            <Award className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-neutral-500 sm:text-neutral-600 shrink-0 hidden xs:block" />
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
                            <Calendar className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-neutral-500 sm:text-neutral-600 shrink-0 hidden xs:block" />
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
                            <Medal className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-neutral-500 sm:text-neutral-600 shrink-0 hidden xs:block" />
                        </div>
                        <div className="mt-0.5 sm:mt-1 flex items-baseline">
                            <span className="text-base sm:text-2xl lg:text-3xl font-black font-mono text-neutral-900 tracking-tight">
                                {nationalCount}
                            </span>
                            <span className="text-[10px] sm:text-xs text-neutral-500 ml-1 sm:ml-1.5 font-medium">Event</span>
                        </div>
                        <p className="hidden sm:block text-[11px] text-neutral-500 mt-0.5">Tingkat provinsi, nasional &amp; global</p>
                    </div>
                </div>
            </div>

            {/* -- SEARCH & FILTER BAR: Flush Edge-to-Edge (Nempel dengan Kotak-Kotak) -- */}
            <div className="-mx-4 sm:-mx-6 lg:-mx-7 2xl:-mx-9 border-b border-neutral-200/80 bg-white flex items-stretch justify-between !mt-0">
                {/* Left: Input Pencarian Luas & Lapang */}
                <div className="relative flex-1 min-w-0 flex items-center pl-4 sm:pl-6 lg:pl-7 2xl:pl-9 pr-2 sm:pr-3 py-2 sm:py-2.5">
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

            {/* -- CARD GRID: Langsung nempel di bawah bar filter, compact dan rapi pada mobile -- */}
            <div className="pt-3 sm:pt-4">
                {filteredChallenges.length === 0 ? (
                    <EmptyState
                        icon={Trophy}
                        title="Belum Ada Info Lomba"
                        description={
                            searchQuery || statusFilter !== 'all'
                                ? 'Tidak ada kompetisi yang cocok dengan kriteria pencarian.'
                                : isAdmin
                                ? 'Tambahkan informasi kompetisi baru melalui tombol "Tambah Info Lomba".'
                                : 'Belum ada pengumuman lomba aktif saat ini dari pengajar atau admin.'
                        }
                    />
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4.5">
                        {filteredChallenges.map((c) => {
                            const active = isDeadlineActive(c.deadline || c.tanggal_deadline);

                            return (
                                <div
                                    key={c.id || c.id_lomba}
                                    className="bg-white rounded-xl sm:rounded-2xl border border-neutral-200/90 overflow-hidden shadow-2xs hover:border-neutral-300 transition-all flex flex-col justify-between group"
                                >
                                    <div>
                                        {/* Poster Container: Compact h-32 on mobile, aspect-video on desktop */}
                                        <div className="relative h-32 sm:h-auto sm:aspect-video w-full bg-neutral-100 overflow-hidden">
                                            {c.image ? (
                                                <Image
                                                    src={c.image}
                                                    alt={c.title}
                                                    fill
                                                    className="object-cover group-hover:scale-105 transition-transform duration-300"
                                                />
                                            ) : (
                                                <div className="w-full h-full flex flex-col items-center justify-center text-neutral-400 gap-1 bg-neutral-50">
                                                    <Trophy className="w-6 h-6 sm:w-8 sm:h-8 text-neutral-300" />
                                                    <span className="text-[10px] sm:text-[11px] font-semibold">Poster Kompetisi</span>
                                                </div>
                                            )}

                                            {/* Tingkat Lomba Pill */}
                                            <div className="absolute top-2 sm:top-3 left-2 sm:left-3">
                                                <span className="px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full text-[9px] sm:text-[10px] font-mono font-bold bg-neutral-900/80 text-white backdrop-blur-md shadow-2xs">
                                                    {formatTingkat(c.level || c.tingkat_lomba)}
                                                </span>
                                            </div>

                                            {/* Admin Action Buttons (Edit & Delete) */}
                                            {isAdmin && (
                                                <div className="absolute top-2 sm:top-3 right-2 sm:right-3 flex items-center gap-1 bg-white/95 backdrop-blur-md rounded-lg sm:rounded-xl p-1 shadow-xs border border-neutral-200/80">
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.preventDefault();
                                                            openEditModal(c);
                                                        }}
                                                        className="p-1 sm:p-1.5 text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 rounded-md sm:rounded-lg transition-colors cursor-pointer"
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
                                                        className="p-1 sm:p-1.5 text-neutral-400 hover:text-[#D6001C] hover:bg-red-50 rounded-md sm:rounded-lg transition-colors cursor-pointer"
                                                        title="Hapus Info Lomba"
                                                        aria-label="Hapus Info Lomba"
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>
                                            )}
                                        </div>

                                        {/* Card Content: Compact padding and typography on mobile */}
                                        <div className="p-3 sm:p-5">
                                            <h3 className="font-bold text-neutral-900 text-xs sm:text-base mb-1 line-clamp-1">
                                                {c.title}
                                            </h3>
                                            <p className="text-[11px] sm:text-xs text-neutral-500 line-clamp-2 leading-relaxed mb-2.5 sm:mb-3">
                                                {c.description ||
                                                    'Kompetisi resmi bagi siswa DTP untuk menguji kompetensi digital.'}
                                            </p>
                                            <div className="flex items-center justify-between text-[10px] sm:text-[11px] pt-2 sm:pt-2.5 border-t border-neutral-100">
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

                                    {/* Card Bottom Actions */}
                                    <div className="p-3 sm:p-5 pt-0 flex items-center gap-1.5 sm:gap-2">
                                        <Link
                                            href={`/competition/${c.id || c.id_lomba}`}
                                            className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 sm:py-2 bg-neutral-100 hover:bg-neutral-900 hover:text-white text-neutral-800 text-[11px] sm:text-xs font-semibold rounded-lg sm:rounded-xl transition-all cursor-pointer"
                                        >
                                            <span>Rincian &amp; Pendaftaran</span>
                                            <ArrowRight className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                                        </Link>
                                        {c.link_pendaftaran && (
                                            <a
                                                href={c.link_pendaftaran}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="p-1.5 sm:p-2 bg-white border border-neutral-200 hover:border-neutral-900 text-neutral-700 hover:text-neutral-900 rounded-lg sm:rounded-xl transition-colors cursor-pointer"
                                                title="Buka Tautan Registrasi Eksternal"
                                            >
                                                <ExternalLink className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                                            </a>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Modal Tambah / Edit Lomba (Admin) */}
            {modalState.isOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
                    <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-neutral-200 animate-in zoom-in-95 duration-150">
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
                            <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-xl flex items-center gap-2 text-xs text-[#D6001C]">
                                <AlertTriangle className="h-4 w-4 shrink-0" />
                                <span>{formError}</span>
                            </div>
                        )}

                        <form onSubmit={handleSaveLomba} className="space-y-3.5 text-xs">
                            {/* Judul Lomba */}
                            <div>
                                <label className="font-semibold text-neutral-700 block mb-1">
                                    Judul Lomba <span className="text-[#D6001C]">*</span>
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={lombaForm.judul_lomba}
                                    onChange={(e) => setLombaForm({ ...lombaForm, judul_lomba: e.target.value })}
                                    className="w-full h-9 px-3 bg-white border border-neutral-200 rounded-xl outline-none focus:border-neutral-900 text-xs text-neutral-900 shadow-2xs transition-colors"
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
                                        className="w-full h-9 px-3 bg-white border border-neutral-200 rounded-xl outline-none focus:border-neutral-900 text-xs text-neutral-900 cursor-pointer shadow-2xs transition-colors"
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
                                        required
                                        value={lombaForm.tanggal_deadline}
                                        onChange={(e) =>
                                            setLombaForm({ ...lombaForm, tanggal_deadline: e.target.value })
                                        }
                                        className="w-full h-9 px-3 bg-white border border-neutral-200 rounded-xl outline-none focus:border-neutral-900 text-xs text-neutral-900 font-mono shadow-2xs transition-colors"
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
                                    required
                                    value={lombaForm.deskripsi}
                                    onChange={(e) => setLombaForm({ ...lombaForm, deskripsi: e.target.value })}
                                    className="w-full p-2.5 bg-white border border-neutral-200 rounded-xl outline-none focus:border-neutral-900 text-xs text-neutral-900 resize-none shadow-2xs transition-colors"
                                    placeholder="Ketentuan umum lomba, kriteria talenta, dan benefit..."
                                />
                            </div>

                            {/* Link Pendaftaran */}
                            <div>
                                <label className="font-semibold text-neutral-700 block mb-1">Link Pendaftaran (Opsional)</label>
                                <div className="relative">
                                    <LinkIcon className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                    <input
                                        type="url"
                                        value={lombaForm.link_pendaftaran}
                                        onChange={(e) =>
                                            setLombaForm({ ...lombaForm, link_pendaftaran: e.target.value })
                                        }
                                        className="w-full h-9 pl-8.5 pr-3 bg-white border border-neutral-200 rounded-xl outline-none focus:border-neutral-900 text-xs text-neutral-900 shadow-2xs transition-colors"
                                        placeholder="https://smktelkom-sda.sch.id/pendaftaran"
                                    />
                                </div>
                            </div>

                            {/* Upload Poster File / URL */}
                            <div>
                                <label className="font-semibold text-neutral-700 block mb-1">Poster Lomba (Berkas Gambar / URL)</label>
                                <div className="space-y-2">
                                    <div className="flex items-center gap-2">
                                        <label className="flex-1 flex items-center justify-center gap-2 h-9 px-3 border border-dashed border-neutral-300 hover:border-neutral-900 rounded-xl bg-neutral-50/50 hover:bg-neutral-100/60 cursor-pointer transition-colors">
                                            <UploadCloud className="w-4 h-4 text-neutral-500" />
                                            <span className="text-xs text-neutral-600 truncate">
                                                {lombaForm.poster_file
                                                    ? lombaForm.poster_file.name
                                                    : 'Unggah file gambar poster'}
                                            </span>
                                            <input
                                                type="file"
                                                accept="image/*"
                                                className="hidden"
                                                onChange={(e) => {
                                                    const file = e.target.files?.[0] || null;
                                                    setLombaForm({ ...lombaForm, poster_file: file });
                                                }}
                                            />
                                        </label>
                                        {lombaForm.poster_file && (
                                            <button
                                                type="button"
                                                onClick={() => setLombaForm({ ...lombaForm, poster_file: null })}
                                                className="p-2 text-neutral-400 hover:text-red-600 transition-colors"
                                                title="Hapus file"
                                            >
                                                <X className="w-4 h-4" />
                                            </button>
                                        )}
                                    </div>
                                    {!lombaForm.poster_file && (
                                        <input
                                            type="text"
                                            value={lombaForm.poster_url}
                                            onChange={(e) =>
                                                setLombaForm({ ...lombaForm, poster_url: e.target.value })
                                            }
                                            className="w-full h-8 px-3 bg-white border border-neutral-200 rounded-xl outline-none focus:border-neutral-900 text-[11px] text-neutral-900 shadow-2xs transition-colors"
                                            placeholder="Atau tempel URL gambar poster eksternal..."
                                        />
                                    )}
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
                            <div className="flex items-center gap-2">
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
