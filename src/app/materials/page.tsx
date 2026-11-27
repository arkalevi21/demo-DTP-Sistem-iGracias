'use client';

import { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import {
    Plus, Calendar as CalendarIcon, FileText,
    ChevronRight, ChevronLeft, ArrowRight, Upload, X,
    Trash2, AlertCircle, CheckCircle2, ExternalLink, Loader2,
    Search, BookOpen
} from 'lucide-react';
import clsx from 'clsx';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useSidebar } from '@/components/SidebarContext';
import { materialService } from '@/services/materialService';
import { subjectService } from '@/services/subjectService';
import { authService, authStorage } from '@/services/authService';
import { getStorageUrl } from '@/services/apiClient';
import { Material, TeachingDay } from '@/types';
import { SubjectDTO } from '@/types/api';

export const MONTH_NAMES_ID = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

export interface SessionSlot {
    num: number;
    date: string;
    dayName: string;
    formattedDate: string;
    material: Material | null;
    materials: Material[];
}

export function formatIndonesianDate(dateStr?: string | null): string {
    if (!dateStr) return '-';
    try {
        const parts = String(dateStr).split('T')[0].split('-');
        if (parts.length === 3) {
            const year = parseInt(parts[0], 10);
            const month = parseInt(parts[1], 10) - 1;
            const day = parseInt(parts[2], 10);
            const d = new Date(year, month, day);
            const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
            const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
            const dayName = days[d.getDay()];
            const monthName = months[month];
            return `${dayName}, ${day} ${monthName} ${year}`;
        }
        return String(dateStr);
    } catch {
        return String(dateStr);
    }
}

export default function MaterialsPage() {
    const { userRole } = useSidebar();
    const router = useRouter();
    const isAdmin = userRole === 'admin';
    const isTeacher = userRole === 'internal_mentor' || userRole === 'industry_mentor' || isAdmin;

    // Siswa diarahkan ke logbook
    useEffect(() => {
        if (userRole === 'student') {
            router.replace('/logbook');
        }
    }, [userRole, router]);

    // Data Master & State
    const [materials, setMaterials] = useState<Material[]>([]);
    const [subjects, setSubjects] = useState<SubjectDTO[]>([]);
    const [currentUser, setCurrentUser] = useState<(import('@/types').AppUserDTO & {
        bidang_kompetensi?: { id_bidang?: string; nama_bidang?: string };
        bidang?: { id_bidang?: string; nama_bidang?: string };
    }) | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    // Filter Utama: Bidang, Waktu, dan Pencarian
    const [selectedFilterSubject, setSelectedFilterSubject] = useState<string>('all');
    const [searchQuery, setSearchQuery] = useState('');
    const [viewMode, setViewMode] = useState<'roadmap' | 'all'>('roadmap');

    // Waktu (Bulan & Tahun aktif untuk tampilan sesi)
    const [selectedYear, setSelectedYear] = useState<number>(() => new Date().getFullYear());
    const [selectedMonth, setSelectedMonth] = useState<number>(() => new Date().getMonth());

    // Drawer Form State (Slide-over Ringkas)
    const [isDrawerOpen, setIsDrawerOpen] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);

    // Form Fields
    const [formSubjectId, setFormSubjectId] = useState('');
    const [formDate, setFormDate] = useState('');
    const [formTeachingType, setFormTeachingType] = useState<'Internal' | 'Industrial'>('Internal');
    const [formTitle, setFormTitle] = useState('');
    const [formDescription, setFormDescription] = useState('');
    const [formAttachmentMode, setFormAttachmentMode] = useState<'file' | 'link'>('file');
    const [formFile, setFormFile] = useState<File | null>(null);
    const [formUrl, setFormUrl] = useState('');
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Modal Konfirmasi Hapus
    const [deleteModal, setDeleteModal] = useState<{ isOpen: boolean; id: string | null; title: string }>({
        isOpen: false,
        id: null,
        title: '',
    });
    const [isDeleting, setIsDeleting] = useState(false);

    // Toast Feedback
    const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

    const showToast = (message: string, type: 'success' | 'error' = 'success') => {
        setToast({ message, type });
        setTimeout(() => setToast(null), 3200);
    };

    // Load Data Materi, Bidang & User Sesi
    const loadData = useCallback(async () => {
        setIsLoading(true);
        try {
            const [mats, subs, user] = await Promise.all([
                materialService.getAll().catch(() => []),
                subjectService.getAll().catch(() => []),
                authService.getCurrentUser().catch(() => authStorage.getUser()),
            ]);
            setMaterials(mats || []);
            setSubjects(subs || []);
            const activeUser = user || authStorage.getUser();
            if (activeUser) {
                setCurrentUser(activeUser);
            }
            if (subs && subs.length > 0) {
                setFormSubjectId((prev) => prev || subs[0].id);
            }
        } catch {
            setMaterials([]);
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        const cachedUser = authStorage.getUser();
        if (cachedUser) {
            setCurrentUser(cachedUser);
        }
        loadData();
        if (typeof window !== 'undefined') {
            const params = new URLSearchParams(window.location.search);
            const dateParam = params.get('date');
            if (dateParam) {
                setFormError(null);
                setFormDate(dateParam);
                const d = new Date(dateParam);
                if (!isNaN(d.getTime())) {
                    if (d.getDay() === 4) setFormTeachingType('Industrial');
                    else if (d.getDay() === 3) setFormTeachingType('Internal');
                }
                setFormTitle('');
                setFormDescription('');
                setFormAttachmentMode('file');
                setFormFile(null);
                setFormUrl('');
                setIsDrawerOpen(true);
            }
        }
    }, [loadData]);

    // Deteksi bidang keahlian yang diajar oleh pengajar (Internal / Industri)
    const teacherBidang = useMemo(() => {
        if (isAdmin) return null;

        const userBidangId = currentUser?.bidang_id ? String(currentUser.bidang_id) : '';
        const userBidangName = (
            currentUser?.bidang_kompetensi?.nama_bidang ||
            currentUser?.bidang?.nama_bidang ||
            currentUser?.subject ||
            ''
        ).trim();

        // 1. Cari berdasarkan ID atau nama di daftar subjects
        const matched = subjects.find(
            (s) =>
                (userBidangId && String(s.id) === userBidangId) ||
                (userBidangName && s.name.toLowerCase() === userBidangName.toLowerCase()) ||
                (userBidangName && s.name.toLowerCase().includes(userBidangName.toLowerCase())) ||
                (userBidangName && userBidangName.toLowerCase().includes(s.name.toLowerCase()))
        );

        if (matched) return matched;

        // 2. Jika ada nama atau ID tetapi tidak ada di daftar subjects, buat fallback
        if (userBidangName || userBidangId) {
            return {
                id: userBidangId || (subjects[0]?.id ? String(subjects[0].id) : '1'),
                name: userBidangName || 'Jaringan Akses',
                code: 'DTP',
            };
        }

        // 3. Fallback jika pengajar belum memiliki bidang pada profil
        return subjects[0] || { id: '1', name: 'Jaringan Akses', code: 'DTP' };
    }, [currentUser, subjects, isAdmin]);

    // Sinkronisasi otomatis untuk pengajar: kunci bidang yang diajar
    useEffect(() => {
        if (!isAdmin && teacherBidang) {
            setSelectedFilterSubject(String(teacherBidang.id));
            setFormSubjectId(String(teacherBidang.id));
        }
    }, [teacherBidang, isAdmin]);

    // Sinkronisasi peran pengajar terhadap tipe sesi default saat input
    useEffect(() => {
        if (userRole === 'internal_mentor') {
            setFormTeachingType('Internal');
        } else if (userRole === 'industry_mentor') {
            setFormTeachingType('Industrial');
        }
    }, [userRole]);

    // Deteksi hari saat tanggal di form diubah (Rabu = Internal, Kamis = Industri)
    const handleDateChange = (dateVal: string) => {
        setFormDate(dateVal);
        if (!dateVal) return;
        const d = new Date(dateVal);
        if (!isNaN(d.getTime())) {
            const dayNum = d.getDay();
            if (dayNum === 4) {
                setFormTeachingType('Industrial');
            } else if (dayNum === 3) {
                setFormTeachingType('Internal');
            }
        }
    };

    // Buka drawer formulir tambah materi
    const handleOpenAdd = (presetDate?: string, presetSubjectId?: string) => {
        setFormError(null);
        let targetSubject = presetSubjectId || (selectedFilterSubject !== 'all' ? selectedFilterSubject : (subjects[0]?.id || ''));
        if (!isAdmin && teacherBidang) {
            targetSubject = String(teacherBidang.id);
        }
        setFormSubjectId(targetSubject);

        const initialDate = presetDate || new Date().toISOString().split('T')[0];
        setFormDate(initialDate);
        handleDateChange(initialDate);

        setFormTitle('');
        setFormDescription('');
        setFormAttachmentMode('file');
        setFormFile(null);
        setFormUrl('');
        if (fileInputRef.current) fileInputRef.current.value = '';
        setIsDrawerOpen(true);
    };

    const handleCloseDrawer = () => {
        if (isSubmitting) return;
        setIsDrawerOpen(false);
        setFormError(null);
    };

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            if (file.size > 15 * 1024 * 1024) {
                setFormError('Ukuran berkas maksimal 15 MB');
                return;
            }
            setFormFile(file);
            setFormError(null);
        }
    };

    // Simpan Materi Baru
    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setFormError(null);

        const trimmedTitle = formTitle.trim();
        if (!trimmedTitle) {
            setFormError('Judul materi pembelajaran wajib diisi');
            return;
        }

        if (!formDate) {
            setFormError('Tanggal sesi pembelajaran wajib dipilih');
            return;
        }

        if (isAdmin && !formSubjectId) {
            setFormError('Bidang keahlian wajib dipilih');
            return;
        }

        if (formAttachmentMode === 'file' && !formFile) {
            setFormError('Silakan pilih berkas dokumen yang akan diunggah');
            return;
        }

        if (formAttachmentMode === 'link' && !formUrl.trim()) {
            setFormError('Tautan URL dokumen/referensi wajib diisi');
            return;
        }

        const pickedDate = new Date(formDate);
        const dayOfWeek: TeachingDay = pickedDate.getDay() === 4 ? 'Kamis' : 'Rabu';
        const effectiveSubjectId = (!isAdmin && teacherBidang) ? String(teacherBidang.id) : formSubjectId;
        const subjectObj = subjects.find((s) => String(s.id) === effectiveSubjectId);
        const subjectName = subjectObj?.name || (!isAdmin && teacherBidang?.name) || 'Bidang Keahlian';

        setIsSubmitting(true);
        try {
            await materialService.create({
                bidang_id: effectiveSubjectId || undefined,
                isAdmin,
                tanggal_sesi: formDate,
                date: formDate,
                judul_materi: trimmedTitle,
                title: trimmedTitle,
                deskripsi: formDescription.trim(),
                description: formDescription.trim(),
                dayOfWeek,
                type: formTeachingType,
                subject: subjectName,
                tipe_lampiran: formAttachmentMode === 'file' ? 'file_berkas' : 'url_eksternal',
                nama_lampiran: formFile ? formFile.name : trimmedTitle,
                file: formFile,
                url: formUrl.trim() || undefined,
                contentUrl: formUrl.trim() || '',
            });

            showToast('Materi pembelajaran berhasil disimpan', 'success');
            await loadData();
            handleCloseDrawer();
        } catch (err: unknown) {
            setFormError((err instanceof Error ? err.message : '') || 'Gagal menyimpan materi pembelajaran');
        } finally {
            setIsSubmitting(false);
        }
    };

    // Hapus Materi
    const handleDelete = async () => {
        if (!deleteModal.id) return;
        setIsDeleting(true);
        try {
            await materialService.delete(deleteModal.id);
            setMaterials((prev) => prev.filter((m) => m.id !== deleteModal.id && m.id_materi !== deleteModal.id));
            setDeleteModal({ isOpen: false, id: null, title: '' });
            showToast('Materi pembelajaran berhasil dihapus', 'success');
        } catch (err: unknown) {
            showToast((err instanceof Error ? err.message : '') || 'Gagal menghapus materi', 'error');
        } finally {
            setIsDeleting(false);
        }
    };

    // Filtered Materials (berdasarkan Bidang dan Kata Kunci Pencarian)
    const filteredMaterials = useMemo(() => {
        let list = materials;

        // Filter Bidang Keahlian:
        // Jika Pengajar (!isAdmin), otomatis dikunci ketat ke bidang yang dia ajar saja.
        if (!isAdmin && teacherBidang) {
            const targetId = String(teacherBidang.id);
            const targetName = teacherBidang.name.toLowerCase();
            list = list.filter((m) => {
                const mBidangId = m.bidang_id ? String(m.bidang_id) : '';
                const mSubject = String(m.subject || '').toLowerCase();
                return (
                    (targetId && mBidangId === targetId) ||
                    (targetName && mSubject === targetName) ||
                    (targetName && mSubject.includes(targetName)) ||
                    (targetName && targetName.includes(mSubject))
                );
            });
        } else if (isAdmin && selectedFilterSubject !== 'all') {
            list = list.filter(
                (m) =>
                    m.bidang_id === selectedFilterSubject ||
                    m.subject.toLowerCase() === selectedFilterSubject.toLowerCase()
            );
        }

        // Filter Kata Kunci Pencarian
        if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase().trim();
            list = list.filter(
                (m) =>
                    m.title.toLowerCase().includes(q) ||
                    (m.description && m.description.toLowerCase().includes(q)) ||
                    m.subject.toLowerCase().includes(q) ||
                    m.teacherName.toLowerCase().includes(q)
            );
        }

        return list;
    }, [materials, selectedFilterSubject, searchQuery, isAdmin, teacherBidang]);

    // Deteksi hari aktif KBM (Rabu = 3, Kamis = 4) untuk filter bidang yang dipilih
    const activeDaysForFilter = useMemo((): number[] => {
        // Jika pengajar internal -> Sesi Rabu saja
        if (userRole === 'internal_mentor') {
            return [3];
        }
        // Jika mentor industri -> Sesi Kamis saja
        if (userRole === 'industry_mentor') {
            return [4];
        }

        // Jika semua bidang dipilih (Admin) -> Tampilkan Rabu dan Kamis
        if (isAdmin && selectedFilterSubject === 'all') {
            return [3, 4];
        }

        // Cari seluruh materi pada bidang yang dipilih untuk mendeteksi hari KBM bidang tersebut
        const targetBidang = !isAdmin && teacherBidang ? String(teacherBidang.id) : selectedFilterSubject;
        const bidangMaterials = materials.filter(
            (m) =>
                m.bidang_id === targetBidang ||
                m.subject.toLowerCase() === targetBidang.toLowerCase()
        );

        if (bidangMaterials.length > 0) {
            const foundDays = new Set<number>();
            bidangMaterials.forEach((m) => {
                const rawDate = m.date || m.tanggal_sesi;
                if (rawDate) {
                    const d = new Date(rawDate);
                    if (!isNaN(d.getTime())) {
                        const day = d.getDay();
                        if (day === 3 || day === 4) foundDays.add(day);
                    }
                }
                if (m.dayOfWeek === 'Rabu' || m.type === 'Internal') {
                    foundDays.add(3);
                } else if (m.dayOfWeek === 'Kamis' || m.type === 'Industrial') {
                    foundDays.add(4);
                }
            });

            if (foundDays.size > 0) {
                return Array.from(foundDays).sort();
            }
        }

        // Fallback jika belum ada data materi di bidang tersebut
        return [3, 4];
    }, [selectedFilterSubject, materials, userRole, isAdmin, teacherBidang]);

    // Generator Jadwal Sesi Kalender untuk Bulan Aktif (Menyesuaikan Hari Bidang)
    const monthlySessionSlots = useMemo(() => {
        // Cari seluruh tanggal hari KBM aktif (Rabu/Kamis) pada bulan yang dipilih
        const dates: { dateStr: string; dayName: 'Rabu' | 'Kamis'; dayNum: number }[] = [];
        const d = new Date(selectedYear, selectedMonth, 1);
        while (d.getMonth() === selectedMonth) {
            const dayNum = d.getDay();
            if (activeDaysForFilter.includes(dayNum)) {
                const yyyy = d.getFullYear();
                const mm = String(d.getMonth() + 1).padStart(2, '0');
                const dd = String(d.getDate()).padStart(2, '0');
                dates.push({
                    dateStr: `${yyyy}-${mm}-${dd}`,
                    dayName: dayNum === 3 ? 'Rabu' : 'Kamis',
                    dayNum,
                });
            }
            d.setDate(d.getDate() + 1);
        }

        // Pasangkan dengan data materi yang ada
        const slots: SessionSlot[] = [];
        dates.forEach((dt, idx) => {
            const matchedMaterials = filteredMaterials.filter((m) => {
                const mDate = String(m.date || m.tanggal_sesi || '').split('T')[0];
                return mDate === dt.dateStr;
            });
            slots.push({
                num: idx + 1,
                date: dt.dateStr,
                dayName: dt.dayName,
                formattedDate: formatIndonesianDate(dt.dateStr),
                material: matchedMaterials[0] || null,
                materials: matchedMaterials,
            });
        });

        return slots;
    }, [selectedYear, selectedMonth, filteredMaterials, activeDaysForFilter]);

    // Hitung Sesi yang Sudah Terisi Materi
    const filledSessionsCount = useMemo(() => {
        return monthlySessionSlots.filter((s) => s.materials.length > 0).length;
    }, [monthlySessionSlots]);

    // Navigasi Bulan
    const handlePrevMonth = () => {
        if (selectedMonth === 0) {
            setSelectedMonth(11);
            setSelectedYear((prev) => prev - 1);
        } else {
            setSelectedMonth((prev) => prev - 1);
        }
    };

    const handleNextMonth = () => {
        if (selectedMonth === 11) {
            setSelectedMonth(0);
            setSelectedYear((prev) => prev + 1);
        } else {
            setSelectedMonth((prev) => prev + 1);
        }
    };

    const handleCurrentMonth = () => {
        const now = new Date();
        setSelectedMonth(now.getMonth());
        setSelectedYear(now.getFullYear());
    };

    const isCurrentMonthActive =
        selectedMonth === new Date().getMonth() && selectedYear === new Date().getFullYear();

    const activeFilterCount =
        (isAdmin && selectedFilterSubject !== 'all' ? 1 : 0) +
        (searchQuery.trim() ? 1 : 0);

    const handleResetAllFilters = () => {
        if (isAdmin) {
            setSelectedFilterSubject('all');
        }
        setSearchQuery('');
    };

    if (userRole === 'student') {
        return (
            <div className="py-24 flex flex-col items-center justify-center gap-2">
                <Loader2 className="w-5 h-5 text-[#D6001C] animate-spin" />
                <p className="text-xs text-neutral-500 font-medium">Mengarahkan ke Sesi Praktikum...</p>
            </div>
        );
    }

    return (
        <div className="w-full space-y-4 pb-16">
            {/* Toast Feedback Notification */}
            {toast && (
                <div
                    className={clsx(
                        'fixed bottom-5 right-5 sm:bottom-6 sm:right-6 z-50 flex items-center gap-2.5 px-4 py-2.5 rounded-xl shadow-xl text-xs font-semibold animate-in fade-in slide-in-from-bottom-2 duration-200 border',
                        toast.type === 'error'
                            ? 'bg-neutral-900 text-red-400 border-red-900/50'
                            : 'bg-neutral-900 text-white border-neutral-800'
                    )}
                >
                    {toast.type === 'error' ? (
                        <AlertCircle className="h-4 w-4 text-red-400 shrink-0" />
                    ) : (
                        <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                    )}
                    <span>{toast.message}</span>
                </div>
            )}

            {/* Header: Bersih, Flat, To The Point */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                <div>
                    <div className="flex items-center gap-2 flex-wrap">
                        <h1 className="text-2xl sm:text-3xl font-extrabold text-neutral-900 tracking-tight">
                            Kelola Materi Pembelajaran
                        </h1>
                        {userRole === 'internal_mentor' && (
                            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-neutral-100 text-neutral-700">
                                Sesi Rabu • Pengajar Internal
                            </span>
                        )}
                        {userRole === 'industry_mentor' && (
                            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-neutral-100 text-neutral-700">
                                Sesi Kamis • Mentor Industri
                            </span>
                        )}
                    </div>
                    <p className="text-xs text-neutral-500 mt-0.5">
                        Katalog materi pembelajaran, dokumen praktikum, dan silabus KBM DTP SMK Telkom Sidoarjo.
                    </p>
                </div>

                {isTeacher && (
                    <button
                        type="button"
                        onClick={() => handleOpenAdd()}
                        className="inline-flex items-center justify-center gap-1.5 h-8.5 sm:h-9 px-3.5 sm:px-4 bg-[#D6001C] hover:bg-[#A30015] active:scale-95 text-white font-bold text-xs rounded-xl shadow-2xs transition-all cursor-pointer shrink-0"
                    >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Tambah Materi</span>
                    </button>
                )}
            </div>

            {/* TOOLBAR KONTROL TERPADU: BERSIH, LOGIS & TANPA REDUNDANSI */}
            <div className="bg-white border border-neutral-200/90 rounded-2xl p-3 sm:p-3.5 space-y-3 shadow-2xs">
                {/* Baris Utama: Konteks Bidang (Kiri) & Pilihan Tampilan (Kanan) */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    {/* Sisi Kiri: Filter Bidang Keahlian (Fokus Domain) */}
                    <div className="flex items-center gap-2">
                        {isAdmin ? (
                            <>
                                <label className="text-xs font-bold text-neutral-700 shrink-0">
                                    Bidang:
                                </label>
                                <select
                                    value={selectedFilterSubject}
                                    onChange={(e) => setSelectedFilterSubject(e.target.value)}
                                    className="h-8.5 pl-3 pr-8 rounded-xl border border-neutral-200 bg-white font-semibold text-xs text-neutral-900 focus:outline-none focus:border-[#D6001C] cursor-pointer shadow-2xs"
                                >
                                    <option value="all">Semua Bidang ({materials.length})</option>
                                    {subjects.map((sub) => {
                                        const count = materials.filter(
                                            (m) =>
                                                m.bidang_id === sub.id ||
                                                m.subject.toLowerCase() === sub.name.toLowerCase()
                                        ).length;
                                        return (
                                            <option key={sub.id} value={sub.id}>
                                                {sub.name} ({count})
                                            </option>
                                        );
                                    })}
                                </select>
                            </>
                        ) : (
                            <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-neutral-500 uppercase tracking-wider">Bidang:</span>
                                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-red-50 text-[#D6001C] border border-red-200/80 shadow-2xs">
                                    <span className="w-2 h-2 rounded-full bg-[#D6001C]" />
                                    <span>{teacherBidang?.name || 'Jaringan Akses'}</span>
                                </span>
                            </div>
                        )}
                    </div>

                    {/* Sisi Kanan: Cara Pandang (Jadwal Pertemuan vs Semua Materi) */}
                    <div className="flex items-center gap-1 p-1 bg-neutral-100 rounded-xl border border-neutral-200/80 w-fit shrink-0">
                        <button
                            type="button"
                            onClick={() => setViewMode('roadmap')}
                            className={clsx(
                                "px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all cursor-pointer",
                                viewMode === 'roadmap'
                                    ? "bg-white text-neutral-900 shadow-2xs font-bold"
                                    : "text-neutral-500 hover:text-neutral-900"
                            )}
                        >
                            Jadwal Pertemuan
                        </button>
                        <button
                            type="button"
                            onClick={() => setViewMode('all')}
                            className={clsx(
                                "px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all cursor-pointer",
                                viewMode === 'all'
                                    ? "bg-white text-neutral-900 shadow-2xs font-bold"
                                    : "text-neutral-500 hover:text-neutral-900"
                            )}
                        >
                            Semua Materi ({filteredMaterials.length})
                        </button>
                    </div>
                </div>

                {/* Baris Pendukung: Navigasi Bulan (Aktif saat Jadwal Pertemuan) & Kolom Pencarian */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-neutral-100 text-xs">
                    {viewMode === 'roadmap' ? (
                        <div className="flex items-center gap-2 flex-wrap">
                            <div className="inline-flex items-center bg-white border border-neutral-200/90 rounded-xl shadow-2xs h-8 px-1">
                                <button
                                    type="button"
                                    onClick={handlePrevMonth}
                                    className="p-1 text-neutral-500 hover:text-neutral-900 rounded-lg hover:bg-neutral-100 transition-colors cursor-pointer"
                                    title="Bulan sebelumnya"
                                >
                                    <ChevronLeft className="w-3.5 h-3.5" />
                                </button>
                                <span className="font-bold text-xs text-neutral-900 px-2 min-w-[110px] text-center font-mono">
                                    {MONTH_NAMES_ID[selectedMonth]} {selectedYear}
                                </span>
                                <button
                                    type="button"
                                    onClick={handleNextMonth}
                                    className="p-1 text-neutral-500 hover:text-neutral-900 rounded-lg hover:bg-neutral-100 transition-colors cursor-pointer"
                                    title="Bulan berikutnya"
                                >
                                    <ChevronRight className="w-3.5 h-3.5" />
                                </button>
                            </div>

                            {!isCurrentMonthActive && (
                                <button
                                    type="button"
                                    onClick={handleCurrentMonth}
                                    className="h-8 px-2.5 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-neutral-700 text-xs font-semibold transition-all cursor-pointer"
                                >
                                    Bulan Ini
                                </button>
                            )}

                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-neutral-50 border border-neutral-200 text-neutral-700 font-semibold text-xs">
                                <span className={clsx("w-2 h-2 rounded-full", filledSessionsCount === monthlySessionSlots.length && monthlySessionSlots.length > 0 ? "bg-emerald-500" : "bg-amber-500")} />
                                <span>{filledSessionsCount} dari {monthlySessionSlots.length} sesi terisi</span>
                            </span>

                            {activeDaysForFilter.length === 1 && (
                                <span className="inline-flex items-center px-2.5 py-1 rounded-xl bg-neutral-100 text-neutral-600 font-semibold text-xs border border-neutral-200/60">
                                    Jadwal: Sesi {activeDaysForFilter[0] === 3 ? 'Rabu' : 'Kamis'}
                                </span>
                            )}
                        </div>
                    ) : (
                        <div className="text-neutral-500 text-xs font-medium">
                            Menampilkan seluruh arsip materi yang tersimpan di sistem
                        </div>
                    )}

                    {/* Kolom Pencarian Realtime & Tombol Reset */}
                    <div className="flex items-center gap-2 self-stretch sm:self-auto">
                        <div className="relative flex-1 sm:w-64">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-neutral-400 pointer-events-none" />
                            <input
                                type="text"
                                placeholder="Cari materi atau pengajar..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="w-full h-8 pl-8.5 pr-7 text-xs bg-white border border-neutral-200 rounded-xl text-neutral-900 focus:outline-none focus:border-[#D6001C] transition-colors shadow-2xs"
                            />
                            {searchQuery && (
                                <button
                                    type="button"
                                    onClick={() => setSearchQuery('')}
                                    className="absolute right-2 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 p-0.5 rounded cursor-pointer"
                                    title="Hapus pencarian"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>
                            )}
                        </div>

                        {activeFilterCount > 0 && (
                            <button
                                type="button"
                                onClick={handleResetAllFilters}
                                className="text-neutral-500 hover:text-[#D6001C] transition-colors cursor-pointer text-xs font-semibold inline-flex items-center gap-1 shrink-0"
                                title="Reset filter dan pencarian"
                            >
                                <X className="w-3.5 h-3.5" />
                                <span>Reset</span>
                            </button>
                        )}
                    </div>
                </div>
            </div>

            {/* KONTEN UTAMA: DAFTAR SESI BULANAN / ARSIP SEMUA MATERI */}
            {isLoading ? (
                <div className="py-20 flex flex-col items-center justify-center gap-2">
                    <Loader2 className="w-5 h-5 text-[#D6001C] animate-spin" />
                    <p className="text-xs text-neutral-500 font-medium">Memuat data materi pembelajaran...</p>
                </div>
            ) : viewMode === 'roadmap' ? (
                /* ── TAMPILAN A: JADWAL SESI BULANAN (TERSTRUKTUR PER SESI) ── */
                <div className="space-y-3">
                    {monthlySessionSlots.length === 0 ? (
                        <div className="text-center py-16 border border-dashed border-neutral-200 rounded-2xl bg-white space-y-2">
                            <CalendarIcon className="h-8 w-8 text-neutral-300 mx-auto" />
                            <h3 className="text-xs font-bold text-neutral-800">
                                Tidak ada jadwal sesi KBM pada bulan ini
                            </h3>
                            <p className="text-[11px] text-neutral-400">
                                Gunakan navigator bulan di atas untuk berpindah ke bulan lain.
                            </p>
                        </div>
                    ) : (
                        monthlySessionSlots.map((slot) => {
                            const hasMaterials = slot.materials.length > 0;
                            const isMultiple = slot.materials.length > 1;

                            if (!hasMaterials) {
                                return (
                                    <div
                                        key={slot.num}
                                        className="rounded-2xl border border-dashed border-neutral-300/80 bg-neutral-50/70 p-3.5 sm:p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4 transition-all"
                                    >
                                        <div className="flex items-start gap-3 sm:gap-4 min-w-0">
                                            {/* Nomor Sesi Bersih */}
                                            <div className="w-11 h-11 rounded-xl flex flex-col items-center justify-center shrink-0 border border-dashed border-neutral-300 bg-white text-neutral-400">
                                                <span className="text-[8px] uppercase font-bold text-neutral-400 leading-none">SESI</span>
                                                <span className="text-sm font-extrabold font-mono mt-0.5">
                                                    {String(slot.num).padStart(2, '0')}
                                                </span>
                                            </div>

                                            {/* Detail Sesi */}
                                            <div className="min-w-0 space-y-1">
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    <span className="text-xs font-mono font-bold text-neutral-800">
                                                        {slot.formattedDate}
                                                    </span>
                                                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-neutral-100 text-neutral-700">
                                                        {slot.dayName === 'Rabu' ? 'Internal' : 'Industri'}
                                                    </span>
                                                </div>
                                                <p className="text-xs text-neutral-400 italic">
                                                    Materi sesi ini belum diunggah oleh pengajar.
                                                </p>
                                            </div>
                                        </div>

                                        {/* Aksi Sesi */}
                                        {isTeacher && (
                                            <div className="flex items-center justify-end shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-neutral-100">
                                                <button
                                                    type="button"
                                                    onClick={() => handleOpenAdd(slot.date, selectedFilterSubject !== 'all' ? selectedFilterSubject : undefined)}
                                                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl bg-white border border-neutral-300 hover:border-neutral-900 text-neutral-800 text-xs font-semibold transition-all cursor-pointer active:scale-95 shadow-2xs"
                                                >
                                                    <Plus className="w-3.5 h-3.5 text-[#D6001C]" />
                                                    <span>Unggah Materi Sesi Ini</span>
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                );
                            }

                            if (!isMultiple) {
                                const mat = slot.materials[0];
                                return (
                                    <div
                                        key={slot.num}
                                        className="rounded-2xl border border-neutral-200/90 bg-white shadow-2xs hover:border-neutral-300 transition-all p-3.5 sm:p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4"
                                    >
                                        <div className="flex items-start gap-3 sm:gap-4 min-w-0">
                                            {/* Nomor Sesi Bersih */}
                                            <div className="w-11 h-11 rounded-xl flex flex-col items-center justify-center shrink-0 border border-neutral-200 bg-white text-neutral-900 shadow-2xs">
                                                <span className="text-[8px] uppercase font-bold text-neutral-400 leading-none">SESI</span>
                                                <span className="text-sm font-extrabold font-mono mt-0.5">
                                                    {String(slot.num).padStart(2, '0')}
                                                </span>
                                            </div>

                                            {/* Detail Sesi & Materi */}
                                            <div className="min-w-0 space-y-1">
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    <span className="text-xs font-mono font-bold text-neutral-800">
                                                        {slot.formattedDate}
                                                    </span>
                                                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-neutral-100 text-neutral-700">
                                                        {slot.dayName === 'Rabu' ? 'Internal' : 'Industri'}
                                                    </span>
                                                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-neutral-100 text-neutral-700">
                                                        {mat.subject}
                                                    </span>
                                                </div>

                                                <Link
                                                    href={`/materials/${mat.id}`}
                                                    className="block text-sm font-bold text-neutral-900 hover:text-[#D6001C] transition-colors truncate"
                                                >
                                                    {mat.title}
                                                </Link>
                                                {mat.description && (
                                                    <p className="text-xs text-neutral-500 line-clamp-1">
                                                        {mat.description}
                                                    </p>
                                                )}
                                                <div className="flex items-center gap-3 text-[11px] text-neutral-400 font-mono pt-0.5">
                                                    <span>Pengajar: {mat.teacherName}</span>
                                                    {mat.contentType && (
                                                        <span>• {mat.contentType.toUpperCase()}</span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        {/* Aksi Sesi */}
                                        <div className="flex items-center justify-end gap-2 shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-neutral-100">
                                            {isTeacher && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleOpenAdd(slot.date, selectedFilterSubject !== 'all' ? selectedFilterSubject : undefined)}
                                                    className="p-1.5 text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 rounded-xl transition-colors cursor-pointer"
                                                    title="Tambah Materi Lain di Sesi Ini"
                                                >
                                                    <Plus className="w-4 h-4" />
                                                </button>
                                            )}

                                            {mat.contentUrl && mat.contentUrl !== '#' && (
                                                <a
                                                    href={getStorageUrl(mat.contentUrl)}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="inline-flex items-center gap-1 h-8 px-2.5 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-700 text-xs font-semibold transition-colors cursor-pointer"
                                                    title="Buka Berkas / Tautan"
                                                >
                                                    <FileText className="w-3.5 h-3.5" />
                                                    <span className="hidden sm:inline">Berkas</span>
                                                </a>
                                            )}

                                            <Link
                                                href={`/materials/${mat.id}`}
                                                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-semibold shadow-2xs transition-colors cursor-pointer"
                                            >
                                                <span>Detail</span>
                                                <ArrowRight className="w-3 h-3" />
                                            </Link>

                                            {isAdmin && (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setDeleteModal({
                                                            isOpen: true,
                                                            id: mat.id,
                                                            title: mat.title,
                                                        })
                                                    }
                                                    className="p-2 text-neutral-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors cursor-pointer"
                                                    title="Hapus Materi"
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                );
                            }

                            // JIKA ADA 2 ATAU LEBIH MATERI DALAM 1 SESI / TANGGAL
                            return (
                                <div
                                    key={slot.num}
                                    className="rounded-2xl border border-neutral-200/90 bg-white shadow-2xs hover:border-neutral-300 transition-all overflow-hidden"
                                >
                                    {/* Header Sesi Gabungan */}
                                    <div className="p-3.5 sm:p-4 bg-neutral-50/70 border-b border-neutral-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                                        <div className="flex items-center gap-3">
                                            <div className="w-9 h-9 rounded-xl flex flex-col items-center justify-center shrink-0 border border-neutral-200 bg-white text-neutral-900 shadow-2xs">
                                                <span className="text-[7px] uppercase font-bold text-neutral-400 leading-none">SESI</span>
                                                <span className="text-xs font-extrabold font-mono mt-0.5">
                                                    {String(slot.num).padStart(2, '0')}
                                                </span>
                                            </div>
                                            <div>
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    <span className="text-xs font-mono font-bold text-neutral-900">
                                                        {slot.formattedDate}
                                                    </span>
                                                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-neutral-100 text-neutral-700 border border-neutral-200/80">
                                                        {slot.dayName === 'Rabu' ? 'Internal' : 'Industri'}
                                                    </span>
                                                    <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-md bg-neutral-100 text-neutral-700 border border-neutral-200/80">
                                                        {slot.materials.length} Materi
                                                    </span>
                                                </div>
                                            </div>
                                        </div>

                                        {isTeacher && (
                                            <button
                                                type="button"
                                                onClick={() => handleOpenAdd(slot.date, selectedFilterSubject !== 'all' ? selectedFilterSubject : undefined)}
                                                className="inline-flex items-center gap-1.5 h-7.5 px-2.5 rounded-lg bg-white border border-neutral-200 hover:border-neutral-900 text-neutral-800 text-xs font-semibold transition-all cursor-pointer self-start sm:self-auto shadow-2xs"
                                            >
                                                <Plus className="w-3.5 h-3.5 text-[#D6001C]" />
                                                <span>Tambah Materi</span>
                                            </button>
                                        )}
                                    </div>

                                    {/* Daftar Materi dalam Sesi Ini */}
                                    <div className="divide-y divide-neutral-100">
                                        {slot.materials.map((mat, matIdx) => (
                                            <div
                                                key={mat.id}
                                                className="p-3.5 sm:p-4 hover:bg-neutral-50/50 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-3"
                                            >
                                                <div className="flex items-start gap-3 min-w-0">
                                                    <div className="w-7 h-7 rounded-lg bg-neutral-100 flex items-center justify-center shrink-0 font-mono text-xs font-bold text-neutral-600">
                                                        {matIdx + 1}
                                                    </div>
                                                    <div className="min-w-0 space-y-0.5">
                                                        <div className="flex items-center gap-2 flex-wrap">
                                                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-neutral-100 text-neutral-700">
                                                                {mat.subject}
                                                            </span>
                                                            {mat.contentType && (
                                                                <span className="text-[10px] font-mono text-neutral-400">
                                                                    • {mat.contentType.toUpperCase()}
                                                                </span>
                                                            )}
                                                        </div>
                                                        <Link
                                                            href={`/materials/${mat.id}`}
                                                            className="block text-sm font-bold text-neutral-900 hover:text-[#D6001C] transition-colors truncate"
                                                        >
                                                            {mat.title}
                                                        </Link>
                                                        {mat.description && (
                                                            <p className="text-xs text-neutral-500 line-clamp-1">
                                                                {mat.description}
                                                            </p>
                                                        )}
                                                        <p className="text-[11px] text-neutral-400 font-mono">
                                                            Pengajar: {mat.teacherName}
                                                        </p>
                                                    </div>
                                                </div>

                                                <div className="flex items-center justify-end gap-2 shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-neutral-100">
                                                    {mat.contentUrl && mat.contentUrl !== '#' && (
                                                        <a
                                                            href={getStorageUrl(mat.contentUrl)}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="inline-flex items-center gap-1 h-8 px-2.5 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-700 text-xs font-semibold transition-colors cursor-pointer"
                                                            title="Buka Berkas / Tautan"
                                                        >
                                                            <FileText className="w-3.5 h-3.5" />
                                                            <span className="hidden sm:inline">Berkas</span>
                                                        </a>
                                                    )}

                                                    <Link
                                                        href={`/materials/${mat.id}`}
                                                        className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-semibold shadow-2xs transition-colors cursor-pointer"
                                                    >
                                                        <span>Detail</span>
                                                        <ArrowRight className="w-3 h-3" />
                                                    </Link>

                                                    {isAdmin && (
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                setDeleteModal({
                                                                    isOpen: true,
                                                                    id: mat.id,
                                                                    title: mat.title,
                                                                })
                                                            }
                                                            className="p-2 text-neutral-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors cursor-pointer"
                                                            title="Hapus Materi"
                                                        >
                                                            <Trash2 className="w-3.5 h-3.5" />
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>
            ) : (
                /* ── TAMPILAN B: SEMUA MODUL ARSIP (TABEL / LIST RINGKAS) ── */
                filteredMaterials.length === 0 ? (
                    <div className="text-center py-16 border border-dashed border-neutral-200 rounded-2xl bg-white space-y-2">
                        <BookOpen className="h-8 w-8 text-neutral-300 mx-auto" />
                        <h3 className="text-xs font-bold text-neutral-800">
                            {searchQuery ? `Tidak ada materi yang sesuai "${searchQuery}"` : 'Belum ada materi pembelajaran'}
                        </h3>
                        <p className="text-[11px] text-neutral-400">
                            {searchQuery ? 'Periksa kembali kata kunci pencarian atau reset filter.' : 'Materi akan muncul setelah diunggah oleh pengajar.'}
                        </p>
                    </div>
                ) : (
                    <div className="divide-y divide-neutral-100 border border-neutral-200/90 rounded-2xl bg-white overflow-hidden shadow-2xs">
                        {filteredMaterials.map((mat) => (
                            <div
                                key={mat.id}
                                className="p-3.5 sm:p-4 hover:bg-neutral-50/60 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                            >
                                <div className="flex items-start gap-3 min-w-0">
                                    <div className="w-9 h-9 rounded-xl bg-neutral-100 flex items-center justify-center shrink-0 text-neutral-700">
                                        <FileText className="w-4 h-4" />
                                    </div>
                                    <div className="min-w-0 space-y-0.5">
                                        <div className="flex items-center gap-2 flex-wrap text-[11px]">
                                            <span className="font-semibold text-neutral-700">{mat.subject}</span>
                                            <span className="text-neutral-300">•</span>
                                            <span className="font-mono text-neutral-500">{formatIndonesianDate(mat.date)}</span>
                                            <span className="text-neutral-300">•</span>
                                            <span className="text-neutral-500">{mat.dayOfWeek} ({mat.type === 'Internal' ? 'Internal' : 'Industri'})</span>
                                        </div>
                                        <Link
                                            href={`/materials/${mat.id}`}
                                            className="block text-xs sm:text-sm font-bold text-neutral-900 hover:text-[#D6001C] transition-colors truncate"
                                        >
                                            {mat.title}
                                        </Link>
                                        {mat.description && (
                                            <p className="text-[11px] text-neutral-500 line-clamp-1">{mat.description}</p>
                                        )}
                                        <p className="text-[10px] text-neutral-400 font-mono">Pengajar: {mat.teacherName}</p>
                                    </div>
                                </div>

                                <div className="flex items-center justify-end gap-2 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-neutral-100">
                                    {mat.contentUrl && mat.contentUrl !== '#' && (
                                        <a
                                            href={getStorageUrl(mat.contentUrl)}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center gap-1 h-7.5 px-2.5 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-700 text-xs font-semibold transition-colors cursor-pointer"
                                            title="Buka Berkas"
                                        >
                                            <ExternalLink className="w-3 h-3" />
                                            <span>Berkas</span>
                                        </a>
                                    )}

                                    <Link
                                        href={`/materials/${mat.id}`}
                                        className="inline-flex items-center gap-1 h-7.5 px-3 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-semibold shadow-2xs transition-colors cursor-pointer"
                                    >
                                        <span>Detail</span>
                                        <ArrowRight className="w-3 h-3" />
                                    </Link>

                                    {isAdmin && (
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setDeleteModal({
                                                    isOpen: true,
                                                    id: mat.id,
                                                    title: mat.title,
                                                })
                                            }
                                            className="p-1.5 text-neutral-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                                            title="Hapus Materi"
                                        >
                                            <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                )
            )}

            {/* SLIDE-OVER DRAWER FORMULIR TAMBAH MATERI (RINGKAS & LANGSUNG) */}
            {isDrawerOpen && (
                <div
                    className="fixed inset-0 z-50 flex items-stretch justify-end bg-black/40 backdrop-blur-2xs animate-in fade-in duration-150 cursor-pointer"
                    onClick={handleCloseDrawer}
                >
                    <div
                        className="bg-white max-w-md w-full h-full shadow-2xl border-l border-neutral-200 flex flex-col justify-between animate-in slide-in-from-right duration-200 cursor-default"
                        role="dialog"
                        aria-modal="true"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Drawer Header */}
                        <div className="p-4 sm:p-5 border-b border-neutral-100 flex items-center justify-between gap-3 shrink-0">
                            <div>
                                <h3 className="text-base font-bold text-neutral-900 leading-tight">
                                    Tambah Materi Pembelajaran
                                </h3>
                                <p className="text-[11px] text-neutral-500 mt-0.5">
                                    Isi data materi pembelajaran untuk sesi KBM siswa DTP.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={handleCloseDrawer}
                                disabled={isSubmitting}
                                className="p-1 text-neutral-400 hover:text-neutral-700 rounded-lg hover:bg-neutral-100 transition-colors cursor-pointer disabled:opacity-50"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        {/* Drawer Body (Formulir) */}
                        <form id="material-form" onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1 text-xs">
                            {formError && (
                                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 flex items-center gap-2">
                                    <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                                    <span>{formError}</span>
                                </div>
                            )}

                            {/* Bidang Keahlian */}
                            <div>
                                <label className="block font-bold text-neutral-700 mb-1.5">
                                    Bidang Keahlian <span className="text-[#D6001C]">*</span>
                                </label>
                                {isAdmin ? (
                                    <select
                                        value={formSubjectId}
                                        onChange={(e) => setFormSubjectId(e.target.value)}
                                        className="w-full h-9.5 px-3 rounded-xl border border-neutral-200 bg-white font-semibold text-neutral-900 focus:outline-none focus:border-[#D6001C] transition-colors"
                                    >
                                        {subjects.map((s) => (
                                            <option key={s.id} value={s.id}>
                                                {s.name} ({s.code || 'DTP'})
                                            </option>
                                        ))}
                                    </select>
                                ) : (
                                    <div className="flex items-center justify-between h-9.5 px-3.5 rounded-xl border border-neutral-200 bg-neutral-50/80">
                                        <div className="flex items-center gap-2">
                                            <span className="w-2 h-2 rounded-full bg-[#D6001C]" />
                                            <span className="font-bold text-xs text-neutral-800">
                                                {teacherBidang?.name || 'Jaringan Akses'}
                                            </span>
                                        </div>
                                        <span className="text-[10px] font-semibold text-neutral-500 bg-neutral-200/60 px-2 py-0.5 rounded-md">
                                            Terkunci (Bidang Ajar Anda)
                                        </span>
                                    </div>
                                )}
                            </div>

                            {/* Tanggal Sesi & Tipe */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block font-bold text-neutral-700 mb-1.5">
                                        Tanggal Sesi KBM <span className="text-[#D6001C]">*</span>
                                    </label>
                                    <input
                                        type="date"
                                        value={formDate}
                                        onChange={(e) => handleDateChange(e.target.value)}
                                        className="w-full h-9.5 px-3 rounded-xl border border-neutral-200 bg-white font-mono font-semibold text-neutral-900 focus:outline-none focus:border-[#D6001C] transition-colors"
                                    />
                                </div>

                                <div>
                                    <label className="block font-bold text-neutral-700 mb-1.5">
                                        Tipe Pengajaran
                                    </label>
                                    <select
                                        value={formTeachingType}
                                        onChange={(e) => setFormTeachingType(e.target.value as 'Internal' | 'Industrial')}
                                        disabled={userRole !== 'admin'}
                                        className="w-full h-9.5 px-3 rounded-xl border border-neutral-200 bg-white font-semibold text-neutral-900 focus:outline-none focus:border-[#D6001C] transition-colors disabled:bg-neutral-100 disabled:text-neutral-500"
                                    >
                                        <option value="Internal">Internal (Sesi Rabu)</option>
                                        <option value="Industrial">Industri (Sesi Kamis)</option>
                                    </select>
                                </div>
                            </div>

                            {/* Judul Materi */}
                            <div>
                                <label className="block font-bold text-neutral-700 mb-1.5">
                                    Judul Pokok Materi <span className="text-[#D6001C]">*</span>
                                </label>
                                <input
                                    type="text"
                                    placeholder="Contoh: Praktikum Splicing & Terminasi OTDR"
                                    value={formTitle}
                                    onChange={(e) => setFormTitle(e.target.value)}
                                    className="w-full h-9.5 px-3 rounded-xl border border-neutral-200 bg-white font-semibold text-neutral-900 focus:outline-none focus:border-[#D6001C] transition-colors"
                                />
                            </div>

                            {/* Deskripsi / Silabus */}
                            <div>
                                <label className="block font-bold text-neutral-700 mb-1.5">
                                    Silabus / Ringkasan Materi
                                </label>
                                <textarea
                                    rows={3}
                                    placeholder="Tuliskan poin kompetensi atau ringkasan tugas praktikum..."
                                    value={formDescription}
                                    onChange={(e) => setFormDescription(e.target.value)}
                                    className="w-full p-3 rounded-xl border border-neutral-200 bg-white text-neutral-900 focus:outline-none focus:border-[#D6001C] transition-colors resize-none"
                                />
                            </div>

                            {/* Lampiran Dokumen: File atau URL */}
                            <div className="space-y-2 pt-1 border-t border-neutral-100">
                                <label className="block font-bold text-neutral-700">
                                    Lampiran Pembelajaran <span className="text-[#D6001C]">*</span>
                                </label>

                                <div className="flex items-center gap-1.5 p-1 bg-neutral-100 rounded-xl">
                                    <button
                                        type="button"
                                        onClick={() => setFormAttachmentMode('file')}
                                        className={clsx(
                                            "flex-1 py-1.5 rounded-lg font-semibold transition-all cursor-pointer text-center",
                                            formAttachmentMode === 'file'
                                                ? "bg-white text-neutral-900 shadow-2xs font-bold"
                                                : "text-neutral-500 hover:text-neutral-800"
                                        )}
                                    >
                                        Upload Berkas
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setFormAttachmentMode('link')}
                                        className={clsx(
                                            "flex-1 py-1.5 rounded-lg font-semibold transition-all cursor-pointer text-center",
                                            formAttachmentMode === 'link'
                                                ? "bg-white text-neutral-900 shadow-2xs font-bold"
                                                : "text-neutral-500 hover:text-neutral-800"
                                        )}
                                    >
                                        Tautan Dokumen / URL
                                    </button>
                                </div>

                                {formAttachmentMode === 'file' ? (
                                    <div className="space-y-1.5">
                                        <div
                                            onClick={() => fileInputRef.current?.click()}
                                            className="p-4 border-2 border-dashed border-neutral-200 hover:border-neutral-400 rounded-xl text-center cursor-pointer bg-neutral-50/50 transition-colors"
                                        >
                                            <Upload className="w-5 h-5 text-neutral-400 mx-auto mb-1" />
                                            {formFile ? (
                                                <p className="font-semibold text-neutral-800 truncate">
                                                    {formFile.name}
                                                </p>
                                            ) : (
                                                <>
                                                    <p className="font-semibold text-neutral-700">
                                                        Pilih berkas PDF, PPTX, atau DOCX
                                                    </p>
                                                    <p className="text-[10px] text-neutral-400 mt-0.5">Maksimal 15 MB</p>
                                                </>
                                            )}
                                        </div>
                                        <input
                                            ref={fileInputRef}
                                            type="file"
                                            accept=".pdf,.doc,.docx,.ppt,.pptx"
                                            onChange={handleFileSelect}
                                            className="hidden"
                                        />
                                    </div>
                                ) : (
                                    <div>
                                        <input
                                            type="url"
                                            placeholder="https://drive.google.com/..."
                                            value={formUrl}
                                            onChange={(e) => setFormUrl(e.target.value)}
                                            className="w-full h-9.5 px-3 rounded-xl border border-neutral-200 bg-white font-mono text-neutral-900 focus:outline-none focus:border-[#D6001C] transition-colors"
                                        />
                                    </div>
                                )}
                            </div>
                        </form>

                        {/* Drawer Footer Actions */}
                        <div className="p-4 border-t border-neutral-100 flex items-center justify-end gap-2 shrink-0 bg-neutral-50/50">
                            <button
                                type="button"
                                onClick={handleCloseDrawer}
                                disabled={isSubmitting}
                                className="h-9 px-4 rounded-xl text-xs font-semibold text-neutral-700 bg-white border border-neutral-200 hover:bg-neutral-100 transition-colors cursor-pointer disabled:opacity-50"
                            >
                                Batal
                            </button>
                            <button
                                type="submit"
                                form="material-form"
                                disabled={isSubmitting}
                                className="inline-flex items-center gap-1.5 h-9 px-5 rounded-xl text-xs font-bold text-white bg-[#D6001C] hover:bg-[#A30015] active:scale-95 transition-all cursor-pointer shadow-2xs disabled:opacity-50"
                            >
                                {isSubmitting ? (
                                    <>
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        <span>Menyimpan...</span>
                                    </>
                                ) : (
                                    <span>Simpan Materi</span>
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL KONFIRMASI HAPUS MATERI (DIRECT & TO THE POINT) */}
            {deleteModal.isOpen && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-2xs animate-in fade-in duration-150 cursor-pointer"
                    onClick={() => !isDeleting && setDeleteModal({ isOpen: false, id: null, title: '' })}
                >
                    <div
                        className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-5 border border-neutral-200 space-y-3.5 animate-in zoom-in-95 duration-150 cursor-default"
                        role="dialog"
                        aria-modal="true"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-2">
                                <Trash2 className="w-5 h-5 text-[#D6001C] shrink-0" />
                                <h3 className="font-bold text-sm sm:text-base text-neutral-900 leading-tight">
                                    Hapus Materi?
                                </h3>
                            </div>
                            <button
                                type="button"
                                disabled={isDeleting}
                                onClick={() => setDeleteModal({ isOpen: false, id: null, title: '' })}
                                className="p-1 text-neutral-400 hover:text-neutral-700 rounded-lg hover:bg-neutral-100 transition-colors cursor-pointer disabled:opacity-50"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <p className="text-xs text-neutral-600 leading-relaxed">
                            Yakin ingin menghapus materi <strong className="font-semibold text-neutral-900">{deleteModal.title}</strong>? Tindakan ini tidak dapat dibatalkan.
                        </p>

                        <div className="flex items-center justify-end gap-2 pt-1">
                            <button
                                type="button"
                                disabled={isDeleting}
                                onClick={() => setDeleteModal({ isOpen: false, id: null, title: '' })}
                                className="h-9 px-4 rounded-xl text-xs font-semibold text-neutral-700 bg-neutral-100 hover:bg-neutral-200 transition-colors cursor-pointer disabled:opacity-50"
                            >
                                Batal
                            </button>
                            <button
                                type="button"
                                onClick={handleDelete}
                                disabled={isDeleting}
                                className="h-9 px-4 rounded-xl text-xs font-bold text-white bg-[#D6001C] hover:bg-[#A30015] active:scale-95 transition-all cursor-pointer inline-flex items-center gap-1.5 shadow-2xs disabled:opacity-50"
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
