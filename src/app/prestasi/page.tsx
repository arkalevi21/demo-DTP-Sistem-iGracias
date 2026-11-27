'use client';

import { useState, useEffect, useMemo } from 'react';
import {
    Trophy,
    Medal,
    Search,
    Plus,
    Loader2,
    X,
    ExternalLink,
    AlertTriangle,
    CheckCircle2,
    Trash2,
    FileText,
    UploadCloud,
    Link as LinkIcon,
    Award,
} from 'lucide-react';
import Link from 'next/link';
import clsx from 'clsx';
import { useSidebar } from '@/components/SidebarContext';
import { competitionService, KlaimPrestasiDTO } from '@/services/competitionService';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingState } from '@/components/ui/LoadingState';

export function formatTingkatLabel(val?: string): string {
    if (!val) return 'Nasional';
    const s = val.toLowerCase();
    if (s.includes('kab') || s.includes('kota')) return 'Kota / Kabupaten';
    if (s.includes('sek')) return 'Sekolah';
    if (s.includes('prov')) return 'Provinsi';
    if (s.includes('inter')) return 'Internasional';
    return 'Nasional';
}

interface PrestasiFormData {
    nama_lomba_kustom: string;
    tingkat_lomba: string;
    capaian_prestasi: string;
    file_sertifikat: File | null;
    link_sertifikat: string;
}

const initialPrestasiForm: PrestasiFormData = {
    nama_lomba_kustom: '',
    tingkat_lomba: 'nasional',
    capaian_prestasi: 'Juara 1',
    file_sertifikat: null,
    link_sertifikat: '',
};

export default function PrestasiPage() {
    const { userRole } = useSidebar();
    const isAdmin = userRole === 'admin';
    const isStudent = userRole === 'student';

    const [prestasiList, setPrestasiList] = useState<KlaimPrestasiDTO[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedTingkat, setSelectedTingkat] = useState('all');

    // Modal state for Input / Klaim Prestasi
    const [showClaimModal, setShowClaimModal] = useState(false);
    const [prestasiForm, setPrestasiForm] = useState<PrestasiFormData>(initialPrestasiForm);
    const [formError, setFormError] = useState<string | null>(null);
    const [isSaving, setIsSaving] = useState(false);

    // Modal state for Delete
    const [deleteModal, setDeleteModal] = useState<{
        isOpen: boolean;
        id?: string;
        title?: string;
    }>({ isOpen: false });
    const [isDeleting, setIsDeleting] = useState(false);

    // Toast state
    const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

    const showToast = (message: string, type: 'success' | 'error' = 'success') => {
        setToast({ message, type });
        setTimeout(() => setToast(null), 3500);
    };

    const loadData = async () => {
        setIsLoading(true);
        try {
            const data = await competitionService.getPrestasiList();
            setPrestasiList(data || []);
        } catch {
            setPrestasiList([]);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        loadData();
    }, []);

    // Filtered Prestasi Items
    const filteredPrestasi = useMemo(() => {
        return prestasiList.filter((item) => {
            const titleMatch = (item.nama_lomba || item.nama_lomba_kustom || '')
                .toLowerCase()
                .includes(searchQuery.toLowerCase());
            const studentMatch = (item.siswa_name || '').toLowerCase().includes(searchQuery.toLowerCase());
            const classMatch = (item.siswa_class || '').toLowerCase().includes(searchQuery.toLowerCase());
            const matchesQuery = titleMatch || studentMatch || classMatch;

            if (!matchesQuery) return false;
            if (selectedTingkat === 'all') return true;

            const t = (item.tingkat_lomba || item.tingkat || '').toLowerCase();
            return t.includes(selectedTingkat.replace('_', ' ')) || t === selectedTingkat;
        });
    }, [prestasiList, searchQuery, selectedTingkat]);

    // Metrics Calculation
    const totalClaims = prestasiList.length;
    const juaraSatuCount = prestasiList.filter((p) => {
        const c = (p.capaian_prestasi || p.capaian || '').toLowerCase();
        return c.includes('juara 1') || c.includes('juara i ') || c.includes('gold') || c.includes('emas');
    }).length;
    const nationalGlobalCount = prestasiList.filter((p) => {
        const t = (p.tingkat_lomba || p.tingkat || '').toLowerCase();
        return t.includes('nasional') || t.includes('inter');
    }).length;

    // Handle Submit Klaim Prestasi
    const handleSavePrestasi = async (e: React.FormEvent) => {
        e.preventDefault();
        setFormError(null);

        const namaLomba = prestasiForm.nama_lomba_kustom.trim();
        const capaian = prestasiForm.capaian_prestasi.trim();

        if (!namaLomba) {
            setFormError('Nama kompetisi / kejuaraan wajib diisi');
            return;
        }
        if (!capaian) {
            setFormError('Capaian prestasi wajib diisi');
            return;
        }

        try {
            setIsSaving(true);

            let body: FormData | Record<string, string | null>;
            if (prestasiForm.file_sertifikat) {
                const fd = new FormData();
                fd.append('nama_lomba_kustom', namaLomba);
                fd.append('tingkat_lomba', prestasiForm.tingkat_lomba);
                fd.append('capaian_prestasi', capaian);
                fd.append('file_sertifikat', prestasiForm.file_sertifikat);
                body = fd;
            } else {
                body = {
                    nama_lomba_kustom: namaLomba,
                    tingkat_lomba: prestasiForm.tingkat_lomba,
                    capaian_prestasi: capaian,
                    file_sertifikat: prestasiForm.link_sertifikat.trim() || null,
                    link_sertifikat: prestasiForm.link_sertifikat.trim() || null,
                };
            }

            await competitionService.klaimPrestasi(body);
            showToast('Dokumentasi prestasi berhasil disimpan');
            setShowClaimModal(false);
            setPrestasiForm(initialPrestasiForm);
            await loadData();
        } catch (err: unknown) {
            const msg = (err instanceof Error ? err.message : '') || 'Gagal menyimpan klaim prestasi';
            setFormError(msg);
            showToast(msg, 'error');
        } finally {
            setIsSaving(false);
        }
    };

    // Handle Delete Prestasi
    const handleConfirmDelete = async () => {
        if (!deleteModal.id) return;
        try {
            setIsDeleting(true);
            await competitionService.deletePrestasi(deleteModal.id);
            setPrestasiList((prev) => prev.filter((p) => String(p.id_riwayat || p.id) !== deleteModal.id));
            setDeleteModal({ isOpen: false });
            showToast('Dokumentasi prestasi berhasil dihapus');
        } catch (err: unknown) {
            showToast((err instanceof Error ? err.message : '') || 'Gagal menghapus dokumentasi prestasi', 'error');
        } finally {
            setIsDeleting(false);
        }
    };

    if (isLoading) {
        return (
            <div className="w-full max-w-[1680px] mx-auto py-12">
                <LoadingState message="Memuat arsip prestasi siswa..." />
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
                        {isStudent ? 'Prestasi & Sertifikat Saya' : 'Arsip Prestasi Siswa'}
                    </h1>
                    <p className="text-[11px] sm:text-xs text-neutral-500 mt-0.5 line-clamp-1 sm:line-clamp-none">
                        {isStudent
                            ? 'Kelola riwayat pencapaian lomba dan unggah bukti sertifikat kejuaraan Anda'
                            : 'Pencatatan dan arsip bukti sertifikat kejuaraan lomba yang diraih oleh siswa talenta DTP'}
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => {
                            setPrestasiForm(initialPrestasiForm);
                            setFormError(null);
                            setShowClaimModal(true);
                        }}
                        className="inline-flex items-center gap-1.5 h-8 sm:h-8.5 px-3 sm:px-3.5 bg-neutral-900 hover:bg-black active:scale-[0.98] rounded-xl text-white text-xs font-semibold shadow-2xs transition-all cursor-pointer"
                    >
                        <Plus className="h-3.5 w-3.5" />
                        <span>{isStudent ? 'Klaim Prestasi Baru' : 'Input Prestasi Siswa'}</span>
                    </button>
                    <Link
                        href="/competition"
                        className="inline-flex items-center gap-1.5 h-8 sm:h-8.5 px-3 sm:px-3.5 bg-white border border-neutral-200 hover:border-neutral-900 active:scale-[0.98] rounded-xl text-neutral-800 hover:text-neutral-900 text-xs font-semibold shadow-2xs transition-all cursor-pointer"
                    >
                        <Award className="h-3.5 w-3.5 text-neutral-500" />
                        <span>Lihat Info Lomba</span>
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
                                <span className="hidden sm:inline">Total Prestasi</span>
                            </span>
                            <Trophy className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-neutral-500 sm:text-neutral-600 shrink-0 hidden xs:block" />
                        </div>
                        <div className="mt-0.5 sm:mt-1 flex items-baseline">
                            <span className="text-base sm:text-2xl lg:text-3xl font-black font-mono text-neutral-900 tracking-tight">
                                {totalClaims}
                            </span>
                            <span className="text-[10px] sm:text-xs text-neutral-500 ml-1 sm:ml-1.5 font-medium">
                                <span className="sm:hidden">Sertifikat</span>
                                <span className="hidden sm:inline">Sertifikat</span>
                            </span>
                        </div>
                        <p className="hidden sm:block text-[11px] text-neutral-500 mt-0.5">Tercatat dalam basis data DTP</p>
                    </div>

                    <div className="px-2 sm:px-4">
                        <div className="flex items-center justify-between">
                            <span className="text-[10px] sm:text-[11px] font-bold text-neutral-800 uppercase tracking-tight sm:tracking-wider block truncate">
                                <span className="sm:hidden">Juara 1</span>
                                <span className="hidden sm:inline">Juara 1 / Medali Emas</span>
                            </span>
                            <Medal className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-neutral-500 sm:text-neutral-600 shrink-0 hidden xs:block" />
                        </div>
                        <div className="mt-0.5 sm:mt-1 flex items-baseline">
                            <span className="text-base sm:text-2xl lg:text-3xl font-black font-mono text-neutral-900 tracking-tight">
                                {juaraSatuCount}
                            </span>
                            <span className="text-[10px] sm:text-xs text-neutral-500 ml-1 sm:ml-1.5 font-medium">
                                <span className="sm:hidden">Event</span>
                                <span className="hidden sm:inline">Kejuaraan</span>
                            </span>
                        </div>
                        <p className="hidden sm:block text-[11px] text-neutral-500 mt-0.5">Capaian podium tertinggi siswa</p>
                    </div>

                    <div className="px-2 sm:px-4 last:pr-0">
                        <div className="flex items-center justify-between">
                            <span className="text-[10px] sm:text-[11px] font-bold text-neutral-800 uppercase tracking-tight sm:tracking-wider block truncate">
                                <span className="sm:hidden">Nasional</span>
                                <span className="hidden sm:inline">Tingkat Nasional &amp; Global</span>
                            </span>
                            <Award className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-neutral-500 sm:text-neutral-600 shrink-0 hidden xs:block" />
                        </div>
                        <div className="mt-0.5 sm:mt-1 flex items-baseline">
                            <span className="text-base sm:text-2xl lg:text-3xl font-black font-mono text-neutral-900 tracking-tight">
                                {nationalGlobalCount}
                            </span>
                            <span className="text-[10px] sm:text-xs text-neutral-500 ml-1 sm:ml-1.5 font-medium">
                                <span className="sm:hidden">Event</span>
                                <span className="hidden sm:inline">Prestasi</span>
                            </span>
                        </div>
                        <p className="hidden sm:block text-[11px] text-neutral-500 mt-0.5">Cakupan kompetisi skala besar</p>
                    </div>
                </div>
            </div>

            {/* -- SEARCH & FILTER BAR: Flush Edge-to-Edge (Sama seperti Menu Lain, Nempel dengan Metrik di atasnya) -- */}
            <div className="-mx-4 sm:-mx-6 lg:-mx-7 2xl:-mx-9 border-b border-neutral-200/80 bg-white flex items-stretch justify-between !mt-0">
                {/* Left: Input Pencarian Luas & Lapang */}
                <div className="relative flex-1 min-w-0 flex items-center pl-4 sm:pl-6 lg:pl-7 2xl:pl-9 pr-2 sm:pr-3 py-2 sm:py-2.5">
                    <Search className="h-3.5 w-3.5 text-neutral-400 shrink-0 pointer-events-none" />
                    <input
                        type="text"
                        placeholder={
                            isStudent
                                ? 'Cari nama kejuaraan atau kompetisi...'
                                : 'Cari nama siswa, kelas, atau nama kejuaraan...'
                        }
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

                {/* 1. DESKTOP ONLY: Seamless Integrated Tabs Filter (Menyatu tanpa jarak atas, bawah, kanan — garis merah aktif di bawah) */}
                <div className="hidden md:flex items-stretch border-l border-neutral-200/80 shrink-0">
                    {[
                        { key: 'all', label: 'Semua Tingkat' },
                        { key: 'sekolah', label: 'Sekolah' },
                        { key: 'kabupaten_kota', label: 'Kota / Kab' },
                        { key: 'provinsi', label: 'Provinsi' },
                        { key: 'nasional', label: 'Nasional' },
                        { key: 'internasional', label: 'Internasional' },
                    ].map((tab) => {
                        const isSelected = selectedTingkat === tab.key;
                        return (
                            <button
                                key={tab.key}
                                type="button"
                                onClick={() => setSelectedTingkat(tab.key)}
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
                        value={selectedTingkat}
                        onChange={(e) => setSelectedTingkat(e.target.value)}
                        className="h-8 px-2 text-xs font-semibold text-neutral-800 bg-transparent border-0 focus:outline-none cursor-pointer"
                    >
                        <option value="all">Semua Tingkat</option>
                        <option value="sekolah">Sekolah</option>
                        <option value="kabupaten_kota">Kota / Kabupaten</option>
                        <option value="provinsi">Provinsi</option>
                        <option value="nasional">Nasional</option>
                        <option value="internasional">Internasional</option>
                    </select>
                </div>
            </div>

            {/* -- CONTENT: Tanpa Bentuk Card Box (Sama seperti Menu Pengguna & Laporan) -- */}
            {filteredPrestasi.length === 0 ? (
                <div className="py-12">
                    <EmptyState
                        icon={Trophy}
                        title="Belum Ada Prestasi Terdata"
                        description={
                            searchQuery || selectedTingkat !== 'all'
                                ? 'Tidak ditemukan data sertifikat prestasi yang sesuai dengan kriteria filter.'
                                : isStudent
                                ? 'Belum ada sertifikat kejuaraan yang Anda ajukan. Klik "Klaim Prestasi Baru" untuk mencatat capaian Anda.'
                                : 'Belum ada data prestasi siswa yang diinputkan ke sistem DTP.'
                        }
                    />
                </div>
            ) : (
                <>
                    {/* -- DESKTOP TABLE: Edge-to-Edge Flush, Tanpa Bentuk Card Box -- */}
                    <div className="-mx-4 sm:-mx-6 lg:-mx-7 2xl:-mx-9 hidden md:block overflow-x-auto !mt-0">
                        <table className="w-full text-left border-collapse">
                            <thead className="bg-neutral-50/70 border-b border-neutral-200/80 text-[11px] font-bold text-neutral-500 uppercase tracking-wider select-none">
                                <tr>
                                    <th className="py-3 pl-4 sm:pl-6 lg:pl-7 2xl:pl-9 pr-3 font-bold">Siswa</th>
                                    <th className="py-3 px-3 font-bold">Kompetisi / Kejuaraan</th>
                                    <th className="py-3 px-3 font-bold">Tingkat</th>
                                    <th className="py-3 px-3 font-bold">Capaian Prestasi</th>
                                    <th className="py-3 px-3 font-bold text-center">Bukti Sertifikat</th>
                                    <th className="py-3 px-3 font-bold">Tanggal</th>
                                    {(isAdmin || isStudent) && (
                                        <th className="py-3 pr-4 sm:pr-6 lg:pr-7 2xl:pr-9 pl-3 font-bold text-right">
                                            Aksi
                                        </th>
                                    )}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-neutral-200/70 bg-white text-xs">
                                {filteredPrestasi.map((pr) => {
                                    const isJuara1 =
                                        (pr.capaian_prestasi || pr.capaian || '').toLowerCase().includes('juara 1') ||
                                        (pr.capaian_prestasi || pr.capaian || '').toLowerCase().includes('gold') ||
                                        (pr.capaian_prestasi || pr.capaian || '').toLowerCase().includes('emas');

                                    return (
                                        <tr key={pr.id_riwayat || pr.id} className="hover:bg-neutral-50/60 transition-colors">
                                            {/* Kolom Siswa */}
                                            <td className="py-3.5 pl-4 sm:pl-6 lg:pl-7 2xl:pl-9 pr-3 align-middle">
                                                <div>
                                                    <p className="font-bold text-neutral-900 text-xs truncate">
                                                        {pr.siswa_name || 'Siswa DTP'}
                                                    </p>
                                                    <p className="text-[11px] text-neutral-400 font-mono mt-0.5">
                                                        {pr.siswa_username ? `@${pr.siswa_username}` : ''}
                                                        {pr.siswa_class ? ` • ${pr.siswa_class}` : ''}
                                                    </p>
                                                </div>
                                            </td>

                                            {/* Kolom Kompetisi */}
                                            <td className="py-3.5 px-3 align-middle max-w-xs">
                                                <p className="font-semibold text-neutral-900 truncate">
                                                    {pr.nama_lomba_kustom || pr.nama_lomba}
                                                </p>
                                            </td>

                                            {/* Kolom Tingkat */}
                                            <td className="py-3.5 px-3 align-middle">
                                                <span className="text-xs font-medium text-neutral-700">
                                                    {formatTingkatLabel(pr.tingkat_lomba || pr.tingkat)}
                                                </span>
                                            </td>

                                            {/* Kolom Capaian Prestasi: Clean Dot + Dark Font */}
                                            <td className="py-3.5 px-3 align-middle">
                                                <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                                                    <span
                                                        className={clsx(
                                                            'w-1.5 h-1.5 rounded-full',
                                                            isJuara1 ? 'bg-amber-500' : 'bg-neutral-500'
                                                        )}
                                                    />
                                                    <span className="text-neutral-900 font-bold">
                                                        {pr.capaian_prestasi || pr.capaian}
                                                    </span>
                                                </span>
                                            </td>

                                            {/* Kolom Bukti Sertifikat */}
                                            <td className="py-3.5 px-3 align-middle text-center">
                                                {pr.file_sertifikat || pr.bukti_sertifikat ? (
                                                    <a
                                                        href={pr.file_sertifikat || pr.bukti_sertifikat || '#'}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-neutral-800 hover:text-black bg-white border border-neutral-200 hover:border-neutral-900 rounded-lg transition-all shadow-2xs cursor-pointer"
                                                        title="Lihat Berkas Sertifikat"
                                                    >
                                                        <FileText className="w-3.5 h-3.5 text-neutral-500" />
                                                        <span>Buka</span>
                                                        <ExternalLink className="w-3 h-3 text-neutral-400" />
                                                    </a>
                                                ) : (
                                                    <span className="text-[11px] text-neutral-400 italic">—</span>
                                                )}
                                            </td>

                                            {/* Kolom Tanggal Unggah */}
                                            <td className="py-3.5 px-3 align-middle text-neutral-500 font-mono text-[11px] whitespace-nowrap">
                                                {pr.created_at
                                                    ? new Date(pr.created_at).toLocaleDateString('id-ID', {
                                                          day: 'numeric',
                                                          month: 'short',
                                                          year: 'numeric',
                                                      })
                                                    : '—'}
                                            </td>

                                            {/* Kolom Aksi */}
                                            {(isAdmin || isStudent) && (
                                                <td className="py-3.5 pr-4 sm:pr-6 lg:pr-7 2xl:pr-9 pl-3 align-middle text-right">
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setDeleteModal({
                                                                isOpen: true,
                                                                id: String(pr.id_riwayat || pr.id),
                                                                title: pr.nama_lomba_kustom || pr.nama_lomba || 'Prestasi',
                                                            })
                                                        }
                                                        className="p-1.5 text-neutral-400 hover:text-[#D6001C] hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                                                        title="Hapus Catatan Prestasi"
                                                        aria-label="Hapus Catatan Prestasi"
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </button>
                                                </td>
                                            )}
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>

                    {/* -- MOBILE LIST: Edge-to-Edge List (Format WhatsApp Chat-List, Ringkas, Padat, Rapi & Tanpa Box Card) -- */}
                    <div className="-mx-4 sm:-mx-6 block md:hidden divide-y divide-neutral-200/70 bg-white border-b border-neutral-200/80 !mt-0">
                        {filteredPrestasi.map((pr) => {
                            const isJuara1 =
                                (pr.capaian_prestasi || pr.capaian || '').toLowerCase().includes('juara 1') ||
                                (pr.capaian_prestasi || pr.capaian || '').toLowerCase().includes('gold') ||
                                (pr.capaian_prestasi || pr.capaian || '').toLowerCase().includes('emas');

                            return (
                                <div
                                    key={pr.id_riwayat || pr.id}
                                    className="p-3.5 sm:p-4 flex items-center justify-between gap-3 hover:bg-neutral-50/60 transition-colors"
                                >
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div
                                            className={clsx(
                                                'w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border text-xs',
                                                isJuara1
                                                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                                                    : 'bg-neutral-100 text-neutral-700 border-neutral-200'
                                            )}
                                        >
                                            <Trophy className="w-4 h-4" />
                                        </div>

                                        <div className="min-w-0">
                                            <h3 className="font-bold text-xs text-neutral-900 truncate">
                                                {pr.nama_lomba_kustom || pr.nama_lomba}
                                            </h3>
                                            <p className="text-[11px] text-neutral-500 truncate mt-0.5">
                                                {!isStudent && (
                                                    <span className="font-semibold text-neutral-800">
                                                        {pr.siswa_name}
                                                        {pr.siswa_class ? ` (${pr.siswa_class})` : ''} •{' '}
                                                    </span>
                                                )}
                                                <span className="font-medium text-neutral-900">
                                                    {pr.capaian_prestasi || pr.capaian}
                                                </span>
                                                <span> • {formatTingkatLabel(pr.tingkat_lomba || pr.tingkat)}</span>
                                            </p>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-1.5 shrink-0 pl-1">
                                        {pr.file_sertifikat || pr.bukti_sertifikat ? (
                                            <a
                                                href={pr.file_sertifikat || pr.bukti_sertifikat || '#'}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="p-1.5 text-neutral-700 hover:text-black bg-neutral-100 hover:bg-neutral-200 rounded-lg transition-colors cursor-pointer"
                                                title="Buka Berkas Sertifikat"
                                            >
                                                <FileText className="w-3.5 h-3.5" />
                                            </a>
                                        ) : null}

                                        {(isAdmin || isStudent) && (
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setDeleteModal({
                                                        isOpen: true,
                                                        id: String(pr.id_riwayat || pr.id),
                                                        title: pr.nama_lomba_kustom || pr.nama_lomba || 'Prestasi',
                                                    })
                                                }
                                                className="p-1.5 text-neutral-400 hover:text-[#D6001C] hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                                                title="Hapus Prestasi"
                                                aria-label="Hapus Prestasi"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </>
            )}

            {/* Modal Klaim / Input Prestasi */}
            {showClaimModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
                    <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-neutral-200 animate-in zoom-in-95 duration-150">
                        <div className="flex items-center justify-between pb-3 border-b border-neutral-100 mb-4">
                            <div>
                                <h3 className="font-bold text-base text-neutral-900">
                                    {isStudent ? 'Klaim Riwayat Prestasi Siswa' : 'Input Catatan Prestasi Siswa'}
                                </h3>
                                <p className="text-xs text-neutral-500 mt-0.5">
                                    Unggah bukti sertifikat juara lomba atau kompetisi yang telah diraih
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowClaimModal(false)}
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

                        <form onSubmit={handleSavePrestasi} className="space-y-3.5 text-xs">
                            {/* Nama Kompetisi */}
                            <div>
                                <label className="font-semibold text-neutral-700 block mb-1">
                                    Nama Kompetisi / Kejuaraan <span className="text-[#D6001C]">*</span>
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={prestasiForm.nama_lomba_kustom}
                                    onChange={(e) =>
                                        setPrestasiForm({ ...prestasiForm, nama_lomba_kustom: e.target.value })
                                    }
                                    className="w-full h-9 px-3 bg-white border border-neutral-200 rounded-xl outline-none focus:border-neutral-900 text-xs text-neutral-900 shadow-2xs transition-colors"
                                    placeholder="Contoh: LKS Web Technologies Jawa Timur 2026"
                                />
                            </div>

                            {/* Tingkat & Capaian */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="font-semibold text-neutral-700 block mb-1">
                                        Tingkat Kompetisi <span className="text-[#D6001C]">*</span>
                                    </label>
                                    <select
                                        value={prestasiForm.tingkat_lomba}
                                        onChange={(e) =>
                                            setPrestasiForm({ ...prestasiForm, tingkat_lomba: e.target.value })
                                        }
                                        className="w-full h-9 px-3 bg-white border border-neutral-200 rounded-xl outline-none focus:border-neutral-900 text-xs text-neutral-900 cursor-pointer shadow-2xs transition-colors"
                                    >
                                        <option value="sekolah">Tingkat Sekolah</option>
                                        <option value="kabupaten_kota">Kota / Kabupaten</option>
                                        <option value="provinsi">Tingkat Provinsi</option>
                                        <option value="nasional">Tingkat Nasional</option>
                                        <option value="internasional">Tingkat Internasional</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="font-semibold text-neutral-700 block mb-1">
                                        Capaian Prestasi <span className="text-[#D6001C]">*</span>
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        value={prestasiForm.capaian_prestasi}
                                        onChange={(e) =>
                                            setPrestasiForm({ ...prestasiForm, capaian_prestasi: e.target.value })
                                        }
                                        className="w-full h-9 px-3 bg-white border border-neutral-200 rounded-xl outline-none focus:border-neutral-900 text-xs text-neutral-900 shadow-2xs transition-colors"
                                        placeholder="Contoh: Juara 1 / Gold Medal"
                                    />
                                </div>
                            </div>

                            {/* Berkas Sertifikat File / URL */}
                            <div>
                                <label className="font-semibold text-neutral-700 block mb-1">
                                    Berkas Sertifikat (Unggah Berkas / Tautan Cloud)
                                </label>
                                <div className="space-y-2">
                                    <div className="flex items-center gap-2">
                                        <label className="flex-1 flex items-center justify-center gap-2 h-9 px-3 border border-dashed border-neutral-300 hover:border-neutral-900 rounded-xl bg-neutral-50/50 hover:bg-neutral-100/60 cursor-pointer transition-colors">
                                            <UploadCloud className="w-4 h-4 text-neutral-500" />
                                            <span className="text-xs text-neutral-600 truncate">
                                                {prestasiForm.file_sertifikat
                                                    ? prestasiForm.file_sertifikat.name
                                                    : 'Unggah file PDF / Gambar sertifikat'}
                                            </span>
                                            <input
                                                type="file"
                                                accept="image/*,.pdf"
                                                className="hidden"
                                                onChange={(e) => {
                                                    const file = e.target.files?.[0] || null;
                                                    setPrestasiForm({ ...prestasiForm, file_sertifikat: file });
                                                }}
                                            />
                                        </label>
                                        {prestasiForm.file_sertifikat && (
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setPrestasiForm({ ...prestasiForm, file_sertifikat: null })
                                                }
                                                className="p-2 text-neutral-400 hover:text-red-600 transition-colors"
                                                title="Hapus file"
                                            >
                                                <X className="w-4 h-4" />
                                            </button>
                                        )}
                                    </div>
                                    {!prestasiForm.file_sertifikat && (
                                        <div className="relative">
                                            <LinkIcon className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                            <input
                                                type="url"
                                                value={prestasiForm.link_sertifikat}
                                                onChange={(e) =>
                                                    setPrestasiForm({
                                                        ...prestasiForm,
                                                        link_sertifikat: e.target.value,
                                                    })
                                                }
                                                className="w-full h-8.5 pl-8.5 pr-3 bg-white border border-neutral-200 rounded-xl outline-none focus:border-neutral-900 text-[11px] text-neutral-900 shadow-2xs transition-colors"
                                                placeholder="Atau tempel tautan Google Drive / Cloud sertifikat..."
                                            />
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Submit Buttons */}
                            <div className="pt-3 border-t border-neutral-100 flex items-center justify-end gap-2">
                                <button
                                    type="button"
                                    onClick={() => setShowClaimModal(false)}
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
                                    <span>{isSaving ? 'Menyimpan...' : 'Simpan Catatan Prestasi'}</span>
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Modal Konfirmasi Hapus Prestasi */}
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
                                    Hapus Prestasi?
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
                            Yakin ingin menghapus catatan prestasi <strong className="font-semibold text-neutral-900">{deleteModal.title}</strong>? Tindakan ini tidak dapat dibatalkan.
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
