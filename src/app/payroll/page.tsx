'use client';

import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
    Download,
    Calculator,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    ChevronDown,
    FileText,
    X,
    Loader2,
    Coins,
    Upload,
    RotateCcw,
    FileCheck,
    AlertCircle,
    Check,
    Clock
} from 'lucide-react';
import Image from 'next/image';
import clsx from 'clsx';
// canvas-confetti di-import secara dinamis saat dibutuhkan untuk mengurangi bundle size
import { payrollService } from '@/services/payrollService';
import { userService } from '@/services/userService';
import { authService } from '@/services/authService';
import { authStorage } from '@/services/apiClient';
import { getSafeAvatarUrl } from '@/utils/imageHelper';
import { PayrollItem } from '@/types';
import { AppUserDTO } from '@/types/api';
import { EmptyState } from '@/components/ui/EmptyState';
import { generateMonthOptions, getDefaultCurrentMonthIndex } from '@/utils/dateHelpers';
import {
    PayrollPayModal,
    PayrollPreviewProofModal,
    PayrollSlipModal,
    PayModalState,
} from '@/components/features/payroll/PayrollPayAndSlipModals';
import {
    PayrollSanggahanModal,
    PayrollAdminSanggahanModal,
    SanggahanModalState,
    AdminSanggahanModalState,
} from '@/components/features/payroll/PayrollSanggahanModals';
import { PayrollRateDrawer } from '@/components/features/payroll/PayrollRateDrawer';

const AVAILABLE_MONTHS = generateMonthOptions(14, 2);

const getDefaultPayrollMonthIndex = () => getDefaultCurrentMonthIndex(AVAILABLE_MONTHS);

type StatusFilter = 'all' | 'pending' | 'validated' | 'paid';

export default function PayrollPage() {
    const [selectedMonthIndex, setSelectedMonthIndex] = useState(getDefaultPayrollMonthIndex);
    const [isMonthDropdownOpen, setIsMonthDropdownOpen] = useState(false);
    const monthDropdownRef = useRef<HTMLDivElement>(null);

    const selectedMonthObj = AVAILABLE_MONTHS[selectedMonthIndex] || AVAILABLE_MONTHS[getDefaultPayrollMonthIndex()];
    const selectedMonth = selectedMonthObj.label;

    const [payrollList, setPayrollList] = useState<PayrollItem[]>([]);
    const [industryMentors, setIndustryMentors] = useState<AppUserDTO[]>([]);
    const [mentorRates, setMentorRates] = useState<Record<string, number>>({});
    const [currentUser, setCurrentUser] = useState<AppUserDTO | null>(null);
    const [savingMentorId, setSavingMentorId] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [showConfig, setShowConfig] = useState(false);
    const [isExporting, setIsExporting] = useState(false);
    const [isGenerating, setIsGenerating] = useState(false);
    const [toastMessage, setToastMessage] = useState<string | null>(null);

    const isAdmin = currentUser?.role === 'admin';

    // Filter status tab
    const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

    // Modals state
    const [activeSlip, setActiveSlip] = useState<PayrollItem | null>(null);
    const [payModal, setPayModal] = useState<PayModalState>({
        isOpen: false,
        item: null,
        file: null,
        filePreview: null,
        refNo: '',
        transferDate: '',
        paymentNotes: '',
        isSubmitting: false,
    });

    const [previewProofModal, setPreviewProofModal] = useState<{
        isOpen: boolean;
        item: PayrollItem | null;
    }>({
        isOpen: false,
        item: null,
    });

    // Modal Sanggahan untuk Pengajar Industri
    const [sanggahanModal, setSanggahanModal] = useState<SanggahanModalState>({
        isOpen: false,
        item: null,
        catatan: '',
        buktiFile: null,
        buktiPreview: null,
        isSubmitting: false,
    });

    // Modal Respon Sanggahan untuk Admin
    const [adminSanggahanModal, setAdminSanggahanModal] = useState<AdminSanggahanModalState>({
        isOpen: false,
        item: null,
        penyesuaianSesi: 0,
        tanggapanAdmin: '',
        isSubmitting: false,
    });

    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (monthDropdownRef.current && !monthDropdownRef.current.contains(event.target as Node)) {
                setIsMonthDropdownOpen(false);
            }
        }
        document.addEventListener('mousedown', handleClickOutside);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, []);

    const showToast = (msg: string) => {
        setToastMessage(msg);
        setTimeout(() => setToastMessage(null), 3500);
    };

    useEffect(() => {
        const localUser = authStorage.getUser();
        if (localUser) setCurrentUser(localUser);

        authService.getCurrentUser().then((u) => {
            if (u) setCurrentUser(u);
        }).catch(() => null);
    }, []);

    const loadPayrollData = useCallback(async () => {
        setIsLoading(true);
        try {
            const activeUser = authStorage.getUser();
            const userIsAdmin = activeUser?.role === 'admin';

            const [data, mentors] = await Promise.all([
                payrollService.getPayrollList(selectedMonthObj.code).catch(() => []),
                userIsAdmin ? userService.getAll('industry_mentor').catch(() => []) : Promise.resolve([] as AppUserDTO[]),
            ]);

            // Filter ketat: HANYA pengajar industri yang boleh ada di Payroll & Konfigurasi Tarif
            const industryPayrollOnly = (data || []).filter(
                (p) => p.role === 'Mentor Industri' || p.role === 'pengajar_industri' || p.role === 'industry_mentor'
            );
            const industryMentorsOnly = (mentors || []).filter((m) => m.role === 'industry_mentor');

            setPayrollList(industryPayrollOnly);
            setIndustryMentors(industryMentorsOnly);

            // Inisialisasi tarif lokal per mentor dari dtp_users.tarif_per_sesi
            if (userIsAdmin) {
                const initialRates: Record<string, number> = {};
                industryMentorsOnly.forEach((m) => {
                    initialRates[m.id] = Number(m.tarif_per_sesi || 350000);
                });
                setMentorRates(initialRates);
            }
        } catch {
            setPayrollList([]);
        } finally {
            setIsLoading(false);
        }
    }, [selectedMonthObj.code]);

    useEffect(() => {
        loadPayrollData();
    }, [loadPayrollData]);

    // Simpan tarif honor spesifik untuk satu pengajar industri ke dtp_users.tarif_per_sesi
    const handleSaveMentorRate = async (mentorId: string) => {
        const rate = mentorRates[mentorId];
        if (!rate || rate <= 0) {
            showToast('Tarif honor per sesi harus lebih dari Rp 0');
            return;
        }

        setSavingMentorId(mentorId);
        try {
            await userService.update(mentorId, { tarif_per_sesi: rate });
            const mentor = industryMentors.find((m) => m.id === mentorId);
            showToast(`Tarif honor ${mentor?.name || 'mentor'} berhasil disimpan (Rp ${rate.toLocaleString('id-ID')}/sesi).`);
            const updatedMentors = await userService.getAll('industry_mentor').catch(() => []);
            setIndustryMentors(updatedMentors);
        } catch (err: unknown) {
            showToast((err instanceof Error ? err.message : '') || 'Gagal menyimpan tarif honor');
        } finally {
            setSavingMentorId(null);
        }
    };

    // Generate Payroll bulanan dari sesi kelas mengajar
    const handleGeneratePayroll = async () => {
        setIsGenerating(true);
        try {
            await payrollService.generatePayroll(selectedMonthObj.code);
            (async () => { const { default: confetti } = await import('canvas-confetti'); confetti({ particleCount: 70, spread: 60, origin: { y: 0.6 } }); })();
            showToast(`Payroll periode ${selectedMonth} berhasil di-generate dari sesi mengajar.`);
            await loadPayrollData();
        } catch {
            showToast('Gagal men-generate payroll');
        } finally {
            setIsGenerating(false);
        }
    };

    // Aksi 1: Setujui / Validasi Sesi (Ubah status jadi 'validated')
    const handleValidateStatus = async (payrollId: number | string) => {
        try {
            await payrollService.updateStatus(payrollId, 'validated');
            showToast('Payroll berhasil divalidasi dan siap untuk dibayar.');
            await loadPayrollData();
        } catch (err: unknown) {
            showToast((err instanceof Error ? err.message : '') || 'Gagal memvalidasi status payroll');
        }
    };

    // Aksi 2: Tolak / Kembalikan ke Pending (Ubah status jadi 'pending')
    const handleRejectToPending = async (payrollId: number | string) => {
        try {
            await payrollService.updateStatus(payrollId, 'pending');
            showToast('Payroll dikembalikan ke status pending untuk review ulang.');
            await loadPayrollData();
        } catch (err: unknown) {
            showToast((err instanceof Error ? err.message : '') || 'Gagal mengembalikan status payroll');
        }
    };

    // Buka Modal Pembayaran & Upload Bukti Transfer
    const openPayModal = (item: PayrollItem) => {
        const todayStr = new Date().toISOString().split('T')[0];
        setPayModal({
            isOpen: true,
            item,
            file: null,
            filePreview: null,
            refNo: item.nomor_referensi_bank || '',
            transferDate: item.tanggal_transfer || todayStr,
            paymentNotes: item.catatan_pembayaran || '',
            isSubmitting: false,
        });
    };

    const closePayModal = () => {
        setPayModal({
            isOpen: false,
            item: null,
            file: null,
            filePreview: null,
            refNo: '',
            transferDate: '',
            paymentNotes: '',
            isSubmitting: false,
        });
    };

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            if (file.size > 5 * 1024 * 1024) {
                showToast('Ukuran file bukti transfer maksimal 5 MB.');
                return;
            }
            const isImage = file.type.startsWith('image/');
            setPayModal(prev => ({
                ...prev,
                file,
                filePreview: isImage ? URL.createObjectURL(file) : null,
            }));
        }
    };

    // Eksekusi Pembayaran dengan Lampiran Bukti Transfer ke Backend
    const handleConfirmPayment = async () => {
        if (!payModal.item) return;

        if (!payModal.file && !payModal.item.bukti_transfer_url) {
            showToast('Harap unggah berkas bukti transfer (JPG, PNG, atau PDF).');
            return;
        }

        setPayModal(prev => ({ ...prev, isSubmitting: true }));
        try {
            await payrollService.updateStatus(payModal.item.id, 'paid', payModal.file || undefined, {
                nomor_referensi_bank: payModal.refNo.trim() || undefined,
                tanggal_transfer: payModal.transferDate || undefined,
                catatan_pembayaran: payModal.paymentNotes.trim() || undefined,
                hasExistingProof: Boolean(payModal.item.bukti_transfer_url),
            });
            (async () => { const { default: confetti } = await import('canvas-confetti'); confetti({ particleCount: 80, spread: 70, origin: { y: 0.6 } }); })();
            showToast(`Honorarium ${payModal.item.mentor} berhasil ditandai Dibayar dengan bukti transfer.`);
            setPayModal({ isOpen: false, item: null, file: null, filePreview: null, refNo: '', transferDate: '', paymentNotes: '', isSubmitting: false });
            await loadPayrollData();
        } catch (err: unknown) {
            showToast((err instanceof Error ? err.message : '') || 'Gagal memproses pembayaran honor');
            setPayModal(prev => ({ ...prev, isSubmitting: false }));
        }
    };

    // Handler Sanggahan untuk Pengajar Industri
    const handleOpenSanggahan = (item: PayrollItem) => {
        setSanggahanModal({
            isOpen: true,
            item,
            catatan: item.catatan_sanggahan || '',
            buktiFile: null,
            buktiPreview: item.bukti_sanggahan_url || null,
            isSubmitting: false,
        });
    };

    const handleSubmitSanggahan = async () => {
        if (!sanggahanModal.item || !sanggahanModal.catatan.trim()) {
            showToast('Catatan sanggahan tidak boleh kosong.');
            return;
        }
        setSanggahanModal(prev => ({ ...prev, isSubmitting: true }));
        try {
            await payrollService.ajukanSanggahan(
                sanggahanModal.item.id,
                sanggahanModal.catatan.trim(),
                sanggahanModal.buktiFile
            );
            showToast('Sanggahan kehadiran sesi berhasil dikirim ke Admin DTP.');
            setSanggahanModal({ isOpen: false, item: null, catatan: '', buktiFile: null, buktiPreview: null, isSubmitting: false });
            await loadPayrollData();
        } catch (err: unknown) {
            showToast((err instanceof Error ? err.message : '') || 'Gagal mengajukan sanggahan');
            setSanggahanModal(prev => ({ ...prev, isSubmitting: false }));
        }
    };

    // Handler Respon Sanggahan untuk Admin
    const handleOpenAdminSanggahan = (item: PayrollItem) => {
        setAdminSanggahanModal({
            isOpen: true,
            item,
            penyesuaianSesi: item.sessions || 0,
            tanggapanAdmin: item.tanggapan_admin_sanggahan || '',
            isSubmitting: false,
        });
    };

    const handleResolveAdminSanggahan = async (status: 'disetujui' | 'ditolak') => {
        if (!adminSanggahanModal.item) return;
        setAdminSanggahanModal(prev => ({ ...prev, isSubmitting: true }));
        try {
            await payrollService.tanggapiSanggahan(adminSanggahanModal.item.id, {
                status_sanggahan: status,
                tanggapan_admin_sanggahan: adminSanggahanModal.tanggapanAdmin.trim() || undefined,
                penyesuaian_sesi: status === 'disetujui' ? Number(adminSanggahanModal.penyesuaianSesi) : undefined,
            });
            showToast(`Sanggahan ${status === 'disetujui' ? 'disetujui & sesi disesuaikan' : 'ditolak'}.`);
            setAdminSanggahanModal({ isOpen: false, item: null, penyesuaianSesi: 0, tanggapanAdmin: '', isSubmitting: false });
            await loadPayrollData();
        } catch (err: unknown) {
            showToast((err instanceof Error ? err.message : '') || 'Gagal memproses tanggapan sanggahan');
            setAdminSanggahanModal(prev => ({ ...prev, isSubmitting: false }));
        }
    };

    // Filtered Payroll Items
    const filteredPayrollList = useMemo(() => {
        if (statusFilter === 'all') return payrollList;
        return payrollList.filter(item => {
            const s = (item.status || 'pending').toLowerCase();
            if (statusFilter === 'pending') return s === 'pending';
            if (statusFilter === 'validated') return s === 'validated' || s === 'diverifikasi' || s === 'approved';
            if (statusFilter === 'paid') return s === 'paid' || s === 'dibayar';
            return true;
        });
    }, [payrollList, statusFilter]);

    // Counters for segmented filter tabs
    const statusCounts = useMemo(() => {
        const counts = { all: payrollList.length, pending: 0, validated: 0, paid: 0 };
        payrollList.forEach(p => {
            const s = (p.status || 'pending').toLowerCase();
            if (s === 'paid' || s === 'dibayar') counts.paid++;
            else if (s === 'validated' || s === 'diverifikasi' || s === 'approved') counts.validated++;
            else counts.pending++;
        });
        return counts;
    }, [payrollList]);

    // Perhitungan Total Honor Murni dari data database dtp_payroll_pengajar
    const totalHonor = payrollList.reduce((acc, curr) => {
        const rowTotal = curr.total_honor ?? curr.total ?? (curr.sessions * (curr.nominal_tarif_dasar || 0));
        return acc + rowTotal;
    }, 0);

    const totalSessions = payrollList.reduce((acc, curr) => acc + curr.sessions, 0);

    const handleExportCSV = () => {
        setIsExporting(true);
        const headers = ['ID Payroll', 'Nama Mentor', 'Role', 'Jumlah Sesi', 'Tarif Dasar / Sesi', 'Total Honor', 'Status Pembayaran', 'Bukti Transfer URL', 'Bank', 'No Rekening'];
        const rows = payrollList.map(p => [
            p.id_payroll || p.id,
            `"${p.mentor}"`,
            `"${p.role}"`,
            p.sessions,
            p.nominal_tarif_dasar || 0,
            p.total_honor ?? p.total ?? 0,
            p.status || 'pending',
            `"${p.bukti_transfer_url || '-'}"`,
            p.bank,
            `"${p.rekening}"`
        ]);

        const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
        const encodedUri = encodeURI(csvContent);
        const link = document.createElement('a');
        link.setAttribute('href', encodedUri);
        link.setAttribute('download', `rekap_payroll_dtp_${selectedMonthObj.code}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => setIsExporting(false), 800);
    };

    return (
        <div className="w-full max-w-[1680px] mx-auto space-y-3 sm:space-y-4 pb-16">
            {/* Toast Notification */}
            {toastMessage && (
                <div className="fixed bottom-5 right-5 z-50 bg-neutral-900 text-white text-xs font-semibold px-4 py-2.5 rounded-xl shadow-xl border border-neutral-700 animate-in fade-in duration-200 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>{toastMessage}</span>
                </div>
            )}

            {/* Header: Flat & Seamless */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4 pt-0.5 sm:pt-1">
                <div>
                    <h1 className="text-2xl sm:text-3xl font-extrabold text-neutral-900 tracking-tight">
                        {isAdmin ? 'Payroll Pengajar Industri' : 'Honorarium Saya'}
                    </h1>
                    <p className="text-xs text-neutral-500 mt-0.5">
                        {isAdmin
                            ? 'Rekapitulasi sesi mengajar, approval validasi honor, dan arsip bukti transfer perbankan.'
                            : 'Rincian sesi mengajar KBM industri, slip honor bulanan, dan status pencairan perbankan.'}
                    </p>
                </div>
                <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
                    {isAdmin && (
                        <button
                            type="button"
                            onClick={() => setShowConfig(true)}
                            className="inline-flex items-center gap-1.5 h-8 px-2.5 sm:px-3 bg-neutral-900 hover:bg-black active:scale-[0.98] text-white rounded-lg text-xs font-semibold shadow-2xs transition-all cursor-pointer"
                        >
                            <Calculator className="h-3.5 w-3.5" />
                            <span>Atur Tarif</span>
                        </button>
                    )}
                    {payrollList.length > 0 && (
                        <button
                            type="button"
                            onClick={handleExportCSV}
                            disabled={isExporting}
                            className="inline-flex items-center gap-1.5 h-8 px-2.5 sm:px-3 bg-white border border-neutral-200/90 hover:bg-neutral-50 hover:border-neutral-300 active:scale-[0.98] text-neutral-700 rounded-lg text-xs font-semibold shadow-2xs transition-all cursor-pointer"
                        >
                            <Download className="h-3.5 w-3.5 text-neutral-500" />
                            <span className="hidden xs:inline">{isExporting ? 'Mengekspor...' : 'Export (.CSV)'}</span>
                            <span className="xs:hidden">CSV</span>
                        </button>
                    )}
                </div>
            </div>

            {/* Month Navigation & Generate Action */}
            <div className="flex items-center justify-between sm:justify-center gap-2">
                <div className="flex items-center justify-between gap-1.5 bg-white px-2.5 py-1 sm:py-1.5 rounded-lg border border-neutral-200/90 shadow-2xs flex-1 sm:flex-initial sm:min-w-[260px] relative" ref={monthDropdownRef}>
                    <button
                        type="button"
                        onClick={() => setSelectedMonthIndex(prev => Math.max(0, prev - 1))}
                        disabled={selectedMonthIndex === 0}
                        className="p-1 hover:bg-neutral-100 rounded text-neutral-500 hover:text-neutral-900 transition-colors disabled:opacity-30 cursor-pointer"
                        title="Bulan sebelumnya"
                    >
                        <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                        type="button"
                        onClick={() => setIsMonthDropdownOpen(prev => !prev)}
                        className="flex-1 text-center font-bold text-xs text-neutral-900 flex items-center justify-center gap-1.5 hover:text-black transition-colors cursor-pointer"
                    >
                        <Coins className="h-3.5 w-3.5 text-neutral-700" />
                        <span>Periode {selectedMonth}</span>
                        <ChevronDown className={clsx('w-3 h-3 text-neutral-400 transition-transform duration-150', isMonthDropdownOpen && 'rotate-180')} />
                    </button>
                    <button
                        type="button"
                        onClick={() => setSelectedMonthIndex(prev => Math.min(AVAILABLE_MONTHS.length - 1, prev + 1))}
                        disabled={selectedMonthIndex === AVAILABLE_MONTHS.length - 1}
                        className="p-1 hover:bg-neutral-100 rounded text-neutral-500 hover:text-neutral-900 transition-colors disabled:opacity-30 cursor-pointer"
                        title="Bulan berikutnya"
                    >
                        <ChevronRight className="h-4 w-4" />
                    </button>

                    {/* Dropdown Menu */}
                    {isMonthDropdownOpen && (
                        <div className="absolute left-0 sm:left-auto right-0 top-full mt-1.5 w-full sm:w-56 max-h-72 overflow-y-auto bg-white border border-neutral-200 rounded-lg shadow-lg py-1 z-40">
                            <div className="px-3 py-1.5 text-[10px] font-semibold text-neutral-400 uppercase tracking-wider border-b border-neutral-100">
                                Pilih Periode Payroll
                            </div>
                            {AVAILABLE_MONTHS.map((m, idx) => {
                                const isSelected = selectedMonthIndex === idx;
                                return (
                                    <button
                                        key={m.code}
                                        type="button"
                                        onClick={() => {
                                            setSelectedMonthIndex(idx);
                                            setIsMonthDropdownOpen(false);
                                        }}
                                        className={clsx(
                                            'w-full px-3 py-2 text-left text-xs flex items-center justify-between hover:bg-neutral-50 transition-colors cursor-pointer',
                                            isSelected ? 'text-neutral-900 font-bold bg-neutral-100' : 'text-neutral-700'
                                        )}
                                    >
                                        <div className="flex items-center gap-2">
                                            <span>{m.label}</span>
                                            {m.isCurrent && (
                                                <span className="text-[9px] font-mono font-semibold px-1 py-0.5 rounded bg-neutral-200/70 text-neutral-700">
                                                    Bulan Ini
                                                </span>
                                            )}
                                        </div>
                                        {isSelected && <Check className="w-3.5 h-3.5 text-neutral-900 shrink-0" />}
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>

                {isAdmin && (
                    <button
                        type="button"
                        onClick={handleGeneratePayroll}
                        disabled={isGenerating}
                        className="inline-flex items-center gap-1.5 h-8 sm:h-[34px] px-3 bg-[#D6001C] hover:bg-[#A30015] text-white rounded-lg text-xs font-semibold shadow-2xs transition-all cursor-pointer disabled:opacity-50 shrink-0 whitespace-nowrap active:scale-[0.98]"
                        title={`Generate dan sinkronisasi honor sesi periode ${selectedMonth}`}
                    >
                        {isGenerating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Calculator className="h-3.5 w-3.5" />}
                        <span>Generate Sesi</span>
                    </button>
                )}
            </div>

            {/* ── KPI METRIC STRIP: Single-Row 3-Column Compact Strip (Flush Edge-to-Edge) ── */}
            <div className="-mx-4 sm:-mx-6 lg:-mx-7 2xl:-mx-9 px-4 sm:px-6 lg:px-7 2xl:px-9 border-t border-b border-neutral-200/80 bg-white py-2.5 sm:py-3 mt-1.5 sm:mt-2 !mb-0 select-none">
                <div className="grid grid-cols-3 divide-x divide-neutral-200 text-left">
                    {/* Metric 1: Total Alokasi Honor */}
                    <div className="px-1 sm:px-4 first:pl-0">
                        <span className="text-[9px] sm:text-[11px] font-bold text-neutral-800 uppercase tracking-wider block truncate">
                            Total Alokasi
                        </span>
                        <div className="flex items-baseline gap-1 sm:gap-2 mt-0.5">
                            <span className="text-xs sm:text-xl md:text-2xl font-black font-mono text-neutral-900 tracking-tight truncate">
                                Rp {totalHonor.toLocaleString('id-ID')}
                            </span>
                        </div>
                        <p className="text-[9px] sm:text-[11px] text-neutral-600 truncate mt-0.5">
                            Periode {selectedMonth}
                        </p>
                    </div>

                    {/* Metric 2: Sesi Selesai */}
                    <div className="px-1 sm:px-4">
                        <span className="text-[9px] sm:text-[11px] font-bold text-neutral-800 uppercase tracking-wider block truncate">
                            Sesi Selesai
                        </span>
                        <div className="flex items-baseline gap-1 sm:gap-2 mt-0.5">
                            <span className="text-xs sm:text-xl md:text-2xl font-black font-mono text-neutral-900 tracking-tight">
                                {totalSessions}
                            </span>
                            <span className="text-[10px] sm:text-xs text-neutral-500 font-medium hidden sm:inline">Sesi</span>
                        </div>
                        <p className="text-[9px] sm:text-[11px] text-neutral-600 truncate mt-0.5">
                            Via Quick Journal
                        </p>
                    </div>

                    {/* Metric 3: Pengajar Aktif */}
                    <div className="px-1 sm:px-4 last:pr-0">
                        <span className="text-[9px] sm:text-[11px] font-bold text-neutral-800 uppercase tracking-wider block truncate">
                            Pengajar Aktif
                        </span>
                        <div className="flex items-baseline gap-1 sm:gap-2 mt-0.5">
                            <span className="text-xs sm:text-xl md:text-2xl font-black font-mono text-neutral-900 tracking-tight">
                                {industryMentors.length}
                            </span>
                            <span className="text-[10px] sm:text-xs text-neutral-500 font-medium hidden sm:inline">Mentor</span>
                        </div>
                        <p className="text-[9px] sm:text-[11px] text-neutral-600 truncate mt-0.5">
                            Industri DTP
                        </p>
                    </div>
                </div>
            </div>

            {/* ── FILTER STATUS TABS: Flush Edge-to-Edge (Menyatu Langsung dengan Kotak di Atasnya Tanpa Jarak) ── */}
            <div className="-mx-4 sm:-mx-6 lg:-mx-7 2xl:-mx-9 px-0 border-b border-neutral-200/80 bg-white overflow-x-auto no-scrollbar flex items-center !mt-0">
                <div className="flex items-center shrink-0">
                    {[
                        { key: 'all' as const, label: 'Semua', count: statusCounts.all, dot: null },
                        { key: 'pending' as const, label: 'Menunggu', count: statusCounts.pending, dot: 'bg-amber-500' },
                        { key: 'validated' as const, label: 'Siap Bayar', count: statusCounts.validated, dot: 'bg-blue-500' },
                        { key: 'paid' as const, label: 'Dibayar', count: statusCounts.paid, dot: 'bg-emerald-500' },
                    ].map(tab => (
                        <button
                            key={tab.key}
                            type="button"
                            onClick={() => setStatusFilter(tab.key)}
                            className={clsx(
                                "py-2.5 sm:py-3 px-3.5 sm:px-4 text-xs font-semibold whitespace-nowrap transition-all cursor-pointer relative shrink-0 flex items-center gap-1.5",
                                statusFilter === tab.key
                                    ? "text-neutral-900 after:absolute after:bottom-0 after:left-0 after:right-0 after:h-0.5 after:bg-[#D6001C]"
                                    : "text-neutral-500 hover:text-neutral-900"
                            )}
                        >
                            {tab.dot && (
                                <span className={clsx("w-1.5 h-1.5 rounded-full shrink-0", tab.dot)} />
                            )}
                            <span>{tab.label}</span>
                            <span className={clsx(
                                "text-[10px] font-mono px-1.5 py-0.2 rounded-full font-bold",
                                statusFilter === tab.key ? "bg-neutral-900 text-white" : "bg-neutral-100 text-neutral-600"
                            )}>
                                {tab.count}
                            </span>
                        </button>
                    ))}
                </div>
            </div>

            {/* Payroll Table - Seamless Edge-to-Edge without boxed card */}
            {isLoading ? (
                <div className="py-20 flex flex-col items-center justify-center gap-2">
                    <Loader2 className="w-6 h-6 text-neutral-400 animate-spin" />
                    <p className="text-xs text-neutral-500 font-medium">Memuat data payroll dari database backend...</p>
                </div>
            ) : filteredPayrollList.length === 0 ? (
                <div className="bg-white rounded-2xl border border-neutral-200/90 p-8 text-center space-y-4 shadow-2xs">
                    <EmptyState
                        icon={Coins}
                        title={`Tidak Ada Data Payroll (${statusFilter.toUpperCase()})`}
                        description={`Belum ada data honorarium pengajar industri pada status ini untuk periode ${selectedMonth}.`}
                    />
                    {payrollList.length === 0 && (
                        <button
                            onClick={handleGeneratePayroll}
                            disabled={isGenerating}
                            className="inline-flex items-center gap-1.5 h-9 px-4 bg-[#D6001C] hover:bg-[#A30015] active:scale-[0.98] text-white text-xs font-semibold rounded-xl shadow-2xs transition-all cursor-pointer disabled:opacity-60"
                        >
                            {isGenerating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Calculator className="h-3.5 w-3.5" />}
                            <span>{isGenerating ? 'Memproses Generate...' : `Generate Payroll ${selectedMonth}`}</span>
                        </button>
                    )}
                </div>
            ) : (
                <>
                    {/* ── MOBILE VIEW: Dense, Compact & Clean Fintech List (Edge-to-Edge) ── */}
                    <div className="block md:hidden divide-y divide-neutral-100 border-b border-neutral-200/80 bg-white -mx-4 sm:-mx-6 lg:-mx-7 2xl:-mx-9 !mt-0">
                        {filteredPayrollList.map((item) => {
                            const total = item.total_honor ?? item.total ?? (item.sessions * (item.nominal_tarif_dasar || 0));
                            const rawStatus = (item.status || 'pending').toLowerCase();
                            const isPaid = rawStatus === 'paid' || rawStatus === 'dibayar';
                            const isValidated = rawStatus === 'validated' || rawStatus === 'diverifikasi' || rawStatus === 'approved';
                            const isPending = !isPaid && !isValidated;
                            const hasProof = !!item.bukti_transfer_url;

                            return (
                                <div key={item.id} className="p-3 sm:p-3.5 hover:bg-neutral-50/70 transition-colors space-y-2">
                                    {/* Line 1: Avatar + Mentor & Bank + Netto & Status */}
                                    <div className="flex items-start justify-between gap-2.5">
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <div className="relative w-8 h-8 rounded-full overflow-hidden bg-neutral-100 shrink-0 border border-neutral-200">
                                                <Image
                                                    src={getSafeAvatarUrl(item.avatar, item.mentor)}
                                                    alt={item.mentor}
                                                    fill
                                                    unoptimized
                                                    className="object-cover"
                                                />
                                            </div>
                                            <div className="min-w-0">
                                                <h3 className="font-bold text-neutral-900 text-xs sm:text-sm truncate">
                                                    {item.mentor}
                                                </h3>
                                                <p className="text-[11px] text-neutral-500 font-mono truncate">
                                                    {item.sessions} Sesi • {item.bank || 'BCA'} {item.rekening ? `(${item.rekening})` : ''}
                                                </p>
                                                {/* Sanggahan Badge (Mobile) */}
                                                {item.status_sanggahan === 'diajukan' && (
                                                    <div className="mt-1">
                                                        {isAdmin ? (
                                                            <button
                                                                type="button"
                                                                onClick={() => handleOpenAdminSanggahan(item)}
                                                                className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-800 bg-amber-50 border border-amber-300 px-2 py-0.5 rounded cursor-pointer"
                                                            >
                                                                <AlertCircle className="w-2.5 h-2.5 text-amber-600" />
                                                                <span>Ada Sanggahan (Tinjau)</span>
                                                            </button>
                                                        ) : (
                                                            <button
                                                                type="button"
                                                                onClick={() => handleOpenSanggahan(item)}
                                                                className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-800 bg-amber-50 border border-amber-300 px-2 py-0.5 rounded cursor-pointer"
                                                            >
                                                                <Clock className="w-2.5 h-2.5 text-amber-600" />
                                                                <span>Sanggahan Diajukan</span>
                                                            </button>
                                                        )}
                                                    </div>
                                                )}
                                                {item.status_sanggahan === 'disetujui' && (
                                                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-300 px-1.5 py-0.2 rounded mt-1">
                                                        <CheckCircle2 className="w-2.5 h-2.5 text-emerald-600" />
                                                        <span>Sanggahan Disetujui</span>
                                                    </span>
                                                )}
                                                {item.status_sanggahan === 'ditolak' && (
                                                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-800 bg-rose-50 border border-rose-300 px-1.5 py-0.2 rounded mt-1">
                                                        <X className="w-2.5 h-2.5 text-rose-600" />
                                                        <span>Sanggahan Ditolak</span>
                                                    </span>
                                                )}
                                            </div>
                                        </div>

                                        <div className="text-right shrink-0">
                                            <span className="font-mono font-black text-xs sm:text-sm text-neutral-900 block">
                                                Rp {total.toLocaleString('id-ID')}
                                            </span>
                                            <div className="mt-0.5">
                                                {isPaid ? (
                                                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-neutral-800">
                                                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                                                        <span>Dibayar</span>
                                                    </span>
                                                ) : isValidated ? (
                                                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-neutral-800">
                                                        <span className="w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0" />
                                                        <span>Siap Bayar</span>
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-neutral-800">
                                                        <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                                                        <span>Menunggu</span>
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    {/* Line 2: Actions Strip */}
                                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-neutral-100">
                                        <span className="text-[10px] text-neutral-400 font-mono truncate">
                                            Tarif: Rp {(item.nominal_tarif_dasar || 0).toLocaleString('id-ID')}/sesi
                                        </span>
                                        <div className="flex items-center gap-1.5 shrink-0">
                                            {isAdmin ? (
                                                <>
                                                    {isPending && (
                                                        <>
                                                            <button
                                                                type="button"
                                                                onClick={() => handleValidateStatus(item.id)}
                                                                className="h-6.5 px-2.5 rounded bg-neutral-900 hover:bg-neutral-800 text-white text-[11px] font-semibold transition-colors cursor-pointer inline-flex items-center gap-1 shadow-2xs"
                                                            >
                                                                <Check className="w-3 h-3" />
                                                                <span>Validasi</span>
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => openPayModal(item)}
                                                                className="h-6.5 px-2.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold transition-colors cursor-pointer inline-flex items-center gap-1 shadow-2xs"
                                                            >
                                                                <Upload className="w-3 h-3" />
                                                                <span>Bayar</span>
                                                            </button>
                                                        </>
                                                    )}

                                                    {isValidated && (
                                                        <>
                                                            <button
                                                                type="button"
                                                                onClick={() => openPayModal(item)}
                                                                className="h-6.5 px-2.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold transition-colors cursor-pointer inline-flex items-center gap-1 shadow-2xs"
                                                            >
                                                                <Upload className="w-3 h-3" />
                                                                <span>Bayar &amp; Bukti</span>
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => handleRejectToPending(item.id)}
                                                                className="h-6.5 px-2 rounded border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-600 text-[11px] font-medium transition-colors cursor-pointer inline-flex items-center gap-1"
                                                            >
                                                                <RotateCcw className="w-2.5 h-2.5" />
                                                                <span>Tolak</span>
                                                            </button>
                                                        </>
                                                    )}

                                                    {isPaid && (
                                                        <>
                                                            {hasProof ? (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setPreviewProofModal({ isOpen: true, item })}
                                                                    className="h-6.5 px-2 rounded border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-800 text-[11px] font-semibold transition-colors cursor-pointer inline-flex items-center gap-1 shadow-2xs"
                                                                >
                                                                    <FileCheck className="w-3 h-3 text-emerald-600" />
                                                                    <span>Bukti</span>
                                                                </button>
                                                            ) : (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => openPayModal(item)}
                                                                    className="h-6.5 px-2 rounded bg-neutral-900 hover:bg-neutral-800 text-white text-[11px] font-semibold transition-colors cursor-pointer inline-flex items-center gap-1 shadow-2xs"
                                                                >
                                                                    <Upload className="w-3 h-3" />
                                                                    <span>Upload Bukti</span>
                                                                </button>
                                                            )}
                                                            <button
                                                                type="button"
                                                                onClick={() => openPayModal(item)}
                                                                className="h-6.5 px-1.5 rounded border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-600 text-[11px] font-medium transition-colors cursor-pointer inline-flex items-center gap-1"
                                                                title="Unggah Ulang Bukti"
                                                            >
                                                                <Upload className="w-2.5 h-2.5 text-neutral-500" />
                                                                <span>Ganti</span>
                                                            </button>
                                                        </>
                                                    )}

                                                    <button
                                                        type="button"
                                                        onClick={() => setActiveSlip(item)}
                                                        className="h-6.5 px-2 rounded border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-700 text-[11px] font-medium transition-colors cursor-pointer inline-flex items-center gap-1 shadow-2xs"
                                                        title="Cetak Slip Gaji"
                                                    >
                                                        <FileText className="w-2.5 h-2.5 text-neutral-500" />
                                                        <span>Slip</span>
                                                    </button>
                                                </>
                                            ) : (
                                                <>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleOpenSanggahan(item)}
                                                        className="h-6.5 px-2 rounded border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-700 text-[11px] font-medium transition-colors cursor-pointer inline-flex items-center gap-1 shadow-2xs"
                                                        title="Ajukan Sanggahan Sesi KBM"
                                                    >
                                                        <AlertCircle className="w-2.5 h-2.5 text-amber-600" />
                                                        <span>Sanggahan</span>
                                                    </button>
                                                    {hasProof && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setPreviewProofModal({ isOpen: true, item })}
                                                            className="h-6.5 px-2 rounded border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-800 text-[11px] font-semibold transition-colors cursor-pointer inline-flex items-center gap-1 shadow-2xs"
                                                        >
                                                            <FileCheck className="w-3 h-3 text-emerald-600" />
                                                            <span>Bukti</span>
                                                        </button>
                                                    )}
                                                    <button
                                                        type="button"
                                                        onClick={() => setActiveSlip(item)}
                                                        className="h-6.5 px-2.5 rounded bg-neutral-900 hover:bg-black text-white text-[11px] font-semibold transition-colors cursor-pointer inline-flex items-center gap-1 shadow-2xs"
                                                    >
                                                        <FileText className="w-2.5 h-2.5" />
                                                        <span>Slip</span>
                                                    </button>
                                                </>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            );
                        })}

                        {/* Mobile Grand Total Summary */}
                        <div className="p-3 bg-neutral-50 text-neutral-900 flex items-center justify-between border-t border-neutral-200">
                            <span className="text-[11px] font-bold text-neutral-600 uppercase tracking-wider">
                                Grand Total ({filteredPayrollList.length} Pengajar)
                            </span>
                            <span className="font-mono font-black text-xs sm:text-sm text-neutral-900">
                                Rp {filteredPayrollList.reduce((acc, curr) => acc + (curr.total_honor ?? curr.total ?? (curr.sessions * (curr.nominal_tarif_dasar || 0))), 0).toLocaleString('id-ID')}
                            </span>
                        </div>
                    </div>

                    {/* DESKTOP MASTER TABLE VIEW (Hidden on mobile) */}
                    <div className="hidden md:block -mx-4 sm:-mx-6 lg:-mx-7 2xl:-mx-9 overflow-x-auto border-b border-neutral-200/80 bg-white !mt-0">
                        <table className="w-full text-left text-xs whitespace-nowrap border-collapse">
                            <thead className="border-b border-neutral-200 text-neutral-500 uppercase text-[11px] tracking-wider font-bold bg-neutral-50/75">
                                <tr>
                                    <th className="py-2.5 sm:py-3 pl-4 sm:pl-6 lg:pl-7 2xl:pl-9 pr-2">Pengajar Industri</th>
                                    <th className="py-2.5 sm:py-3 px-2 text-center">Sesi</th>
                                    <th className="py-2.5 sm:py-3 px-2 text-right">Tarif / Sesi</th>
                                    <th className="py-2.5 sm:py-3 px-2 text-right">Total Netto</th>
                                    <th className="py-2.5 sm:py-3 px-2 text-center">Status</th>
                                    <th className="py-2.5 sm:py-3 px-2 text-center">Bukti</th>
                                    <th className="py-2.5 sm:py-3 pr-4 sm:pr-6 lg:pr-7 2xl:pr-9 pl-2 text-right">Aksi</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-neutral-200/70 text-neutral-800">
                                {filteredPayrollList.map((item) => {
                                    const total = item.total_honor ?? item.total ?? (item.sessions * (item.nominal_tarif_dasar || 0));
                                    const rawStatus = (item.status || 'pending').toLowerCase();
                                    const isPaid = rawStatus === 'paid' || rawStatus === 'dibayar';
                                    const isValidated = rawStatus === 'validated' || rawStatus === 'diverifikasi' || rawStatus === 'approved';
                                    const isPending = !isPaid && !isValidated;

                                    const hasProof = !!item.bukti_transfer_url;

                                    return (
                                        <tr key={item.id} className="hover:bg-neutral-50/80 transition-colors">
                                            <td className="py-2 sm:py-2.5 pl-4 sm:pl-6 lg:pl-7 2xl:pl-9 pr-2">
                                                <div className="flex items-center gap-2">
                                                    <div className="relative w-7 h-7 rounded-full overflow-hidden bg-neutral-100 shrink-0 border border-neutral-200">
                                                        <Image
                                                            src={getSafeAvatarUrl(item.avatar, item.mentor)}
                                                            alt={item.mentor}
                                                            fill
                                                            unoptimized
                                                            className="object-cover"
                                                        />
                                                    </div>
                                                    <div className="min-w-0">
                                                        <p className="font-bold text-neutral-900 text-xs sm:text-sm truncate leading-tight">{item.mentor}</p>
                                                        <p className="text-[10px] text-neutral-400 font-mono leading-tight mt-0.5">
                                                            {item.bank || 'BCA'} • {item.rekening || 'Transfer'}
                                                        </p>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="py-2 sm:py-2.5 px-2 text-center font-mono">
                                                <span className="inline-block px-2 py-0.5 rounded text-[11px] font-semibold bg-neutral-100 text-neutral-700">
                                                    {item.sessions} Sesi
                                                </span>
                                            </td>
                                            <td className="py-2 sm:py-2.5 px-2 text-right font-mono text-xs text-neutral-600">
                                                Rp {(item.nominal_tarif_dasar || 0).toLocaleString('id-ID')}
                                            </td>
                                            <td className="py-2 sm:py-2.5 px-2 text-right font-bold text-neutral-900 font-mono text-xs sm:text-sm">
                                                Rp {total.toLocaleString('id-ID')}
                                            </td>
                                            <td className="py-2 sm:py-2.5 px-2 text-center">
                                                {isPaid ? (
                                                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-800">
                                                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                                                        <span>Dibayar</span>
                                                    </span>
                                                ) : isValidated ? (
                                                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-800">
                                                        <span className="w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0" />
                                                        <span>Siap Bayar</span>
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-800">
                                                        <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                                                        <span>Menunggu</span>
                                                    </span>
                                                )}

                                                {/* Desktop Sanggahan Badges */}
                                                {item.status_sanggahan === 'diajukan' && (
                                                    <div className="mt-1">
                                                        {isAdmin ? (
                                                            <button
                                                                type="button"
                                                                onClick={() => handleOpenAdminSanggahan(item)}
                                                                className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-800 bg-amber-50 border border-amber-300 px-1.5 py-0.5 rounded cursor-pointer hover:bg-amber-100 transition-colors"
                                                                title="Klik untuk meninjau sanggahan kehadiran"
                                                            >
                                                                <AlertCircle className="w-2.5 h-2.5 text-amber-600" />
                                                                <span>Sanggahan Masuk</span>
                                                            </button>
                                                        ) : (
                                                            <button
                                                                type="button"
                                                                onClick={() => handleOpenSanggahan(item)}
                                                                className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-800 bg-amber-50 border border-amber-300 px-1.5 py-0.5 rounded cursor-pointer"
                                                            >
                                                                <Clock className="w-2.5 h-2.5 text-amber-600" />
                                                                <span>Sanggahan Diajukan</span>
                                                            </button>
                                                        )}
                                                    </div>
                                                )}
                                                {item.status_sanggahan === 'disetujui' && (
                                                    <div className="mt-1">
                                                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-300 px-1.5 py-0.5 rounded">
                                                            <CheckCircle2 className="w-2.5 h-2.5 text-emerald-600" />
                                                            <span>Disetujui</span>
                                                        </span>
                                                    </div>
                                                )}
                                                {item.status_sanggahan === 'ditolak' && (
                                                    <div className="mt-1">
                                                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-800 bg-rose-50 border border-rose-300 px-1.5 py-0.5 rounded">
                                                            <X className="w-2.5 h-2.5 text-rose-600" />
                                                            <span>Ditolak</span>
                                                        </span>
                                                    </div>
                                                )}
                                            </td>
                                            <td className="py-2 sm:py-2.5 px-2 text-center">
                                                {hasProof ? (
                                                    <button
                                                        type="button"
                                                        onClick={() => setPreviewProofModal({ isOpen: true, item })}
                                                        className="inline-flex items-center gap-1 h-6 px-2 rounded border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-700 text-[11px] font-medium shadow-2xs transition-colors cursor-pointer"
                                                        title="Lihat Berkas Bukti Transfer"
                                                    >
                                                        <FileCheck className="w-3 h-3 text-emerald-600" />
                                                        <span>Lihat</span>
                                                    </button>
                                                ) : (
                                                    <span className="text-xs text-neutral-300 font-mono">-</span>
                                                )}
                                            </td>
                                            <td className="py-2 sm:py-2.5 pr-4 sm:pr-6 lg:pr-7 2xl:pr-9 pl-2 text-right">
                                                <div className="flex items-center justify-end gap-1">
                                                    {isAdmin ? (
                                                        <>
                                                            {/* Workflow Actions based on status */}
                                                            {isPending && (
                                                                <>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleValidateStatus(item.id)}
                                                                        className="inline-flex items-center gap-1 h-6.5 px-2 rounded bg-neutral-900 hover:bg-neutral-800 text-white text-[11px] font-semibold shadow-2xs transition-colors cursor-pointer"
                                                                        title="Setujui dan Validasi Honor"
                                                                    >
                                                                        <Check className="w-3 h-3" />
                                                                        <span>Validasi</span>
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => openPayModal(item)}
                                                                        className="inline-flex items-center gap-1 h-6.5 px-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold shadow-2xs transition-colors cursor-pointer"
                                                                        title="Bayar Langsung & Upload Bukti"
                                                                    >
                                                                        <Upload className="w-3 h-3" />
                                                                        <span>Bayar</span>
                                                                    </button>
                                                                </>
                                                            )}

                                                            {isValidated && (
                                                                <>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => openPayModal(item)}
                                                                        className="inline-flex items-center gap-1 h-6.5 px-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold shadow-2xs transition-colors cursor-pointer"
                                                                        title="Bayar & Upload Bukti Transfer"
                                                                    >
                                                                        <Upload className="w-3 h-3" />
                                                                        <span>Bayar</span>
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleRejectToPending(item.id)}
                                                                        className="inline-flex items-center gap-1 h-6.5 px-1.5 rounded border border-neutral-200 hover:bg-neutral-50 text-neutral-600 text-[11px] font-medium shadow-2xs transition-colors cursor-pointer"
                                                                        title="Kembalikan ke Status Pending"
                                                                    >
                                                                        <RotateCcw className="w-3 h-3" />
                                                                        <span>Tolak</span>
                                                                    </button>
                                                                </>
                                                            )}

                                                            {isPaid && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => openPayModal(item)}
                                                                    className="inline-flex items-center gap-1 h-6.5 px-2 rounded border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-700 text-[11px] font-medium shadow-2xs transition-colors cursor-pointer"
                                                                    title="Unggah Ulang Bukti Transfer"
                                                                >
                                                                    <Upload className="w-3 h-3 text-neutral-500" />
                                                                    <span>Ganti</span>
                                                                </button>
                                                            )}

                                                            {/* Slip Gaji Modal */}
                                                            <button
                                                                type="button"
                                                                onClick={() => setActiveSlip(item)}
                                                                className="inline-flex items-center gap-1 h-6.5 px-2 rounded border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-700 text-[11px] font-medium shadow-2xs transition-colors cursor-pointer"
                                                                title="Cetak Slip Gaji Resmi"
                                                            >
                                                                <FileText className="w-3 h-3 text-neutral-500" />
                                                                <span>Slip</span>
                                                            </button>
                                                        </>
                                                    ) : (
                                                        <div className="flex items-center justify-end gap-1">
                                                            <button
                                                                type="button"
                                                                onClick={() => handleOpenSanggahan(item)}
                                                                className="inline-flex items-center gap-1 h-6.5 px-2 rounded border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-700 text-[11px] font-medium shadow-2xs transition-colors cursor-pointer"
                                                                title="Ajukan Sanggahan Sesi KBM"
                                                            >
                                                                <AlertCircle className="w-3 h-3 text-amber-600" />
                                                                <span>Sanggahan</span>
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => setActiveSlip(item)}
                                                                className="inline-flex items-center gap-1 h-6.5 px-2.5 rounded bg-neutral-900 hover:bg-black text-white text-[11px] font-semibold shadow-2xs transition-colors cursor-pointer"
                                                                title="Buka Slip Gaji"
                                                            >
                                                                <FileText className="w-3 h-3" />
                                                                <span>Lihat Slip</span>
                                                            </button>
                                                        </div>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                            <tfoot className="bg-neutral-50/90 border-t border-neutral-200 text-neutral-900">
                                <tr>
                                    <td className="pl-4 sm:pl-6 lg:pl-7 2xl:pl-9 pr-2 py-2.5 font-bold text-xs uppercase tracking-wider text-neutral-600" colSpan={3}>
                                        Grand Total Alokasi Honorarium ({filteredPayrollList.length} Pengajar)
                                    </td>
                                    <td className="px-2 py-2.5 text-right font-bold text-xs sm:text-sm font-mono text-neutral-900">
                                        Rp {filteredPayrollList.reduce((acc, curr) => acc + (curr.total_honor ?? curr.total ?? (curr.sessions * (curr.nominal_tarif_dasar || 0))), 0).toLocaleString('id-ID')}
                                    </td>
                                    <td className="px-2 py-2.5" colSpan={3}></td>
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                </>
            )}

            <PayrollPayModal
                payModal={payModal}
                setPayModal={setPayModal}
                onClose={closePayModal}
                onFileSelect={handleFileSelect}
                onConfirmPayment={handleConfirmPayment}
            />

            <PayrollPreviewProofModal
                isOpen={previewProofModal.isOpen}
                item={previewProofModal.item}
                selectedMonth={selectedMonth}
                onClose={() => setPreviewProofModal({ isOpen: false, item: null })}
                onReplaceProof={(itm) => {
                    setPreviewProofModal({ isOpen: false, item: null });
                    openPayModal(itm);
                }}
            />

            <PayrollSlipModal
                activeSlip={activeSlip}
                monthCode={selectedMonthObj.code}
                isAdmin={isAdmin}
                onClose={() => setActiveSlip(null)}
                onOpenSanggahan={handleOpenSanggahan}
            />

            <PayrollSanggahanModal
                sanggahanModal={sanggahanModal}
                setSanggahanModal={setSanggahanModal}
                selectedMonth={selectedMonth}
                onSubmit={handleSubmitSanggahan}
            />

            <PayrollAdminSanggahanModal
                adminSanggahanModal={adminSanggahanModal}
                setAdminSanggahanModal={setAdminSanggahanModal}
                onResolve={handleResolveAdminSanggahan}
            />

            <PayrollRateDrawer
                isOpen={showConfig && isAdmin}
                industryMentors={industryMentors}
                mentorRates={mentorRates}
                savingMentorId={savingMentorId}
                onClose={() => setShowConfig(false)}
                onRateChange={(mentorId, rate) =>
                    setMentorRates((prev) => ({ ...prev, [mentorId]: rate }))
                }
                onSaveRate={handleSaveMentorRate}
            />
        </div>
    );
}
