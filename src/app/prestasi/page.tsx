'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import {
    Trophy,
    Medal,
    Search,
    Plus,
    Loader2,
    X,
    ExternalLink,
    Trash2,
    FileText,
    UploadCloud,
    Link as LinkIcon,
    Award,
    Eye,
    Download,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import clsx from 'clsx';
import { Toast, FormNotice } from '@/components/ui/Toast';
import { validateUploadFile, PROOF_UPLOAD_EXTENSIONS } from '@/utils/fileValidation';
import { useSidebar } from '@/components/SidebarContext';
import { competitionService, KlaimPrestasiDTO } from '@/services/competitionService';
import { subjectService } from '@/services/subjectService';
import { authService, authStorage } from '@/services/authService';
import { SubjectDTO } from '@/types/api';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingState } from '@/components/ui/LoadingState';
import { downloadCsv } from '@/utils/csvExport';
import { downloadExcel } from '@/utils/excelExport';
import { getSafeExternalUrl, normalizeHttpUrlInput } from '@/utils/urlHelper';
import {
    formatTingkatLabel,
    isImageCertificateUrl,
    normalizeTingkatKey,
    summarizePrestasiByBidang,
    summarizePrestasiLevels,
} from '@/utils/competitionHelpers';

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
    capaian_prestasi: '',
    file_sertifikat: null,
    link_sertifikat: '',
};

export default function PrestasiPage() {
    const { userRole } = useSidebar();
    const isAdmin = userRole === 'admin';
    const isStudent = userRole === 'student';

    const [prestasiList, setPrestasiList] = useState<KlaimPrestasiDTO[]>([]);
    const [subjects, setSubjects] = useState<SubjectDTO[]>([]);
    const [currentUserId, setCurrentUserId] = useState<string>('');
    const [isLoading, setIsLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedTingkat, setSelectedTingkat] = useState('all');
    const [selectedBidang, setSelectedBidang] = useState('all');
    const [previewCert, setPreviewCert] = useState<{ title: string; siswa: string; url: string } | null>(null);

    const [showClaimModal, setShowClaimModal] = useState(false);
    const [prestasiForm, setPrestasiForm] = useState<PrestasiFormData>(initialPrestasiForm);
    const [formError, setFormError] = useState<string | null>(null);
    const [isSaving, setIsSaving] = useState(false);

    const [deleteModal, setDeleteModal] = useState<{
        isOpen: boolean;
        id?: string;
        title?: string;
    }>({ isOpen: false });
    const [isDeleting, setIsDeleting] = useState(false);

    const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
    const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const certFileInputRef = useRef<HTMLInputElement>(null);

    const showToast = (message: string, type: 'success' | 'error' = 'success') => {
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        setToast({ message, type });
        toastTimerRef.current = setTimeout(() => setToast(null), 3500);
    };

    const loadData = async () => {
        setIsLoading(true);
        setLoadError(null);
        try {
            const [data, subjectList, user] = await Promise.all([
                competitionService.getPrestasiList(),
                subjectService.getAll().catch(() => []),
                authService.getCurrentUser().catch(() => authStorage.getUser()),
            ]);
            setPrestasiList(data || []);
            setSubjects(subjectList || []);
            const activeUser = user || authStorage.getUser();
            const resolvedUid = activeUser?.id ? String(activeUser.id) : '';
            setCurrentUserId(resolvedUid);
        } catch {
            setPrestasiList([]);
            setLoadError('Gagal memuat data arsip prestasi dari server. Periksa koneksi lalu muat ulang.');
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

    const bidangMap = useMemo(() => {
        const map = new Map<string, string>();
        for (const s of subjects) {
            const id = String(s.id_bidang ?? s.id ?? '');
            const name = s.nama_bidang || s.name || '';
            if (id && name) map.set(id, name);
        }
        return map;
    }, [subjects]);

    const resolveBidangName = (bidangId?: string | null, rawName?: string): string => {
        if (rawName && rawName.trim()) return rawName.trim();
        if (bidangId) return bidangMap.get(String(bidangId)) || '';
        return '';
    };

    const levelSummaries = useMemo(() => summarizePrestasiLevels(prestasiList), [prestasiList]);

    const bidangSummaries = useMemo(
        () => summarizePrestasiByBidang(prestasiList, (id, raw) => resolveBidangName(id, raw)),
        /* eslint-disable-next-line react-hooks/exhaustive-deps */
        [prestasiList, bidangMap]
    );

    const filteredPrestasi = useMemo(() => {
        return prestasiList.filter((item) => {
            const bidangLabel = resolveBidangName(item.siswa_bidang_id, item.siswa_bidang_name);
            const titleMatch = (item.nama_lomba || item.nama_lomba_kustom || '')
                .toLowerCase()
                .includes(searchQuery.toLowerCase());
            const studentMatch = (item.siswa_name || '').toLowerCase().includes(searchQuery.toLowerCase());
            const classMatch = (item.siswa_class || '').toLowerCase().includes(searchQuery.toLowerCase());
            const bidangSearchMatch = bidangLabel.toLowerCase().includes(searchQuery.toLowerCase());
            const matchesQuery = titleMatch || studentMatch || classMatch || bidangSearchMatch;

            if (!matchesQuery) return false;
            if (selectedTingkat !== 'all' && normalizeTingkatKey(item.tingkat_lomba || item.tingkat) !== selectedTingkat) {
                return false;
            }
            if (selectedBidang !== 'all') {
                const itemBidangKey = item.siswa_bidang_id ? String(item.siswa_bidang_id) : bidangLabel.toLowerCase();
                if (itemBidangKey !== selectedBidang) return false;
            }
            return true;
        });
        /* eslint-disable-next-line react-hooks/exhaustive-deps */
    }, [prestasiList, searchQuery, selectedTingkat, selectedBidang, bidangMap]);

    const totalClaims = prestasiList.length;
    const juaraSatuCount = prestasiList.filter((p) => {
        const c = (p.capaian_prestasi || p.capaian || '').toLowerCase();
        return c.includes('juara 1') || c.includes('juara i ') || c.includes('gold') || c.includes('emas');
    }).length;
    const nationalGlobalCount = prestasiList.filter((p) => {
        const t = (p.tingkat_lomba || p.tingkat || '').toLowerCase();
        return t.includes('nasional') || t.includes('inter');
    }).length;

    const handleSavePrestasi = async (e: React.FormEvent) => {
        e.preventDefault();
        setFormError(null);

        const namaLomba = prestasiForm.nama_lomba_kustom.trim();
        const capaian = prestasiForm.capaian_prestasi.trim();
        const rawLink = prestasiForm.link_sertifikat.trim();

        if (!namaLomba) {
            const msg = 'Nama kompetisi / kejuaraan wajib diisi';
            setFormError(msg);
            showToast(msg, 'error');
            return;
        }
        if (namaLomba.length > 150) {
            const msg = 'Nama kompetisi / kejuaraan maksimal 150 karakter';
            setFormError(msg);
            showToast(msg, 'error');
            return;
        }
        if (!prestasiForm.tingkat_lomba) {
            const msg = 'Tingkat kompetisi wajib dipilih';
            setFormError(msg);
            showToast(msg, 'error');
            return;
        }
        if (!capaian) {
            const msg = 'Capaian prestasi wajib diisi';
            setFormError(msg);
            showToast(msg, 'error');
            return;
        }
        if (capaian.length > 100) {
            const msg = 'Capaian prestasi maksimal 100 karakter';
            setFormError(msg);
            showToast(msg, 'error');
            return;
        }

        let normalizedLink: string | null = null;
        if (!prestasiForm.file_sertifikat && rawLink) {
            normalizedLink = normalizeHttpUrlInput(rawLink);
            if (!normalizedLink) {
                const msg = 'Format tautan sertifikat tidak sesuai. Gunakan URL lengkap (contoh: https://drive.google.com/...)';
                setFormError(msg);
                showToast(msg, 'error');
                return;
            }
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
                    file_sertifikat: normalizedLink,
                    link_sertifikat: normalizedLink,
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

    const buildPrestasiExportPayload = () => {
        const headers = [
            'Nama Siswa',
            'Username',
            'Kelas',
            'Bidang',
            'Kompetisi / Kejuaraan',
            'Tingkat',
            'Capaian Prestasi',
            'Tanggal Tercatat',
            'Bukti Sertifikat URL',
        ];
        const rows = filteredPrestasi.map((pr) => [
            pr.siswa_name || 'Siswa DTP',
            pr.siswa_username ? `@${pr.siswa_username}` : '-',
            pr.siswa_class || '-',
            resolveBidangName(pr.siswa_bidang_id, pr.siswa_bidang_name) || '-',
            pr.nama_lomba_kustom || pr.nama_lomba || '-',
            formatTingkatLabel(pr.tingkat_lomba || pr.tingkat),
            pr.capaian_prestasi || pr.capaian || '-',
            pr.created_at
                ? new Date(pr.created_at).toLocaleDateString('id-ID', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                  })
                : '-',
            pr.file_sertifikat || pr.bukti_sertifikat || '-',
        ]);
        return { headers, rows };
    };

    const handleExportCSV = () => {
        const { headers, rows } = buildPrestasiExportPayload();
        const exported = downloadCsv('rekap_prestasi_siswa_dtp.csv', headers, rows);
        showToast(`${exported} data prestasi berhasil diunduh (.CSV)`);
    };

    const handleExportExcel = async () => {
        const { headers, rows } = buildPrestasiExportPayload();
        const exported = await downloadExcel('rekap_prestasi_siswa_dtp.xlsx', headers, rows, 'Arsip Prestasi');
        showToast(`${exported} data prestasi berhasil diunduh (.XLSX)`);
    };

    if (isLoading) {
        return (
            <div className="w-full max-w-[1680px] mx-auto py-12">
                <LoadingState message="Memuat arsip prestasi siswa..." />
            </div>
        );
    }

    return (
        <div className="w-full max-w-[1680px] mx-auto space-y-3 md:space-y-4 pb-16">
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

            <div className="hidden md:flex lg:hidden items-center justify-between gap-4 pt-1">
                <h1 className="text-xl sm:text-2xl font-extrabold text-neutral-900 tracking-tight whitespace-nowrap">
                    {isStudent ? 'Prestasi & Sertifikat Saya' : 'Arsip Prestasi Siswa'}
                </h1>
            </div>

            <div className="-mx-3.5 sm:-mx-6 md:mx-0 !-mt-3.5 sm:!-mt-6 md:!mt-0 px-3.5 sm:px-6 border-t-0 border-b md:border border-neutral-200/90 bg-white py-2.5 sm:py-3.5 md:py-4 md:rounded-2xl md:shadow-2xs select-none">
                <div className="grid grid-cols-3 divide-x divide-neutral-200">
                    <div className="px-2 sm:px-4 first:pl-0">
                        <div className="flex items-center justify-between">
                            <span className="text-[10px] sm:text-[11px] font-bold text-neutral-800 uppercase tracking-tight sm:tracking-wider block truncate">
                                <span className="sm:hidden">Total</span>
                                <span className="hidden sm:inline">Total Prestasi</span>
                            </span>
                            <Trophy className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-neutral-500 sm:text-neutral-600 shrink-0 hidden sm:block" />
                        </div>
                        <div className="mt-0.5 sm:mt-1 flex items-baseline">
                            <span className="text-base sm:text-2xl lg:text-3xl font-black font-mono text-neutral-900 tracking-tight">
                                {totalClaims}
                            </span>
                            <span className="hidden sm:inline text-xs text-neutral-500 ml-1.5 font-medium">
                                Sertifikat
                            </span>
                        </div>
                    </div>

                    <div className="px-2 sm:px-4">
                        <div className="flex items-center justify-between">
                            <span className="text-[10px] sm:text-[11px] font-bold text-neutral-800 uppercase tracking-tight sm:tracking-wider block truncate">
                                <span className="sm:hidden">Juara 1</span>
                                <span className="hidden sm:inline">Juara 1 / Medali Emas</span>
                            </span>
                            <Medal className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-neutral-500 sm:text-neutral-600 shrink-0 hidden sm:block" />
                        </div>
                        <div className="mt-0.5 sm:mt-1 flex items-baseline">
                            <span className="text-base sm:text-2xl lg:text-3xl font-black font-mono text-neutral-900 tracking-tight">
                                {juaraSatuCount}
                            </span>
                            <span className="hidden sm:inline text-xs text-neutral-500 ml-1.5 font-medium">
                                Kejuaraan
                            </span>
                        </div>
                    </div>

                    <div className="px-2 sm:px-4 last:pr-0">
                        <div className="flex items-center justify-between">
                            <span className="text-[10px] sm:text-[11px] font-bold text-neutral-800 uppercase tracking-tight sm:tracking-wider block truncate">
                                <span className="sm:hidden">Nasional</span>
                                <span className="hidden sm:inline">Tingkat Nasional &amp; Global</span>
                            </span>
                            <Award className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-neutral-500 sm:text-neutral-600 shrink-0 hidden sm:block" />
                        </div>
                        <div className="mt-0.5 sm:mt-1 flex items-baseline">
                            <span className="text-base sm:text-2xl lg:text-3xl font-black font-mono text-neutral-900 tracking-tight">
                                {nationalGlobalCount}
                            </span>
                            <span className="hidden sm:inline text-xs text-neutral-500 ml-1.5 font-medium">
                                Prestasi
                            </span>
                        </div>
                    </div>
                </div>
            </div>

            <div className="-mx-3.5 sm:-mx-6 md:mx-0 !mt-0 md:!mt-4 bg-white border-t-0 border-b md:border border-neutral-200/90 md:rounded-2xl md:shadow-2xs overflow-hidden">
            {prestasiList.length > 0 && (levelSummaries.length > 0 || bidangSummaries.length > 0) && (
                <div className="px-3.5 sm:px-5 py-2.5 border-b border-neutral-200/80 bg-neutral-50/70 space-y-1.5">
                    {levelSummaries.length > 0 && (
                        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                            <span className="text-[10px] font-bold text-neutral-500 uppercase tracking-wider shrink-0 pr-1">
                                Per Tingkat:
                            </span>
                            {levelSummaries.map((lvl) => {
                                const isActive = selectedTingkat === lvl.key;
                                return (
                                    <button
                                        key={lvl.key}
                                        type="button"
                                        onClick={() => setSelectedTingkat(isActive ? 'all' : lvl.key)}
                                        className={clsx(
                                            'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border transition-all cursor-pointer shrink-0',
                                            isActive
                                                ? 'bg-neutral-900 text-white border-neutral-900'
                                                : 'bg-white text-neutral-700 border-neutral-200 hover:border-neutral-400'
                                        )}
                                    >
                                        <span>{lvl.label}</span>
                                        <span
                                            className={clsx(
                                                'font-mono text-[10px] font-bold',
                                                isActive ? 'text-white/80' : 'text-neutral-500'
                                            )}
                                        >
                                            {lvl.count}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    )}

                    {!isStudent && bidangSummaries.length > 0 && (
                        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                            <span className="text-[10px] font-bold text-neutral-500 uppercase tracking-wider shrink-0 pr-1">
                                Per Bidang:
                            </span>
                            {bidangSummaries.map((bdg) => {
                                const isActive = selectedBidang === bdg.key;
                                return (
                                    <button
                                        key={bdg.key}
                                        type="button"
                                        onClick={() => setSelectedBidang(isActive ? 'all' : bdg.key)}
                                        className={clsx(
                                            'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border transition-all cursor-pointer shrink-0',
                                            isActive
                                                ? 'bg-[#D6001C] text-white border-[#D6001C]'
                                                : 'bg-white text-neutral-700 border-neutral-200 hover:border-neutral-400'
                                        )}
                                    >
                                        <span className="truncate max-w-[140px]">{bdg.label}</span>
                                        <span
                                            className={clsx(
                                                'font-mono text-[10px] font-bold',
                                                isActive ? 'text-white/85' : 'text-neutral-500'
                                            )}
                                        >
                                            {bdg.count}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}

            <div className="border-b border-neutral-200/80 bg-white flex items-stretch justify-between gap-2">
                <div className="relative flex-1 min-w-0 flex items-center pl-3.5 sm:pl-5 pr-2 sm:pr-3 py-2 sm:py-2.5">
                    <Search className="h-3.5 w-3.5 text-neutral-400 shrink-0 pointer-events-none" />
                    <input
                        type="text"
                        placeholder={
                            isStudent
                                ? 'Cari prestasi...'
                                : 'Cari siswa atau kejuaraan...'
                        }
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full h-9 sm:h-8 pl-2.5 pr-2 text-xs bg-transparent border-0 focus:outline-none text-neutral-900 placeholder:text-neutral-400"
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

                <div className="flex items-center border-l border-neutral-200/80 px-2 lg:px-3 shrink-0">
                    <select
                        value={selectedTingkat}
                        onChange={(e) => setSelectedTingkat(e.target.value)}
                        aria-label="Filter tingkat lomba"
                        className="h-9 sm:h-8 px-1.5 text-xs font-semibold text-neutral-800 bg-transparent border-0 focus:outline-none cursor-pointer"
                    >
                        <option value="all">Semua Tingkat</option>
                        <option value="sekolah">Sekolah</option>
                        <option value="kabupaten_kota">Kota / Kabupaten</option>
                        <option value="provinsi">Provinsi</option>
                        <option value="nasional">Nasional</option>
                        <option value="internasional">Internasional</option>
                    </select>
                </div>

                <div className="hidden lg:flex items-center gap-1.5 pr-4 py-2 border-l border-neutral-200/80 pl-3 shrink-0">
                    {isStudent && (
                        <button
                            type="button"
                            onClick={() => {
                                setPrestasiForm(initialPrestasiForm);
                                setFormError(null);
                                setShowClaimModal(true);
                            }}
                            className="inline-flex items-center gap-1.5 h-8 px-3 bg-neutral-900 hover:bg-black active:scale-[0.98] rounded-xl text-white text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0"
                        >
                            <Plus className="h-3.5 w-3.5 shrink-0" />
                            <span>Tambah Prestasi</span>
                        </button>
                    )}
                    {filteredPrestasi.length > 0 && (
                        <>
                            <button
                                type="button"
                                onClick={handleExportExcel}
                                className="inline-flex items-center gap-1.5 h-8 px-2.5 bg-white border border-neutral-200 hover:border-neutral-900 active:scale-[0.98] rounded-xl text-neutral-800 hover:text-neutral-900 text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0"
                                title="Unduh Rekap Prestasi (.XLSX)"
                            >
                                <Download className="h-3.5 w-3.5 text-neutral-600 shrink-0" />
                                <span>.xlsx</span>
                            </button>
                            <button
                                type="button"
                                onClick={handleExportCSV}
                                className="inline-flex items-center gap-1.5 h-8 px-2.5 bg-white border border-neutral-200 hover:border-neutral-900 active:scale-[0.98] rounded-xl text-neutral-600 hover:text-neutral-900 text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0"
                                title="Unduh Rekap Prestasi (.CSV)"
                            >
                                <span>.csv</span>
                            </button>
                        </>
                    )}
                    <Link
                        href="/competition"
                        className="inline-flex items-center gap-1.5 h-8 px-3 bg-white border border-neutral-200 hover:border-neutral-900 active:scale-[0.98] rounded-xl text-neutral-800 hover:text-neutral-900 text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0"
                    >
                        <Award className="h-3.5 w-3.5 text-neutral-500 shrink-0" />
                        <span>Lihat Info Lomba</span>
                    </Link>
                </div>
            </div>

            <div className="flex lg:hidden items-center justify-between gap-2 px-3.5 sm:px-5 py-2 border-b border-neutral-200/80 bg-neutral-50/70">
                <div className="flex items-center gap-1.5 min-w-0">
                    {isStudent ? (
                        <button
                            type="button"
                            onClick={() => {
                                setPrestasiForm(initialPrestasiForm);
                                setFormError(null);
                                setShowClaimModal(true);
                            }}
                            className="inline-flex items-center gap-1.5 h-8 px-3 bg-neutral-900 hover:bg-black rounded-lg text-white text-xs font-semibold transition-all cursor-pointer whitespace-nowrap"
                        >
                            <Plus className="h-3.5 w-3.5 shrink-0" />
                            <span>Tambah Prestasi</span>
                        </button>
                    ) : (
                        <span className="text-[11px] font-medium text-neutral-500 truncate">
                            {filteredPrestasi.length > 0 ? `${filteredPrestasi.length} capaian terdata` : 'Rekap capaian lomba'}
                        </span>
                    )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                    {filteredPrestasi.length > 0 && (
                        <>
                            <button
                                type="button"
                                onClick={handleExportExcel}
                                className="inline-flex items-center gap-1 h-8 px-2.5 bg-white border border-neutral-200 hover:border-neutral-400 rounded-lg text-neutral-800 text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap"
                            >
                                <Download className="h-3 w-3 text-neutral-600 shrink-0" />
                                <span>.xlsx</span>
                            </button>
                            <button
                                type="button"
                                onClick={handleExportCSV}
                                className="inline-flex items-center gap-1 h-8 px-2 bg-white border border-neutral-200 hover:border-neutral-400 rounded-lg text-neutral-700 text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap"
                            >
                                <span>.csv</span>
                            </button>
                        </>
                    )}
                    <Link
                        href="/competition"
                        className="inline-flex items-center gap-1 h-8 px-2.5 bg-white border border-neutral-200 hover:border-neutral-400 rounded-lg text-neutral-800 text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap"
                    >
                        <Award className="h-3 w-3 text-neutral-500 shrink-0" />
                        <span>Info Lomba</span>
                    </Link>
                </div>
            </div>

            {filteredPrestasi.length === 0 ? (
                <div className="py-12">
                    <EmptyState
                        icon={Trophy}
                        title="Belum Ada Prestasi Terdata"
                        description={
                            searchQuery || selectedTingkat !== 'all' || selectedBidang !== 'all'
                                ? 'Tidak ada prestasi yang sesuai.'
                                : 'Belum ada prestasi tercatat.'
                        }
                    />
                </div>
            ) : (
                <>
                    <div className="hidden md:block overflow-x-auto bg-white">
                        <table className="w-full min-w-[860px] text-left border-collapse">
                            <thead className="bg-neutral-50/70 border-b border-neutral-200/80 text-[11px] font-bold text-neutral-500 uppercase tracking-wider select-none">
                                <tr className="whitespace-nowrap">
                                    <th className="py-3 pl-4 sm:pl-5 pr-3 font-bold min-w-[190px]">Siswa</th>
                                    <th className="py-3 px-3 font-bold min-w-[200px]">Kompetisi / Kejuaraan</th>
                                    <th className="py-3 px-3 font-bold">Tingkat</th>
                                    <th className="py-3 px-3 font-bold">Capaian Prestasi</th>
                                    <th className="py-3 px-3 font-bold text-center">Bukti Sertifikat</th>
                                    <th className="py-3 px-3 font-bold">Tanggal</th>
                                    {(isAdmin || isStudent) && (
                                        <th className="py-3 pr-4 sm:pr-5 pl-3 font-bold text-right">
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
                                            <td className="py-3.5 pl-4 sm:pl-5 pr-3 align-middle">
                                                <div>
                                                    <p className="font-bold text-neutral-900 text-xs truncate">
                                                        {pr.siswa_name || 'Siswa DTP'}
                                                    </p>
                                                    <p className="text-[11px] text-neutral-400 font-mono mt-0.5 truncate">
                                                        {pr.siswa_username ? `@${pr.siswa_username}` : ''}
                                                        {pr.siswa_class ? ` • ${pr.siswa_class}` : ''}
                                                        {resolveBidangName(pr.siswa_bidang_id, pr.siswa_bidang_name)
                                                            ? ` • ${resolveBidangName(pr.siswa_bidang_id, pr.siswa_bidang_name)}`
                                                            : ''}
                                                    </p>
                                                </div>
                                            </td>

                                            <td className="py-3.5 px-3 align-middle max-w-xs">
                                                <p className="font-semibold text-neutral-900 truncate">
                                                    {pr.nama_lomba_kustom || pr.nama_lomba}
                                                </p>
                                            </td>

                                            <td className="py-3.5 px-3 align-middle whitespace-nowrap">
                                                <span className="text-xs font-medium text-neutral-700 whitespace-nowrap">
                                                    {formatTingkatLabel(pr.tingkat_lomba || pr.tingkat)}
                                                </span>
                                            </td>

                                            <td className="py-3.5 px-3 align-middle whitespace-nowrap">
                                                <span className="inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap">
                                                    <span
                                                        className={clsx(
                                                            'w-1.5 h-1.5 rounded-full shrink-0',
                                                            isJuara1 ? 'bg-amber-500' : 'bg-neutral-500'
                                                        )}
                                                    />
                                                    <span className="text-neutral-900 font-bold">
                                                        {pr.capaian_prestasi || pr.capaian}
                                                    </span>
                                                </span>
                                            </td>

                                            <td className="py-3.5 px-3 align-middle text-center whitespace-nowrap">
                                                {(() => {
                                                    const certUrl = pr.file_sertifikat || pr.bukti_sertifikat;
                                                    if (!certUrl) {
                                                        return <span className="text-[11px] text-neutral-400 italic">—</span>;
                                                    }
                                                    if (isImageCertificateUrl(certUrl)) {
                                                        return (
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    setPreviewCert({
                                                                        title: pr.nama_lomba_kustom || pr.nama_lomba || 'Bukti Sertifikat',
                                                                        siswa: pr.siswa_name || 'Siswa DTP',
                                                                        url: certUrl,
                                                                    })
                                                                }
                                                                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-neutral-800 hover:text-black bg-white border border-neutral-200 hover:border-neutral-900 rounded-lg transition-all shadow-2xs cursor-pointer"
                                                                title="Preview Gambar Sertifikat"
                                                            >
                                                                <Eye className="w-3.5 h-3.5 text-neutral-500" />
                                                                <span>Preview</span>
                                                            </button>
                                                        );
                                                    }
                                                    const safeCertUrl = certUrl ? (certUrl.startsWith('data:') ? certUrl : getSafeExternalUrl(certUrl)) : null;
                                                    if (!safeCertUrl) return null;
                                                    return (
                                                        <a
                                                            href={safeCertUrl}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-neutral-800 hover:text-black bg-white border border-neutral-200 hover:border-neutral-900 rounded-lg transition-all shadow-2xs cursor-pointer"
                                                            title="Lihat Berkas Sertifikat"
                                                        >
                                                            <FileText className="w-3.5 h-3.5 text-neutral-500" />
                                                            <span>Buka</span>
                                                            <ExternalLink className="w-3 h-3 text-neutral-400" />
                                                        </a>
                                                    );
                                                })()}
                                            </td>

                                            <td className="py-3.5 px-3 align-middle text-neutral-500 font-mono text-[11px] whitespace-nowrap">
                                                {pr.created_at
                                                    ? new Date(pr.created_at).toLocaleDateString('id-ID', {
                                                          day: 'numeric',
                                                          month: 'short',
                                                          year: 'numeric',
                                                      })
                                                    : '—'}
                                            </td>

                                            {(isAdmin || isStudent) && (
                                                <td className="py-3.5 pr-4 sm:pr-5 pl-3 align-middle text-right whitespace-nowrap">
                                                    {(isAdmin || (isStudent && currentUserId && String(pr.siswa_id || '') === currentUserId)) && (
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                setDeleteModal({
                                                                    isOpen: true,
                                                                    id: String(pr.id_riwayat || pr.id),
                                                                    title: pr.nama_lomba_kustom || pr.nama_lomba || 'Prestasi',
                                                                })
                                                            }
                                                            className="p-1.5 text-neutral-400 hover:text-[#D6001C] hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer"
                                                            title="Hapus Catatan Prestasi"
                                                            aria-label="Hapus Catatan Prestasi"
                                                        >
                                                            <Trash2 className="w-3.5 h-3.5" />
                                                        </button>
                                                    )}
                                                </td>
                                            )}
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>

                    <div className="block md:hidden divide-y divide-neutral-200/70 bg-white">
                        {filteredPrestasi.map((pr) => {
                            const isJuara1 =
                                (pr.capaian_prestasi || pr.capaian || '').toLowerCase().includes('juara 1') ||
                                (pr.capaian_prestasi || pr.capaian || '').toLowerCase().includes('gold') ||
                                (pr.capaian_prestasi || pr.capaian || '').toLowerCase().includes('emas');
                            const certUrl = pr.file_sertifikat || pr.bukti_sertifikat;
                            const isImgCert = isImageCertificateUrl(certUrl);
                            const bidangLabel = resolveBidangName(pr.siswa_bidang_id, pr.siswa_bidang_name);

                            return (
                                <div
                                    key={pr.id_riwayat || pr.id}
                                    className="p-3.5 sm:p-4 space-y-2.5 hover:bg-neutral-50/60 transition-colors"
                                >
                                    <div className="flex items-start justify-between gap-2.5">
                                        <div className="flex items-start gap-3 min-w-0">
                                            <div
                                                className={clsx(
                                                    'w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border text-xs mt-0.5',
                                                    isJuara1
                                                        ? 'bg-white text-amber-700 border-amber-300'
                                                        : 'bg-neutral-100 text-neutral-700 border-neutral-200'
                                                )}
                                            >
                                                <Trophy className="w-4 h-4" />
                                            </div>

                                            <div className="min-w-0">
                                                <h3 className="font-bold text-xs text-neutral-900 line-clamp-2 leading-snug">
                                                    {pr.nama_lomba_kustom || pr.nama_lomba}
                                                </h3>
                                                {!isStudent && (
                                                    <p className="text-[11px] text-neutral-600 truncate mt-0.5">
                                                        <span className="font-semibold text-neutral-800">{pr.siswa_name}</span>
                                                        {pr.siswa_class ? ` (${pr.siswa_class})` : ''}
                                                        {bidangLabel ? ` • ${bidangLabel}` : ''}
                                                    </p>
                                                )}
                                                <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-neutral-100 text-neutral-900 whitespace-nowrap shrink-0">
                                                        <span
                                                            className={clsx(
                                                                'w-1.5 h-1.5 rounded-full shrink-0',
                                                                isJuara1 ? 'bg-amber-500' : 'bg-neutral-500'
                                                            )}
                                                        />
                                                        {pr.capaian_prestasi || pr.capaian}
                                                    </span>
                                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-white text-neutral-700 border border-neutral-300 whitespace-nowrap shrink-0">
                                                        {formatTingkatLabel(pr.tingkat_lomba || pr.tingkat)}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>

                                        {(isAdmin || (isStudent && currentUserId && String(pr.siswa_id || '') === currentUserId)) && (
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setDeleteModal({
                                                        isOpen: true,
                                                        id: String(pr.id_riwayat || pr.id),
                                                        title: pr.nama_lomba_kustom || pr.nama_lomba || 'Prestasi',
                                                    })
                                                }
                                                className="p-1.5 text-neutral-400 hover:text-[#D6001C] hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer shrink-0"
                                                title="Hapus Prestasi"
                                                aria-label="Hapus Prestasi"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                        )}
                                    </div>

                                    <div className="flex items-center justify-between gap-2 pl-11 pt-0.5">
                                        <span className="text-[10px] text-neutral-400 font-mono">
                                            {pr.created_at
                                                ? new Date(pr.created_at).toLocaleDateString('id-ID', {
                                                      day: 'numeric',
                                                      month: 'short',
                                                      year: 'numeric',
                                                  })
                                                : 'Tanggal tidak tercatat'}
                                        </span>
                                        {certUrl ? (
                                            isImgCert ? (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setPreviewCert({
                                                            title: pr.nama_lomba_kustom || pr.nama_lomba || 'Bukti Sertifikat',
                                                            siswa: pr.siswa_name || 'Siswa DTP',
                                                            url: certUrl,
                                                        })
                                                    }
                                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold text-neutral-800 bg-neutral-100 hover:bg-neutral-200 rounded-lg transition-colors cursor-pointer"
                                                >
                                                    <Eye className="w-3.5 h-3.5 text-neutral-600" />
                                                    <span>Preview Bukti</span>
                                                </button>
                                            ) : getSafeExternalUrl(certUrl) ? (
                                                <a
                                                    href={getSafeExternalUrl(certUrl)!}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold text-neutral-800 bg-neutral-100 hover:bg-neutral-200 rounded-lg transition-colors cursor-pointer"
                                                >
                                                    <FileText className="w-3.5 h-3.5 text-neutral-600" />
                                                    <span>Buka Sertifikat</span>
                                                    <ExternalLink className="w-3 h-3 text-neutral-400" />
                                                </a>
                                            ) : null
                                        ) : (
                                            <span className="text-[10px] text-neutral-400 italic">
                                                Belum ada berkas bukti
                                            </span>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </>
            )}
            </div>

            {showClaimModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-3.5 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200 overflow-hidden">
                    <div className="bg-white rounded-2xl max-w-lg w-full max-h-[86vh] overflow-y-auto overflow-x-hidden touch-pan-y overscroll-x-none p-4 sm:p-6 shadow-2xl border border-neutral-200 animate-in zoom-in-95 duration-150">
                        <div className="flex items-center justify-between pb-3 border-b border-neutral-100 mb-4">
                            <h3 className="font-bold text-base text-neutral-900">
                                {isStudent ? 'Tambah Riwayat Prestasi Siswa' : 'Input Catatan Prestasi Siswa'}
                            </h3>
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
                            <FormNotice
                                variant="error"
                                className="mb-4"
                                onClose={() => setFormError(null)}
                            >
                                {formError}
                            </FormNotice>
                        )}

                        <form onSubmit={handleSavePrestasi} noValidate className="space-y-3.5 text-xs">
                            <div>
                                <label className="font-semibold text-neutral-700 block mb-1">
                                    Nama Kompetisi / Kejuaraan <span className="text-[#D6001C]">*</span>
                                </label>
                                <input
                                    type="text"
                                    maxLength={150}
                                    value={prestasiForm.nama_lomba_kustom}
                                    onChange={(e) => {
                                        setPrestasiForm({ ...prestasiForm, nama_lomba_kustom: e.target.value });
                                        if (formError?.includes('kompetisi')) setFormError(null);
                                    }}
                                    className={clsx(
                                        'w-full h-9 px-3 bg-white border rounded-xl outline-none text-xs text-neutral-900 shadow-2xs transition-colors',
                                        formError?.includes('kompetisi')
                                            ? 'border-red-500 focus:border-red-600'
                                            : 'border-neutral-200 focus:border-neutral-900'
                                    )}
                                    placeholder="Contoh: LKS Web Technologies Jawa Timur 2026"
                                />
                            </div>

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
                                        maxLength={100}
                                        value={prestasiForm.capaian_prestasi}
                                        onChange={(e) => {
                                            setPrestasiForm({ ...prestasiForm, capaian_prestasi: e.target.value });
                                            if (formError?.includes('Capaian')) setFormError(null);
                                        }}
                                        className={clsx(
                                            'w-full h-9 px-3 bg-white border rounded-xl outline-none text-xs text-neutral-900 shadow-2xs transition-colors',
                                            formError?.includes('Capaian')
                                                ? 'border-red-500 focus:border-red-600'
                                                : 'border-neutral-200 focus:border-neutral-900'
                                        )}
                                        placeholder="Contoh: Juara 1 / Gold Medal"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="font-semibold text-neutral-700 block mb-1">
                                    Berkas Sertifikat (Unggah Berkas / Tautan Cloud)
                                </label>
                                <div className="space-y-2">
                                    <div className="flex items-center gap-2">
                                        <label
                                            className={clsx(
                                                'flex-1 flex items-center justify-center gap-2 h-9 px-3 border border-dashed rounded-xl bg-neutral-50/50 hover:bg-neutral-100/60 cursor-pointer transition-colors',
                                                formError?.includes('berkas') || formError?.includes('MB') || formError?.includes('Format')
                                                    ? 'border-[#D6001C] bg-neutral-50'
                                                    : 'border-neutral-300 hover:border-neutral-900'
                                            )}
                                        >
                                            <UploadCloud className="w-4 h-4 text-neutral-500" />
                                            <span className="text-xs text-neutral-600 truncate">
                                                {prestasiForm.file_sertifikat
                                                    ? prestasiForm.file_sertifikat.name
                                                    : 'Unggah file PDF / Gambar sertifikat'}
                                            </span>
                                            <input
                                                ref={certFileInputRef}
                                                type="file"
                                                accept="image/jpeg,image/png,image/webp,.pdf"
                                                className="hidden"
                                                onChange={(e) => {
                                                    const file = e.target.files?.[0] || null;
                                                    if (file) {
                                                        const fileErr = validateUploadFile(file, {
                                                            allowedExtensions: PROOF_UPLOAD_EXTENSIONS,
                                                            maxSizeMb: 5,
                                                            label: 'Berkas sertifikat',
                                                        });
                                                        if (fileErr) {
                                                            setFormError(fileErr);
                                                            showToast(fileErr, 'error');
                                                            e.target.value = '';
                                                            return;
                                                        }
                                                    }
                                                    if (formError?.includes('berkas') || formError?.includes('MB') || formError?.includes('Format')) {
                                                        setFormError(null);
                                                    }
                                                    setPrestasiForm({ ...prestasiForm, file_sertifikat: file });
                                                }}
                                            />
                                        </label>
                                        {prestasiForm.file_sertifikat && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    if (certFileInputRef.current) certFileInputRef.current.value = '';
                                                    setPrestasiForm({ ...prestasiForm, file_sertifikat: null });
                                                }}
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
                                                type="text"
                                                inputMode="url"
                                                value={prestasiForm.link_sertifikat}
                                                onChange={(e) => {
                                                    setPrestasiForm({
                                                        ...prestasiForm,
                                                        link_sertifikat: e.target.value,
                                                    });
                                                    if (formError?.includes('tautan')) setFormError(null);
                                                }}
                                                className={clsx(
                                                    'w-full h-8.5 pl-8.5 pr-3 bg-white border rounded-xl outline-none text-[11px] text-neutral-900 shadow-2xs transition-colors',
                                                    formError?.includes('tautan')
                                                        ? 'border-red-500 focus:border-red-600'
                                                        : 'border-neutral-200 focus:border-neutral-900'
                                                )}
                                                placeholder="Atau tempel tautan Google Drive / Cloud sertifikat..."
                                            />
                                        </div>
                                    )}
                                </div>
                            </div>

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
                            Hapus prestasi <strong className="font-semibold text-neutral-900">{deleteModal.title}</strong>?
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

            {previewCert && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150 cursor-pointer"
                    onClick={() => setPreviewCert(null)}
                >
                    <div
                        className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border border-neutral-200 animate-in zoom-in-95 duration-150 cursor-default"
                        role="dialog"
                        aria-modal="true"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between px-4 py-3 border-b border-neutral-100">
                            <div className="min-w-0 pr-3">
                                <h3 className="font-bold text-sm text-neutral-900 truncate">{previewCert.title}</h3>
                                <p className="text-[11px] text-neutral-500 truncate">Bukti sertifikat • {previewCert.siswa}</p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setPreviewCert(null)}
                                className="p-1.5 text-neutral-400 hover:text-neutral-700 rounded-lg hover:bg-neutral-100 transition-colors cursor-pointer shrink-0"
                                aria-label="Tutup preview"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <div className="relative w-full h-72 sm:h-96 bg-neutral-100">
                            <Image
                                src={previewCert.url}
                                alt={`Bukti sertifikat ${previewCert.title}`}
                                fill
                                unoptimized
                                className="object-contain p-2"
                            />
                        </div>

                        <div className="flex items-center justify-between px-4 py-3 border-t border-neutral-100 bg-neutral-50/70">
                            <button
                                type="button"
                                onClick={() => setPreviewCert(null)}
                                className="h-8 px-3.5 rounded-xl text-xs font-semibold text-neutral-700 bg-white border border-neutral-200 hover:bg-neutral-100 transition-colors cursor-pointer"
                            >
                                Tutup
                            </button>
                            <a
                                href={
                                    previewCert.url.startsWith('data:')
                                        ? previewCert.url
                                        : getSafeExternalUrl(previewCert.url) || '#'
                                }
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-xl text-xs font-bold text-white bg-neutral-900 hover:bg-black transition-colors cursor-pointer"
                            >
                                <span>Buka di Tab Baru</span>
                                <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
