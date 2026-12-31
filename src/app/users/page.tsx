'use client';

import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import Link from 'next/link';
import {
    Search,
    Plus,
    X,
    User,
    Shield,
    Users,
    ChevronDown,
    SlidersHorizontal,
    UserCheck,
    ArrowRight,
    RotateCcw,
    FileSpreadsheet,
    Download,
    Layers,
    MoreVertical,
    Check,
    CheckSquare,
    Ban,
    Trash2,
} from 'lucide-react';
import clsx from 'clsx';
import { getSafeAvatarUrl } from '@/utils/imageHelper';
import { downloadCsv } from '@/utils/csvExport';
import { downloadExcel, parseSpreadsheetWorkbook, type SpreadsheetSheetData } from '@/utils/excelExport';
import {
    analyzeSpreadsheetRows,
    parseCsvText,
    pickBestSheetIndex,
} from '@/utils/userImportPreview';
import { FormNotice, Toast } from '@/components/ui/Toast';
import { Modal } from '@/components/ui/Modal';
import {
    SPREADSHEET_UPLOAD_EXTENSIONS,
    isValidUsernameFormat,
    validateUploadFile,
} from '@/utils/fileValidation';
import { UserDeleteModal } from '@/components/features/users/UserDeleteModal';
import { ImportTargetRole, UserImportModal } from '@/components/features/users/UserImportModal';
import { UserListSection } from '@/components/features/users/UserListSection';
import { UserSlideOverDrawer } from '@/components/features/users/UserSlideOverDrawer';
import { MappingTerpaduPanel } from '@/components/features/users/UserMasterTabsSection';
import { ROLE_LABELS, UserFormData } from '@/components/features/users/types';
import { userService } from '@/services/userService';
import { subjectService } from '@/services/subjectService';
import { ApiValidationError, authStorage } from '@/services/apiClient';
import { AppUserDTO, BulkImportResult, UserRole, SubjectDTO } from '@/types/api';

export default function UserManagementPage() {
    const [activeMasterTab, setActiveMasterTab] = useState<'users' | 'mapping'>('users');
    const [users, setUsers] = useState<AppUserDTO[]>([]);
    const [subjects, setSubjects] = useState<SubjectDTO[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
    const [isMobileActionOpen, setIsMobileActionOpen] = useState(false);
    const [mobileFilterSheet, setMobileFilterSheet] = useState<'role' | 'bidang' | 'class' | 'status' | 'mitra' | null>(null);
    const [isSelectionMode, setIsSelectionMode] = useState(false);
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
    const [bulkActionModal, setBulkActionModal] = useState<{
        isOpen: boolean;
        action: 'deactivate' | 'activate' | 'delete' | null;
    }>({ isOpen: false, action: null });
    const [isExecutingBulk, setIsExecutingBulk] = useState(false);
    const [isResettingPhoto, setIsResettingPhoto] = useState(false);
    const mobileActionRef = useRef<HTMLDivElement>(null);

    const currentActorId = String(authStorage.getUser()?.id_user || authStorage.getUser()?.id || '');

    const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
    const [mitraFilter, setMitraFilter] = useState<string>('all');
    const [selectedBidang, setSelectedBidang] = useState<string>('all');
    const [selectedClass, setSelectedClass] = useState<string>('all');
    const [isStatusFilterOpen, setIsStatusFilterOpen] = useState(false);
    const [isMitraFilterOpen, setIsMitraFilterOpen] = useState(false);
    const [isBidangFilterOpen, setIsBidangFilterOpen] = useState(false);
    const [isClassFilterOpen, setIsClassFilterOpen] = useState(false);
    const statusFilterRef = useRef<HTMLDivElement>(null);
    const mitraFilterRef = useRef<HTMLDivElement>(null);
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
        if (newRole !== 'industry_mentor') {
            setMitraFilter('all');
            setIsMitraFilterOpen(false);
        }
    };

    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            const target = event.target as Node;
            if (mobileActionRef.current && !mobileActionRef.current.contains(target)) {
                setIsMobileActionOpen(false);
            }
            if (statusFilterRef.current && !statusFilterRef.current.contains(target)) {
                setIsStatusFilterOpen(false);
            }
            if (mitraFilterRef.current && !mitraFilterRef.current.contains(target)) {
                setIsMitraFilterOpen(false);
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

    const [drawerState, setDrawerState] = useState<{
        isOpen: boolean;
        mode: 'detail' | 'edit' | 'add';
        userId: string | null;
    }>({
        isOpen: false,
        mode: 'detail',
        userId: null,
    });

    const [formData, setFormData] = useState<UserFormData>({
        name: '',
        username: '',
        identifier: '',
        email: '',
        role: 'student',
        bidang_id: '',
        class: '',
        angkatan: '',
        tarif_per_sesi: '',
        mitra: '',
        bank: '',
        no_rekening: '',
        status: 'active',
        password: '',
    });

    const [addStep, setAddStep] = useState<'select_role' | 'fill_form'>('select_role');

    const [formError, setFormError] = useState<string | null>(null);
    const [isSaving, setIsSaving] = useState(false);

    const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

    const showToast = (message: string, type: 'success' | 'error' = 'success') => {
        setToast({ message, type });
        setTimeout(() => setToast(null), 3200);
    };

    const [deleteModal, setDeleteModal] = useState<{
        isOpen: boolean;
        userId: string;
        userName: string;
    }>({
        isOpen: false,
        userId: '',
        userName: '',
    });
    const [isDeletingUser, setIsDeletingUser] = useState(false);

    const [isImportModalOpen, setIsImportModalOpen] = useState(false);
    const [importFile, setImportFile] = useState<File | null>(null);
    const [importSheets, setImportSheets] = useState<SpreadsheetSheetData[]>([]);
    const [selectedSheetIdx, setSelectedSheetIdx] = useState(0);
    const [importDefaultRole, setImportDefaultRole] = useState<ImportTargetRole>('auto');
    const [isInitializingBidang, setIsInitializingBidang] = useState(false);
    const [isImporting, setIsImporting] = useState(false);
    const [importError, setImportError] = useState<string | null>(null);
    const [importResult, setImportResult] = useState<BulkImportResult | null>(null);
    const [copiedCredentials, setCopiedCredentials] = useState(false);

    const importPreview = useMemo(() => {
        const sheet = importSheets[selectedSheetIdx];
        if (!sheet) return null;
        return analyzeSpreadsheetRows(sheet.rows, importDefaultRole, users);
    }, [importSheets, selectedSheetIdx, importDefaultRole, users]);

    const [authError, setAuthError] = useState<{
        status: number;
        title: string;
        message: string;
        actionLabel: string;
        actionUrl: string;
    } | null>(null);

    const loadInitialData = useCallback(async () => {
        try {
            setIsLoading(true);
            setAuthError(null);
            const [usersData, subjectsData] = await Promise.all([
                userService.getAll(),
                subjectService.getAll().catch(() => null),
            ]);
            setUsers(usersData);
            if (subjectsData === null) {
                setSubjects([]);
                showToast('Daftar bidang gagal dimuat dari server.', 'error');
            } else {
                setSubjects(subjectsData);
            }
        } catch (err: unknown) {
            if (err instanceof ApiValidationError) {
                if (err.status === 401) {
                    setAuthError({
                        status: 401,
                        title: 'Sesi Berakhir (401)',
                        message: 'Silakan login ulang sebagai Admin.',
                        actionLabel: 'Login Ulang Sekarang',
                        actionUrl: '/login',
                    });
                } else if (err.status === 403) {
                    setAuthError({
                        status: 403,
                        title: 'Akses Ditolak (403)',
                        message: 'Halaman ini hanya untuk Admin.',
                        actionLabel: 'Login Sebagai Akun Admin',
                        actionUrl: '/login',
                    });
                } else {
                    setAuthError({
                        status: err.status,
                        title: `Gagal Memuat Data Pengguna (${err.status})`,
                        message: err.message || 'Terjadi kesalahan saat memanggil API backend.',
                        actionLabel: 'Coba Lagi',
                        actionUrl: '#retry',
                    });
                }
            } else {
                setAuthError({
                    status: 0,
                    title: 'Gagal Terhubung ke Server',
                    message: 'Periksa koneksi server lalu coba lagi.',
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

    const availableBidangs = useMemo(() => {
        const list: { id: string; name: string }[] = [];
        const seen = new Set<string>();

        subjects.forEach((s) => {
            if (s.name && !seen.has(s.name.toLowerCase())) {
                seen.add(s.name.toLowerCase());
                list.push({ id: s.id || s.name, name: s.name });
            }
        });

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

    const filteredUsers = useMemo(() => {
        const query = searchQuery.toLowerCase();
        return users.filter((u) => {
            const matchSearch =
                (u.name || '').toLowerCase().includes(query) ||
                (u.username || '').toLowerCase().includes(query) ||
                (u.identifier || '').toLowerCase().includes(query) ||
                (u.email || '').toLowerCase().includes(query) ||
                (u.mitra || '').toLowerCase().includes(query) ||
                ((u.subject || '').toLowerCase().includes(query)) ||
                ((u.class || u.kelas || '').toLowerCase().includes(query)) ||
                ((u.angkatan || '').toLowerCase().includes(query));

            const matchRole = roleFilter === 'all' || u.role === roleFilter;

            const matchStatus =
                statusFilter === 'all'
                    ? true
                    : statusFilter === 'active'
                    ? u.status === 'active'
                    : u.status !== 'active';

            let matchMitra = true;
            if (roleFilter === 'industry_mentor' && mitraFilter !== 'all') {
                matchMitra = (u.mitra || '').trim().toLowerCase() === mitraFilter.toLowerCase();
            }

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

            return matchSearch && matchRole && matchStatus && matchMitra && matchBidang && matchClass;
        });
    }, [users, searchQuery, roleFilter, statusFilter, mitraFilter, selectedBidang, selectedClass, subjects]);

    const availableMitras = Array.from(
        new Set(
            users
                .filter((u) => u.role === 'industry_mentor' && u.mitra && u.mitra.trim() !== '')
                .map((u) => u.mitra!.trim())
        )
    ).sort();

    const activeUser = users.find((u) => u.id === drawerState.userId || u.id_user === drawerState.userId) || null;

    const handleOpenDetail = (user: AppUserDTO) => {
        setDrawerState({
            isOpen: true,
            mode: 'detail',
            userId: user.id,
        });
        setFormError(null);
    };

    const handleOpenEdit = (user: AppUserDTO, e?: React.MouseEvent) => {
        if (e) e.stopPropagation();
        const validBidangId = subjects.some((s) => s.id === user.bidang_id)
            ? (user.bidang_id || '')
            : (subjects.find((s) => s.name === user.subject)?.id || '');

        setFormData({
            name: user.name || user.nama_lengkap || '',
            username: user.username || '',
            identifier:
                user.nomor_induk && user.nomor_induk !== '-'
                    ? user.nomor_induk
                    : user.identifier && user.identifier !== '-' && user.identifier !== user.username
                    ? user.identifier
                    : '',
            email: user.email || '',
            role: user.role || 'student',
            bidang_id: validBidangId,
            class: user.class || user.kelas || '',
            angkatan: user.angkatan || '',
            tarif_per_sesi: user.tarif_per_sesi ? Number(user.tarif_per_sesi) : '',
            mitra: user.mitra || '',
            bank: user.bank || '',
            no_rekening: user.no_rekening || '',
            status: user.status || 'active',
            password: '',
        });
        setFormError(null);
        setDrawerState({
            isOpen: true,
            mode: 'edit',
            userId: user.id || user.id_user || null,
        });
    };

    const handleSwitchToEdit = () => {
        if (!activeUser) return;
        const validBidangId = subjects.some((s) => s.id === activeUser.bidang_id)
            ? (activeUser.bidang_id || '')
            : (subjects.find((s) => s.name === activeUser.subject)?.id || '');

        setFormData({
            name: activeUser.name || activeUser.nama_lengkap || '',
            username: activeUser.username || '',
            identifier:
                activeUser.nomor_induk && activeUser.nomor_induk !== '-'
                    ? activeUser.nomor_induk
                    : activeUser.identifier && activeUser.identifier !== '-' && activeUser.identifier !== activeUser.username
                    ? activeUser.identifier
                    : '',
            email: activeUser.email || '',
            role: activeUser.role || 'student',
            bidang_id: validBidangId,
            class: activeUser.class || activeUser.kelas || '',
            angkatan: activeUser.angkatan || '',
            tarif_per_sesi: activeUser.tarif_per_sesi ? Number(activeUser.tarif_per_sesi) : '',
            mitra: activeUser.mitra || '',
            bank: activeUser.bank || '',
            no_rekening: activeUser.no_rekening || '',
            status: activeUser.status || 'active',
            password: '',
        });
        setFormError(null);
        setDrawerState((prev) => ({ ...prev, mode: 'edit' }));
    };

    const handleCancelEdit = () => {
        setFormError(null);
        if (drawerState.userId) {
            setDrawerState((prev) => ({ ...prev, mode: 'detail' }));
        } else {
            handleCloseDrawer();
        }
    };

    const handleOpenAdd = () => {
        setAddStep('select_role');
        setFormData({
            name: '',
            username: '',
            identifier: '',
            email: '',
            role: 'student',
            bidang_id: subjects[0]?.id || '',
            class: '',
            angkatan: String(new Date().getFullYear()),
            tarif_per_sesi: '',
            mitra: '',
            bank: '',
            no_rekening: '',
            status: 'active',
            password: '',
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
            class: chosenRole === 'student' ? prev.class : '',
            bidang_id: chosenRole === 'student' ? (prev.bidang_id || subjects[0]?.id || '') : prev.bidang_id,
            tarif_per_sesi: chosenRole === 'industry_mentor' ? prev.tarif_per_sesi : '',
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

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        if (isSaving) return;
        setFormError(null);

        const trimmedName = formData.name.trim();
        const trimmedUsername = formData.username.trim().toLowerCase();
        const trimmedIdentifier = formData.identifier.trim();
        const trimmedEmail = formData.email.trim();
        const selectedRole = formData.role;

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

        if (!isValidUsernameFormat(trimmedUsername)) {
            const err = 'Username harus 3–50 karakter dan hanya boleh huruf, angka, titik, underscore, atau strip';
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

        if (selectedRole === 'student' && !/^\d+$/.test(trimmedIdentifier)) {
            const err = 'Nomor Induk / NISN siswa hanya boleh berisi angka';
            setFormError(err);
            showToast(err, 'error');
            return;
        }

        if (selectedRole === 'industry_mentor') {
            if (!formData.mitra.trim()) {
                const err = 'Nama perusahaan mitra industri wajib diisi';
                setFormError(err);
                showToast(err, 'error');
                return;
            }
            if (formData.no_rekening.trim() && !/^[0-9\s-]{5,30}$/.test(formData.no_rekening.trim())) {
                const err = 'Nomor rekening hanya boleh berisi angka, spasi, atau tanda hubung (minimal 5 digit)';
                setFormError(err);
                showToast(err, 'error');
                return;
            }
            if (formData.tarif_per_sesi === '' || !Number.isFinite(Number(formData.tarif_per_sesi)) || Number(formData.tarif_per_sesi) <= 0) {
                const err = 'Tarif honor per sesi wajib diisi lebih dari Rp 0';
                setFormError(err);
                showToast(err, 'error');
                return;
            }
        }

        if (!trimmedEmail) {
            const err = 'Email akun wajib diisi';
            setFormError(err);
            showToast(err, 'error');
            return;
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
            const err = 'Format email tidak sesuai (contoh: nama@smktelkom-sda.sch.id)';
            setFormError(err);
            showToast(err, 'error');
            return;
        }

        const trimmedPassword = (formData.password || '').trim();
        if (drawerState.mode === 'add' && trimmedPassword.length < 8) {
            const err = 'Kata sandi awal minimal 8 karakter';
            setFormError(err);
            showToast(err, 'error');
            return;
        }
        if (drawerState.mode === 'edit' && trimmedPassword.length > 0 && trimmedPassword.length < 8) {
            const err = 'Kata sandi baru minimal 8 karakter';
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

        if (selectedRole === 'student' && subjects.length > 0 && !formData.bidang_id) {
            const err = 'Bidang keahlian wajib dipilih untuk siswa';
            setFormError(err);
            showToast(err, 'error');
            return;
        }

        if (selectedRole === 'student' && !formData.class.trim()) {
            const err = 'Kelas siswa wajib dipilih';
            setFormError(err);
            showToast(err, 'error');
            return;
        }

        if (selectedRole === 'student' && formData.angkatan.trim() && !/^\d{4}$/.test(formData.angkatan.trim())) {
            const err = 'Angkatan siswa harus berupa 4 digit tahun (contoh: 2026)';
            setFormError(err);
            showToast(err, 'error');
            return;
        }

        const currentTargetId = drawerState.userId || activeUser?.id || activeUser?.id_user;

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
            bidang_id: (isStudent || isTeacher) ? (formData.bidang_id || null) : null,
            subject: (isStudent || isTeacher) ? (selectedSub?.name || '') : undefined,
            class: isStudent ? (formData.class.trim() || undefined) : undefined,
            kelas: isStudent ? (formData.class.trim() || undefined) : undefined,
            angkatan: isStudent ? (formData.angkatan.trim() || undefined) : undefined,
            tarif_per_sesi: isIndustry ? Number(formData.tarif_per_sesi || 0) : undefined,
            mitra: isIndustry ? (formData.mitra.trim() || undefined) : undefined,
            bank: isIndustry ? (formData.bank.trim() || undefined) : undefined,
            no_rekening: isIndustry ? (formData.no_rekening.trim() || undefined) : undefined,
            status: formData.status,
            ...(trimmedPassword ? { password: trimmedPassword } : {}),
            avatar:
                drawerState.mode === 'edit'
                    ? (activeUser?.foto_profil || activeUser?.avatar || getSafeAvatarUrl(trimmedName))
                    : getSafeAvatarUrl(trimmedName),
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

    const handlePromptDelete = (id: string, name: string, e?: React.MouseEvent) => {
        if (e) e.stopPropagation();
        setDeleteModal({
            isOpen: true,
            userId: id,
            userName: name,
        });
    };

    const handleConfirmDelete = async () => {
        if (!deleteModal.userId || isDeletingUser) return;
        const targetId = deleteModal.userId;
        try {
            setIsDeletingUser(true);
            await userService.delete(targetId);
            setUsers((prev) => prev.filter((u) => u.id !== targetId && u.id_user !== targetId));
            if (drawerState.userId === targetId) {
                handleCloseDrawer();
            }
            setDeleteModal({ isOpen: false, userId: '', userName: '' });
            showToast('Data Berhasil Dihapus', 'success');
        } catch (err: unknown) {
            const msg = (err instanceof Error ? err.message : '') || 'Gagal menghapus pengguna';
            showToast(msg, 'error');
        } finally {
            setIsDeletingUser(false);
        }
    };

    const handleResetUserPhoto = async (target: AppUserDTO) => {
        const targetId = String(target.id || target.id_user || '');
        if (!targetId || isResettingPhoto) return;
        setIsResettingPhoto(true);
        try {
            const updated = await userService.resetFotoProfil(targetId);
            setUsers((prev) =>
                prev.map((u) =>
                    String(u.id) === targetId || String(u.id_user) === targetId
                        ? (updated || { ...u, foto_profil: null, avatar: '' })
                        : u
                )
            );
            showToast('Foto profil pengguna direset ke inisial default.', 'success');
        } catch (err: unknown) {
            showToast((err instanceof Error ? err.message : '') || 'Gagal mereset foto profil pengguna.', 'error');
        } finally {
            setIsResettingPhoto(false);
        }
    };

    const handleToggleSelectionMode = () => {
        setIsSelectionMode((prev) => {
            if (prev) setSelectedIds(new Set());
            return !prev;
        });
    };

    const handleToggleSelectUser = (userId: string) => {
        setSelectedIds((prev) => {
            const next = new Set(prev);
            if (next.has(userId)) next.delete(userId);
            else next.add(userId);
            return next;
        });
    };

    const handleSelectAllToggle = (selectableIds: string[]) => {
        if (selectableIds.length === 0) return;
        const allChecked = selectableIds.every((id) => selectedIds.has(id));
        if (allChecked) {
            setSelectedIds((prev) => {
                const next = new Set(prev);
                selectableIds.forEach((id) => next.delete(id));
                return next;
            });
        } else {
            setSelectedIds((prev) => {
                const next = new Set(prev);
                selectableIds.forEach((id) => next.add(id));
                return next;
            });
        }
    };

    const handleExecuteBulkAction = async () => {
        const action = bulkActionModal.action;
        const ids = Array.from(selectedIds);
        if (!action || ids.length === 0 || isExecutingBulk) return;

        setIsExecutingBulk(true);
        try {
            if (action === 'delete') {
                const res = await userService.bulkDelete(ids);
                showToast(res.message, 'success');
            } else {
                const targetStatus = action === 'activate' ? 'active' : 'inactive';
                const res = await userService.bulkStatus(ids, targetStatus);
                showToast(res.message, 'success');
            }
            setBulkActionModal({ isOpen: false, action: null });
            setSelectedIds(new Set());
            setIsSelectionMode(false);
            await loadInitialData();
        } catch (err: unknown) {
            showToast((err instanceof Error ? err.message : '') || 'Gagal memproses aksi massal pengguna.', 'error');
        } finally {
            setIsExecutingBulk(false);
        }
    };

    const handleCancelDelete = () => {
        if (isDeletingUser) return;
        setDeleteModal({ isOpen: false, userId: '', userName: '' });
    };

    const handleDownloadTemplate = async (format: 'xlsx' | 'csv' = 'xlsx') => {
        const roleForTemplate = importDefaultRole === 'auto' ? 'student' : importDefaultRole;
        const filenameBase =
            roleForTemplate === 'internal_mentor'
                ? 'template_import_guru_dtp'
                : roleForTemplate === 'industry_mentor'
                ? 'template_import_mentor_dtp'
                : 'template_import_siswa_dtp';

        if (format === 'xlsx') {
            if (roleForTemplate === 'internal_mentor') {
                await downloadExcel(
                    `${filenameBase}.xlsx`,
                    ['NIP', 'Nama Guru', 'Bidang DTP', 'Email'],
                    [
                        ['GURU-DEV-01', 'Putri Ayu Zartika, S.Tr.T., M.T.', 'Software Developer', 'putri_ayu@smktelkom-sda.sch.id'],
                        ['GURU-CLD-01', 'Novra Edi Pratama, S.ST.', 'Cloud Engineer', 'novra_edi@smktelkom-sda.sch.id'],
                    ],
                    'Template Guru'
                );
                return;
            }
            if (roleForTemplate === 'industry_mentor') {
                await downloadExcel(
                    `${filenameBase}.xlsx`,
                    ['No', 'Bidang DTP', 'Nama Mentor', 'Mitra', 'Nama Bank', 'No Rekening', 'Harga'],
                    [
                        ['1', 'Cloud Engineer', 'Jose Bagus Ramadhan', 'Google Cloud Community', 'BNI', '1341694118', '400000'],
                        ['2', 'Software Developer', 'Muhamad Iqbal Permana', 'PT Floo Integra Digital', 'BCA', '4700232536', '350000'],
                    ],
                    'Template Mentor'
                );
                return;
            }
            await downloadExcel(
                `${filenameBase}.xlsx`,
                ['NOMOR INDUK', 'KELAS', 'BIDANG DTP', 'NAMA'],
                [
                    ['1445/202.065', 'XI SIJA 1', 'Software Developer', 'Budi Santoso'],
                    ['1518/1152.067', 'XI TJAT 2', 'Artificial Intelligence (AI) Specialist', 'Siti Rahma'],
                ],
                'Template Siswa'
            );
            return;
        }
        const csvContent = userService.generateCsvTemplate(roleForTemplate);
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', `${filenameBase}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    };

    const resetImportState = () => {
        setImportFile(null);
        setImportSheets([]);
        setSelectedSheetIdx(0);
        setImportError(null);
        setImportResult(null);
        setCopiedCredentials(false);
    };

    const handleCloseImportModal = () => {
        resetImportState();
        setIsImportModalOpen(false);
    };

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        setImportError(null);
        setImportResult(null);
        setCopiedCredentials(false);
        const file = e.target.files?.[0];
        if (!file) return;
        const fileErr = validateUploadFile(file, {
            allowedExtensions: SPREADSHEET_UPLOAD_EXTENSIONS,
            maxSizeMb: 5,
            label: 'Berkas impor',
        });
        if (fileErr) {
            setImportFile(null);
            setImportSheets([]);
            setImportError(fileErr);
            e.target.value = '';
            return;
        }

        try {
            let parsedSheets: SpreadsheetSheetData[] = [];
            if (file.name.toLowerCase().endsWith('.csv')) {
                const text = await file.text();
                const rows = parseCsvText(text);
                if (rows.length > 0) {
                    parsedSheets = [{ name: 'CSV', rows }];
                }
            } else {
                const buffer = new Uint8Array(await file.arrayBuffer());
                parsedSheets = await parseSpreadsheetWorkbook(buffer);
            }

            if (parsedSheets.length === 0) {
                setImportFile(null);
                setImportSheets([]);
                setImportError('Berkas tidak memiliki baris data yang dapat dibaca.');
                e.target.value = '';
                return;
            }

            const bestIdx = pickBestSheetIndex(parsedSheets);
            setImportSheets(parsedSheets);
            setSelectedSheetIdx(bestIdx);
            setImportFile(file);
        } catch {
            setImportFile(null);
            setImportSheets([]);
            setImportError('Gagal membaca berkas Excel/CSV. Pastikan berkas tidak rusak.');
        }
    };

    const handleInitOfficialBidangs = async () => {
        try {
            setIsInitializingBidang(true);
            setImportError(null);
            const initialized = await subjectService.initOfficial();
            setSubjects(initialized);
            showToast('9 Bidang DTP resmi berhasil disiapkan', 'success');
        } catch (err: unknown) {
            const msg = (err instanceof Error ? err.message : '') || 'Gagal menyiapkan 9 bidang resmi.';
            setImportError(msg);
            showToast(msg, 'error');
        } finally {
            setIsInitializingBidang(false);
        }
    };

    const handleExecuteImport = async () => {
        if (!importFile) {
            setImportError('Silakan pilih berkas Excel (.xlsx/.xls) atau CSV terlebih dahulu.');
            return;
        }

        try {
            setIsImporting(true);
            setImportError(null);

            const selectedRows = importSheets[selectedSheetIdx]?.rows;
            const result = await userService.importSpreadsheetFile(
                importFile,
                subjects.map((s) => ({ id: s.id, name: s.name })),
                {
                    defaultRole: importDefaultRole,
                    selectedRows,
                }
            );

            const [freshUsers, freshSubjects] = await Promise.all([
                userService.getAll(),
                subjectService.getAll().catch(() => subjects),
            ]);
            setUsers(freshUsers);
            if (freshSubjects) setSubjects(freshSubjects);

            setImportResult(result);
            setImportFile(null);
            setImportSheets([]);
            const extraBidang =
                result.autoCreatedBidangs && result.autoCreatedBidangs.length > 0
                    ? ` • ${result.autoCreatedBidangs.length} bidang resmi dibuat otomatis`
                    : '';
            const extraSkip =
                result.skippedCount && result.skippedCount > 0 ? ` • ${result.skippedCount} duplikat dilewati` : '';
            showToast(
                `Berhasil mengimpor ${result.importedCount} akun (password default: password123${extraBidang}${extraSkip})`,
                'success'
            );
        } catch (err: unknown) {
            const msg = (err instanceof Error ? err.message : '') || 'Gagal memproses berkas import. Pastikan format Excel/CSV valid.';
            setImportError(msg);
            showToast(msg, 'error');
        } finally {
            setIsImporting(false);
        }
    };

    const handleCopyCredentials = async () => {
        if (!importResult || importResult.users.length === 0) return;
        const lines = [
            ['Nama Lengkap', 'Username', 'Password Default', 'Peran', 'Bidang'].join('\t'),
            ...importResult.users.map((u) =>
                [
                    u.name || u.nama_lengkap || '-',
                    u.username,
                    'password123',
                    ROLE_LABELS[u.role] || u.role,
                    u.subject || '-',
                ].join('\t')
            ),
        ];
        try {
            await navigator.clipboard.writeText(lines.join('\n'));
            setCopiedCredentials(true);
            showToast('Daftar username & password berhasil disalin', 'success');
            setTimeout(() => setCopiedCredentials(false), 2500);
        } catch {
            showToast('Gagal menyalin ke clipboard', 'error');
        }
    };

    const handleDownloadCredentials = async () => {
        if (!importResult || importResult.users.length === 0) return;
        await downloadExcel(
            `kredensial_akun_dtp_${new Date().toISOString().slice(0, 10)}.xlsx`,
            ['Nama Lengkap', 'Username Login', 'Password Default', 'Peran', 'Bidang', 'NIS / NIP'],
            importResult.users.map((u) => [
                u.name || u.nama_lengkap || '-',
                u.username,
                'password123',
                ROLE_LABELS[u.role] || u.role,
                u.subject || '-',
                u.identifier || '-',
            ]),
            'Kredensial Akun'
        );
    };

    const buildUserExportPayload = () => {
        const headers = [
            'Nama Lengkap',
            'Username',
            'NIS/NIP',
            'Email',
            'Role',
            'Bidang',
            'Kelas',
            'Angkatan',
            'Mitra',
            'Bank',
            'No Rekening',
            'Status',
        ];
        const rows = filteredUsers.map((u) => [
            u.name || u.nama_lengkap || '-',
            u.username || '-',
            u.identifier || '-',
            u.email || '-',
            ROLE_LABELS[u.role] || u.role,
            u.subject || subjects.find((s) => s.id === u.bidang_id)?.name || '-',
            u.class || u.kelas || '-',
            u.angkatan || '-',
            u.mitra || '-',
            u.bank || '-',
            u.no_rekening || '-',
            u.status === 'active' ? 'Aktif' : 'Nonaktif',
        ]);
        const dateTag = new Date().toISOString().split('T')[0];
        return { headers, rows, dateTag };
    };

    const handleExportUsersCsv = () => {
        if (filteredUsers.length === 0) {
            showToast('Tidak ada data pengguna untuk di-export', 'error');
            return;
        }
        const { headers, rows, dateTag } = buildUserExportPayload();
        downloadCsv(`dtp-pengguna-${roleFilter}-${dateTag}.csv`, headers, rows);
        showToast(`Berhasil meng-export ${filteredUsers.length} pengguna (.csv)`, 'success');
    };

    const handleExportUsersExcel = async () => {
        if (filteredUsers.length === 0) {
            showToast('Tidak ada data pengguna untuk di-export', 'error');
            return;
        }
        const { headers, rows, dateTag } = buildUserExportPayload();
        await downloadExcel(`dtp-pengguna-${roleFilter}-${dateTag}.xlsx`, headers, rows, 'Daftar Pengguna');
        showToast(`Berhasil meng-export ${filteredUsers.length} pengguna (.xlsx)`, 'success');
    };

    const roleCounts = useMemo(() => {
        const counts = {
            all: users.length,
            admin: 0,
            internal_mentor: 0,
            industry_mentor: 0,
            student: 0,
        };
        for (const u of users) {
            if (u.role === 'admin') counts.admin += 1;
            else if (u.role === 'internal_mentor') counts.internal_mentor += 1;
            else if (u.role === 'industry_mentor') counts.industry_mentor += 1;
            else if (u.role === 'student') counts.student += 1;
        }
        return counts;
    }, [users]);

    return (
        <div className="w-full max-w-[1680px] mx-auto space-y-3 md:space-y-4 pb-12">
            {toast && (
                <Toast
                    message={toast.message}
                    variant={toast.type}
                    onClose={() => setToast(null)}
                />
            )}

            <div className="hidden md:flex lg:hidden flex-col xl:flex-row xl:items-center justify-between gap-3 pt-0.5">
                <div className="min-w-0 shrink-0">
                    <div className="flex items-center gap-2">
                        <h1 className="text-2xl font-extrabold text-neutral-900 tracking-tight leading-tight whitespace-nowrap">
                            Kelola Pengguna Sistem DTP
                        </h1>
                        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-neutral-100 text-neutral-600 font-mono whitespace-nowrap shrink-0">
                            {users.length} Akun
                        </span>
                    </div>
                </div>

                <div className="flex items-center flex-wrap xl:flex-nowrap xl:justify-end gap-2 shrink-0">
                    <button
                        type="button"
                        onClick={loadInitialData}
                        disabled={isLoading}
                        className="inline-flex items-center justify-center h-9 px-3 bg-white hover:bg-neutral-50 text-neutral-600 border border-neutral-200/90 font-semibold text-xs rounded-xl shadow-2xs transition-all cursor-pointer shrink-0 whitespace-nowrap disabled:opacity-50"
                        title="Segarkan data dari backend"
                        aria-label="Segarkan data pengguna"
                    >
                        <RotateCcw className={clsx('h-3.5 w-3.5 mr-1.5 shrink-0', isLoading && 'animate-spin')} />
                        <span>Segarkan</span>
                    </button>

                    <button
                        type="button"
                        onClick={handleExportUsersExcel}
                        className="inline-flex items-center justify-center gap-1.5 h-9 px-3 bg-white hover:bg-neutral-50 hover:border-neutral-300 active:scale-[0.98] text-neutral-800 border border-neutral-200/90 font-semibold text-xs rounded-xl shadow-2xs transition-all cursor-pointer whitespace-nowrap shrink-0"
                        title="Ekspor daftar pengguna ke Excel (.xlsx)"
                    >
                        <Download className="h-3.5 w-3.5 text-neutral-700 shrink-0" />
                        <span>.xlsx</span>
                    </button>

                    <button
                        type="button"
                        onClick={handleExportUsersCsv}
                        className="inline-flex items-center justify-center gap-1.5 h-9 px-3 bg-white hover:bg-neutral-50 hover:border-neutral-300 active:scale-[0.98] text-neutral-700 border border-neutral-200/90 font-semibold text-xs rounded-xl shadow-2xs transition-all cursor-pointer whitespace-nowrap shrink-0"
                        title="Ekspor daftar pengguna tersaring ke CSV"
                    >
                        <Download className="h-3.5 w-3.5 text-neutral-500 shrink-0" />
                        <span>.csv</span>
                    </button>

                    <button
                        type="button"
                        onClick={() => {
                            setIsImportModalOpen(true);
                            setImportError(null);
                            setImportFile(null);
                        }}
                        className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 bg-white hover:bg-neutral-50 hover:border-neutral-300 active:scale-[0.98] text-neutral-700 border border-neutral-200/90 font-semibold text-xs rounded-xl shadow-2xs transition-all cursor-pointer whitespace-nowrap shrink-0"
                        title="Impor Pengguna dari Excel/CSV"
                    >
                        <FileSpreadsheet className="h-3.5 w-3.5 text-neutral-700 shrink-0" />
                        <span>Impor .xlsx/.csv</span>
                    </button>

                    <button
                        type="button"
                        onClick={handleToggleSelectionMode}
                        className={clsx(
                            'inline-flex items-center justify-center gap-1.5 h-9 px-3 border font-semibold text-xs rounded-xl shadow-2xs transition-all cursor-pointer whitespace-nowrap shrink-0',
                            isSelectionMode
                                ? 'bg-neutral-900 text-white border-neutral-900'
                                : 'bg-white hover:bg-neutral-50 text-neutral-700 border-neutral-200/90'
                        )}
                        title="Pilih banyak pengguna sekaligus"
                    >
                        <CheckSquare className="h-3.5 w-3.5 shrink-0" />
                        <span>{isSelectionMode ? 'Batal Pilih' : 'Pilih'}</span>
                    </button>

                    <button
                        type="button"
                        onClick={handleOpenAdd}
                        className="inline-flex items-center justify-center gap-1.5 h-9 px-4 bg-[#D6001C] hover:bg-[#A30015] active:scale-[0.98] text-white font-semibold text-xs rounded-xl shadow-2xs transition-all cursor-pointer whitespace-nowrap shrink-0"
                    >
                        <Plus className="h-3.5 w-3.5 shrink-0" />
                        <span>Tambah User</span>
                    </button>
                </div>
            </div>

            <div className="-mx-3.5 sm:-mx-6 md:mx-0 px-3.5 sm:px-6 -mt-3.5 sm:-mt-6 md:mt-0 border-t-0 md:border border-b border-neutral-200/90 bg-white py-2.5 sm:py-3.5 md:py-4 md:rounded-2xl md:shadow-2xs">
                <div className="grid grid-cols-4 divide-x divide-neutral-200">
                    <div className="px-1.5 sm:px-3 lg:px-4 first:pl-0 min-w-0 select-none">
                        <div className="flex items-center justify-between gap-1.5">
                            <span className="text-[10px] sm:text-[11px] font-bold text-neutral-700 uppercase tracking-wider leading-tight min-w-0 truncate">
                                <span className="sm:hidden">Total</span>
                                <span className="hidden sm:inline">Total Akun</span>
                            </span>
                            <Users className="w-4 h-4 text-neutral-600 shrink-0 hidden sm:block" />
                        </div>
                        <div className="mt-0.5 sm:mt-1.5 flex items-baseline gap-x-1 flex-wrap">
                            <span className="text-base sm:text-2xl lg:text-3xl font-bold font-mono text-neutral-900 tracking-tight">
                                {roleCounts.all}
                            </span>
                            <span className="hidden sm:inline text-xs text-neutral-700 font-medium">Pengguna</span>
                        </div>
                    </div>

                    <div className="px-1.5 sm:px-3 lg:px-4 min-w-0 select-none">
                        <div className="flex items-center justify-between gap-1.5">
                            <span className="text-[10px] sm:text-[11px] font-bold text-neutral-700 uppercase tracking-wider leading-tight min-w-0 truncate">
                                <span className="sm:hidden">Internal</span>
                                <span className="hidden sm:inline">Guru Internal</span>
                            </span>
                            <UserCheck className="w-4 h-4 text-neutral-600 shrink-0 hidden sm:block" />
                        </div>
                        <div className="mt-0.5 sm:mt-1.5 flex items-baseline gap-x-1 flex-wrap">
                            <span className="text-base sm:text-2xl lg:text-3xl font-bold font-mono text-neutral-900 tracking-tight">
                                {roleCounts.internal_mentor}
                            </span>
                            <span className="hidden sm:inline text-xs text-neutral-700 font-medium">Pengajar</span>
                        </div>
                    </div>

                    <div className="px-1.5 sm:px-3 lg:px-4 min-w-0 select-none">
                        <div className="flex items-center justify-between gap-1.5">
                            <span className="text-[10px] sm:text-[11px] font-bold text-neutral-700 uppercase tracking-wider leading-tight min-w-0 truncate">
                                <span className="sm:hidden">Industri</span>
                                <span className="hidden sm:inline">Mentor Industri</span>
                            </span>
                            <Shield className="w-4 h-4 text-neutral-600 shrink-0 hidden sm:block" />
                        </div>
                        <div className="mt-0.5 sm:mt-1.5 flex items-baseline gap-x-1 flex-wrap">
                            <span className="text-base sm:text-2xl lg:text-3xl font-bold font-mono text-neutral-900 tracking-tight">
                                {roleCounts.industry_mentor}
                            </span>
                            <span className="hidden sm:inline text-xs text-neutral-700 font-medium">Mentor</span>
                        </div>
                    </div>

                    <div className="px-1.5 sm:px-3 lg:px-4 last:pr-0 min-w-0 select-none">
                        <div className="flex items-center justify-between gap-1.5">
                            <span className="text-[10px] sm:text-[11px] font-bold text-neutral-700 uppercase tracking-wider leading-tight min-w-0 truncate">
                                <span className="sm:hidden">Siswa</span>
                                <span className="hidden sm:inline">Siswa DTP</span>
                            </span>
                            <User className="w-4 h-4 text-neutral-600 shrink-0 hidden sm:block" />
                        </div>
                        <div className="mt-0.5 sm:mt-1.5 flex items-baseline gap-x-1 flex-wrap">
                            <span className="text-base sm:text-2xl lg:text-3xl font-bold font-mono text-neutral-900 tracking-tight">
                                {roleCounts.student}
                            </span>
                            <span className="hidden sm:inline text-xs text-neutral-700 font-medium">Siswa</span>
                        </div>
                    </div>
                </div>
            </div>

            <div className="-mx-3.5 sm:-mx-6 md:mx-0 bg-white border-y md:border border-neutral-200/90 md:rounded-2xl md:shadow-2xs overflow-hidden !mt-0 md:!mt-4">
                <div className="pl-0 pr-3.5 sm:pr-5 border-b border-neutral-200/80 bg-white flex items-stretch justify-between gap-3 overflow-x-auto no-scrollbar">
                    <div className="flex items-stretch shrink-0">
                {(
                    [
                        { key: 'users' as const, label: 'Daftar Pengguna', icon: Users },
                        { key: 'mapping' as const, label: `Pemetaan Terpadu (${subjects.length})`, icon: Layers },
                    ] as const
                ).map((tab) => {
                    const Icon = tab.icon;
                    const active = activeMasterTab === tab.key;
                    return (
                        <button
                            key={tab.key}
                            type="button"
                            onClick={() => setActiveMasterTab(tab.key)}
                            className={clsx(
                                'inline-flex items-center gap-1.5 px-4 sm:px-5 py-3 text-xs font-semibold whitespace-nowrap relative cursor-pointer transition-colors shrink-0',
                                active
                                    ? 'text-neutral-900 after:absolute after:bottom-0 after:left-0 after:right-0 after:h-0.5 after:bg-[#D6001C]'
                                    : 'text-neutral-500 hover:text-neutral-800'
                            )}
                        >
                            <Icon className="h-3.5 w-3.5 shrink-0" />
                            <span>{tab.label}</span>
                        </button>
                    );
                })}
                    </div>

                    <div className="hidden lg:flex items-center gap-1.5 py-2 shrink-0">
                        <button
                            type="button"
                            onClick={loadInitialData}
                            disabled={isLoading}
                            className="inline-flex items-center justify-center h-8 px-2.5 bg-white hover:bg-neutral-50 text-neutral-600 border border-neutral-200/90 font-semibold text-xs rounded-xl transition-all cursor-pointer shrink-0 whitespace-nowrap disabled:opacity-50"
                            title="Segarkan data dari backend"
                            aria-label="Segarkan data pengguna"
                        >
                            <RotateCcw className={clsx('h-3.5 w-3.5 mr-1.5 shrink-0', isLoading && 'animate-spin')} />
                            <span>Segarkan</span>
                        </button>

                        <button
                            type="button"
                            onClick={handleExportUsersExcel}
                            className="inline-flex items-center justify-center gap-1.5 h-8 px-2.5 bg-white hover:bg-neutral-50 hover:border-neutral-300 active:scale-[0.98] text-neutral-800 border border-neutral-200/90 font-semibold text-xs rounded-xl transition-all cursor-pointer whitespace-nowrap shrink-0"
                            title="Ekspor daftar pengguna ke Excel (.xlsx)"
                        >
                            <Download className="h-3.5 w-3.5 text-neutral-700 shrink-0" />
                            <span>.xlsx</span>
                        </button>

                        <button
                            type="button"
                            onClick={handleExportUsersCsv}
                            className="inline-flex items-center justify-center gap-1.5 h-8 px-2.5 bg-white hover:bg-neutral-50 hover:border-neutral-300 active:scale-[0.98] text-neutral-700 border border-neutral-200/90 font-semibold text-xs rounded-xl transition-all cursor-pointer whitespace-nowrap shrink-0"
                            title="Ekspor daftar pengguna tersaring ke CSV"
                        >
                            <Download className="h-3.5 w-3.5 text-neutral-500 shrink-0" />
                            <span>.csv</span>
                        </button>

                        <button
                            type="button"
                            onClick={() => {
                                setIsImportModalOpen(true);
                                setImportError(null);
                                setImportFile(null);
                            }}
                            className="inline-flex items-center justify-center gap-1.5 h-8 px-3 bg-white hover:bg-neutral-50 hover:border-neutral-300 active:scale-[0.98] text-neutral-700 border border-neutral-200/90 font-semibold text-xs rounded-xl transition-all cursor-pointer whitespace-nowrap shrink-0"
                            title="Impor Pengguna dari Excel/CSV"
                        >
                            <FileSpreadsheet className="h-3.5 w-3.5 text-neutral-700 shrink-0" />
                            <span>Impor</span>
                        </button>

                        <button
                            type="button"
                            onClick={handleToggleSelectionMode}
                            className={clsx(
                                'inline-flex items-center justify-center gap-1.5 h-8 px-3 border font-semibold text-xs rounded-xl transition-all cursor-pointer whitespace-nowrap shrink-0',
                                isSelectionMode
                                    ? 'bg-neutral-900 text-white border-neutral-900'
                                    : 'bg-white hover:bg-neutral-50 hover:border-neutral-300 text-neutral-700 border-neutral-200/90'
                            )}
                            title="Pilih banyak pengguna sekaligus"
                        >
                            <CheckSquare className="h-3.5 w-3.5 shrink-0" />
                            <span>{isSelectionMode ? 'Batal Pilih' : 'Pilih'}</span>
                        </button>

                        <button
                            type="button"
                            onClick={handleOpenAdd}
                            className="inline-flex items-center justify-center gap-1.5 h-8 px-3.5 bg-[#D6001C] hover:bg-[#A30015] active:scale-[0.98] text-white font-semibold text-xs rounded-xl shadow-2xs transition-all cursor-pointer whitespace-nowrap shrink-0"
                        >
                            <Plus className="h-3.5 w-3.5 shrink-0" />
                            <span>Tambah User</span>
                        </button>
                    </div>
                </div>

            {authError && (
                <div className="px-3.5 sm:px-5 py-3.5 border-b border-neutral-200 border-l-4 border-l-[#D6001C] bg-white">
                    <FormNotice
                        variant="error"
                        title={authError.title}
                        className="border-0 shadow-none px-0 py-0"
                        action={
                            authError.actionUrl === '#retry' ? (
                                <button
                                    type="button"
                                    onClick={loadInitialData}
                                    className="px-3.5 py-2 bg-neutral-900 hover:bg-black text-white font-semibold rounded-lg text-xs transition-all cursor-pointer"
                                >
                                    {authError.actionLabel}
                                </button>
                            ) : (
                                <Link
                                    href={authError.actionUrl}
                                    className="px-3.5 py-2 bg-[#D6001C] hover:bg-[#A30015] text-white font-semibold rounded-lg text-xs transition-all cursor-pointer inline-flex items-center gap-1.5"
                                >
                                    <span>{authError.actionLabel}</span>
                                    <ArrowRight className="h-3.5 w-3.5" />
                                </Link>
                            )
                        }
                    >
                        <p className="text-neutral-600 leading-relaxed max-w-3xl break-words">
                            {authError.message}
                        </p>
                    </FormNotice>
                </div>
            )}

            {activeMasterTab === 'users' && (
                <>
                    <div className="hidden md:flex items-stretch px-0 border-b border-neutral-200/80 bg-neutral-50/70 overflow-x-auto no-scrollbar">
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
                                        'px-4 lg:px-5 py-2.5 text-xs font-semibold whitespace-nowrap transition-all cursor-pointer relative shrink-0 flex items-center gap-1.5 focus:outline-none',
                                        isSelected
                                            ? 'text-neutral-900 bg-white after:absolute after:bottom-0 after:left-0 after:right-0 after:h-0.5 after:bg-[#D6001C]'
                                            : 'text-neutral-500 hover:text-neutral-900 hover:bg-white/60'
                                    )}
                                >
                                    <span>{tab.label}</span>
                                    <span
                                        className={clsx(
                                            'text-[10px] font-mono font-bold px-1.5 py-0.2 rounded-full transition-colors',
                                            isSelected ? 'bg-neutral-900 text-white' : 'bg-neutral-200/80 text-neutral-600'
                                        )}
                                    >
                                        {roleCounts[tab.key]}
                                    </span>
                                </button>
                            );
                        })}
                    </div>

                    <div className="border-b border-neutral-200/80 bg-white">
                        <div className="flex items-center md:flex-wrap lg:flex-nowrap justify-between gap-2 md:gap-2.5 px-3.5 sm:px-5 py-2 sm:py-2.5">
                            <div className="relative flex-1 min-w-0 md:min-w-[200px] flex items-center">
                                <Search className="h-3.5 w-3.5 text-neutral-400 shrink-0 pointer-events-none" />
                                <input
                                    type="text"
                                    placeholder={roleFilter === 'student' ? 'Cari siswa, NIS, kelas, bidang...' : 'Cari nama, username, NIP, email...'}
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    className="w-full h-9 sm:h-8 pl-2.5 pr-2 text-base sm:text-xs bg-transparent border-0 focus:outline-none text-neutral-900 placeholder:text-neutral-400"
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

                            <div className="flex md:hidden items-center gap-1.5 shrink-0" ref={mobileActionRef}>
                                <button
                                    type="button"
                                    onClick={handleToggleSelectionMode}
                                    className={clsx(
                                        'h-8 px-2.5 border font-semibold text-xs rounded-lg inline-flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap',
                                        isSelectionMode
                                            ? 'bg-neutral-900 text-white border-neutral-900'
                                            : 'bg-white text-neutral-700 border-neutral-200/90 hover:bg-neutral-50'
                                    )}
                                >
                                    <CheckSquare className="h-3.5 w-3.5 shrink-0" />
                                    <span>{isSelectionMode ? 'Batal' : 'Pilih'}</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={handleOpenAdd}
                                    className="h-8 px-2.5 bg-[#D6001C] hover:bg-[#A30015] active:scale-[0.98] text-white font-semibold text-xs rounded-lg inline-flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap"
                                >
                                    <Plus className="h-3.5 w-3.5 shrink-0" />
                                    <span>Tambah</span>
                                </button>
                                <div className="relative">
                                    <button
                                        type="button"
                                        onClick={() => setIsMobileActionOpen((prev) => !prev)}
                                        className="h-8 w-8 rounded-lg border border-neutral-200/90 bg-white hover:bg-neutral-50 text-neutral-700 flex items-center justify-center cursor-pointer"
                                        aria-label="Menu aksi lainnya"
                                        title="Menu aksi lainnya"
                                    >
                                        <MoreVertical className="h-4 w-4" />
                                    </button>
                                    {isMobileActionOpen && (
                                        <div className="absolute right-0 top-full mt-1.5 w-48 bg-white border border-neutral-200 rounded-xl shadow-xl py-1 z-50 animate-in fade-in zoom-in-95 duration-100">
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setIsMobileActionOpen(false);
                                                    setIsImportModalOpen(true);
                                                    setImportError(null);
                                                    setImportFile(null);
                                                }}
                                                className="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-neutral-800 hover:bg-neutral-50 flex items-center gap-2.5 cursor-pointer"
                                            >
                                                <FileSpreadsheet className="h-3.5 w-3.5 text-neutral-600 shrink-0" />
                                                <span>Impor .xlsx / .csv</span>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setIsMobileActionOpen(false);
                                                    handleExportUsersExcel();
                                                }}
                                                className="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-neutral-800 hover:bg-neutral-50 flex items-center gap-2.5 cursor-pointer"
                                            >
                                                <Download className="h-3.5 w-3.5 text-neutral-600 shrink-0" />
                                                <span>Ekspor Excel (.xlsx)</span>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setIsMobileActionOpen(false);
                                                    handleExportUsersCsv();
                                                }}
                                                className="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-neutral-700 hover:bg-neutral-50 flex items-center gap-2.5 cursor-pointer"
                                            >
                                                <Download className="h-3.5 w-3.5 text-neutral-400 shrink-0" />
                                                <span>Ekspor CSV (.csv)</span>
                                            </button>
                                            <div className="my-1 border-t border-neutral-100" />
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setIsMobileActionOpen(false);
                                                    loadInitialData();
                                                }}
                                                disabled={isLoading}
                                                className="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-neutral-700 hover:bg-neutral-50 flex items-center gap-2.5 cursor-pointer disabled:opacity-50"
                                            >
                                                <RotateCcw className={clsx('h-3.5 w-3.5 text-neutral-500 shrink-0', isLoading && 'animate-spin')} />
                                                <span>Segarkan Data</span>
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div className="hidden md:flex items-center flex-wrap gap-1.5 shrink-0">
                                {roleFilter === 'student' && (
                                    <>
                                        <div className="relative shrink-0" ref={bidangFilterRef}>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setIsBidangFilterOpen((prev) => !prev);
                                                    setIsClassFilterOpen(false);
                                                    setIsStatusFilterOpen(false);
                                                }}
                                                className={clsx(
                                                    'h-8 px-2.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer',
                                                    selectedBidang !== 'all'
                                                        ? 'bg-neutral-900 text-white border-neutral-900 shadow-2xs'
                                                        : 'bg-neutral-50 hover:bg-neutral-100 text-neutral-700 border-neutral-200/90 hover:text-black'
                                                )}
                                            >
                                                <span className="truncate max-w-[130px]">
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
                                                <div className="absolute right-0 top-full mt-1.5 w-56 bg-white border border-neutral-200 rounded-xl shadow-lg py-1 z-40 animate-in fade-in zoom-in-95 duration-100">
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
                                                            selectedBidang === 'all' ? 'text-[#D6001C] font-semibold bg-neutral-100' : 'text-neutral-700'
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
                                                                    isSelected ? 'text-[#D6001C] font-semibold bg-neutral-100' : 'text-neutral-700'
                                                                )}
                                                            >
                                                                <span className="truncate pr-2">{b.name}</span>
                                                                <span
                                                                    className={clsx(
                                                                        'text-[10px] font-mono px-1.5 py-0.2 rounded font-bold shrink-0',
                                                                        isSelected ? 'bg-white text-[#D6001C] border border-red-300' : 'bg-neutral-100 text-neutral-500'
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

                                        {availableClasses.length > 0 && (
                                            <div className="relative shrink-0" ref={classFilterRef}>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setIsClassFilterOpen((prev) => !prev);
                                                        setIsBidangFilterOpen(false);
                                                        setIsStatusFilterOpen(false);
                                                    }}
                                                    className={clsx(
                                                        'h-8 px-2.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer',
                                                        selectedClass !== 'all'
                                                            ? 'bg-neutral-900 text-white border-neutral-900 shadow-2xs'
                                                            : 'bg-neutral-50 hover:bg-neutral-100 text-neutral-700 border-neutral-200/90 hover:text-black'
                                                    )}
                                                >
                                                    <span className="truncate max-w-[100px]">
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
                                                    <div className="absolute right-0 top-full mt-1.5 w-44 bg-white border border-neutral-200 rounded-xl shadow-lg py-1 z-40 animate-in fade-in zoom-in-95 duration-100">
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
                                                                selectedClass === 'all' ? 'text-[#D6001C] font-semibold bg-neutral-100' : 'text-neutral-700'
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
                                                                        isSelected ? 'text-[#D6001C] font-semibold bg-neutral-100' : 'text-neutral-700'
                                                                    )}
                                                                >
                                                                    <span>{clsName}</span>
                                                                    <span
                                                                        className={clsx(
                                                                            'text-[10px] font-mono px-1.5 py-0.2 rounded font-bold shrink-0',
                                                                            isSelected ? 'bg-white text-[#D6001C] border border-red-300' : 'bg-neutral-100 text-neutral-500'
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

                                        {(selectedBidang !== 'all' || selectedClass !== 'all') && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setSelectedBidang('all');
                                                    setSelectedClass('all');
                                                }}
                                                className="h-8 px-2 text-xs font-semibold text-neutral-500 hover:text-neutral-800 inline-flex items-center gap-1 rounded-lg hover:bg-neutral-200/60 cursor-pointer shrink-0"
                                                title="Reset filter siswa"
                                            >
                                                <X className="h-3.5 w-3.5" />
                                            </button>
                                        )}
                                    </>
                                )}

                                <div className="relative shrink-0" ref={statusFilterRef}>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setIsStatusFilterOpen((prev) => !prev);
                                            setIsMitraFilterOpen(false);
                                            setIsBidangFilterOpen(false);
                                            setIsClassFilterOpen(false);
                                        }}
                                        className={clsx(
                                            'h-8 px-2.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer',
                                            statusFilter !== 'all'
                                                ? 'bg-neutral-900 text-white border-neutral-900 shadow-2xs'
                                                : 'bg-neutral-50 hover:bg-neutral-100 text-neutral-700 border-neutral-200/90 hover:text-black'
                                        )}
                                    >
                                        <span
                                            className={clsx(
                                                'w-1.5 h-1.5 rounded-full shrink-0',
                                                statusFilter === 'active'
                                                    ? 'bg-emerald-400'
                                                    : statusFilter === 'inactive'
                                                    ? 'bg-neutral-400'
                                                    : 'bg-neutral-300'
                                            )}
                                        />
                                        <span>
                                            {statusFilter === 'all' ? 'Status' : statusFilter === 'active' ? 'Aktif' : 'Nonaktif'}
                                        </span>
                                        <ChevronDown
                                            className={clsx(
                                                'h-3 w-3 transition-transform duration-150 shrink-0',
                                                isStatusFilterOpen && 'rotate-180',
                                                statusFilter !== 'all' ? 'text-white/80' : 'text-neutral-400'
                                            )}
                                        />
                                    </button>

                                    {isStatusFilterOpen && (
                                        <div className="absolute right-0 top-full mt-1.5 w-44 bg-white border border-neutral-200 rounded-xl shadow-lg py-1 z-40 animate-in fade-in zoom-in-95 duration-100">
                                            <div className="px-3 py-1.5 text-[10px] font-semibold text-neutral-400 uppercase tracking-wider border-b border-neutral-100">
                                                Filter Status Akun
                                            </div>
                                            {[
                                                { key: 'all' as const, label: 'Semua Status', count: users.length },
                                                { key: 'active' as const, label: 'Aktif', count: users.filter((u) => u.status === 'active').length },
                                                { key: 'inactive' as const, label: 'Nonaktif', count: users.filter((u) => u.status !== 'active').length },
                                            ].map((opt) => (
                                                <button
                                                    key={opt.key}
                                                    type="button"
                                                    onClick={() => {
                                                        setStatusFilter(opt.key);
                                                        setIsStatusFilterOpen(false);
                                                    }}
                                                    className={clsx(
                                                        'w-full px-3 py-2 text-left text-xs flex items-center justify-between hover:bg-neutral-50 transition-colors cursor-pointer',
                                                        statusFilter === opt.key ? 'text-[#D6001C] font-semibold bg-neutral-100' : 'text-neutral-700'
                                                    )}
                                                >
                                                    <span>{opt.label}</span>
                                                    <span className="text-[10px] font-mono text-neutral-400 font-bold">
                                                        {opt.count}
                                                    </span>
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                {roleFilter === 'industry_mentor' && availableMitras.length > 0 && (
                                    <div className="relative shrink-0" ref={mitraFilterRef}>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setIsMitraFilterOpen((prev) => !prev);
                                                setIsStatusFilterOpen(false);
                                            }}
                                            className={clsx(
                                                'h-8 px-2.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer',
                                                mitraFilter !== 'all'
                                                    ? 'bg-neutral-900 text-white border-neutral-900 shadow-2xs'
                                                    : 'bg-neutral-50 hover:bg-neutral-100 text-neutral-700 border-neutral-200/90 hover:text-black'
                                            )}
                                        >
                                            <span className="truncate max-w-[120px]">
                                                {mitraFilter === 'all' ? 'Semua Mitra' : mitraFilter}
                                            </span>
                                            <ChevronDown
                                                className={clsx(
                                                    'h-3 w-3 transition-transform duration-150 shrink-0',
                                                    isMitraFilterOpen && 'rotate-180',
                                                    mitraFilter !== 'all' ? 'text-white/80' : 'text-neutral-400'
                                                )}
                                            />
                                        </button>

                                        {isMitraFilterOpen && (
                                            <div className="absolute right-0 top-full mt-1.5 w-52 bg-white border border-neutral-200 rounded-xl shadow-lg py-1 z-40 animate-in fade-in zoom-in-95 duration-100">
                                                <div className="px-3 py-1.5 text-[10px] font-semibold text-neutral-400 uppercase tracking-wider border-b border-neutral-100">
                                                    Filter Mitra Industri
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setMitraFilter('all');
                                                        setIsMitraFilterOpen(false);
                                                    }}
                                                    className={clsx(
                                                        'w-full px-3 py-2 text-left text-xs flex items-center justify-between hover:bg-neutral-50 transition-colors cursor-pointer',
                                                        mitraFilter === 'all' ? 'text-[#D6001C] font-semibold bg-neutral-100' : 'text-neutral-700'
                                                    )}
                                                >
                                                    <span>Semua Mitra</span>
                                                    <span className="text-[10px] font-mono text-neutral-400 font-bold">
                                                        {roleCounts.industry_mentor}
                                                    </span>
                                                </button>
                                                {availableMitras.map((mName) => {
                                                    const count = users.filter(
                                                        (u) => u.role === 'industry_mentor' && (u.mitra || '').trim() === mName
                                                    ).length;
                                                    return (
                                                        <button
                                                            key={mName}
                                                            type="button"
                                                            onClick={() => {
                                                                setMitraFilter(mName);
                                                                setIsMitraFilterOpen(false);
                                                            }}
                                                            className={clsx(
                                                                'w-full px-3 py-2 text-left text-xs flex items-center justify-between hover:bg-neutral-50 transition-colors cursor-pointer',
                                                                mitraFilter === mName ? 'text-[#D6001C] font-semibold bg-neutral-100' : 'text-neutral-700'
                                                            )}
                                                        >
                                                            <span className="truncate pr-2">{mName}</span>
                                                            <span className="text-[10px] font-mono text-neutral-400 font-bold shrink-0">
                                                                {count}
                                                            </span>
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        )}
                                    </div>
                                )}

                                {(statusFilter !== 'all' || mitraFilter !== 'all') && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setStatusFilter('all');
                                            setMitraFilter('all');
                                        }}
                                        className="h-8 px-2 text-xs font-semibold text-neutral-500 hover:text-neutral-800 inline-flex items-center gap-1 rounded-lg hover:bg-neutral-200/60 cursor-pointer shrink-0"
                                        title="Reset filter status & mitra"
                                    >
                                        <X className="h-3.5 w-3.5" />
                                    </button>
                                )}
                            </div>
                        </div>

                        <div className="md:hidden flex flex-nowrap items-center gap-1.5 px-3.5 py-2 border-t border-neutral-100 bg-neutral-50/70 overflow-x-auto no-scrollbar">
                            <button
                                type="button"
                                onClick={() => setMobileFilterSheet('role')}
                                className={clsx(
                                    'h-7 px-2.5 rounded-full border text-[11px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors',
                                    roleFilter !== 'all'
                                        ? 'bg-neutral-900 text-white border-neutral-900'
                                        : 'bg-white text-neutral-700 border-neutral-200'
                                )}
                            >
                                <SlidersHorizontal className="h-3 w-3 shrink-0" />
                                <span>{roleFilter === 'all' ? 'Semua Role' : ROLE_LABELS[roleFilter]}</span>
                                <span
                                    className={clsx(
                                        'font-mono text-[10px] font-bold',
                                        roleFilter !== 'all' ? 'text-white/80' : 'text-neutral-400'
                                    )}
                                >
                                    {roleCounts[roleFilter]}
                                </span>
                                <ChevronDown className="h-3 w-3 opacity-70 shrink-0" />
                            </button>

                            {roleFilter === 'student' && (
                                <>
                                    <button
                                        type="button"
                                        onClick={() => setMobileFilterSheet('bidang')}
                                        className={clsx(
                                            'h-7 px-2.5 rounded-full border text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors',
                                            selectedBidang !== 'all'
                                                ? 'bg-neutral-900 text-white border-neutral-900'
                                                : 'bg-white text-neutral-700 border-neutral-200'
                                        )}
                                    >
                                        <span className="max-w-[120px] truncate">
                                            {selectedBidang === 'all'
                                                ? 'Semua Bidang'
                                                : availableBidangs.find((b) => b.name === selectedBidang || b.id === selectedBidang)?.name || selectedBidang}
                                        </span>
                                        <ChevronDown className="h-3 w-3 opacity-70 shrink-0" />
                                    </button>

                                    {availableClasses.length > 0 && (
                                        <button
                                            type="button"
                                            onClick={() => setMobileFilterSheet('class')}
                                            className={clsx(
                                                'h-7 px-2.5 rounded-full border text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors',
                                                selectedClass !== 'all'
                                                    ? 'bg-neutral-900 text-white border-neutral-900'
                                                    : 'bg-white text-neutral-700 border-neutral-200'
                                            )}
                                        >
                                            <span>{selectedClass === 'all' ? 'Kelas' : selectedClass}</span>
                                            <ChevronDown className="h-3 w-3 opacity-70 shrink-0" />
                                        </button>
                                    )}
                                </>
                            )}

                            <button
                                type="button"
                                onClick={() => setMobileFilterSheet('status')}
                                className={clsx(
                                    'h-7 px-2.5 rounded-full border text-[11px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors',
                                    statusFilter !== 'all'
                                        ? 'bg-neutral-900 text-white border-neutral-900'
                                        : 'bg-white text-neutral-700 border-neutral-200'
                                )}
                            >
                                <span
                                    className={clsx(
                                        'w-1.5 h-1.5 rounded-full shrink-0',
                                        statusFilter === 'active'
                                            ? 'bg-emerald-400'
                                            : statusFilter === 'inactive'
                                            ? 'bg-neutral-400'
                                            : 'bg-neutral-300'
                                    )}
                                />
                                <span>{statusFilter === 'all' ? 'Status' : statusFilter === 'active' ? 'Aktif' : 'Nonaktif'}</span>
                                <ChevronDown className="h-3 w-3 opacity-70 shrink-0" />
                            </button>

                            {roleFilter === 'industry_mentor' && availableMitras.length > 0 && (
                                <button
                                    type="button"
                                    onClick={() => setMobileFilterSheet('mitra')}
                                    className={clsx(
                                        'h-7 px-2.5 rounded-full border text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors',
                                        mitraFilter !== 'all'
                                            ? 'bg-neutral-900 text-white border-neutral-900'
                                            : 'bg-white text-neutral-700 border-neutral-200'
                                    )}
                                >
                                    <span className="max-w-[120px] truncate">
                                        {mitraFilter === 'all' ? 'Semua Mitra' : mitraFilter}
                                    </span>
                                    <ChevronDown className="h-3 w-3 opacity-70 shrink-0" />
                                </button>
                            )}

                            {(roleFilter !== 'all' ||
                                selectedBidang !== 'all' ||
                                selectedClass !== 'all' ||
                                statusFilter !== 'all' ||
                                mitraFilter !== 'all') && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        handleSelectRole('all');
                                        setStatusFilter('all');
                                    }}
                                    className="h-7 px-2.5 rounded-full text-[11px] font-semibold text-[#D6001C] bg-white border border-red-300 hover:bg-neutral-50 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                    <X className="h-3 w-3" />
                                    <span>Reset</span>
                                </button>
                            )}
                        </div>
                    </div>

                    <UserListSection
                users={users}
                filteredUsers={filteredUsers}
                subjects={subjects}
                isLoading={isLoading}
                authError={authError}
                selectedUserId={drawerState.isOpen ? drawerState.userId : null}
                isSelectionMode={isSelectionMode}
                selectedIds={selectedIds}
                currentActorId={currentActorId}
                onToggleSelectUser={handleToggleSelectUser}
                onSelectAllToggle={handleSelectAllToggle}
                onExitSelectionMode={handleToggleSelectionMode}
                onOpenBulkAction={(action) => setBulkActionModal({ isOpen: true, action })}
                onRetry={loadInitialData}
                onOpenAdd={handleOpenAdd}
                onOpenImport={() => setIsImportModalOpen(true)}
                onOpenDetail={handleOpenDetail}
                onOpenEdit={handleOpenEdit}
                onPromptDelete={handlePromptDelete}
            />
                </>
            )}

            {activeMasterTab === 'mapping' && (
                <MappingTerpaduPanel
                    subjects={subjects}
                    users={users}
                    onOpenUserDetail={handleOpenDetail}
                />
            )}
            </div>

            <UserSlideOverDrawer
                isOpen={drawerState.isOpen}
                mode={drawerState.mode}
                activeUser={activeUser || null}
                addStep={addStep}
                setAddStep={setAddStep}
                formData={formData}
                setFormData={setFormData}
                formError={formError}
                setFormError={setFormError}
                isSaving={isSaving}
                subjects={subjects}
                availableClasses={availableClasses}
                mitraCompanies={availableMitras}
                onClose={handleCloseDrawer}
                onSwitchToEdit={handleSwitchToEdit}
                onDelete={(u) =>
                    handlePromptDelete(
                        u.id || u.id_user || '',
                        u.name || u.nama_lengkap || u.username || 'Pengguna'
                    )
                }
                onResetPhoto={handleResetUserPhoto}
                isResettingPhoto={isResettingPhoto}
                onCancelEdit={handleCancelEdit}
                onSelectRoleForAdd={handleSelectRoleForAdd}
                onSave={handleSave}
            />

            <UserDeleteModal
                isOpen={deleteModal.isOpen}
                userName={deleteModal.userName}
                isDeleting={isDeletingUser}
                onCancel={handleCancelDelete}
                onConfirm={handleConfirmDelete}
            />

            <Modal
                isOpen={bulkActionModal.isOpen}
                onClose={isExecutingBulk ? () => {} : () => setBulkActionModal({ isOpen: false, action: null })}
                title={
                    bulkActionModal.action === 'delete'
                        ? `Hapus ${selectedIds.size} Pengguna?`
                        : bulkActionModal.action === 'activate'
                        ? `Aktifkan ${selectedIds.size} Pengguna?`
                        : `Nonaktifkan ${selectedIds.size} Pengguna?`
                }
                size="sm"
                footer={
                    <>
                        <button
                            type="button"
                            disabled={isExecutingBulk}
                            onClick={() => setBulkActionModal({ isOpen: false, action: null })}
                            className="h-9 px-4 text-xs font-semibold text-neutral-700 bg-neutral-100 hover:bg-neutral-200 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                        >
                            Batal
                        </button>
                        <button
                            type="button"
                            disabled={isExecutingBulk}
                            onClick={handleExecuteBulkAction}
                            className={clsx(
                                'h-9 px-4 text-xs font-bold text-white rounded-xl shadow-2xs transition-all cursor-pointer disabled:opacity-50',
                                bulkActionModal.action === 'delete'
                                    ? 'bg-[#D6001C] hover:bg-[#A30015]'
                                    : bulkActionModal.action === 'activate'
                                    ? 'bg-emerald-600 hover:bg-emerald-700'
                                    : 'bg-neutral-900 hover:bg-black'
                            )}
                        >
                            {isExecutingBulk
                                ? 'Memproses...'
                                : bulkActionModal.action === 'delete'
                                ? 'Hapus Terpilih'
                                : bulkActionModal.action === 'activate'
                                ? 'Aktifkan Terpilih'
                                : 'Nonaktifkan Terpilih'}
                        </button>
                    </>
                }
            >
                <div className="flex items-start gap-3">
                    <div className="h-9 w-9 rounded-xl bg-neutral-100 border border-neutral-200 text-[#D6001C] flex items-center justify-center shrink-0">
                        {bulkActionModal.action === 'delete' ? (
                            <Trash2 className="w-4 h-4" />
                        ) : bulkActionModal.action === 'activate' ? (
                            <UserCheck className="w-4 h-4 text-emerald-600" />
                        ) : (
                            <Ban className="w-4 h-4 text-neutral-700" />
                        )}
                    </div>
                    <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed pt-0.5">
                        {bulkActionModal.action === 'delete'
                            ? `${selectedIds.size} akun pengguna terpilih akan dihapus. Akun Admin aktif Anda tetap dilindungi oleh sistem.`
                            : bulkActionModal.action === 'activate'
                            ? `${selectedIds.size} akun pengguna terpilih akan diaktifkan kembali sehingga dapat masuk ke sistem.`
                            : `${selectedIds.size} akun pengguna terpilih akan dinonaktifkan dan sesi login mereka langsung dicabut.`}
                    </p>
                </div>
            </Modal>

            <UserImportModal
                isOpen={isImportModalOpen}
                isImporting={isImporting}
                importFile={importFile}
                importError={importError}
                defaultRole={importDefaultRole}
                onDefaultRoleChange={setImportDefaultRole}
                sheetNames={importSheets.map((s) => s.name)}
                selectedSheetIdx={selectedSheetIdx}
                onSelectSheet={setSelectedSheetIdx}
                preview={importPreview}
                importResult={importResult}
                copiedCredentials={copiedCredentials}
                onCopyCredentials={handleCopyCredentials}
                onDownloadCredentials={handleDownloadCredentials}
                onResetImport={resetImportState}
                hasSubjects={subjects.length > 0}
                isInitializingBidang={isInitializingBidang}
                onInitOfficialBidangs={handleInitOfficialBidangs}
                onClose={handleCloseImportModal}
                onDownloadTemplate={handleDownloadTemplate}
                onFileChange={handleFileChange}
                onExecuteImport={handleExecuteImport}
            />

            {mobileFilterSheet && (
                <div className="fixed inset-0 z-50 md:hidden flex items-center justify-center p-3.5 overflow-hidden">
                    <div
                        className="absolute inset-0 bg-neutral-950/40 animate-in fade-in duration-150"
                        onClick={() => setMobileFilterSheet(null)}
                    />
                    <div className="relative bg-white rounded-2xl shadow-2xl border border-neutral-200 max-h-[75vh] w-full max-w-md flex flex-col animate-in zoom-in-95 duration-200 overflow-hidden">
                        <div className="flex items-center justify-between px-4 py-3 border-b border-neutral-200 shrink-0">
                            <h3 className="text-sm font-bold text-neutral-900">
                                {mobileFilterSheet === 'role' && 'Filter Role Pengguna'}
                                {mobileFilterSheet === 'bidang' && 'Filter Bidang Siswa'}
                                {mobileFilterSheet === 'class' && 'Filter Kelas Siswa'}
                                {mobileFilterSheet === 'status' && 'Filter Status Akun'}
                                {mobileFilterSheet === 'mitra' && 'Filter Mitra Industri'}
                            </h3>
                            <button
                                type="button"
                                onClick={() => setMobileFilterSheet(null)}
                                className="h-8 w-8 rounded-full bg-neutral-100 text-neutral-600 flex items-center justify-center cursor-pointer"
                                aria-label="Tutup filter"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <div className="overflow-y-auto overflow-x-hidden touch-pan-y overscroll-x-none divide-y divide-neutral-100">
                            {mobileFilterSheet === 'role' &&
                                ([
                                    { key: 'all' as const, label: 'Semua Role' },
                                    { key: 'admin' as const, label: 'Admin' },
                                    { key: 'internal_mentor' as const, label: 'Guru Internal' },
                                    { key: 'industry_mentor' as const, label: 'Mentor Industri' },
                                    { key: 'student' as const, label: 'Siswa' },
                                ] as const).map((tab) => {
                                    const active = roleFilter === tab.key;
                                    return (
                                        <button
                                            key={tab.key}
                                            type="button"
                                            onClick={() => {
                                                handleSelectRole(tab.key);
                                                setMobileFilterSheet(null);
                                            }}
                                            className={clsx(
                                                'w-full px-4 py-3 text-left text-sm flex items-center justify-between cursor-pointer',
                                                active ? 'bg-neutral-100 text-[#D6001C] font-semibold' : 'text-neutral-800'
                                            )}
                                        >
                                            <span>{tab.label}</span>
                                            <div className="flex items-center gap-2">
                                                <span className="text-xs font-mono text-neutral-400">{roleCounts[tab.key]}</span>
                                                {active && <Check className="h-4 w-4 text-[#D6001C]" />}
                                            </div>
                                        </button>
                                    );
                                })}

                            {mobileFilterSheet === 'bidang' && (
                                <>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setSelectedBidang('all');
                                            setMobileFilterSheet(null);
                                        }}
                                        className={clsx(
                                            'w-full px-4 py-3 text-left text-sm flex items-center justify-between cursor-pointer',
                                            selectedBidang === 'all' ? 'bg-neutral-100 text-[#D6001C] font-semibold' : 'text-neutral-800'
                                        )}
                                    >
                                        <span>Semua Bidang</span>
                                        <div className="flex items-center gap-2">
                                            <span className="text-xs font-mono text-neutral-400">{roleCounts.student}</span>
                                            {selectedBidang === 'all' && <Check className="h-4 w-4 text-[#D6001C]" />}
                                        </div>
                                    </button>
                                    {availableBidangs.map((b) => {
                                        const active = selectedBidang === b.id || selectedBidang === b.name;
                                        const count = users.filter(
                                            (u) => u.role === 'student' && (u.bidang_id === b.id || u.subject === b.name)
                                        ).length;
                                        return (
                                            <button
                                                key={b.id}
                                                type="button"
                                                onClick={() => {
                                                    setSelectedBidang(b.name);
                                                    setMobileFilterSheet(null);
                                                }}
                                                className={clsx(
                                                    'w-full px-4 py-3 text-left text-sm flex items-center justify-between cursor-pointer',
                                                    active ? 'bg-red-50/50 text-[#D6001C] font-semibold' : 'text-neutral-800'
                                                )}
                                            >
                                                <span className="truncate pr-2">{b.name}</span>
                                                <div className="flex items-center gap-2 shrink-0">
                                                    <span className="text-xs font-mono text-neutral-400">{count}</span>
                                                    {active && <Check className="h-4 w-4 text-[#D6001C]" />}
                                                </div>
                                            </button>
                                        );
                                    })}
                                </>
                            )}

                            {mobileFilterSheet === 'class' && (
                                <>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setSelectedClass('all');
                                            setMobileFilterSheet(null);
                                        }}
                                        className={clsx(
                                            'w-full px-4 py-3 text-left text-sm flex items-center justify-between cursor-pointer',
                                            selectedClass === 'all' ? 'bg-neutral-100 text-[#D6001C] font-semibold' : 'text-neutral-800'
                                        )}
                                    >
                                        <span>Semua Kelas</span>
                                        <div className="flex items-center gap-2">
                                            <span className="text-xs font-mono text-neutral-400">{roleCounts.student}</span>
                                            {selectedClass === 'all' && <Check className="h-4 w-4 text-[#D6001C]" />}
                                        </div>
                                    </button>
                                    {availableClasses.map((clsName) => {
                                        const active = selectedClass === clsName;
                                        const count = users.filter(
                                            (u) => u.role === 'student' && (u.class === clsName || u.kelas === clsName)
                                        ).length;
                                        return (
                                            <button
                                                key={clsName}
                                                type="button"
                                                onClick={() => {
                                                    setSelectedClass(clsName);
                                                    setMobileFilterSheet(null);
                                                }}
                                                className={clsx(
                                                    'w-full px-4 py-3 text-left text-sm flex items-center justify-between cursor-pointer',
                                                    active ? 'bg-red-50/50 text-[#D6001C] font-semibold' : 'text-neutral-800'
                                                )}
                                            >
                                                <span>{clsName}</span>
                                                <div className="flex items-center gap-2">
                                                    <span className="text-xs font-mono text-neutral-400">{count}</span>
                                                    {active && <Check className="h-4 w-4 text-[#D6001C]" />}
                                                </div>
                                            </button>
                                        );
                                    })}
                                </>
                            )}

                            {mobileFilterSheet === 'status' &&
                                ([
                                    { key: 'all' as const, label: 'Semua Status', count: users.length },
                                    { key: 'active' as const, label: 'Aktif', count: users.filter((u) => u.status === 'active').length },
                                    { key: 'inactive' as const, label: 'Nonaktif', count: users.filter((u) => u.status !== 'active').length },
                                ] as const).map((opt) => {
                                    const active = statusFilter === opt.key;
                                    return (
                                        <button
                                            key={opt.key}
                                            type="button"
                                            onClick={() => {
                                                setStatusFilter(opt.key);
                                                setMobileFilterSheet(null);
                                            }}
                                            className={clsx(
                                                'w-full px-4 py-3 text-left text-sm flex items-center justify-between cursor-pointer',
                                                active ? 'bg-neutral-100 text-[#D6001C] font-semibold' : 'text-neutral-800'
                                            )}
                                        >
                                            <span>{opt.label}</span>
                                            <div className="flex items-center gap-2">
                                                <span className="text-xs font-mono text-neutral-400">{opt.count}</span>
                                                {active && <Check className="h-4 w-4 text-[#D6001C]" />}
                                            </div>
                                        </button>
                                    );
                                })}

                            {mobileFilterSheet === 'mitra' && (
                                <>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setMitraFilter('all');
                                            setMobileFilterSheet(null);
                                        }}
                                        className={clsx(
                                            'w-full px-4 py-3 text-left text-sm flex items-center justify-between cursor-pointer',
                                            mitraFilter === 'all' ? 'bg-neutral-100 text-[#D6001C] font-semibold' : 'text-neutral-800'
                                        )}
                                    >
                                        <span>Semua Mitra</span>
                                        <div className="flex items-center gap-2">
                                            <span className="text-xs font-mono text-neutral-400">{roleCounts.industry_mentor}</span>
                                            {mitraFilter === 'all' && <Check className="h-4 w-4 text-[#D6001C]" />}
                                        </div>
                                    </button>
                                    {availableMitras.map((mName) => {
                                        const active = mitraFilter === mName;
                                        const count = users.filter(
                                            (u) => u.role === 'industry_mentor' && (u.mitra || '').trim() === mName
                                        ).length;
                                        return (
                                            <button
                                                key={mName}
                                                type="button"
                                                onClick={() => {
                                                    setMitraFilter(mName);
                                                    setMobileFilterSheet(null);
                                                }}
                                                className={clsx(
                                                    'w-full px-4 py-3 text-left text-sm flex items-center justify-between cursor-pointer',
                                                    active ? 'bg-red-50/50 text-[#D6001C] font-semibold' : 'text-neutral-800'
                                                )}
                                            >
                                                <span className="truncate pr-2">{mName}</span>
                                                <div className="flex items-center gap-2 shrink-0">
                                                    <span className="text-xs font-mono text-neutral-400">{count}</span>
                                                    {active && <Check className="h-4 w-4 text-[#D6001C]" />}
                                                </div>
                                            </button>
                                        );
                                    })}
                                </>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
