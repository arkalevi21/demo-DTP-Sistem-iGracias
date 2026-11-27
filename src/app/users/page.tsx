'use client';

import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import Link from 'next/link';
import {
    Search,
    Plus,
    Edit3,
    Trash2,
    X,
    User,
    Shield,
    Users,
    ChevronRight,
    ChevronDown,
    SlidersHorizontal,
    CheckCircle2,
    AlertCircle,
    UserCheck,
    ArrowLeft,
    ArrowRight,
    RotateCcw,
    FileSpreadsheet,
    Loader2,
    GraduationCap,
    Briefcase,
    Building2,
    CreditCard,
} from 'lucide-react';
import Image from 'next/image';
import clsx from 'clsx';
import { getSafeAvatarUrl } from '@/utils/imageHelper';
import { UserDeleteModal } from '@/components/features/users/UserDeleteModal';
import { UserImportModal } from '@/components/features/users/UserImportModal';
import { userService } from '@/services/userService';
import { subjectService } from '@/services/subjectService';
import { ApiValidationError } from '@/services/apiClient';
import { AppUserDTO, UserRole, SubjectDTO } from '@/types/api';

const ROLE_LABELS: Record<UserRole, string> = {
    admin: 'Admin',
    internal_mentor: 'Mentor Internal',
    industry_mentor: 'Mentor Industri',
    student: 'Siswa',
};

const ROLE_OPTIONS: {
    key: UserRole;
    label: string;
    desc: string;
    icon: typeof GraduationCap;
}[] = [
    {
        key: 'student',
        label: 'Siswa',
        desc: 'Siswa SMK Telkom program DTP (Kelas XI)',
        icon: GraduationCap,
    },
    {
        key: 'internal_mentor',
        label: 'Mentor Internal',
        desc: 'Guru / Tenaga Pendidik Internal SMK Telkom',
        icon: UserCheck,
    },
    {
        key: 'industry_mentor',
        label: 'Mentor Industri',
        desc: 'Praktisi & Pengajar Tamu dari Perusahaan Mitra',
        icon: Briefcase,
    },
    {
        key: 'admin',
        label: 'Super Admin',
        desc: 'Pengelola akun, kurikulum, dan konfigurasi sistem',
        icon: Shield,
    },
];

export default function UserManagementPage() {
    const [users, setUsers] = useState<AppUserDTO[]>([]);
    const [subjects, setSubjects] = useState<SubjectDTO[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
    const [isRoleDropdownOpen, setIsRoleDropdownOpen] = useState(false);
    const roleDropdownRef = useRef<HTMLDivElement>(null);

    // Contextual student filters (Opsi 1: Muncul ketika role Siswa aktif)
    const [selectedBidang, setSelectedBidang] = useState<string>('all');
    const [selectedClass, setSelectedClass] = useState<string>('all');
    const [isBidangFilterOpen, setIsBidangFilterOpen] = useState(false);
    const [isClassFilterOpen, setIsClassFilterOpen] = useState(false);
    const bidangFilterRef = useRef<HTMLDivElement>(null);
    const classFilterRef = useRef<HTMLDivElement>(null);

    const handleSelectRole = (newRole: 'all' | UserRole) => {
        setRoleFilter(newRole);
        if (newRole !== 'student') {
            setSelectedBidang('all');
            setSelectedClass('all');
            setIsBidangFilterOpen(false);
            setIsClassFilterOpen(false);
        }
    };

    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            const target = event.target as Node;
            if (roleDropdownRef.current && !roleDropdownRef.current.contains(target)) {
                setIsRoleDropdownOpen(false);
            }
            if (bidangFilterRef.current && !bidangFilterRef.current.contains(target)) {
                setIsBidangFilterOpen(false);
            }
            if (classFilterRef.current && !classFilterRef.current.contains(target)) {
                setIsClassFilterOpen(false);
            }
        }
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    // Drawer state: unified right slide-over for detail, edit, and add
    const [drawerState, setDrawerState] = useState<{
        isOpen: boolean;
        mode: 'detail' | 'edit' | 'add';
        userId: string | null;
    }>({
        isOpen: false,
        mode: 'detail',
        userId: null,
    });

    // Form state (tanpa password pada form edit sesuai AF3.4)
    const [formData, setFormData] = useState({
        name: '',
        username: '',
        identifier: '',
        email: '',
        role: 'student' as UserRole,
        bidang_id: '',
        class: '',
        tarif_per_sesi: 350000,
        mitra: '',
        bank: '',
        no_rekening: '',
        status: 'active' as 'active' | 'inactive',
    });

    // Pilihan role diawal saat tambah user (AF3 / User Experience)
    const [addStep, setAddStep] = useState<'select_role' | 'fill_form'>('select_role');

    const [formError, setFormError] = useState<string | null>(null);
    const [isSaving, setIsSaving] = useState(false);

    // Toast feedback (Success & Error AF3)
    const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

    const showToast = (message: string, type: 'success' | 'error' = 'success') => {
        setToast({ message, type });
        setTimeout(() => setToast(null), 3200);
    };

    // AF3.5: Modal Konfirmasi Hapus Data
    const [deleteModal, setDeleteModal] = useState<{
        isOpen: boolean;
        userId: string;
        userName: string;
    }>({
        isOpen: false,
        userId: '',
        userName: '',
    });

    // AF3.6: Modal Bulk Import Data Siswa
    const [isImportModalOpen, setIsImportModalOpen] = useState(false);
    const [importFile, setImportFile] = useState<File | null>(null);
    const [isImporting, setIsImporting] = useState(false);
    const [importError, setImportError] = useState<string | null>(null);

    // Status error spesifik untuk masalah otentikasi (401 token hangus) atau otorisasi (403 bukan admin)
    const [authError, setAuthError] = useState<{
        status: number;
        title: string;
        message: string;
        actionLabel: string;
        actionUrl: string;
    } | null>(null);

    // Inisialisasi data murni dari userService & subjectService backend
    const loadInitialData = useCallback(async () => {
        try {
            setIsLoading(true);
            setAuthError(null);
            const [usersData, subjectsData] = await Promise.all([
                userService.getAll(),
                subjectService.getAll().catch(() => []),
            ]);
            setUsers(usersData);
            // Hanya gunakan bidang murni dari database (dtp_bidang_kompetensi)
            setSubjects(subjectsData || []);
        } catch (err: unknown) {
            if (err instanceof ApiValidationError) {
                if (err.status === 401) {
                    setAuthError({
                        status: 401,
                        title: 'Token Sesi Lama Hangus (401 Unauthorized)',
                        message: 'Database backend baru saja di-refresh sehingga token lama di browser Anda tidak lagi terdaftar pada tabel personal_access_tokens. Silakan Login Ulang dengan akun Admin untuk mendapatkan token baru.',
                        actionLabel: 'Login Ulang Sekarang',
                        actionUrl: '/login',
                    });
                } else if (err.status === 403) {
                    setAuthError({
                        status: 403,
                        title: 'Akses Ditolak: Batasan Role Admin (403 Forbidden)',
                        message: 'Endpoint GET /api/users diproteksi middleware role:admin. Jika Anda saat ini login menggunakan akun siswa1, pengajar1, atau guru_internal1, akun tersebut tidak memiliki hak akses untuk mengelola data user.',
                        actionLabel: 'Login Sebagai Akun Admin',
                        actionUrl: '/login',
                    });
                } else {
                    setAuthError({
                        status: err.status,
                        title: `Gagal Memuat Data Pengguna (${err.status})`,
                        message: err.message || 'Terjadi kesalahan saat memanggil API backend Laravel.',
                        actionLabel: 'Coba Lagi',
                        actionUrl: '#retry',
                    });
                }
            } else {
                setAuthError({
                    status: 0,
                    title: 'Tidak Dapat Terhubung ke Backend API',
                    message: 'Gagal menghubungi server backend Laravel di http://localhost:8000/api/users. Pastikan server Laravel sedang berjalan (php artisan serve).',
                    actionLabel: 'Coba Lagi',
                    actionUrl: '#retry',
                });
            }
            showToast('Gagal memuat data pengguna dari backend', 'error');
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        loadInitialData();
    }, [loadInitialData]);

    // Daftar opsi bidang kompetensi untuk filter kontekstual siswa
    const availableBidangs = useMemo(() => {
        const list: { id: string; name: string }[] = [];
        const seen = new Set<string>();

        // 1. Dari master data bidang_kompetensi
        subjects.forEach((s) => {
            if (s.name && !seen.has(s.name.toLowerCase())) {
                seen.add(s.name.toLowerCase());
                list.push({ id: s.id || s.name, name: s.name });
            }
        });

        // 2. Dari data pengguna siswa yang memiliki bidang khusus
        users
            .filter((u) => u.role === 'student')
            .forEach((u) => {
                const subName = u.subject || subjects.find((s) => s.id === u.bidang_id)?.name;
                if (subName && !seen.has(subName.toLowerCase())) {
                    seen.add(subName.toLowerCase());
                    list.push({ id: u.bidang_id || subName, name: subName });
                }
            });

        return list;
    }, [subjects, users]);

    // Daftar opsi kelas untuk filter kontekstual siswa
    const availableClasses = useMemo(() => {
        const set = new Set<string>();
        users
            .filter((u) => u.role === 'student')
            .forEach((u) => {
                const c = u.class || u.kelas;
                if (c && c.trim()) {
                    set.add(c.trim());
                }
            });
        return Array.from(set).sort();
    }, [users]);

    // Filter daftar pengguna berdasarkan search, role, dan filter kontekstual siswa
    const filteredUsers = users.filter((u) => {
        const query = searchQuery.toLowerCase();
        const matchSearch =
            (u.name || '').toLowerCase().includes(query) ||
            (u.username || '').toLowerCase().includes(query) ||
            (u.identifier || '').toLowerCase().includes(query) ||
            (u.email || '').toLowerCase().includes(query) ||
            ((u.subject || '').toLowerCase().includes(query)) ||
            ((u.class || u.kelas || '').toLowerCase().includes(query));

        const matchRole = roleFilter === 'all' || u.role === roleFilter;

        let matchBidang = true;
        let matchClass = true;

        if (roleFilter === 'student') {
            if (selectedBidang !== 'all') {
                const uBidangName = (u.subject || subjects.find((s) => s.id === u.bidang_id)?.name || '').toLowerCase();
                const targetBidang = selectedBidang.toLowerCase();
                matchBidang = u.bidang_id === selectedBidang || uBidangName === targetBidang;
            }
            if (selectedClass !== 'all') {
                const uClass = (u.class || u.kelas || '').toLowerCase();
                matchClass = uClass === selectedClass.toLowerCase();
            }
        }

        return matchSearch && matchRole && matchBidang && matchClass;
    });

    const activeUser = users.find((u) => u.id === drawerState.userId || u.id_user === drawerState.userId) || null;

    // Open detail mode in right slide-over drawer
    const handleOpenDetail = (user: AppUserDTO) => {
        setDrawerState({
            isOpen: true,
            mode: 'detail',
            userId: user.id,
        });
        setFormError(null);
    };

    // Open edit mode directly in right slide-over drawer
    const handleOpenEdit = (user: AppUserDTO, e?: React.MouseEvent) => {
        if (e) e.stopPropagation();
        const validBidangId = subjects.some((s) => s.id === user.bidang_id)
            ? (user.bidang_id || '')
            : (subjects.find((s) => s.name === user.subject)?.id || '');

        setFormData({
            name: user.name || user.nama_lengkap || '',
            username: user.username || '',
            identifier: user.identifier && user.identifier !== '-' ? user.identifier : (user.username || ''),
            email: user.email || `${user.username || 'user'}@dtp.sch.id`,
            role: user.role || 'student',
            bidang_id: validBidangId,
            class: user.class || user.kelas || 'XI DTP 1',
            tarif_per_sesi: user.tarif_per_sesi || 350000,
            mitra: user.mitra || '',
            bank: user.bank || '',
            no_rekening: user.no_rekening || '',
            status: user.status || 'active',
        });
        setFormError(null);
        setDrawerState({
            isOpen: true,
            mode: 'edit',
            userId: user.id || user.id_user || null,
        });
    };

    // Switch from detail mode to edit mode inside the right drawer
    const handleSwitchToEdit = () => {
        if (!activeUser) return;
        const validBidangId = subjects.some((s) => s.id === activeUser.bidang_id)
            ? (activeUser.bidang_id || '')
            : (subjects.find((s) => s.name === activeUser.subject)?.id || '');

        setFormData({
            name: activeUser.name || activeUser.nama_lengkap || '',
            username: activeUser.username || '',
            identifier: activeUser.identifier && activeUser.identifier !== '-' ? activeUser.identifier : (activeUser.username || ''),
            email: activeUser.email || `${activeUser.username || 'user'}@dtp.sch.id`,
            role: activeUser.role || 'student',
            bidang_id: validBidangId,
            class: activeUser.class || activeUser.kelas || 'XI DTP 1',
            tarif_per_sesi: activeUser.tarif_per_sesi || 350000,
            mitra: activeUser.mitra || '',
            bank: activeUser.bank || '',
            no_rekening: activeUser.no_rekening || '',
            status: activeUser.status || 'active',
        });
        setFormError(null);
        setDrawerState((prev) => ({ ...prev, mode: 'edit' }));
    };

    // Cancel edit: return to detail mode if user was being viewed, or close drawer
    const handleCancelEdit = () => {
        setFormError(null);
        if (drawerState.userId) {
            setDrawerState((prev) => ({ ...prev, mode: 'detail' }));
        } else {
            handleCloseDrawer();
        }
    };

    // Open add mode in right slide-over drawer: pilih role di awal
    const handleOpenAdd = () => {
        setAddStep('select_role');
        setFormData({
            name: '',
            username: '',
            identifier: '',
            email: '',
            role: 'student',
            bidang_id: subjects[0]?.id || '',
            class: 'XI DTP 1',
            tarif_per_sesi: 350000,
            mitra: '',
            bank: '',
            no_rekening: '',
            status: 'active',
        });
        setFormError(null);
        setDrawerState({
            isOpen: true,
            mode: 'add',
            userId: null,
        });
    };

    const handleSelectRoleForAdd = (chosenRole: UserRole) => {
        setFormData((prev) => ({
            ...prev,
            role: chosenRole,
            class: chosenRole === 'student' ? (prev.class || 'XI DTP 1') : '',
            bidang_id: chosenRole === 'student' ? (prev.bidang_id || subjects[0]?.id || '') : prev.bidang_id,
            tarif_per_sesi: chosenRole === 'industry_mentor' ? (prev.tarif_per_sesi || 350000) : prev.tarif_per_sesi,
            mitra: chosenRole === 'industry_mentor' ? prev.mitra : '',
            bank: chosenRole === 'industry_mentor' ? prev.bank : '',
            no_rekening: chosenRole === 'industry_mentor' ? prev.no_rekening : '',
        }));
        setAddStep('fill_form');
        setFormError(null);
    };

    const handleCloseDrawer = () => {
        setDrawerState({
            isOpen: false,
            mode: 'detail',
            userId: null,
        });
        setFormError(null);
    };

    /**
     * AF3.2, AF3.3, AF3.4: Validasi & Simpan Perubahan / Tambah Pengguna
     */
    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        if (isSaving) return;
        setFormError(null);

        const trimmedName = formData.name.trim();
        const trimmedUsername = formData.username.trim().toLowerCase();
        const trimmedIdentifier = formData.identifier.trim();
        const trimmedEmail = formData.email.trim();
        const selectedRole = formData.role;

        // Validasi field spesifik per input (tidak ada fallback otomatis ke username)
        if (!trimmedName) {
            const err = 'Nama lengkap pengguna wajib diisi';
            setFormError(err);
            showToast(err, 'error');
            return;
        }

        if (!trimmedUsername) {
            const err = 'Username pengguna wajib diisi';
            setFormError(err);
            showToast(err, 'error');
            return;
        }

        if (!trimmedIdentifier) {
            const err = 'Nomor Induk / NIM wajib diisi';
            setFormError(err);
            showToast(err, 'error');
            return;
        }

        if (!/^\d+$/.test(trimmedIdentifier)) {
            const err = 'Nomor Induk / NIM hanya boleh berisi angka (tidak boleh huruf)';
            setFormError(err);
            showToast(err, 'error');
            return;
        }

        if (!trimmedEmail) {
            const err = 'Email akun wajib diisi';
            setFormError(err);
            showToast(err, 'error');
            return;
        }

        if (!selectedRole) {
            const err = 'Role akun wajib dipilih';
            setFormError(err);
            showToast(err, 'error');
            return;
        }

        // Khusus Siswa: jika database sudah ada bidang, wajib pilih bidang
        if (selectedRole === 'student' && subjects.length > 0 && !formData.bidang_id) {
            const err = 'Bidang keahlian wajib dipilih untuk siswa';
            setFormError(err);
            showToast(err, 'error');
            return;
        }

        // Target ID user yang sedang diedit (jika mode edit)
        const currentTargetId = drawerState.userId || activeUser?.id || activeUser?.id_user;

        // AF3.3 (Username Duplikat): Jika username terdaftar pada user lain
        const isDuplicateUsername = users.some(
            (u) =>
                (u.username || '').trim().toLowerCase() === trimmedUsername &&
                (drawerState.mode === 'edit'
                    ? u.id !== currentTargetId &&
                      u.id_user !== currentTargetId &&
                      u.id !== activeUser?.id &&
                      u.id_user !== activeUser?.id &&
                      u.id !== activeUser?.id_user &&
                      u.id_user !== activeUser?.id_user
                    : true)
        );

        if (isDuplicateUsername) {
            const err = 'Username sudah digunakan';
            setFormError(err);
            showToast(err, 'error');
            return;
        }

        const selectedSub = subjects.find((s) => s.id === formData.bidang_id);
        const isStudent = selectedRole === 'student';
        const isTeacher = selectedRole === 'internal_mentor' || selectedRole === 'industry_mentor';
        const isIndustry = selectedRole === 'industry_mentor';

        const payload = {
            name: trimmedName,
            nama_lengkap: trimmedName,
            username: trimmedUsername,
            identifier: trimmedIdentifier,
            email: trimmedEmail,
            role: selectedRole,
            // Siswa, pengajar internal, dan pengajar industri dapat memiliki bidang keahlian
            bidang_id: (isStudent || isTeacher) ? (formData.bidang_id || null) : null,
            subject: (isStudent || isTeacher) ? (selectedSub?.name || '') : undefined,
            class: isStudent ? (formData.class.trim() || 'XI DTP 1') : undefined,
            kelas: isStudent ? (formData.class.trim() || 'XI DTP 1') : undefined,
            // Guru industri memiliki tarif_per_sesi, mitra, bank, nomor rekening
            tarif_per_sesi: isIndustry ? Number(formData.tarif_per_sesi || 0) : undefined,
            mitra: isIndustry ? (formData.mitra.trim() || undefined) : undefined,
            bank: isIndustry ? (formData.bank.trim() || undefined) : undefined,
            no_rekening: isIndustry ? (formData.no_rekening.trim() || undefined) : undefined,
            status: formData.status,
            avatar: getSafeAvatarUrl(trimmedName),
        };

        try {
            setIsSaving(true);
            if (drawerState.mode === 'edit') {
                const targetId = currentTargetId;
                if (!targetId) throw new Error('ID pengguna tidak ditemukan');
                const updated = await userService.update(targetId, payload);
                setUsers((prev) =>
                    prev.map((u) =>
                        u.id === targetId || u.id_user === targetId ? updated : u
                    )
                );
                showToast('Data Berhasil Disimpan', 'success');
                setDrawerState({
                    isOpen: true,
                    mode: 'detail',
                    userId: updated.id,
                });
            } else if (drawerState.mode === 'add') {
                const created = await userService.create(payload);
                setUsers((prev) => [created, ...prev]);
                showToast('Data Berhasil Disimpan', 'success');
                setDrawerState({
                    isOpen: true,
                    mode: 'detail',
                    userId: created.id,
                });
            }
        } catch (err: unknown) {
            const msg = (err instanceof Error ? err.message : '') || 'Terjadi kesalahan saat menyimpan data pengguna';
            setFormError(msg);
            showToast(msg, 'error');
        } finally {
            setIsSaving(false);
        }
    };

    /**
     * AF3.5 (Hapus Data):
     * 1. Admin mengklik "Hapus".
     * 2. Konfirmasi hapus "Yakin ingin menghapus pengguna ini?".
     * 3. Jika "Ya" -> Data dihapus -> Pesan "Data Berhasil Dihapus".
     * 4. Jika "Tidak" -> Batal.
     */
    const handlePromptDelete = (id: string, name: string, e?: React.MouseEvent) => {
        if (e) e.stopPropagation();
        setDeleteModal({
            isOpen: true,
            userId: id,
            userName: name,
        });
    };

    const handleConfirmDelete = async () => {
        if (!deleteModal.userId) return;
        const targetId = deleteModal.userId;
        try {
            await userService.delete(targetId);
            setUsers((prev) => prev.filter((u) => u.id !== targetId && u.id_user !== targetId));
            if (drawerState.userId === targetId) {
                handleCloseDrawer();
            }
            showToast('Data Berhasil Dihapus', 'success');
        } catch (err: unknown) {
            const msg = (err instanceof Error ? err.message : '') || 'Gagal menghapus pengguna';
            showToast(msg, 'error');
        } finally {
            setDeleteModal({ isOpen: false, userId: '', userName: '' });
        }
    };

    const handleCancelDelete = () => {
        setDeleteModal({ isOpen: false, userId: '', userName: '' });
    };

    /**
     * AF3.6 (Bulk Import Data Siswa):
     * 1. Admin memilih opsi "Import Excel/CSV".
     * 2. Sistem menampilkan template dan form upload berkas.
     * 3. Admin mengunggah berkas Excel/CSV berisi data siswa.
     * 4. Sistem memvalidasi isi berkas dan meng-generate akun secara otomatis beserta pemetaan bidangnya.
     * 5. Sistem menampilkan pesan "Berhasil mengimpor X data siswa".
     */
    const handleDownloadTemplate = () => {
        const csvContent = userService.generateCsvTemplate();
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', 'template_import_siswa_dtp.csv');
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setImportError(null);
        if (e.target.files && e.target.files[0]) {
            setImportFile(e.target.files[0]);
        }
    };

    const handleExecuteImport = async () => {
        if (!importFile) {
            setImportError('Silakan pilih berkas Excel/CSV terlebih dahulu.');
            return;
        }

        try {
            setIsImporting(true);
            setImportError(null);

            const fileText = await importFile.text();
            const result = await userService.importCsv(fileText);

            // Perbarui state pengguna
            const freshUsers = await userService.getAll();
            setUsers(freshUsers);

            setIsImportModalOpen(false);
            setImportFile(null);
            showToast(`Berhasil mengimpor ${result.importedCount} data siswa`, 'success');
        } catch (err: unknown) {
            const msg = (err instanceof Error ? err.message : '') || 'Gagal memproses berkas import. Pastikan format CSV valid.';
            setImportError(msg);
            showToast(msg, 'error');
        } finally {
            setIsImporting(false);
        }
    };

    const roleCounts = {
        all: users.length,
        admin: users.filter((u) => u.role === 'admin').length,
        internal_mentor: users.filter((u) => u.role === 'internal_mentor').length,
        industry_mentor: users.filter((u) => u.role === 'industry_mentor').length,
        student: users.filter((u) => u.role === 'student').length,
    };

    return (
        <div className="w-full space-y-4 pb-12">
            {/* TOAST FEEDBACK (Success & Error AF3) */}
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

            {/* TOP HEADER: Flat & Seamless (No boxed card) */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
                <div>
                    <div className="flex items-center gap-2.5">
                        <h1 className="text-2xl sm:text-3xl font-extrabold text-neutral-900 tracking-tight">
                            Kelola Pengguna Sistem DTP
                        </h1>
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-neutral-100 text-neutral-600 font-mono">
                            {users.length} Akun
                        </span>
                    </div>
                    <p className="text-xs sm:text-sm text-neutral-500 mt-0.5">
                        Manajemen akun administrator, guru internal, mentor industri, dan siswa DTP SMK Telkom Sidoarjo.
                    </p>
                </div>

                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 self-start sm:self-auto shrink-0">
                    <button
                        type="button"
                        onClick={loadInitialData}
                        disabled={isLoading}
                        className="inline-flex items-center justify-center h-8.5 sm:h-9 px-3 bg-white hover:bg-neutral-50 text-neutral-600 border border-neutral-200/90 font-semibold text-xs rounded-xl shadow-2xs transition-all cursor-pointer shrink-0 disabled:opacity-50"
                        title="Segarkan data dari backend"
                    >
                        <RotateCcw className={clsx("h-3.5 w-3.5", isLoading && "animate-spin", "sm:mr-1.5")} />
                        <span className="hidden sm:inline">Segarkan</span>
                    </button>

                    {/* AF3.6: Tombol Bulk Import Data Siswa */}
                    <button
                        type="button"
                        onClick={() => {
                            setIsImportModalOpen(true);
                            setImportError(null);
                            setImportFile(null);
                        }}
                        className="inline-flex items-center justify-center gap-1.5 h-8.5 sm:h-9 px-3 sm:px-3.5 bg-white hover:bg-neutral-50 hover:border-neutral-300 active:scale-[0.98] text-neutral-700 border border-neutral-200/90 font-semibold text-xs rounded-xl shadow-2xs transition-all cursor-pointer shrink-0"
                        title="Import Siswa dari Excel/CSV"
                    >
                        <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                        <span className="hidden xs:inline">Import CSV</span>
                        <span className="xs:hidden">Import</span>
                    </button>

                    <button
                        type="button"
                        onClick={handleOpenAdd}
                        className="inline-flex items-center justify-center gap-1.5 h-8.5 sm:h-9 px-3.5 sm:px-4 bg-[#D6001C] hover:bg-[#A30015] active:scale-[0.98] text-white font-semibold text-xs rounded-xl shadow-2xs transition-all cursor-pointer shrink-0"
                    >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Tambah User</span>
                    </button>
                </div>
            </div>

            {/* TOP KPI METRICS: EDGE-TO-EDGE FLAT STRIP (NO LEFT-RIGHT GAP, NON-CLICKABLE, DARKER TEXT) */}
            <div className="-mx-4 sm:-mx-6 lg:-mx-7 2xl:-mx-9 px-4 sm:px-6 lg:px-7 2xl:px-9 border-y border-neutral-200/80 bg-white py-4 my-2">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-y-4 gap-x-6 divide-y sm:divide-y-0 sm:divide-x divide-neutral-200">
                    <div className="sm:px-4 first:sm:pl-0 select-none">
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-neutral-800 uppercase tracking-wider block">Total Akun</span>
                            <Users className="w-4 h-4 text-neutral-600 shrink-0" />
                        </div>
                        <div className="mt-1">
                            <span className="text-2xl sm:text-3xl font-bold font-mono text-neutral-900 tracking-tight">{roleCounts.all}</span>
                            <span className="text-xs text-neutral-700 ml-1.5 font-medium">Pengguna</span>
                        </div>
                        <p className="text-[11px] text-neutral-600 mt-0.5">Terdaftar di sistem DTP</p>
                    </div>

                    <div className="sm:px-4 pt-3 sm:pt-0 select-none">
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-neutral-800 uppercase tracking-wider block">Guru Internal</span>
                            <UserCheck className="w-4 h-4 text-neutral-600 shrink-0" />
                        </div>
                        <div className="mt-1">
                            <span className="text-2xl sm:text-3xl font-bold font-mono text-neutral-900 tracking-tight">{roleCounts.internal_mentor}</span>
                            <span className="text-xs text-neutral-700 ml-1.5 font-medium">Pengajar</span>
                        </div>
                        <p className="text-[11px] text-neutral-600 mt-0.5">Guru kejuruan internal</p>
                    </div>

                    <div className="sm:px-4 pt-3 sm:pt-0 select-none">
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-neutral-800 uppercase tracking-wider block">Mentor Industri</span>
                            <Shield className="w-4 h-4 text-neutral-600 shrink-0" />
                        </div>
                        <div className="mt-1">
                            <span className="text-2xl sm:text-3xl font-bold font-mono text-neutral-900 tracking-tight">{roleCounts.industry_mentor}</span>
                            <span className="text-xs text-neutral-700 ml-1.5 font-medium">Mentor</span>
                        </div>
                        <p className="text-[11px] text-neutral-600 mt-0.5">Praktisi mitra DTP</p>
                    </div>

                    <div className="sm:px-4 pt-3 sm:pt-0 select-none">
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-neutral-800 uppercase tracking-wider block">Siswa DTP</span>
                            <User className="w-4 h-4 text-neutral-600 shrink-0" />
                        </div>
                        <div className="mt-1">
                            <span className="text-2xl sm:text-3xl font-bold font-mono text-neutral-900 tracking-tight">{roleCounts.student}</span>
                            <span className="text-xs text-neutral-700 ml-1.5 font-medium">Siswa</span>
                        </div>
                        <p className="text-[11px] text-neutral-600 mt-0.5">Peserta peminatan DTP</p>
                    </div>
                </div>
            </div>

            {/* ALERT JIKA ADA KENDALA TOKEN HANGUS (401) ATAU ROLE BUKAN ADMIN (403) */}
            {authError && (
                <div className="bg-red-50/90 border border-red-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs animate-in fade-in duration-200 shadow-2xs">
                    <div className="flex items-start gap-3 min-w-0">
                        <div className="h-8 w-8 rounded-full bg-red-100 text-[#D6001C] flex items-center justify-center shrink-0 mt-0.5 border border-red-200">
                            <AlertCircle className="h-4 w-4" />
                        </div>
                        <div className="space-y-1">
                            <h4 className="font-bold text-red-900 text-sm">{authError.title}</h4>
                            <p className="text-red-700 leading-relaxed max-w-3xl">
                                {authError.message}
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                        {authError.actionUrl === '#retry' ? (
                            <button
                                type="button"
                                onClick={loadInitialData}
                                className="px-4 py-2 bg-neutral-900 hover:bg-black text-white font-semibold rounded-xl text-xs shadow-2xs transition-all cursor-pointer"
                            >
                                {authError.actionLabel}
                            </button>
                        ) : (
                            <Link
                                href={authError.actionUrl}
                                className="px-4 py-2 bg-[#D6001C] hover:bg-[#A30015] text-white font-semibold rounded-xl text-xs shadow-2xs transition-all cursor-pointer inline-flex items-center gap-1.5"
                            >
                                <span>{authError.actionLabel}</span>
                                <ArrowRight className="h-3.5 w-3.5" />
                            </Link>
                        )}
                    </div>
                </div>
            )}

            {/* -- SEARCH & FILTER BAR: Flush Edge-to-Edge, Sejajar, Ringkas, Hemat Ruang & Modern (Sama seperti Menu Lain) -- */}
            <div className="-mx-4 sm:-mx-6 lg:-mx-7 2xl:-mx-9 border-b border-neutral-200/80 bg-white flex items-stretch justify-between !mt-0">
                {/* Left: Input Pencarian Luas & Lapang (Flex-1) + Contextual Filter Siswa (Opsi 1) */}
                <div className="relative flex-1 min-w-0 flex items-center pl-4 sm:pl-6 lg:pl-7 2xl:pl-9 pr-2 sm:pr-3 py-2 sm:py-2.5 gap-2">
                    <div className="relative flex-1 min-w-0 flex items-center">
                        <Search className="h-3.5 w-3.5 text-neutral-400 shrink-0 pointer-events-none" />
                        <input
                            type="text"
                            placeholder={roleFilter === 'student' ? 'Cari siswa, NIS, kelas, atau bidang...' : 'Cari pengguna, nama, username, NIP, email...'}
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

                    {/* CONTEXTUAL FILTERS FOR SISWA (Opsi 1): Hanya muncul saat tab Siswa aktif */}
                    {roleFilter === 'student' && (
                        <div className="flex items-center gap-1.5 shrink-0 animate-in fade-in duration-150">
                            {/* Filter Bidang Keahlian */}
                            <div className="relative shrink-0" ref={bidangFilterRef}>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setIsBidangFilterOpen((prev) => !prev);
                                        setIsClassFilterOpen(false);
                                    }}
                                    className={clsx(
                                        'h-7 sm:h-8 px-2 sm:px-2.5 rounded-lg border text-xs font-semibold flex items-center gap-1 sm:gap-1.5 transition-colors cursor-pointer',
                                        selectedBidang !== 'all'
                                            ? 'bg-neutral-900 text-white border-neutral-900 shadow-2xs'
                                            : 'bg-neutral-50 hover:bg-neutral-100 text-neutral-700 border-neutral-200/90 hover:text-black'
                                    )}
                                >
                                    <span className="truncate max-w-[75px] sm:max-w-[120px]">
                                        {selectedBidang === 'all'
                                            ? 'Semua Bidang'
                                            : availableBidangs.find((b) => b.name === selectedBidang || b.id === selectedBidang)?.name || selectedBidang}
                                    </span>
                                    <ChevronDown
                                        className={clsx(
                                            'h-3 w-3 transition-transform duration-150 shrink-0',
                                            isBidangFilterOpen && 'rotate-180',
                                            selectedBidang !== 'all' ? 'text-white/80' : 'text-neutral-400'
                                        )}
                                    />
                                </button>

                                {isBidangFilterOpen && (
                                    <div className="absolute right-0 sm:right-auto sm:left-0 top-full mt-1.5 w-52 bg-white border border-neutral-200 rounded-xl shadow-lg py-1 z-40 animate-in fade-in zoom-in-95 duration-100">
                                        <div className="px-3 py-1.5 text-[10px] font-semibold text-neutral-400 uppercase tracking-wider border-b border-neutral-100">
                                            Filter Bidang Siswa
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setSelectedBidang('all');
                                                setIsBidangFilterOpen(false);
                                            }}
                                            className={clsx(
                                                'w-full px-3 py-2 text-left text-xs flex items-center justify-between hover:bg-neutral-50 transition-colors cursor-pointer',
                                                selectedBidang === 'all' ? 'text-[#D6001C] font-semibold bg-red-50/40' : 'text-neutral-700'
                                            )}
                                        >
                                            <span>Semua Bidang</span>
                                            <span className="text-[10px] font-mono text-neutral-400 font-bold">
                                                {roleCounts.student}
                                            </span>
                                        </button>
                                        {availableBidangs.map((b) => {
                                            const isSelected = selectedBidang === b.id || selectedBidang === b.name;
                                            const count = users.filter(
                                                (u) => u.role === 'student' && (u.bidang_id === b.id || u.subject === b.name)
                                            ).length;
                                            return (
                                                <button
                                                    key={b.id}
                                                    type="button"
                                                    onClick={() => {
                                                        setSelectedBidang(b.name);
                                                        setIsBidangFilterOpen(false);
                                                    }}
                                                    className={clsx(
                                                        'w-full px-3 py-2 text-left text-xs flex items-center justify-between hover:bg-neutral-50 transition-colors cursor-pointer',
                                                        isSelected ? 'text-[#D6001C] font-semibold bg-red-50/40' : 'text-neutral-700'
                                                    )}
                                                >
                                                    <span className="truncate pr-2">{b.name}</span>
                                                    <span
                                                        className={clsx(
                                                            'text-[10px] font-mono px-1.5 py-0.2 rounded font-bold shrink-0',
                                                            isSelected ? 'bg-red-100 text-[#D6001C]' : 'bg-neutral-100 text-neutral-500'
                                                        )}
                                                    >
                                                        {count}
                                                    </span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>

                            {/* Filter Kelas Siswa (Ditampilkan di desktop jika terdapat data kelas) */}
                            {availableClasses.length > 0 && (
                                <div className="hidden sm:block relative shrink-0" ref={classFilterRef}>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setIsClassFilterOpen((prev) => !prev);
                                            setIsBidangFilterOpen(false);
                                        }}
                                        className={clsx(
                                            'h-7 sm:h-8 px-2 sm:px-2.5 rounded-lg border text-xs font-semibold flex items-center gap-1 sm:gap-1.5 transition-colors cursor-pointer',
                                            selectedClass !== 'all'
                                                ? 'bg-neutral-900 text-white border-neutral-900 shadow-2xs'
                                                : 'bg-neutral-50 hover:bg-neutral-100 text-neutral-700 border-neutral-200/90 hover:text-black'
                                        )}
                                    >
                                        <span className="truncate max-w-[70px] sm:max-w-[100px]">
                                            {selectedClass === 'all' ? 'Semua Kelas' : selectedClass}
                                        </span>
                                        <ChevronDown
                                            className={clsx(
                                                'h-3 w-3 transition-transform duration-150 shrink-0',
                                                isClassFilterOpen && 'rotate-180',
                                                selectedClass !== 'all' ? 'text-white/80' : 'text-neutral-400'
                                            )}
                                        />
                                    </button>

                                    {isClassFilterOpen && (
                                        <div className="absolute right-0 sm:right-auto sm:left-0 top-full mt-1.5 w-44 bg-white border border-neutral-200 rounded-xl shadow-lg py-1 z-40 animate-in fade-in zoom-in-95 duration-100">
                                            <div className="px-3 py-1.5 text-[10px] font-semibold text-neutral-400 uppercase tracking-wider border-b border-neutral-100">
                                                Filter Kelas Siswa
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setSelectedClass('all');
                                                    setIsClassFilterOpen(false);
                                                }}
                                                className={clsx(
                                                    'w-full px-3 py-2 text-left text-xs flex items-center justify-between hover:bg-neutral-50 transition-colors cursor-pointer',
                                                    selectedClass === 'all' ? 'text-[#D6001C] font-semibold bg-red-50/40' : 'text-neutral-700'
                                                )}
                                            >
                                                <span>Semua Kelas</span>
                                                <span className="text-[10px] font-mono text-neutral-400 font-bold">
                                                    {roleCounts.student}
                                                </span>
                                            </button>
                                            {availableClasses.map((clsName) => {
                                                const isSelected = selectedClass === clsName;
                                                const count = users.filter(
                                                    (u) => u.role === 'student' && (u.class === clsName || u.kelas === clsName)
                                                ).length;
                                                return (
                                                    <button
                                                        key={clsName}
                                                        type="button"
                                                        onClick={() => {
                                                            setSelectedClass(clsName);
                                                            setIsClassFilterOpen(false);
                                                        }}
                                                        className={clsx(
                                                            'w-full px-3 py-2 text-left text-xs flex items-center justify-between hover:bg-neutral-50 transition-colors cursor-pointer',
                                                            isSelected ? 'text-[#D6001C] font-semibold bg-red-50/40' : 'text-neutral-700'
                                                        )}
                                                    >
                                                        <span>{clsName}</span>
                                                        <span
                                                            className={clsx(
                                                                'text-[10px] font-mono px-1.5 py-0.2 rounded font-bold shrink-0',
                                                                isSelected ? 'bg-red-100 text-[#D6001C]' : 'bg-neutral-100 text-neutral-500'
                                                            )}
                                                        >
                                                            {count}
                                                        </span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Tombol Reset Filter Siswa jika salah satu filter aktif */}
                            {(selectedBidang !== 'all' || selectedClass !== 'all') && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSelectedBidang('all');
                                        setSelectedClass('all');
                                    }}
                                    className="p-1 sm:p-1.5 text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 rounded-lg cursor-pointer transition-colors shrink-0"
                                    title="Reset filter siswa"
                                >
                                    <X className="h-3.5 w-3.5" />
                                </button>
                            )}
                        </div>
                    )}
                </div>

                {/* 1. DESKTOP ONLY: Seamless Integrated Role Filter (Tanpa jarak atas, bawah, kanan — menyatu dengan border) */}
                <div className="hidden md:flex items-stretch border-l border-neutral-200/80 shrink-0">
                    {[
                        { key: 'all' as const, label: 'Semua' },
                        { key: 'admin' as const, label: 'Admin' },
                        { key: 'internal_mentor' as const, label: 'Guru Internal' },
                        { key: 'industry_mentor' as const, label: 'Mentor Industri' },
                        { key: 'student' as const, label: 'Siswa' },
                    ].map((tab) => {
                        const isSelected = roleFilter === tab.key;
                        return (
                            <button
                                key={tab.key}
                                type="button"
                                onClick={() => handleSelectRole(tab.key)}
                                className={clsx(
                                    'px-3.5 lg:px-4 text-xs font-semibold whitespace-nowrap transition-all cursor-pointer relative shrink-0 flex items-center gap-1.5 focus:outline-none',
                                    isSelected
                                        ? 'text-neutral-900 bg-white after:absolute after:bottom-0 after:left-0 after:right-0 after:h-0.5 after:bg-[#D6001C]'
                                        : 'text-neutral-500 hover:text-neutral-900 hover:bg-neutral-50/70'
                                )}
                            >
                                <span>{tab.label}</span>
                                <span
                                    className={clsx(
                                        'text-[10px] font-mono font-bold px-1.5 py-0.2 rounded-full transition-colors',
                                        isSelected ? 'bg-neutral-900 text-white' : 'bg-neutral-100 text-neutral-600'
                                    )}
                                >
                                    {roleCounts[tab.key]}
                                </span>
                            </button>
                        );
                    })}
                </div>

                {/* 2. MOBILE ONLY: Compact Role Dropdown (Hemat Ruang & Sejajar) */}
                <div className="md:hidden flex items-center pr-4 sm:pr-6 py-2 shrink-0" ref={roleDropdownRef}>
                    <button
                        type="button"
                        onClick={() => setIsRoleDropdownOpen((prev) => !prev)}
                        className={clsx(
                            'h-8 px-2.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer',
                            roleFilter !== 'all'
                                ? 'bg-neutral-900 text-white border-neutral-900'
                                : 'bg-white text-neutral-700 border-neutral-200/90 hover:bg-neutral-50 hover:text-black'
                        )}
                    >
                        <SlidersHorizontal className={clsx('h-3.5 w-3.5', roleFilter !== 'all' ? 'text-white' : 'text-neutral-500')} />
                        <span className="truncate max-w-[85px]">
                            {roleFilter === 'all' ? 'Semua Role' : ROLE_LABELS[roleFilter]}
                        </span>
                        <span className={clsx(
                            'font-mono text-[10px] px-1.5 py-0.2 rounded-full font-bold',
                            roleFilter !== 'all' ? 'bg-white/20 text-white' : 'bg-neutral-100 text-neutral-600'
                        )}>
                            {roleCounts[roleFilter]}
                        </span>
                        <ChevronDown className={clsx(
                            'h-3 w-3 transition-transform duration-150',
                            isRoleDropdownOpen && 'rotate-180',
                            roleFilter !== 'all' ? 'text-white/80' : 'text-neutral-400'
                        )} />
                    </button>

                    {isRoleDropdownOpen && (
                        <div className="absolute right-4 sm:right-6 top-full mt-1.5 w-56 bg-white border border-neutral-200 rounded-xl shadow-lg py-1 z-40 animate-in fade-in zoom-in-95 duration-100">
                            <div className="px-3 py-1.5 text-[10px] font-semibold text-neutral-400 uppercase tracking-wider border-b border-neutral-100">
                                Filter Role Pengguna
                            </div>
                            {[
                                { key: 'all' as const, label: 'Semua Role' },
                                { key: 'admin' as const, label: 'Admin' },
                                { key: 'internal_mentor' as const, label: 'Guru Internal' },
                                { key: 'industry_mentor' as const, label: 'Mentor Industri' },
                                { key: 'student' as const, label: 'Siswa' },
                            ].map((tab) => {
                                const isSelected = roleFilter === tab.key;
                                return (
                                    <button
                                        key={tab.key}
                                        type="button"
                                        onClick={() => {
                                            handleSelectRole(tab.key);
                                            setIsRoleDropdownOpen(false);
                                        }}
                                        className={clsx(
                                            'w-full px-3 py-2 text-left text-xs flex items-center justify-between hover:bg-neutral-50 transition-colors cursor-pointer',
                                            isSelected ? 'text-[#D6001C] font-semibold bg-red-50/40' : 'text-neutral-700'
                                        )}
                                    >
                                        <span>{tab.label}</span>
                                        <span className={clsx(
                                            'text-[10px] font-mono px-1.5 py-0.2 rounded font-bold',
                                            isSelected ? 'bg-red-100 text-[#D6001C]' : 'bg-neutral-100 text-neutral-500'
                                        )}>
                                            {roleCounts[tab.key]}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>
            </div>

            {/* 1. DESKTOP VIEW: SEAMLESS MASTER TABLE (Edge-to-Edge without boxed card) */}
            <div className="hidden md:block -mx-4 sm:-mx-6 lg:-mx-7 2xl:-mx-9 overflow-x-auto border-b border-neutral-200/80 bg-white">
                <table className="w-full text-left border-collapse text-xs">
                    <thead>
                        <tr className="border-b border-neutral-200 text-xs font-bold text-neutral-500 uppercase tracking-wider bg-neutral-50/70">
                            <th className="py-3.5 lg:py-4 pl-4 sm:pl-6 lg:pl-7 2xl:pl-9 pr-3.5 w-64">Pengguna</th>
                            <th className="py-3.5 lg:py-4 px-3 lg:px-4 w-44">Nomor Induk / NIM</th>
                            <th className="py-3.5 lg:py-4 px-3 lg:px-4 w-40">Role</th>
                            <th className="py-3.5 lg:py-4 px-3 lg:px-4">Bidang / Keterangan</th>
                            <th className="py-3.5 lg:py-4 px-3 lg:px-4 w-32 text-center">Status</th>
                            <th className="py-3.5 lg:py-4 pr-4 sm:pr-6 lg:pr-7 2xl:pr-9 pl-3.5 text-right w-28">Aksi</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-200/70">
                            {isLoading ? (
                                <tr>
                                    <td colSpan={6} className="py-12 text-center text-neutral-400">
                                        <div className="flex items-center justify-center gap-2">
                                            <Loader2 className="h-4 w-4 animate-spin text-red-600" />
                                            <span>Memuat data pengguna...</span>
                                        </div>
                                    </td>
                                </tr>
                            ) : users.length === 0 ? (
                                /* Jika terdapat kendala Auth (401 token hangus atau 403 bukan admin) */
                                authError ? (
                                    <tr>
                                        <td colSpan={6} className="py-16 text-center">
                                            <div className="flex flex-col items-center justify-center max-w-md mx-auto px-4">
                                                <div className="h-12 w-12 rounded-full bg-red-50 text-[#D6001C] flex items-center justify-center mb-3 border border-red-200 shadow-2xs">
                                                    <AlertCircle className="h-6 w-6" />
                                                </div>
                                                <p className="text-sm font-bold text-neutral-900">
                                                    {authError.title}
                                                </p>
                                                <p className="text-xs text-neutral-500 mt-1 leading-relaxed">
                                                    {authError.message}
                                                </p>
                                                <div className="flex items-center gap-2 mt-4">
                                                    {authError.actionUrl === '#retry' ? (
                                                        <button
                                                            type="button"
                                                            onClick={loadInitialData}
                                                            className="px-4 py-2 bg-neutral-900 hover:bg-black text-white font-semibold rounded-xl text-xs shadow-2xs cursor-pointer"
                                                        >
                                                            {authError.actionLabel}
                                                        </button>
                                                    ) : (
                                                        <Link
                                                            href={authError.actionUrl}
                                                            className="px-4 py-2 bg-[#D6001C] hover:bg-[#A30015] text-white font-semibold rounded-xl text-xs shadow-2xs cursor-pointer inline-flex items-center gap-1.5"
                                                        >
                                                            <span>{authError.actionLabel}</span>
                                                            <ArrowRight className="h-3.5 w-3.5" />
                                                        </Link>
                                                    )}
                                                </div>
                                            </div>
                                        </td>
                                    </tr>
                                ) : (
                                    /* AF3.1 (Data Kosong): Jika tabel kosong */
                                    <tr>
                                        <td colSpan={6} className="py-16 text-center">
                                            <div className="flex flex-col items-center justify-center max-w-sm mx-auto px-4">
                                                <div className="h-12 w-12 rounded-full bg-neutral-100 flex items-center justify-center text-neutral-400 mb-3">
                                                    <Users className="h-6 w-6" />
                                                </div>
                                                <p className="text-sm font-semibold text-neutral-800">
                                                    Data belum ada, silakan tambahkan data pengguna
                                                </p>
                                                <p className="text-xs text-neutral-500 mt-1 leading-relaxed">
                                                    Gunakan tombol &ldquo;Tambah User&rdquo; untuk menambahkan manual atau &ldquo;Import Excel/CSV&rdquo; untuk impor massal.
                                                </p>
                                                <div className="flex items-center gap-2 mt-4">
                                                    <button
                                                        type="button"
                                                        onClick={handleOpenAdd}
                                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#D6001C] hover:bg-[#A30015] text-white rounded-lg text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                                                    >
                                                        <Plus className="h-3.5 w-3.5" />
                                                        <span>Tambah Pengguna</span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setIsImportModalOpen(true)}
                                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-neutral-300 hover:bg-neutral-50 text-neutral-700 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                                                    >
                                                        <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                                                        <span>Import Excel/CSV</span>
                                                    </button>
                                                </div>
                                            </div>
                                        </td>
                                    </tr>
                                )
                            ) : filteredUsers.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="py-12 text-center text-neutral-400">
                                        Tidak ada pengguna yang sesuai dengan pencarian atau filter.
                                    </td>
                                </tr>
                            ) : (
                                filteredUsers.map((user) => {
                                    const isSelected = drawerState.isOpen && drawerState.userId === user.id;

                                    return (
                                        <tr
                                            key={user.id}
                                            onClick={() => handleOpenDetail(user)}
                                            className={clsx(
                                                'group cursor-pointer transition-colors',
                                                isSelected ? 'bg-red-50/70' : 'hover:bg-neutral-50/80'
                                            )}
                                        >
                                            {/* Pengguna (Avatar, Nama, Username) */}
                                            <td className="py-3.5 lg:py-4.5 pl-4 sm:pl-6 lg:pl-7 2xl:pl-9 pr-3.5 align-middle">
                                                <div className="flex items-center gap-3">
                                                    <div className="relative h-9 w-9 lg:h-10 lg:w-10 rounded-full overflow-hidden bg-white shrink-0 border border-neutral-300 shadow-2xs">
                                                        <Image
                                                            src={getSafeAvatarUrl(user.foto_profil || user.avatar, user.name)}
                                                            alt={user.name}
                                                            fill
                                                            unoptimized
                                                            className="object-cover"
                                                        />
                                                    </div>
                                                    <div className="min-w-0">
                                                        <p className="font-bold text-neutral-900 text-sm lg:text-[15px] group-hover:text-[#D6001C] transition-colors truncate">
                                                            {user.name}
                                                        </p>
                                                        <p className="text-xs text-neutral-500 font-mono leading-tight truncate mt-0.5">
                                                            @{user.username}
                                                        </p>
                                                    </div>
                                                </div>
                                            </td>

                                            {/* Nomor Induk / NIM */}
                                            <td className="py-3.5 lg:py-4.5 px-3 lg:px-4 align-middle">
                                                <span className="font-mono text-xs lg:text-[13px] font-bold text-neutral-700 bg-neutral-100 px-2.5 py-1 rounded border border-neutral-200">
                                                    {user.identifier}
                                                </span>
                                            </td>

                                            {/* Role */}
                                            <td className="py-3.5 lg:py-4.5 px-3 lg:px-4 align-middle">
                                                {user.role === 'admin' && (
                                                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-neutral-900 text-white shadow-2xs">
                                                        Admin
                                                    </span>
                                                )}
                                                {user.role === 'internal_mentor' && (
                                                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                                                        Guru Internal
                                                    </span>
                                                )}
                                                {user.role === 'industry_mentor' && (
                                                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-purple-50 text-purple-700 border border-purple-200">
                                                        Mentor Industri
                                                    </span>
                                                )}
                                                {user.role === 'student' && (
                                                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-neutral-100 text-neutral-700 border border-neutral-200">
                                                        Siswa
                                                    </span>
                                                )}
                                            </td>

                                            {/* Bidang / Keterangan Role */}
                                            <td className="py-3.5 lg:py-4.5 px-3 lg:px-4 align-middle">
                                                <div className="min-w-0">
                                                    {user.role === 'student' ? (
                                                        <>
                                                            <p className="font-semibold text-neutral-900 text-xs lg:text-sm truncate">
                                                                {user.subject || subjects.find((s) => s.id === user.bidang_id)?.name || 'Belum memilih bidang'}
                                                            </p>
                                                            {user.class && (
                                                                <p className="text-xs text-neutral-400 font-mono mt-0.5">
                                                                    {user.class}
                                                                </p>
                                                            )}
                                                        </>
                                                    ) : user.role === 'industry_mentor' ? (
                                                        <div>
                                                            <p className="font-semibold text-neutral-900 text-xs lg:text-sm truncate">
                                                                {user.subject || subjects.find((s) => s.id === user.bidang_id)?.name || 'Semua Bidang'}
                                                            </p>
                                                            <div className="flex items-center gap-1.5 mt-0.5">
                                                                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-mono font-bold bg-neutral-100 text-neutral-800 border border-neutral-200">
                                                                    Rp {(user.tarif_per_sesi || 0).toLocaleString('id-ID')} / sesi
                                                                </span>
                                                            </div>
                                                        </div>
                                                    ) : user.role === 'internal_mentor' ? (
                                                        <div>
                                                            <p className="font-semibold text-neutral-900 text-xs lg:text-sm truncate">
                                                                {user.subject || subjects.find((s) => s.id === user.bidang_id)?.name || 'Pengajar Internal DTP'}
                                                            </p>
                                                            <p className="text-[11px] text-neutral-400 mt-0.5">
                                                                Pengajar Internal
                                                            </p>
                                                        </div>
                                                    ) : (
                                                        <p className="text-xs lg:text-sm font-medium text-neutral-600">
                                                            Administrator Sistem
                                                        </p>
                                                    )}
                                                </div>
                                            </td>

                                            {/* Status */}
                                            <td className="py-3.5 lg:py-4.5 px-3 lg:px-4 align-middle text-center">
                                                <span
                                                    className={clsx(
                                                        'inline-flex items-center gap-1.5 text-xs font-semibold',
                                                        user.status === 'active'
                                                            ? 'text-emerald-700'
                                                            : 'text-neutral-500'
                                                    )}
                                                >
                                                    <span className={clsx("w-1.5 h-1.5 rounded-full", user.status === 'active' ? "bg-emerald-500" : "bg-neutral-400")} />
                                                    <span>{user.status === 'active' ? 'Aktif' : 'Nonaktif'}</span>
                                                </span>
                                            </td>

                                            {/* Aksi: Edit & Hapus & Detail */}
                                            <td className="py-3.5 lg:py-4.5 pr-4 sm:pr-6 lg:pr-7 2xl:pr-9 pl-3.5 align-middle text-right">
                                                <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
                                                    <button
                                                        type="button"
                                                        onClick={(e) => handleOpenEdit(user, e)}
                                                        className="p-1.5 text-neutral-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                                                        title="Edit Pengguna"
                                                    >
                                                        <Edit3 className="h-4 w-4" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={(e) => handlePromptDelete(user.id, user.name, e)}
                                                        className="p-1.5 text-neutral-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                                                        title="Hapus Pengguna"
                                                    >
                                                        <Trash2 className="h-4 w-4" />
                                                    </button>
                                                    <ChevronRight className="h-4 w-4 text-neutral-400 group-hover:text-[#D6001C] transition-colors ml-1" />
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
            </div>

            {/* 2. MOBILE VIEW: WHATSAPP-STYLE DENSE LISTVIEW (No margin left-right, edge-to-edge) */}
            <div className="block md:hidden bg-white border-b border-neutral-200/80 divide-y divide-neutral-100 -mx-4 sm:-mx-6">
                {isLoading ? (
                    <div className="p-8 text-center text-neutral-400 text-xs flex items-center justify-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin text-red-600" />
                        <span>Memuat data pengguna...</span>
                    </div>
                ) : users.length === 0 ? (
                    /* Jika terdapat kendala Auth (401 token hangus atau 403 bukan admin) */
                    authError ? (
                        <div className="p-6 text-center text-xs flex flex-col items-center justify-center">
                            <div className="h-10 w-10 rounded-full bg-red-50 text-[#D6001C] flex items-center justify-center mb-2 border border-red-200">
                                <AlertCircle className="h-5 w-5" />
                            </div>
                            <p className="font-bold text-neutral-900 text-sm">{authError.title}</p>
                            <p className="text-[11px] text-neutral-500 mt-1 max-w-xs leading-relaxed">
                                {authError.message}
                            </p>
                            <div className="mt-4">
                                {authError.actionUrl === '#retry' ? (
                                    <button
                                        type="button"
                                        onClick={loadInitialData}
                                        className="px-4 py-2 bg-neutral-900 hover:bg-black text-white font-semibold rounded-xl text-xs shadow-2xs"
                                    >
                                        {authError.actionLabel}
                                    </button>
                                ) : (
                                    <Link
                                        href={authError.actionUrl}
                                        className="px-4 py-2 bg-[#D6001C] hover:bg-[#A30015] text-white font-semibold rounded-xl text-xs shadow-2xs inline-flex items-center gap-1.5"
                                    >
                                        <span>{authError.actionLabel}</span>
                                        <ArrowRight className="h-3 w-3" />
                                    </Link>
                                )}
                            </div>
                        </div>
                    ) : (
                        /* AF3.1 (Data Kosong): Jika tabel/database kosong */
                        <div className="p-8 text-center text-neutral-500 text-xs flex flex-col items-center justify-center">
                            <Users className="h-8 w-8 text-neutral-300 mb-2" />
                            <p className="font-semibold text-neutral-800">
                                Data belum ada, silakan tambahkan data pengguna
                            </p>
                            <p className="text-[11px] text-neutral-400 mt-1 max-w-xs">
                                Gunakan tombol Tambah User atau Import Excel/CSV untuk memulai.
                            </p>
                        </div>
                    )
                ) : filteredUsers.length === 0 ? (
                    <div className="p-8 text-center text-neutral-400 text-xs">
                        Tidak ada pengguna yang sesuai dengan pencarian atau filter.
                    </div>
                ) : (
                    filteredUsers.map((user) => {
                        const isSelected = drawerState.isOpen && drawerState.userId === user.id;
                        const subjectName = user.subject || subjects.find((s) => s.id === user.bidang_id)?.name;

                        return (
                            <div
                                key={user.id}
                                onClick={() => handleOpenDetail(user)}
                                className={clsx(
                                    "flex items-center gap-3 px-4 py-3 transition-colors cursor-pointer active:bg-neutral-100/80",
                                    isSelected ? "bg-red-50/60" : "bg-white hover:bg-neutral-50/80"
                                )}
                            >
                                {/* Left: Avatar with Status indicator dot (WhatsApp style) */}
                                <div className="relative w-10 h-10 rounded-full overflow-hidden bg-neutral-100 shrink-0 border border-neutral-200/80">
                                    <Image
                                        src={getSafeAvatarUrl(user.foto_profil || user.avatar, user.name)}
                                        alt={user.name}
                                        fill
                                        unoptimized
                                        className="object-cover"
                                    />
                                    {/* Active/Inactive dot on avatar */}
                                    <span
                                        className={clsx(
                                            "absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full ring-2 ring-white",
                                            user.status === 'active' ? "bg-emerald-500" : "bg-neutral-400"
                                        )}
                                        title={user.status === 'active' ? 'Aktif' : 'Nonaktif'}
                                    />
                                </div>

                                {/* Middle: WhatsApp chat-list style Info */}
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center justify-between gap-1.5 mb-0.5">
                                        <h3 className="text-xs sm:text-sm font-bold text-neutral-900 truncate">
                                            {user.name}
                                        </h3>
                                        <span className="font-mono text-[10px] text-neutral-400 font-medium shrink-0">
                                            {user.identifier}
                                        </span>
                                    </div>
                                    <p className="text-[11px] text-neutral-500 truncate leading-tight">
                                        <span className="font-mono text-neutral-600">@{user.username}</span>
                                        {user.role === 'student' && (
                                            <span> • {subjectName || 'Belum memilih bidang'}{user.class ? ` (${user.class})` : ''}</span>
                                        )}
                                        {user.role === 'internal_mentor' && (
                                            <span> • {subjectName || 'Pengajar Internal'}</span>
                                        )}
                                        {user.role === 'industry_mentor' && (
                                            <span> • {subjectName || 'Semua Bidang'}{user.tarif_per_sesi ? ` (Rp ${user.tarif_per_sesi.toLocaleString('id-ID')})` : ''}</span>
                                        )}
                                    </p>
                                </div>

                                {/* Right: Role Badge & Quick Actions */}
                                <div className="flex items-center gap-1 shrink-0 pl-1" onClick={(e) => e.stopPropagation()}>
                                    {user.role === 'admin' && (
                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-neutral-900 text-white shrink-0">
                                            Admin
                                        </span>
                                    )}
                                    {user.role === 'internal_mentor' && (
                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-50 text-blue-700 border border-blue-200 shrink-0">
                                            Internal
                                        </span>
                                    )}
                                    {user.role === 'industry_mentor' && (
                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-purple-50 text-purple-700 border border-purple-200 shrink-0">
                                            Industri
                                        </span>
                                    )}
                                    {user.role === 'student' && (
                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-neutral-100 text-neutral-600 border border-neutral-200 shrink-0">
                                            Siswa
                                        </span>
                                    )}

                                    {/* Quick Edit */}
                                    <button
                                        type="button"
                                        onClick={(e) => handleOpenEdit(user, e)}
                                        className="p-1.5 text-neutral-400 hover:text-neutral-700 active:bg-neutral-100 rounded-full transition-colors cursor-pointer"
                                        title="Edit Pengguna"
                                    >
                                        <Edit3 className="h-3.5 w-3.5" />
                                    </button>

                                    {/* Quick Delete */}
                                    <button
                                        type="button"
                                        onClick={(e) => handlePromptDelete(user.id, user.name, e)}
                                        className="p-1.5 text-neutral-400 hover:text-[#D6001C] active:bg-red-50 rounded-full transition-colors cursor-pointer"
                                        title="Hapus Pengguna"
                                    >
                                        <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                </div>
                            </div>
                        );
                    })
                )}
            </div>

            {/* UNIFIED SLIDE-OVER DRAWER (BOTTOM SHEET ON MOBILE, SLIDE-OVER ON DESKTOP) */}
            {drawerState.isOpen && (
                <div
                    className="fixed inset-0 z-50 flex items-end sm:items-stretch sm:justify-end bg-black/60 backdrop-blur-xs animate-in fade-in duration-200"
                    onClick={handleCloseDrawer}
                >
                    <div
                        className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-none sm:rounded-l-2xl shadow-2xl flex flex-col border-t sm:border-t-0 sm:border-l border-neutral-200 max-h-[92vh] sm:max-h-screen h-auto sm:h-full animate-in slide-in-from-bottom sm:slide-in-from-right duration-200 overflow-hidden"
                        role="dialog"
                        aria-modal="true"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Mobile Pull Indicator */}
                        <div className="w-12 h-1.5 bg-neutral-300 rounded-full mx-auto mt-3 sm:hidden shrink-0" />

                        {/* DRAWER HEADER */}
                        <div className="px-4 py-3.5 sm:px-5 sm:py-4 border-b border-neutral-100 bg-white shrink-0">
                            <div className="flex items-start justify-between gap-3">
                                {drawerState.mode === 'detail' && activeUser ? (
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div className="relative h-12 w-12 rounded-full overflow-hidden bg-white shrink-0 border border-neutral-300 shadow-2xs">
                                            <Image
                                                src={getSafeAvatarUrl(activeUser.foto_profil || activeUser.avatar, activeUser.name)}
                                                alt={activeUser.name}
                                                fill
                                                unoptimized
                                                className="object-cover"
                                            />
                                        </div>
                                        <div className="min-w-0">
                                            <h2 className="text-base sm:text-lg font-bold text-neutral-900 tracking-tight truncate">
                                                {activeUser.name}
                                            </h2>
                                            <p className="text-xs text-neutral-500 font-mono">
                                                @{activeUser.username}
                                            </p>
                                        </div>
                                    </div>
                                ) : drawerState.mode === 'edit' && activeUser ? (
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div className="relative h-12 w-12 rounded-full overflow-hidden bg-white shrink-0 border border-neutral-300 shadow-2xs">
                                            <Image
                                                src={getSafeAvatarUrl(activeUser.foto_profil || activeUser.avatar, formData.name || activeUser.name)}
                                                alt={formData.name || activeUser.name}
                                                fill
                                                unoptimized
                                                className="object-cover"
                                            />
                                        </div>
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-1.5 mb-0.5">
                                                <button
                                                    type="button"
                                                    onClick={handleCancelEdit}
                                                    className="p-0.5 -ml-1 text-neutral-400 hover:text-neutral-700 rounded transition-colors cursor-pointer"
                                                    title="Kembali ke Detail"
                                                >
                                                    <ArrowLeft className="h-3.5 w-3.5" />
                                                </button>
                                                <span className="text-[10px] font-bold text-neutral-600 bg-neutral-100 px-1.5 py-0.2 rounded font-mono">
                                                    Mode Edit
                                                </span>
                                            </div>
                                            <h2 className="text-base sm:text-lg font-bold text-neutral-900 tracking-tight truncate">
                                                {formData.name || activeUser.name}
                                            </h2>
                                            <p className="text-xs text-neutral-500 font-mono truncate">
                                                @{formData.username || activeUser.username}
                                            </p>
                                        </div>
                                    </div>
                                ) : drawerState.mode === 'add' && addStep === 'select_role' ? (
                                    <div className="min-w-0">
                                        <span className="text-[10px] font-bold text-neutral-600 bg-neutral-100 px-2 py-0.5 rounded font-mono">
                                            Langkah 1 dari 2
                                        </span>
                                        <h2 className="text-base sm:text-lg font-bold text-neutral-900 tracking-tight truncate mt-1">
                                            Pilih Role Pengguna
                                        </h2>
                                        <p className="text-xs text-neutral-500">
                                            Tentukan hak akses akun yang akan ditambahkan
                                        </p>
                                    </div>
                                ) : (
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-1.5 mb-0.5">
                                            {drawerState.mode === 'add' && (
                                                <button
                                                    type="button"
                                                    onClick={() => setAddStep('select_role')}
                                                    className="p-0.5 -ml-1 text-neutral-400 hover:text-neutral-700 rounded transition-colors cursor-pointer"
                                                    title="Kembali ke Pilihan Role"
                                                >
                                                    <ArrowLeft className="h-3.5 w-3.5" />
                                                </button>
                                            )}
                                            <span className="text-[10px] font-bold text-red-700 bg-red-50 px-2 py-0.5 rounded font-mono">
                                                {ROLE_LABELS[formData.role]}
                                            </span>
                                        </div>
                                        <h2 className="text-base sm:text-lg font-bold text-neutral-900 tracking-tight truncate">
                                            {drawerState.mode === 'add' ? `Tambah ${ROLE_LABELS[formData.role]} Baru` : 'Edit Pengguna'}
                                        </h2>
                                        <p className="text-xs text-neutral-500">
                                            Lengkapi data akun {ROLE_LABELS[formData.role].toLowerCase()}
                                        </p>
                                    </div>
                                )}

                                <button
                                    type="button"
                                    onClick={handleCloseDrawer}
                                    className="p-1.5 text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer shrink-0"
                                    aria-label="Tutup panel"
                                >
                                    <X className="h-4 w-4" />
                                </button>
                            </div>
                        </div>

                        {/* DRAWER CONTENT */}
                        {drawerState.mode === 'detail' && activeUser ? (
                            /* --- MODE 1: DETAIL PENGGUNA --- */
                            <>
                                <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6 space-y-6 bg-white">
                                {/* SECTION: INFORMASI PROFIL */}
                                <div className="space-y-4">
                                    <h3 className="text-xs font-bold text-neutral-900 border-b border-neutral-100 pb-2">
                                        Informasi Profil Pengguna
                                    </h3>
                                    <div className="space-y-3.5">
                                        <div>
                                            <span className="text-[11px] text-neutral-400 font-medium block">Nama Lengkap</span>
                                            <p className="text-xs sm:text-sm font-semibold text-neutral-900 mt-0.5 break-words">
                                                {activeUser.name}
                                            </p>
                                        </div>
                                        <div className="grid grid-cols-2 gap-3">
                                            <div>
                                                <span className="text-[11px] text-neutral-400 font-medium block">Username</span>
                                                <p className="text-xs sm:text-sm font-semibold font-mono text-neutral-900 mt-0.5 break-words">
                                                    @{activeUser.username}
                                                </p>
                                            </div>
                                            <div>
                                                <span className="text-[11px] text-neutral-400 font-medium block">Nomor Induk / NIM</span>
                                                <p className="text-xs sm:text-sm font-semibold font-mono text-neutral-900 mt-0.5 break-words">
                                                    {activeUser.identifier}
                                                </p>
                                            </div>
                                        </div>
                                        <div>
                                            <span className="text-[11px] text-neutral-400 font-medium block">Role Akun</span>
                                            <div className="flex items-center gap-2 mt-0.5">
                                                <p className="text-xs sm:text-sm font-semibold text-neutral-900">
                                                    {ROLE_LABELS[activeUser.role]}
                                                </p>
                                                <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-neutral-100 text-neutral-600 border border-neutral-200 font-mono">
                                                    {activeUser.role}
                                                </span>
                                            </div>
                                        </div>
                                        {activeUser.role === 'student' && (
                                            <div>
                                                <span className="text-[11px] text-neutral-400 font-medium block">Bidang Keahlian &amp; Kelas</span>
                                                <p className="text-xs sm:text-sm font-semibold text-neutral-900 mt-0.5">
                                                    {activeUser.subject || subjects.find((s) => s.id === activeUser.bidang_id)?.name || 'Belum memilih bidang'}
                                                    {activeUser.class ? ` • Kelas ${activeUser.class}` : ''}
                                                </p>
                                            </div>
                                        )}
                                        {(activeUser.role === 'internal_mentor' || activeUser.role === 'industry_mentor') && (
                                            <div>
                                                <span className="text-[11px] text-neutral-400 font-medium block">Bidang Keahlian Ajar</span>
                                                <p className="text-xs sm:text-sm font-semibold text-neutral-900 mt-0.5">
                                                    {activeUser.subject || subjects.find((s) => s.id === activeUser.bidang_id)?.name || 'Semua Bidang / Belum Ditentukan'}
                                                </p>
                                            </div>
                                        )}
                                        {activeUser.role === 'industry_mentor' && (
                                            <>
                                                <div>
                                                    <span className="text-[11px] text-neutral-400 font-medium block">Mitra Industri</span>
                                                    <p className="text-xs sm:text-sm font-semibold text-neutral-900 mt-0.5">
                                                        {activeUser.mitra || '—'}
                                                    </p>
                                                </div>
                                                <div>
                                                    <span className="text-[11px] text-neutral-400 font-medium block">Informasi Rekening</span>
                                                    <p className="text-xs sm:text-sm font-semibold font-mono text-neutral-900 mt-0.5">
                                                        {activeUser.no_rekening ? `${activeUser.bank ? activeUser.bank + ' • ' : ''}${activeUser.no_rekening}` : '—'}
                                                    </p>
                                                </div>
                                                <div>
                                                    <span className="text-[11px] text-neutral-400 font-medium block">Tarif Honor per Sesi</span>
                                                    <p className="text-xs sm:text-sm font-bold font-mono text-neutral-900 mt-0.5">
                                                        Rp {(activeUser.tarif_per_sesi || 0).toLocaleString('id-ID')} / sesi
                                                    </p>
                                                </div>
                                            </>
                                        )}
                                    </div>
                                </div>

                                {/* SECTION: INFORMASI SISTEM & AKUN */}
                                <div className="space-y-4">
                                    <h3 className="text-xs font-bold text-neutral-900 border-b border-neutral-100 pb-2">
                                        Informasi Sistem &amp; Akun
                                    </h3>
                                    <div className="space-y-3.5">
                                        <div>
                                            <span className="text-[11px] text-neutral-400 font-medium block">Email Akun</span>
                                            <p className="text-xs sm:text-sm font-medium text-neutral-800 mt-0.5 break-words">
                                                {activeUser.email}
                                            </p>
                                        </div>
                                        <div>
                                            <span className="text-[11px] text-neutral-400 font-medium block">Status Akun</span>
                                            <div className="mt-1">
                                                <span
                                                    className={clsx(
                                                        'inline-flex items-center gap-1.5 text-xs font-semibold',
                                                        activeUser.status === 'active'
                                                            ? 'text-emerald-700'
                                                            : 'text-neutral-500'
                                                    )}
                                                >
                                                    <span className={clsx("w-1.5 h-1.5 rounded-full", activeUser.status === 'active' ? "bg-emerald-500" : "bg-neutral-400")} />
                                                    <span>{activeUser.status === 'active' ? 'Aktif' : 'Nonaktif'}</span>
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* DRAWER FOOTER DETAIL */}
                            <div className="p-3.5 sm:p-4 border-t border-neutral-100 bg-white flex items-center justify-between gap-2 shrink-0">
                                <span className="text-[10px] sm:text-[11px] text-neutral-400 truncate">
                                    SMK Telkom Sidoarjo
                                </span>
                                <div className="flex items-center gap-2 shrink-0">
                                    <button
                                        type="button"
                                        onClick={handleSwitchToEdit}
                                        className="h-9 px-4 text-xs font-semibold text-neutral-700 bg-neutral-100 hover:bg-neutral-200 rounded-xl transition-colors cursor-pointer"
                                    >
                                        Edit
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleCloseDrawer}
                                        className="h-9 px-4 text-xs font-bold text-white bg-neutral-900 hover:bg-black rounded-xl transition-colors cursor-pointer shadow-2xs"
                                    >
                                        Tutup
                                    </button>
                                </div>
                            </div>
                        </>
                    ) : drawerState.mode === 'add' && addStep === 'select_role' ? (
                        /* --- LANGKAH 1: PILIH ROLE DI AWAL --- */
                        <>
                            <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6 space-y-3 bg-white">
                                <p className="text-xs text-neutral-600 font-medium pb-1">
                                    Pilih jenis akun pengguna yang ingin ditambahkan:
                                </p>
                                <div className="space-y-2.5">
                                    {ROLE_OPTIONS.map((opt) => (
                                        <button
                                            key={opt.key}
                                            type="button"
                                            onClick={() => handleSelectRoleForAdd(opt.key)}
                                            className="w-full text-left p-4 rounded-xl border border-neutral-200 hover:border-neutral-900 bg-white hover:bg-neutral-50 transition-all flex items-center justify-between group cursor-pointer shadow-2xs"
                                        >
                                            <div className="flex items-center gap-3.5 min-w-0">
                                                <div className="w-10 h-10 rounded-xl bg-neutral-100 border border-neutral-200/80 flex items-center justify-center shrink-0 group-hover:bg-neutral-900 group-hover:text-white transition-colors text-neutral-700">
                                                    <opt.icon className="w-5 h-5" />
                                                </div>
                                                <div className="min-w-0">
                                                    <span className="text-xs sm:text-sm font-bold text-neutral-900 block">{opt.label}</span>
                                                    <p className="text-[11px] text-neutral-500 mt-0.5">{opt.desc}</p>
                                                </div>
                                            </div>
                                            <ChevronRight className="w-4 h-4 text-neutral-400 group-hover:text-neutral-900 group-hover:translate-x-0.5 transition-all shrink-0" />
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="p-3.5 sm:p-4 border-t border-neutral-100 bg-white flex items-center justify-end shrink-0">
                                <button
                                    type="button"
                                    onClick={handleCloseDrawer}
                                    className="h-9 px-4 text-xs font-semibold text-neutral-700 bg-neutral-100 hover:bg-neutral-200 rounded-xl transition-colors cursor-pointer"
                                >
                                    Batal
                                </button>
                            </div>
                        </>
                    ) : (
                        /* --- FORM EDIT / TAMBAH LANGKAH 2 --- */
                        <form
                            id="drawer-user-form"
                            onSubmit={handleSave}
                            noValidate
                            className="flex-1 flex flex-col min-h-0"
                        >
                            <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6 space-y-5 bg-white">
                                {/* ERROR BANNER AF3.2 & AF3.3 */}
                                {formError && (
                                    <div className="flex items-center gap-2.5 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs animate-in fade-in duration-150">
                                        <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
                                        <span className="font-semibold">{formError}</span>
                                    </div>
                                )}

                                {/* SECTION 1: INFORMASI PROFIL PENGGUNA */}
                                <div className="space-y-4">
                                    <h3 className="text-xs font-bold text-neutral-900 border-b border-neutral-100 pb-2">
                                        Informasi Profil Pengguna
                                    </h3>

                                    {/* 1. Nama Lengkap */}
                                    <div>
                                        <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                                            Nama Lengkap <span className="text-[#D6001C]">*</span>
                                        </label>
                                        <input
                                            type="text"
                                            placeholder="Contoh: Pak Adi Nugroho"
                                            value={formData.name}
                                            onChange={(e) => {
                                                setFormData({ ...formData, name: e.target.value });
                                                setFormError(null);
                                            }}
                                            className="w-full h-9 px-3 rounded-xl border border-neutral-200 bg-white text-xs sm:text-sm font-semibold text-neutral-900 focus:border-[#D6001C] focus:outline-none transition-colors"
                                        />
                                    </div>

                                    {/* 2. Username */}
                                    <div>
                                        <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                                            Username <span className="text-[#D6001C]">*</span>
                                        </label>
                                        <div className="relative">
                                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 text-xs font-mono">@</span>
                                            <input
                                                type="text"
                                                placeholder="adi.nugroho"
                                                value={formData.username}
                                                onChange={(e) => {
                                                    setFormData({
                                                        ...formData,
                                                        username: e.target.value.toLowerCase().replace(/\s+/g, '.'),
                                                    });
                                                    setFormError(null);
                                                }}
                                                className="w-full h-9 pl-7 pr-3 rounded-xl border border-neutral-200 bg-white text-xs sm:text-sm font-semibold font-mono text-neutral-900 focus:border-[#D6001C] focus:outline-none transition-colors"
                                            />
                                        </div>
                                    </div>

                                    {/* 3. Nomor Induk / NIM */}
                                    <div>
                                        <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                                            Nomor Induk / NIM / NIP / NISN <span className="text-[#D6001C]">*</span>
                                        </label>
                                        <input
                                            type="text"
                                            inputMode="numeric"
                                            placeholder="Contoh: 202611001 (hanya angka)"
                                            value={formData.identifier}
                                            onChange={(e) => {
                                                const numericOnly = e.target.value.replace(/\D/g, '');
                                                setFormData({ ...formData, identifier: numericOnly });
                                                setFormError(null);
                                            }}
                                            className="w-full h-9 px-3 rounded-xl border border-neutral-200 bg-white text-xs sm:text-sm font-semibold font-mono text-neutral-900 focus:border-[#D6001C] focus:outline-none transition-colors"
                                        />
                                    </div>

                                    {/* 4. Role */}
                                    <div>
                                        <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                                            Role Akun <span className="text-[#D6001C]">*</span>
                                        </label>
                                        {drawerState.mode === 'add' ? (
                                            <div className="flex items-center justify-between p-2.5 px-3 bg-neutral-50 border border-neutral-200 rounded-xl">
                                                <div className="flex items-center gap-2">
                                                    <span className="w-2 h-2 rounded-full bg-[#D6001C]" />
                                                    <span className="text-xs font-bold text-neutral-900">
                                                        {ROLE_LABELS[formData.role]}
                                                    </span>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => setAddStep('select_role')}
                                                    className="text-xs text-[#D6001C] hover:text-[#A30015] font-semibold cursor-pointer"
                                                >
                                                    Ganti Role
                                                </button>
                                            </div>
                                        ) : (
                                            <select
                                                value={formData.role}
                                                onChange={(e) => {
                                                    const newRole = e.target.value as UserRole;
                                                    setFormData((prev) => ({
                                                        ...prev,
                                                        role: newRole,
                                                        class: newRole === 'student' ? (prev.class || 'XI DTP 1') : prev.class,
                                                        bidang_id: newRole === 'student' ? (prev.bidang_id || subjects[0]?.id || '') : prev.bidang_id,
                                                        tarif_per_sesi: newRole === 'industry_mentor' ? (prev.tarif_per_sesi || 350000) : prev.tarif_per_sesi,
                                                    }));
                                                    setFormError(null);
                                                }}
                                                className="w-full h-9 px-3 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-900 focus:border-[#D6001C] focus:outline-none cursor-pointer"
                                            >
                                                <option value="admin">Admin</option>
                                                <option value="internal_mentor">Mentor Internal</option>
                                                <option value="industry_mentor">Mentor Industri</option>
                                                <option value="student">Siswa</option>
                                            </select>
                                        )}
                                    </div>

                                    {/* 5. Bidang Keahlian, Mitra, Rekening, atau Tarif */}
                                    {(formData.role === 'student' || formData.role === 'internal_mentor' || formData.role === 'industry_mentor') && (
                                        <div className="space-y-3 pt-1">
                                            {/* Mitra Industri & Rekening (Khusus Pengajar Industri) */}
                                            {formData.role === 'industry_mentor' && (
                                                <>
                                                    <div>
                                                        <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                                                            Perusahaan Mitra Industri <span className="text-[#D6001C]">*</span>
                                                        </label>
                                                        <div className="relative">
                                                            <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-400" />
                                                            <input
                                                                type="text"
                                                                placeholder="Contoh: PT Telkom Akses / PT DTP"
                                                                value={formData.mitra}
                                                                onChange={(e) => setFormData({ ...formData, mitra: e.target.value })}
                                                                className="w-full h-9 pl-9 pr-3 rounded-xl border border-neutral-200 bg-white text-xs sm:text-sm font-semibold text-neutral-900 focus:border-[#D6001C] focus:outline-none transition-colors"
                                                            />
                                                        </div>
                                                    </div>

                                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                        <div>
                                                            <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                                                                Nama Bank
                                                            </label>
                                                            <input
                                                                type="text"
                                                                placeholder="BCA / Mandiri / BNI"
                                                                value={formData.bank}
                                                                onChange={(e) => setFormData({ ...formData, bank: e.target.value })}
                                                                className="w-full h-9 px-3 rounded-xl border border-neutral-200 bg-white text-xs sm:text-sm font-semibold text-neutral-900 focus:border-[#D6001C] focus:outline-none transition-colors"
                                                            />
                                                        </div>
                                                        <div>
                                                            <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                                                                Nomor Rekening
                                                            </label>
                                                            <div className="relative">
                                                                <CreditCard className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-400" />
                                                                <input
                                                                    type="text"
                                                                    placeholder="1234567890"
                                                                    value={formData.no_rekening}
                                                                    onChange={(e) => setFormData({ ...formData, no_rekening: e.target.value })}
                                                                    className="w-full h-9 pl-9 pr-3 rounded-xl border border-neutral-200 bg-white text-xs sm:text-sm font-semibold font-mono text-neutral-900 focus:border-[#D6001C] focus:outline-none transition-colors"
                                                                />
                                                            </div>
                                                        </div>
                                                    </div>

                                                    <div>
                                                        <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                                                            Tarif Honor per Sesi (Rp) <span className="text-[#D6001C]">*</span>
                                                        </label>
                                                        <div className="relative">
                                                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-neutral-400">Rp</span>
                                                            <input
                                                                type="number"
                                                                placeholder="350000"
                                                                value={formData.tarif_per_sesi}
                                                                onChange={(e) => setFormData({ ...formData, tarif_per_sesi: Number(e.target.value) })}
                                                                className="w-full h-9 pl-9 pr-3 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-900 focus:border-[#D6001C] focus:outline-none font-mono"
                                                            />
                                                        </div>
                                                    </div>
                                                </>
                                            )}

                                            <div>
                                                <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                                                    {formData.role === 'student' ? 'Bidang Keahlian Siswa (1 Siswa = 1 Bidang)' : 'Bidang Kompetensi yang Diajar'}{' '}
                                                    {formData.role === 'student' ? (
                                                        <span className="text-[#D6001C]">*</span>
                                                    ) : (
                                                        <span className="text-neutral-400 font-normal">(Opsional)</span>
                                                    )}
                                                </label>
                                                <select
                                                    value={formData.bidang_id}
                                                    onChange={(e) => setFormData({ ...formData, bidang_id: e.target.value })}
                                                    className="w-full h-9 px-3 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-900 focus:border-[#D6001C] focus:outline-none cursor-pointer"
                                                >
                                                    <option value="">
                                                        {formData.role === 'student' ? '-- Pilih Bidang Keahlian --' : '-- Semua Bidang / Belum Ditentukan --'}
                                                    </option>
                                                    {subjects.map((subj) => (
                                                        <option key={subj.id} value={subj.id}>
                                                            {subj.name} {subj.code ? `(${subj.code})` : ''}
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>

                                            {formData.role === 'student' && (
                                                <div>
                                                    <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                                                        Kelas Siswa (Khusus Kelas XI) <span className="text-[#D6001C]">*</span>
                                                    </label>
                                                    <select
                                                        value={formData.class || 'XI DTP 1'}
                                                        onChange={(e) => setFormData({ ...formData, class: e.target.value })}
                                                        className="w-full h-9 px-3 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-900 focus:border-[#D6001C] focus:outline-none cursor-pointer"
                                                    >
                                                        <option value="XI DTP 1">XI DTP 1</option>
                                                        <option value="XI DTP 2">XI DTP 2</option>
                                                        <option value="XI DTP 3">XI DTP 3</option>
                                                    </select>
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>

                                {/* SECTION 2: INFORMASI SISTEM & AKUN */}
                                <div className="space-y-4 pt-2">
                                    <h3 className="text-xs font-bold text-neutral-900 border-b border-neutral-100 pb-2">
                                        Informasi Sistem &amp; Akun
                                    </h3>

                                    {/* Email */}
                                    <div>
                                        <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                                            Email Akun <span className="text-[#D6001C]">*</span>
                                        </label>
                                        <input
                                            type="email"
                                            placeholder="user@smktelkom-sda.sch.id"
                                            value={formData.email}
                                            onChange={(e) => {
                                                setFormData({ ...formData, email: e.target.value });
                                                setFormError(null);
                                            }}
                                            className="w-full h-9 px-3 rounded-xl border border-neutral-200 bg-white text-xs text-neutral-900 focus:border-[#D6001C] focus:outline-none transition-colors"
                                        />
                                    </div>

                                    {/* Status Akun */}
                                    <div>
                                        <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                                            Status Akun
                                        </label>
                                        <select
                                            value={formData.status}
                                            onChange={(e) => setFormData({ ...formData, status: e.target.value as 'active' | 'inactive' })}
                                            className="w-full h-9 px-3 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-900 focus:border-[#D6001C] focus:outline-none cursor-pointer"
                                        >
                                            <option value="active">Aktif</option>
                                            <option value="inactive">Nonaktif</option>
                                        </select>
                                    </div>
                                </div>
                            </div>

                            {/* DRAWER FOOTER FORM (INSIDE FORM) */}
                            <div className="p-3.5 sm:p-4 border-t border-neutral-100 bg-white flex items-center justify-between gap-2 shrink-0">
                                <div className="grid grid-cols-2 gap-2 w-full">
                                    <button
                                        type="button"
                                        onClick={handleCancelEdit}
                                        disabled={isSaving}
                                        className="h-9 px-3.5 text-xs font-semibold text-neutral-600 bg-neutral-100 hover:bg-neutral-200 rounded-xl transition-colors cursor-pointer text-center disabled:opacity-50"
                                    >
                                        Batal
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={isSaving}
                                        className="h-9 px-4 text-xs font-bold text-white bg-[#D6001C] hover:bg-[#A30015] active:scale-[0.98] rounded-xl shadow-2xs transition-all cursor-pointer text-center flex items-center justify-center gap-1.5 disabled:opacity-50"
                                    >
                                        {isSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                                        <span>
                                            {isSaving
                                                ? 'Menyimpan...'
                                                : drawerState.mode === 'edit'
                                                ? 'Simpan Perubahan'
                                                : 'Tambah Pengguna'}
                                        </span>
                                    </button>
                                </div>
                            </div>
                        </form>
                    )}
                    </div>
                </div>
            )}

            <UserDeleteModal
                isOpen={deleteModal.isOpen}
                userName={deleteModal.userName}
                onCancel={handleCancelDelete}
                onConfirm={handleConfirmDelete}
            />

            <UserImportModal
                isOpen={isImportModalOpen}
                isImporting={isImporting}
                importFile={importFile}
                importError={importError}
                onClose={() => setIsImportModalOpen(false)}
                onDownloadTemplate={handleDownloadTemplate}
                onFileChange={handleFileChange}
                onExecuteImport={handleExecuteImport}
            />
        </div>
    );
}
