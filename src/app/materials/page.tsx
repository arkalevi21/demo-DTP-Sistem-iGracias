'use client';

import { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import {
    Plus,
    ChevronDown,
    ChevronRight, ChevronLeft, Check, X,
    AlertCircle, CheckCircle2,
    Search,
} from 'lucide-react';
import clsx from 'clsx';
import { useSidebar } from '@/components/SidebarContext';
import { MaterialTimelineView, MaterialSessionSlot } from '@/components/features/materials/MaterialTimelineView';
import { MaterialFormDrawer } from '@/components/features/materials/MaterialFormDrawer';
import { MaterialDeleteModal } from '@/components/features/materials/MaterialDeleteModal';
import { materialService } from '@/services/materialService';
import { subjectService } from '@/services/subjectService';
import { authService, authStorage } from '@/services/authService';
import { Material, TeachingDay } from '@/types';
import { SubjectDTO } from '@/types/api';
import { generateMonthOptions } from '@/utils/dateHelpers';
import { normalizeHttpUrlInput } from '@/utils/urlHelper';

const MONTH_NAMES_ID = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

type SessionSlot = MaterialSessionSlot;

function formatIndonesianDate(dateStr?: string | null): string {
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

function parseLocalWeekday(rawDate?: string | null): number {
    if (!rawDate) return -1;
    const datePart = String(rawDate).split('T')[0];
    const parts = datePart.split('-');
    if (parts.length === 3) {
        const y = parseInt(parts[0], 10);
        const m = parseInt(parts[1], 10) - 1;
        const d = parseInt(parts[2], 10);
        const parsed = new Date(y, m, d);
        return isNaN(parsed.getTime()) ? -1 : parsed.getDay();
    }
    const parsed = new Date(rawDate);
    return isNaN(parsed.getTime()) ? -1 : parsed.getDay();
}

export default function MaterialsPage() {
    const { userRole } = useSidebar();
    const isAdmin = userRole === 'admin';
    const isStudent = userRole === 'student';
    const isTeacher = userRole === 'internal_mentor' || userRole === 'industry_mentor' || isAdmin;
    const defaultTeachingType: 'all' | 'Internal' | 'Industrial' = 'all';

    // Data Master & State
    const [materials, setMaterials] = useState<Material[]>([]);
    const [subjects, setSubjects] = useState<SubjectDTO[]>([]);
    const [currentUser, setCurrentUser] = useState<(import('@/types').AppUserDTO & {
        bidang_kompetensi?: { id_bidang?: string; nama_bidang?: string };
        bidang?: { id_bidang?: string; nama_bidang?: string };
    }) | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    // Filter Utama: Bidang, Jenis Materi (Rabu/Kamis), Format (Teori/Praktik), Periode Semester, dan Pencarian
    const [selectedFilterSubject, setSelectedFilterSubject] = useState<string>('all');
    const [selectedTeachingType, setSelectedTeachingType] = useState<'all' | 'Internal' | 'Industrial'>(
        defaultTeachingType
    );
    const [selectedLearningMode, setSelectedLearningMode] = useState<'all' | 'teori' | 'praktik'>('all');
    const [selectedSemester, setSelectedSemester] = useState<'all' | 'ganjil' | 'genap'>('all');
    const [searchQuery, setSearchQuery] = useState('');
    const [viewMode, setViewMode] = useState<'roadmap' | 'all'>('roadmap');

    // Waktu (Bulan & Tahun aktif untuk tampilan sesi)
    const [selectedYear, setSelectedYear] = useState<number>(() => new Date().getFullYear());
    const [selectedMonth, setSelectedMonth] = useState<number>(() => new Date().getMonth());
    const [isMonthDropdownOpen, setIsMonthDropdownOpen] = useState(false);
    const monthPickerRef = useRef<HTMLDivElement>(null);
    const monthOptions = useMemo(() => generateMonthOptions(12, 3), []);

    useEffect(() => {
        if (!isMonthDropdownOpen) return;
        const handleClickOutside = (event: MouseEvent) => {
            if (monthPickerRef.current && !monthPickerRef.current.contains(event.target as Node)) {
                setIsMonthDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [isMonthDropdownOpen]);

    // Drawer Form State (Slide-over Ringkas)
    const [isDrawerOpen, setIsDrawerOpen] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);

    // Form Fields
    const [formSubjectId, setFormSubjectId] = useState('');
    const [formDate, setFormDate] = useState('');
    const [formTeachingType, setFormTeachingType] = useState<'Internal' | 'Industrial'>('Internal');
    const [formLearningMode, setFormLearningMode] = useState<'teori' | 'praktik'>('teori');
    const [formTitle, setFormTitle] = useState('');
    const [formDescription, setFormDescription] = useState('');
    const [formChallenge, setFormChallenge] = useState('');
    const [formAttachmentMode, setFormAttachmentMode] = useState<'file' | 'video' | 'link'>('file');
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
                const dayNum = parseLocalWeekday(dateParam);
                if (dayNum === 4) setFormTeachingType('Industrial');
                else if (dayNum === 3) setFormTeachingType('Internal');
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
                (userBidangName && s.name && s.name.toLowerCase() === userBidangName.toLowerCase()) ||
                (userBidangName && s.name && s.name.toLowerCase().includes(userBidangName.toLowerCase())) ||
                (userBidangName && s.name && userBidangName.toLowerCase().includes(s.name.toLowerCase()))
        );

        if (matched) return matched;

        // 2. Jika ada nama atau ID tetapi tidak ada di daftar subjects, buat fallback
        if (userBidangName || userBidangId) {
            return {
                id: userBidangId || (subjects[0]?.id ? String(subjects[0].id) : '1'),
                name: userBidangName || 'Bidang Keahlian DTP',
                code: 'DTP',
            };
        }

        // 3. Fallback jika profil belum memiliki bidang yang terpetakan
        if (isStudent) return null;
        return subjects[0] || { id: '1', name: 'Bidang Keahlian DTP', code: 'DTP' };
    }, [currentUser, subjects, isAdmin, isStudent]);

    // Sinkronisasi otomatis untuk pengajar: kunci bidang yang diajar
    useEffect(() => {
        if (!isAdmin && teacherBidang) {
            setSelectedFilterSubject(String(teacherBidang.id));
            setFormSubjectId(String(teacherBidang.id));
        }
    }, [teacherBidang, isAdmin]);

    // Sinkronisasi default tipe form input sesuai peran pengajar (tetap bisa lihat materi partner di filter)
    useEffect(() => {
        if (userRole === 'internal_mentor') {
            setFormTeachingType('Internal');
            setFormLearningMode('teori');
        } else if (userRole === 'industry_mentor') {
            setFormTeachingType('Industrial');
            setFormLearningMode('praktik');
        }
    }, [userRole]);

    // Deteksi hari saat tanggal di form diubah (Rabu = Internal/Teori, Kamis = Industri/Praktik)
    const handleDateChange = (dateVal: string) => {
        setFormDate(dateVal);
        if (!dateVal) return;
        const dayNum = parseLocalWeekday(dateVal);
        if (dayNum === 4) {
            setFormTeachingType('Industrial');
            setFormLearningMode('praktik');
        } else if (dayNum === 3) {
            setFormTeachingType('Internal');
            setFormLearningMode('teori');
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

        const initialDate = presetDate || new Date().toLocaleDateString('sv-SE');
        setFormDate(initialDate);
        handleDateChange(initialDate);

        setFormTitle('');
        setFormDescription('');
        setFormChallenge('');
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
            const msg = 'Judul materi pembelajaran wajib diisi';
            setFormError(msg);
            showToast(msg, 'error');
            return;
        }

        if (!formDate) {
            const msg = 'Tanggal sesi pembelajaran wajib dipilih';
            setFormError(msg);
            showToast(msg, 'error');
            return;
        }

        if (isAdmin && !formSubjectId) {
            const msg = 'Bidang keahlian wajib dipilih';
            setFormError(msg);
            showToast(msg, 'error');
            return;
        }

        if (formAttachmentMode === 'file' && !formFile) {
            const msg = 'Silakan pilih berkas dokumen atau praktik yang akan diunggah';
            setFormError(msg);
            showToast(msg, 'error');
            return;
        }

        let normalizedUrl = '';
        if (formAttachmentMode === 'link' || formAttachmentMode === 'video') {
            if (!formUrl.trim()) {
                const msg =
                    formAttachmentMode === 'video'
                        ? 'Tautan URL video pembelajaran wajib diisi'
                        : 'Tautan URL dokumen/referensi wajib diisi';
                setFormError(msg);
                showToast(msg, 'error');
                return;
            }
            const parsed = normalizeHttpUrlInput(formUrl.trim());
            if (!parsed) {
                const msg = 'Format URL tidak valid. Gunakan tautan lengkap (contoh: https://...).';
                setFormError(msg);
                showToast(msg, 'error');
                return;
            }
            normalizedUrl = parsed;
        }

        const dayNum = parseLocalWeekday(formDate);
        const dayOfWeek: TeachingDay = dayNum === 4 ? 'Kamis' : 'Rabu';
        const effectiveSubjectId = (!isAdmin && teacherBidang) ? String(teacherBidang.id) : formSubjectId;
        const subjectObj = subjects.find((s) => String(s.id) === effectiveSubjectId);
        const subjectName = subjectObj?.name || (!isAdmin && teacherBidang?.name) || 'Bidang Keahlian';

        const activeFile = formAttachmentMode === 'file' ? formFile : null;
        const activeUrl = formAttachmentMode === 'link' || formAttachmentMode === 'video' ? normalizedUrl : '';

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
                latihan_challenge: formChallenge.trim() || undefined,
                learningMode: formLearningMode,
                dayOfWeek,
                type: formTeachingType,
                subject: subjectName,
                tipe_lampiran:
                    formAttachmentMode === 'file'
                        ? 'file_berkas'
                        : formAttachmentMode === 'video'
                        ? 'tautan_video'
                        : 'url_eksternal',
                nama_lampiran: activeFile ? activeFile.name : trimmedTitle,
                file: activeFile,
                url: activeUrl || undefined,
                contentUrl: activeUrl,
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
                    (targetName && mSubject && mSubject === targetName) ||
                    (targetName && mSubject && mSubject.includes(targetName)) ||
                    (targetName && mSubject && targetName.includes(mSubject))
                );
            });
        } else if (isAdmin && selectedFilterSubject !== 'all') {
            list = list.filter(
                (m) =>
                    m.bidang_id === selectedFilterSubject ||
                    m.subject.toLowerCase() === selectedFilterSubject.toLowerCase()
            );
        }

        // Filter Jenis Materi (Internal Rabu vs Industri Kamis)
        if (selectedTeachingType !== 'all') {
            list = list.filter((m) => {
                const dayNum = parseLocalWeekday(m.date || m.tanggal_sesi);
                const isInternalMat = m.type === 'Internal' || m.dayOfWeek === 'Rabu' || dayNum === 3;
                const isIndustryMat = m.type === 'Industrial' || m.dayOfWeek === 'Kamis' || dayNum === 4;
                return selectedTeachingType === 'Internal' ? isInternalMat : isIndustryMat;
            });
        }

        // Filter Format Pembelajaran (Teori vs Praktik)
        if (selectedLearningMode !== 'all') {
            list = list.filter((m) => (m.learningMode || (m.type === 'Industrial' ? 'praktik' : 'teori')) === selectedLearningMode);
        }

        // Filter Semester saat mode arsip 'Semua Bulan'
        if (viewMode === 'all' && selectedSemester !== 'all') {
            list = list.filter((m) => {
                const rawDate = String(m.date || m.tanggal_sesi || '').split('T')[0];
                const monthPart = parseInt(rawDate.split('-')[1] || '0', 10);
                if (!monthPart) return true;
                return selectedSemester === 'ganjil' ? monthPart >= 7 && monthPart <= 12 : monthPart >= 1 && monthPart <= 6;
            });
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
    }, [materials, selectedFilterSubject, selectedTeachingType, selectedLearningMode, selectedSemester, viewMode, searchQuery, isAdmin, teacherBidang]);

    // Deteksi hari aktif KBM (Rabu = 3, Kamis = 4) untuk filter bidang & jenis yang dipilih
    const activeDaysForFilter = useMemo((): number[] => {
        // Prioritaskan filter hari yang dipilih user (berlaku untuk semua role termasuk internal & industri)
        if (selectedTeachingType === 'Internal') {
            return [3];
        }
        if (selectedTeachingType === 'Industrial') {
            return [4];
        }

        // Filter 'Semua' pada Admin atau Pengajar (Internal/Industri) menampilkan slot Rabu dan Kamis
        if (isAdmin || userRole === 'internal_mentor' || userRole === 'industry_mentor') {
            return [3, 4];
        }

        // Siswa dengan filter 'Semua': deteksi hari KBM dari materi bidangnya (default Rabu & Kamis)
        const targetBidang = !isAdmin && teacherBidang ? String(teacherBidang.id) : selectedFilterSubject;
        const bidangMaterials = materials.filter(
            (m) =>
                m.bidang_id === targetBidang ||
                m.subject.toLowerCase() === targetBidang.toLowerCase()
        );

        if (bidangMaterials.length > 0) {
            const foundDays = new Set<number>();
            bidangMaterials.forEach((m) => {
                const day = parseLocalWeekday(m.date || m.tanggal_sesi);
                if (day === 3 || day === 4) foundDays.add(day);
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
    }, [selectedFilterSubject, selectedTeachingType, materials, userRole, isAdmin, teacherBidang]);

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

    // Navigasi Bulan
    const handlePrevMonth = () => {
        if (viewMode === 'all') {
            setViewMode('roadmap');
            return;
        }
        if (selectedMonth === 0) {
            setSelectedMonth(11);
            setSelectedYear((prev) => prev - 1);
        } else {
            setSelectedMonth((prev) => prev - 1);
        }
    };

    const handleNextMonth = () => {
        if (viewMode === 'all') {
            setViewMode('roadmap');
            return;
        }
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
        setViewMode('roadmap');
        setIsMonthDropdownOpen(false);
    };

    const handleSelectMonthCode = (code: string) => {
        if (code === 'all' || code === 'sem:ganjil' || code === 'sem:genap') {
            setSelectedSemester(
                code === 'sem:ganjil' ? 'ganjil' : code === 'sem:genap' ? 'genap' : 'all'
            );
            setViewMode('all');
            setIsMonthDropdownOpen(false);
            return;
        }
        setSelectedSemester('all');
        const [yrStr, moStr] = code.split('-');
        const yr = parseInt(yrStr, 10);
        const mo = parseInt(moStr, 10) - 1;
        if (!Number.isNaN(yr) && !Number.isNaN(mo)) {
            setSelectedYear(yr);
            setSelectedMonth(mo);
            setViewMode('roadmap');
        }
        setIsMonthDropdownOpen(false);
    };

    const isCurrentMonthActive =
        viewMode === 'roadmap' &&
        selectedMonth === new Date().getMonth() &&
        selectedYear === new Date().getFullYear();

    const activeMonthCode = `${selectedYear}-${String(selectedMonth + 1).padStart(2, '0')}`;
    const effectiveViewMode: 'roadmap' | 'all' = searchQuery.trim() ? 'all' : viewMode;

    const completedCount = useMemo(
        () => filteredMaterials.filter((m) => m.is_completed_by_me).length,
        [filteredMaterials]
    );

    return (
        <div className="w-full max-w-[1680px] mx-auto space-y-4 pb-28 md:pb-16">
            {/* Toast Feedback Notification */}
            {toast && (
                <div
                    className={clsx(
                        'fixed bottom-22 right-4 left-4 sm:left-auto sm:right-6 md:bottom-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-xl text-[13px] md:text-xs font-semibold animate-in fade-in slide-in-from-bottom-2 duration-200 border',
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

            {/* Header Desktop (di mobile judul tampil di app bar, tombol Tambah Materi berupa FAB di kanan bawah) */}
            <div className="hidden md:flex items-center justify-between gap-4 pt-1">
                <div>
                    <div className="flex items-center gap-2.5 flex-wrap">
                        <h1 className="text-2xl lg:text-3xl font-extrabold text-neutral-900 tracking-tight">
                            {isStudent ? 'Materi Pembelajaran DTP' : 'Kelola Materi Pembelajaran'}
                        </h1>
                        {userRole === 'internal_mentor' && (
                            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-neutral-100 text-neutral-700">
                                Sesi Rabu • Pengajar Internal
                            </span>
                        )}
                        {userRole === 'industry_mentor' && (
                            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-neutral-100 text-neutral-700">
                                Sesi Kamis • Mentor Industri
                            </span>
                        )}
                        {isStudent && teacherBidang && (
                            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-neutral-100 text-neutral-700">
                                Bidang: {teacherBidang.name}
                            </span>
                        )}
                    </div>
                    <p className="text-xs text-neutral-500 mt-0.5">
                        Katalog materi pembelajaran, dokumen praktikum, dan silabus KBM DTP SMK Telkom Sidoarjo.
                    </p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                    {isStudent && filteredMaterials.length > 0 && (
                        <div className="flex items-center gap-1.5 text-xs bg-white border border-neutral-200 rounded-xl px-3 h-9 shadow-2xs">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            <span className="text-neutral-500">Selesai:</span>
                            <span className="font-mono font-bold text-neutral-900">
                                {completedCount}/{filteredMaterials.length}
                            </span>
                        </div>
                    )}

                    {isTeacher && (
                        <button
                            type="button"
                            onClick={() => handleOpenAdd()}
                            className="inline-flex items-center justify-center gap-1.5 h-9.5 px-4 bg-[#D6001C] hover:bg-[#B50018] active:scale-95 text-white font-bold text-xs rounded-xl shadow-2xs transition-all cursor-pointer shrink-0"
                        >
                            <Plus className="h-4 w-4" />
                            <span>Tambah Materi</span>
                        </button>
                    )}
                </div>
            </div>

            {/* TOOLBAR KONTROL RINGKAS (Search + Pemilih Bulan + Bidang Admin) */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 pb-3 border-b border-neutral-200/80">
                <div className="relative flex-1 min-w-0 md:max-w-sm">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 md:w-3.5 md:h-3.5 text-neutral-400 pointer-events-none" />
                    <input
                        type="text"
                        placeholder="Cari materi atau pengajar..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full h-10 md:h-9 pl-10 md:pl-9 pr-8 text-base md:text-xs bg-white border border-neutral-200 rounded-xl text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:border-[#D6001C] transition-colors shadow-2xs"
                    />
                    {searchQuery && (
                        <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 p-1.5 rounded-lg cursor-pointer"
                            title="Hapus pencarian"
                        >
                            <X className="w-4 h-4 md:w-3.5 md:h-3.5" />
                        </button>
                    )}
                </div>

                <div className="flex flex-wrap items-center justify-between md:justify-end gap-2">
                    {isAdmin && (
                        <select
                            value={selectedFilterSubject}
                            onChange={(e) => setSelectedFilterSubject(e.target.value)}
                            aria-label="Filter bidang materi"
                            className="h-10 md:h-9 pl-3 pr-7 rounded-xl border border-neutral-200 bg-white font-semibold text-base md:text-xs text-neutral-900 focus:outline-none focus:border-[#D6001C] cursor-pointer max-w-[200px] sm:max-w-[220px] truncate shadow-2xs"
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
                    )}

                    {/* Unified Month Stepper + Dropdown */}
                    <div className="flex items-center gap-2.5">
                        <div ref={monthPickerRef} className="relative inline-flex items-center">
                            <div className="inline-flex items-center bg-white border border-neutral-200 rounded-xl p-0.5 shadow-2xs h-11 md:h-9">
                                <button
                                    type="button"
                                    onClick={handlePrevMonth}
                                    className="w-9 h-9 md:w-7 md:h-7 flex items-center justify-center text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer"
                                    title="Bulan sebelumnya"
                                >
                                    <ChevronLeft className="w-4 h-4" />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setIsMonthDropdownOpen((prev) => !prev)}
                                    className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 min-w-[130px] h-8 md:h-7 rounded-lg text-xs font-semibold text-neutral-800 font-mono hover:bg-neutral-50 transition-colors cursor-pointer"
                                    title="Pilih bulan atau lihat semua"
                                >
                                    <span className="truncate">
                                        {effectiveViewMode === 'all'
                                            ? searchQuery.trim()
                                                ? 'Semua Hasil'
                                                : selectedSemester === 'ganjil'
                                                ? 'Sem. Ganjil'
                                                : selectedSemester === 'genap'
                                                ? 'Sem. Genap'
                                                : 'Semua Bulan'
                                            : `${MONTH_NAMES_ID[selectedMonth]} ${selectedYear}`}
                                    </span>
                                    <ChevronDown
                                        className={clsx(
                                            'w-3.5 h-3.5 text-neutral-500 transition-transform shrink-0',
                                            isMonthDropdownOpen && 'rotate-180'
                                        )}
                                    />
                                </button>
                                <button
                                    type="button"
                                    onClick={handleNextMonth}
                                    className="w-9 h-9 md:w-7 md:h-7 flex items-center justify-center text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer"
                                    title="Bulan berikutnya"
                                >
                                    <ChevronRight className="w-4 h-4" />
                                </button>
                            </div>

                            {isMonthDropdownOpen && (
                                <div className="absolute right-0 md:right-0 left-0 md:left-auto top-full mt-1.5 w-60 max-h-72 overflow-y-auto bg-white border border-neutral-200 rounded-xl shadow-lg py-1.5 z-40">
                                    <button
                                        type="button"
                                        onClick={() => handleSelectMonthCode('all')}
                                        className={clsx(
                                            'w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer',
                                            viewMode === 'all' && selectedSemester === 'all'
                                                ? 'bg-neutral-100 text-neutral-900 font-bold'
                                                : 'text-neutral-700 hover:bg-neutral-50 font-medium'
                                        )}
                                    >
                                        <span>Semua Bulan ({materials.length})</span>
                                        {viewMode === 'all' && selectedSemester === 'all' && <Check className="w-3.5 h-3.5 text-[#D6001C]" />}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleSelectMonthCode('sem:ganjil')}
                                        className={clsx(
                                            'w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer',
                                            viewMode === 'all' && selectedSemester === 'ganjil'
                                                ? 'bg-neutral-100 text-neutral-900 font-bold'
                                                : 'text-neutral-700 hover:bg-neutral-50 font-medium'
                                        )}
                                    >
                                        <span>Semester Ganjil (Jul–Des)</span>
                                        {viewMode === 'all' && selectedSemester === 'ganjil' && <Check className="w-3.5 h-3.5 text-[#D6001C]" />}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleSelectMonthCode('sem:genap')}
                                        className={clsx(
                                            'w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer border-b border-neutral-100',
                                            viewMode === 'all' && selectedSemester === 'genap'
                                                ? 'bg-neutral-100 text-neutral-900 font-bold'
                                                : 'text-neutral-700 hover:bg-neutral-50 font-medium'
                                        )}
                                    >
                                        <span>Semester Genap (Jan–Jun)</span>
                                        {viewMode === 'all' && selectedSemester === 'genap' && <Check className="w-3.5 h-3.5 text-[#D6001C]" />}
                                    </button>
                                    {monthOptions.map((m) => {
                                        const isSelected = viewMode === 'roadmap' && m.code === activeMonthCode;
                                        return (
                                            <button
                                                key={m.code}
                                                type="button"
                                                onClick={() => handleSelectMonthCode(m.code)}
                                                className={clsx(
                                                    'w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer',
                                                    isSelected
                                                        ? 'bg-neutral-100 text-neutral-900 font-bold'
                                                        : 'text-neutral-700 hover:bg-neutral-50 font-medium'
                                                )}
                                            >
                                                <span className="truncate">{m.label}</span>
                                                <span className="inline-flex items-center gap-1.5 shrink-0">
                                                    {m.isCurrent && (
                                                        <span className="bg-white text-[#D6001C] border border-red-300 text-[10px] font-semibold px-1.5 py-0.5 rounded-full">
                                                            Bulan Ini
                                                        </span>
                                                    )}
                                                    {isSelected && <Check className="w-3.5 h-3.5 text-[#D6001C]" />}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        {!isCurrentMonthActive && !searchQuery.trim() && (
                            <button
                                type="button"
                                onClick={handleCurrentMonth}
                                className="text-xs font-semibold text-[#D6001C] hover:underline shrink-0 cursor-pointer px-1"
                            >
                                Bulan Ini
                            </button>
                        )}
                    </div>
                </div>
            </div>

            {/* Filter Lintas Hari (Rabu ↔ Kamis) & Format Teori/Praktik */}
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                    {[
                        { key: 'all' as const, label: 'Semua Sesi' },
                        { key: 'Internal' as const, label: 'Rabu (Internal)' },
                        { key: 'Industrial' as const, label: 'Kamis (Industri)' },
                    ].map((opt) => (
                        <button
                            key={opt.key}
                            type="button"
                            onClick={() => setSelectedTeachingType(opt.key)}
                            className={clsx(
                                'min-h-[38px] sm:min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer',
                                selectedTeachingType === opt.key
                                    ? 'bg-neutral-900 text-white'
                                    : 'bg-white border border-neutral-200 text-neutral-600 hover:text-neutral-900 hover:bg-neutral-50'
                            )}
                        >
                            {opt.label}
                        </button>
                    ))}
                </div>

                <div className="flex items-center gap-1 bg-neutral-100 p-0.5 rounded-lg border border-neutral-200/80 shrink-0">
                    {[
                        { key: 'all' as const, label: 'Semua' },
                        { key: 'teori' as const, label: 'Teori' },
                        { key: 'praktik' as const, label: 'Praktik' },
                    ].map((m) => (
                        <button
                            key={m.key}
                            type="button"
                            onClick={() => setSelectedLearningMode(m.key)}
                            className={clsx(
                                'min-h-[34px] sm:min-h-[30px] px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer',
                                selectedLearningMode === m.key
                                    ? 'bg-white text-neutral-900 shadow-2xs font-bold'
                                    : 'text-neutral-500 hover:text-neutral-800'
                            )}
                        >
                            {m.label}
                        </button>
                    ))}
                </div>
            </div>

            {/* KONTEN UTAMA (Opsi 1: Flat Timeline List tanpa Card) */}
            <div className="pt-0.5">
                <MaterialTimelineView
                    isLoading={isLoading}
                    viewMode={effectiveViewMode}
                    monthlySessionSlots={monthlySessionSlots}
                    filteredMaterials={filteredMaterials}
                    searchQuery={searchQuery}
                    isTeacher={isTeacher}
                    isAdmin={isAdmin}
                    isStudent={isStudent}
                    selectedFilterSubject={selectedFilterSubject}
                    formatDate={formatIndonesianDate}
                    onOpenAdd={handleOpenAdd}
                    onOpenDelete={(id, title) =>
                        setDeleteModal({
                            isOpen: true,
                            id,
                            title,
                        })
                    }
                />
            </div>

            {/* SLIDE-OVER DRAWER FORMULIR TAMBAH MATERI */}
            <MaterialFormDrawer
                isOpen={isDrawerOpen}
                isAdmin={isAdmin}
                userRole={userRole}
                teacherBidang={teacherBidang || undefined}
                subjects={subjects}
                formSubjectId={formSubjectId}
                setFormSubjectId={setFormSubjectId}
                formDate={formDate}
                onDateChange={handleDateChange}
                formTeachingType={formTeachingType}
                setFormTeachingType={setFormTeachingType}
                formLearningMode={formLearningMode}
                setFormLearningMode={setFormLearningMode}
                formTitle={formTitle}
                setFormTitle={setFormTitle}
                formDescription={formDescription}
                setFormDescription={setFormDescription}
                formChallenge={formChallenge}
                setFormChallenge={setFormChallenge}
                formAttachmentMode={formAttachmentMode}
                setFormAttachmentMode={setFormAttachmentMode}
                formFile={formFile}
                formUrl={formUrl}
                setFormUrl={setFormUrl}
                formError={formError}
                isSubmitting={isSubmitting}
                fileInputRef={fileInputRef}
                onClose={handleCloseDrawer}
                onFileSelect={handleFileSelect}
                onSubmit={handleSubmit}
            />

            {/* MODAL KONFIRMASI HAPUS MATERI */}
            <MaterialDeleteModal
                isOpen={deleteModal.isOpen}
                title={deleteModal.title}
                isDeleting={isDeleting}
                onClose={() => setDeleteModal({ isOpen: false, id: null, title: '' })}
                onConfirm={handleDelete}
            />

            {/* FLOATING ACTION BUTTON (FAB) TAMBAH MATERI DI MOBILE (Admin & Pengajar, di atas bottom dock) */}
            {isTeacher && !isDrawerOpen && (
                <button
                    type="button"
                    onClick={() => handleOpenAdd()}
                    aria-label="Tambah Materi Baru"
                    className="md:hidden fixed bottom-22 right-4 z-30 flex items-center gap-2 h-12 px-4.5 rounded-full bg-[#D6001C] hover:bg-[#B50018] active:scale-95 text-white shadow-xl shadow-red-600/25 transition-all cursor-pointer font-bold text-[13px]"
                >
                    <Plus className="h-4.5 w-4.5 stroke-[2.5]" />
                    <span>Tambah Materi</span>
                </button>
            )}
        </div>
    );
}
