'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useSidebar } from '@/components/SidebarContext';
import Image from 'next/image';
import {
    User,
    Lock,
    KeyRound,
    AlertCircle,
    Loader2,
    Camera,
    Hash,
    Save,
    Copy,
    Check,
    LogOut,
    X,
    CheckCircle2
} from 'lucide-react';
import clsx from 'clsx';
import { authService } from '@/services/authService';
import { authStorage } from '@/services/apiClient';
import { userService } from '@/services/userService';
import { AppUserDTO } from '@/types';
import { getSafeAvatarUrl } from '@/utils/imageHelper';

type TabKey = 'profile' | 'security';

export default function SettingsPage() {
    const router = useRouter();
    const { userRole } = useSidebar();
    const currentRole = userRole || 'admin';

    const [activeTab, setActiveTab] = useState<TabKey>('profile');
    const [user, setUser] = useState<AppUserDTO | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    // Profile Edit State
    const [profileData, setProfileData] = useState({
        name: '',
        username: '',
        email: '',
    });
    const [selectedPhoto, setSelectedPhoto] = useState<File | null>(null);
    const [photoPreview, setPhotoPreview] = useState<string | null>(null);
    const [profileFormError, setProfileFormError] = useState<string | null>(null);
    const [isSavingProfile, setIsSavingProfile] = useState(false);

    // Password State
    const [passwordData, setPasswordData] = useState({ new: '', confirm: '' });
    const [passwordFormError, setPasswordFormError] = useState<string | null>(null);
    const [isSavingPassword, setIsSavingPassword] = useState(false);

    // Logout Modal State
    const [showLogoutModal, setShowLogoutModal] = useState(false);
    const [isLoggingOut, setIsLoggingOut] = useState(false);

    // Toast State
    const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
    const [copiedIdentifier, setCopiedIdentifier] = useState(false);

    const fileInputRef = useRef<HTMLInputElement>(null);

    const showToast = (message: string, type: 'success' | 'error' = 'success') => {
        setToast({ message, type });
        setTimeout(() => setToast(null), 3500);
    };

    const loadUserData = async () => {
        try {
            const currentUser = (await authService.getCurrentUser().catch(() => null)) || authStorage.getUser();
            if (currentUser) {
                // Ambil data profil lengkap dari database via userService
                let dbUser: AppUserDTO | null = null;
                const userId = currentUser.id || currentUser.id_user;
                const username = currentUser.username;

                try {
                    if (userId) {
                        dbUser = await userService.getById(String(userId)).catch(() => null);
                    }
                    if (!dbUser && username) {
                        const allUsers = await userService.getAll().catch(() => []);
                        dbUser = allUsers.find(
                            (u) =>
                                (u.username && u.username.toLowerCase() === username.toLowerCase()) ||
                                String(u.id) === String(userId) ||
                                String(u.id_user) === String(userId)
                        ) || null;
                    }
                } catch {
                    // Fallback
                }

                const resolvedNomorInduk =
                    dbUser?.nomor_induk ||
                    (dbUser?.identifier && dbUser.identifier !== dbUser.username ? dbUser.identifier : null) ||
                    currentUser.nomor_induk ||
                    (currentUser.identifier && currentUser.identifier !== currentUser.username ? currentUser.identifier : null) ||
                    dbUser?.nim ||
                    dbUser?.nisn ||
                    dbUser?.nip ||
                    '-';

                const merged: AppUserDTO = {
                    ...currentUser,
                    ...(dbUser || {}),
                    nomor_induk: resolvedNomorInduk !== '-' ? resolvedNomorInduk : undefined,
                    identifier: resolvedNomorInduk,
                    class: dbUser?.class || dbUser?.kelas || currentUser.class || currentUser.kelas,
                    kelas: dbUser?.class || dbUser?.kelas || currentUser.class || currentUser.kelas,
                    subject: dbUser?.subject || currentUser.subject,
                };

                setUser(merged);
                setProfileData({
                    name: merged.nama_lengkap || merged.name || '',
                    username: merged.username || '',
                    email: merged.email || `${merged.username || 'user'}@dtp.sch.id`,
                });
            }
        } catch {
            // Keep default state
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        loadUserData();
    }, []);

    // Password Strength Evaluator
    const getPasswordStrength = (pass: string) => {
        if (!pass) return { score: 0, label: '', color: 'bg-neutral-200' };
        let score = 0;
        if (pass.length >= 6) score += 1;
        if (pass.length >= 8) score += 1;
        if (/[0-9]/.test(pass)) score += 1;
        if (/[^A-Za-z0-9]/.test(pass)) score += 1;

        if (score <= 1) return { score: 1, label: 'Lemah', color: 'bg-red-500' };
        if (score === 2) return { score: 2, label: 'Cukup', color: 'bg-amber-500' };
        if (score === 3) return { score: 3, label: 'Kuat', color: 'bg-blue-600' };
        return { score: 4, label: 'Sangat Kuat', color: 'bg-emerald-600' };
    };

    const strength = getPasswordStrength(passwordData.new);

    // Photo Selection
    const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            if (file.size > 5 * 1024 * 1024) {
                showToast('Ukuran foto maksimal 5 MB', 'error');
                return;
            }
            setSelectedPhoto(file);
            if (photoPreview) URL.revokeObjectURL(photoPreview);
            setPhotoPreview(URL.createObjectURL(file));
        }
    };

    // Save Profile Information
    const handleSaveProfile = async (e: React.FormEvent) => {
        e.preventDefault();
        setProfileFormError(null);
        const trimmedName = profileData.name.trim();
        const trimmedUsername = profileData.username.trim().toLowerCase();

        if (!trimmedName || !trimmedUsername) {
            const msg = !trimmedName && !trimmedUsername
                ? 'Nama lengkap dan username wajib diisi.'
                : !trimmedName
                ? 'Nama lengkap wajib diisi.'
                : 'Username akun wajib diisi.';
            setProfileFormError(msg);
            showToast(msg, 'error');
            return;
        }

        setIsSavingProfile(true);
        try {
            let updated: Awaited<ReturnType<typeof authService.updateProfile>> | null = null;
            if (selectedPhoto) {
                const formData = new FormData();
                formData.append('nama_lengkap', trimmedName);
                formData.append('username', trimmedUsername);
                formData.append('foto_profil', selectedPhoto);
                updated = await authService.updateProfile(formData);
            } else {
                updated = await authService.updateProfile({
                    nama_lengkap: trimmedName,
                    username: trimmedUsername,
                });
            }

            if (updated) {
                const u = updated;
                setUser((prev) =>
                    prev
                        ? {
                              ...prev,
                              name: u.nama_lengkap || u.name || prev.name,
                              nama_lengkap: u.nama_lengkap || prev.nama_lengkap,
                              username: u.username || prev.username,
                              foto_profil: u.foto_profil ?? prev.foto_profil,
                              avatar: u.foto_profil || u.avatar || prev.avatar,
                          }
                        : prev
                );
            }

            showToast('Perubahan profil berhasil disimpan', 'success');
            await loadUserData();
            setSelectedPhoto(null);
            if (photoPreview) URL.revokeObjectURL(photoPreview);
            setPhotoPreview(null);
            if (fileInputRef.current) fileInputRef.current.value = '';
        } catch (err: unknown) {
            const msg = (err instanceof Error ? err.message : '') || 'Gagal memperbarui profil pengguna';
            setProfileFormError(msg);
            showToast(msg, 'error');
        } finally {
            setIsSavingProfile(false);
        }
    };

    // Save New Password
    const handleSavePassword = async (e: React.FormEvent) => {
        e.preventDefault();
        setPasswordFormError(null);

        if (!passwordData.new || !passwordData.confirm) {
            const msg = 'Harap isi kata sandi baru dan konfirmasi kata sandi.';
            setPasswordFormError(msg);
            showToast(msg, 'error');
            return;
        }

        if (passwordData.new.length < 6) {
            const msg = 'Kata sandi minimal 6 karakter.';
            setPasswordFormError(msg);
            showToast(msg, 'error');
            return;
        }

        if (passwordData.new !== passwordData.confirm) {
            const msg = 'Kata sandi baru dan konfirmasi tidak cocok.';
            setPasswordFormError(msg);
            showToast(msg, 'error');
            return;
        }

        setIsSavingPassword(true);
        try {
            await authService.updateProfile({
                nama_lengkap: profileData.name || user?.nama_lengkap || user?.name || 'User',
                username: profileData.username || user?.username || 'user',
                password: passwordData.new,
                password_confirmation: passwordData.confirm,
            });
            showToast('Kata sandi akun berhasil diperbarui', 'success');
            setPasswordData({ new: '', confirm: '' });
        } catch (err: unknown) {
            const msg = (err instanceof Error ? err.message : '') || 'Gagal memperbarui kata sandi akun';
            setPasswordFormError(msg);
            showToast(msg, 'error');
        } finally {
            setIsSavingPassword(false);
        }
    };

    // Logout Handler
    const handleConfirmLogout = async () => {
        setIsLoggingOut(true);
        try {
            await authService.logout();
        } catch {
            authStorage.clearToken();
        } finally {
            setIsLoggingOut(false);
            setShowLogoutModal(false);
            router.push('/login');
        }
    };

    const displayName = user?.nama_lengkap || user?.name || (
        currentRole === 'admin' ? 'Administrator' :
        currentRole === 'industry_mentor' ? 'Pengajar Industri' :
        currentRole === 'internal_mentor' ? 'Pengajar Internal' : 'Siswa'
    );

    const displayIdentifier =
        user?.nomor_induk && user.nomor_induk !== '-'
            ? user.nomor_induk
            : user?.identifier && user.identifier !== '-' && user.identifier !== user?.username
            ? user.identifier
            : user?.nim || user?.nisn || user?.nip || user?.username || '-';
    const displaySubject = user?.subject || (currentRole === 'admin' ? 'Manajemen Sistem' : '-');
    const displayAvatar = photoPreview || getSafeAvatarUrl(user?.foto_profil || user?.avatar, displayName);

    const handleCopyIdentifier = () => {
        if (!displayIdentifier || displayIdentifier === '-') return;
        navigator.clipboard.writeText(displayIdentifier);
        setCopiedIdentifier(true);
        setTimeout(() => setCopiedIdentifier(false), 2000);
        showToast('Nomor Induk berhasil disalin');
    };

    const TABS = [
        { key: 'profile' as const, label: 'Data Profil', icon: User },
        { key: 'security' as const, label: 'Keamanan Akun', icon: Lock },
    ];

    if (isLoading) {
        return (
            <div className="py-20 flex flex-col items-center justify-center gap-2">
                <Loader2 className="w-5 h-5 text-[#D6001C] animate-spin" />
                <p className="text-xs text-neutral-500 font-medium">Memuat profil pengguna...</p>
            </div>
        );
    }

    return (
        <div className="w-full max-w-[1680px] mx-auto space-y-5 sm:space-y-6 pb-20 pt-1">
            {/* Header Judul Halaman (disembunyikan di mobile karena tampil di app bar TopHeader) */}
            <div className="hidden md:flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2 border-b border-neutral-200/80">
                <div>
                    <h1 className="text-xl sm:text-2xl font-extrabold text-neutral-900 tracking-tight">
                        Pengaturan Akun
                    </h1>
                    <p className="text-xs text-neutral-500 mt-0.5">
                        Kelola data profil pribadi, data akademik, dan keamanan akun Anda.
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <span className="text-[11px] font-mono px-2.5 py-1 rounded-lg bg-neutral-100 text-neutral-700 font-bold border border-neutral-200/70">
                        {currentRole === 'admin' ? 'Super Admin' :
                         currentRole === 'industry_mentor' ? 'Pengajar Industri' :
                         currentRole === 'internal_mentor' ? 'Pengajar Internal' : 'Siswa DTP'}
                    </span>
                </div>
            </div>

            {/* Toast Notification (Bersih, Berbasis Putih dengan Aksen) */}
            {toast && (
                <div
                    className={clsx(
                        'fixed bottom-22 left-4 right-4 sm:left-auto sm:right-6 md:bottom-6 z-50 flex items-center gap-2.5 px-4 py-2.5 rounded-xl shadow-lg text-xs font-semibold animate-in fade-in slide-in-from-bottom-2 duration-200 border bg-white',
                        toast.type === 'error'
                            ? 'text-red-700 border-red-200 shadow-red-100'
                            : 'text-neutral-800 border-neutral-200 shadow-neutral-100'
                    )}
                >
                    {toast.type === 'error' ? (
                        <AlertCircle className="h-4 w-4 text-[#D6001C] shrink-0" />
                    ) : (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    )}
                    <span>{toast.message}</span>
                </div>
            )}

            {/* Modal Konfirmasi Logout */}
            {showLogoutModal && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/30 backdrop-blur-2xs animate-in fade-in duration-150 cursor-pointer"
                    onClick={() => !isLoggingOut && setShowLogoutModal(false)}
                >
                    <div
                        className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-xl border border-neutral-200 space-y-3 animate-in zoom-in-95 duration-150 cursor-default"
                        role="dialog"
                        aria-modal="true"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-2">
                                <LogOut className="w-5 h-5 text-[#D6001C] shrink-0" />
                                <h3 className="text-sm sm:text-base font-bold text-neutral-900 leading-tight">
                                    Keluar dari Akun?
                                </h3>
                            </div>
                            <button
                                type="button"
                                disabled={isLoggingOut}
                                onClick={() => setShowLogoutModal(false)}
                                className="p-1 text-neutral-400 hover:text-neutral-700 rounded-lg hover:bg-neutral-100 transition-colors cursor-pointer disabled:opacity-50"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <p className="text-xs text-neutral-600 leading-relaxed">
                            Yakin ingin keluar? Anda perlu login kembali dengan username dan kata sandi untuk masuk ke sistem.
                        </p>

                        <div className="flex items-center justify-end gap-2 pt-1">
                            <button
                                type="button"
                                disabled={isLoggingOut}
                                onClick={() => setShowLogoutModal(false)}
                                className="h-8.5 px-3.5 rounded-xl text-xs font-semibold text-neutral-700 bg-neutral-100 hover:bg-neutral-200 transition-colors cursor-pointer disabled:opacity-50"
                            >
                                Batal
                            </button>
                            <button
                                type="button"
                                disabled={isLoggingOut}
                                onClick={handleConfirmLogout}
                                className="inline-flex items-center gap-1.5 h-8.5 px-4 rounded-xl text-xs font-bold text-white bg-[#D6001C] hover:bg-[#B80018] active:scale-[0.98] transition-all cursor-pointer shadow-xs disabled:opacity-50"
                            >
                                {isLoggingOut && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                                <span>{isLoggingOut ? 'Keluar...' : 'Keluar'}</span>
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* GRID UTAMA 2 KOLOM PADA DESKTOP (Mencegah kekosongan di sisi kanan & kiri) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 xl:gap-7 items-start">
                {/* SISI KIRI: PROFIL RINGKAS, NAVIGASI TAB & AKSI LOGOUT (lg:col-span-4 xl:col-span-4) */}
                <div className="lg:col-span-4 xl:col-span-4 space-y-4">
                    {/* Kartu Profil Ringkas */}
                    <div className="bg-white rounded-2xl border border-neutral-200/90 p-4 sm:p-5 shadow-2xs space-y-4">
                        <div className="flex items-center gap-3.5">
                            {/* Avatar dengan Tombol Kamera */}
                            <div className="relative group shrink-0">
                                <div className="relative w-16 h-16 rounded-2xl overflow-hidden bg-neutral-100 border border-neutral-200 shadow-2xs">
                                    <Image
                                        src={displayAvatar}
                                        alt={displayName}
                                        fill
                                        unoptimized
                                        className="object-cover"
                                    />
                                </div>
                                <button
                                    type="button"
                                    onClick={() => fileInputRef.current?.click()}
                                    className="absolute -bottom-1 -right-1 p-1.5 rounded-lg bg-white border border-neutral-200 text-neutral-600 hover:text-[#D6001C] hover:border-[#D6001C] shadow-2xs cursor-pointer transition-colors active:scale-95"
                                    title="Ganti Foto Profil"
                                    aria-label="Ganti Foto Profil"
                                >
                                    <Camera className="w-3.5 h-3.5" />
                                </button>
                                <input
                                    type="file"
                                    ref={fileInputRef}
                                    accept="image/jpeg,image/png,image/webp"
                                    onChange={handlePhotoSelect}
                                    className="hidden"
                                />
                            </div>

                            <div className="min-w-0 flex-1">
                                <h2 className="text-base font-bold text-neutral-900 tracking-tight leading-snug truncate">
                                    {displayName}
                                </h2>
                                <p className="text-xs font-mono text-neutral-500 truncate">
                                    @{user?.username || 'username'}
                                </p>
                                <div className="mt-1.5 flex items-center gap-1.5">
                                    <span className="w-1.5 h-1.5 rounded-full bg-[#D6001C] shrink-0" />
                                    <span className="text-[11px] font-bold text-neutral-700">
                                        {currentRole === 'admin' ? 'Super Admin' :
                                         currentRole === 'industry_mentor' ? 'Pengajar Industri' :
                                         currentRole === 'internal_mentor' ? 'Pengajar Internal' : 'Siswa DTP'}
                                    </span>
                                </div>
                            </div>
                        </div>

                        {photoPreview && (
                            <div className="p-2.5 rounded-xl bg-neutral-100 text-neutral-800 text-[11px] flex items-center justify-between gap-2">
                                <span>Foto baru dipilih. Klik &ldquo;Simpan Perubahan&rdquo; untuk menerapkan.</span>
                                <button
                                    type="button"
                                    onClick={() => {
                                        if (photoPreview) URL.revokeObjectURL(photoPreview);
                                        setSelectedPhoto(null);
                                        setPhotoPreview(null);
                                        if (fileInputRef.current) fileInputRef.current.value = '';
                                    }}
                                    className="p-1 hover:bg-neutral-200 rounded text-neutral-700 cursor-pointer"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>
                            </div>
                        )}

                        {/* Ringkasan Kredensial Cepat */}
                        <div className="pt-3 border-t border-neutral-100 space-y-2 text-xs">
                            <div className="flex items-center justify-between">
                                <span className="text-neutral-500 font-medium">Nomor Induk:</span>
                                <div className="flex items-center gap-1.5 font-mono font-bold text-neutral-800">
                                    <span>{displayIdentifier}</span>
                                    {displayIdentifier !== '-' && (
                                        <button
                                            type="button"
                                            onClick={handleCopyIdentifier}
                                            className="p-1 text-neutral-400 hover:text-neutral-700 transition-colors cursor-pointer rounded"
                                            title="Salin Nomor Induk"
                                        >
                                            {copiedIdentifier ? (
                                                <Check className="w-3 h-3 text-emerald-600" />
                                            ) : (
                                                <Copy className="w-3 h-3" />
                                            )}
                                        </button>
                                    )}
                                </div>
                            </div>
                            <div className="flex items-center justify-between">
                                <span className="text-neutral-500 font-medium">Bidang:</span>
                                <span className="font-semibold text-neutral-800 text-right truncate max-w-[160px]">{displaySubject}</span>
                            </div>
                            {currentRole === 'student' && user?.class && (
                                <div className="flex items-center justify-between">
                                    <span className="text-neutral-500 font-medium">Kelas:</span>
                                    <span className="font-mono font-bold text-neutral-800">{user.class}</span>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Navigasi Tab (Pill Vertikal di Desktop, Horizontal di Mobile) */}
                    <div className="bg-white rounded-2xl border border-neutral-200/90 p-2 shadow-2xs">
                        <div className="flex lg:flex-col gap-1">
                            {TABS.map((tab) => {
                                const IconComponent = tab.icon;
                                const isActive = activeTab === tab.key;
                                return (
                                    <button
                                        key={tab.key}
                                        type="button"
                                        onClick={() => setActiveTab(tab.key)}
                                        className={clsx(
                                            "flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer flex-1 lg:flex-initial text-left",
                                            isActive
                                                ? "bg-neutral-900 text-white shadow-2xs font-bold"
                                                : "text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
                                        )}
                                    >
                                        <IconComponent className={clsx("w-4 h-4 shrink-0", isActive ? "text-white" : "text-neutral-400")} />
                                        <span>{tab.label}</span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* Sesi & Logout Card */}
                    <div className="bg-white rounded-2xl border border-neutral-200/90 p-4 shadow-2xs space-y-3">
                        <div className="space-y-0.5">
                            <span className="text-[11px] font-bold text-neutral-700 uppercase tracking-wider block">
                                Sesi Akun
                            </span>
                            <p className="text-[11px] text-neutral-500 leading-relaxed">
                                Akun Anda sedang login aktif di browser ini.
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => setShowLogoutModal(true)}
                            className="w-full inline-flex items-center justify-center gap-2 h-9 px-4 rounded-xl border border-[#D6001C] bg-white hover:bg-red-50/60 text-[#D6001C] text-xs font-semibold transition-all cursor-pointer active:scale-95 shadow-2xs"
                        >
                            <LogOut className="w-3.5 h-3.5" />
                            <span>Keluar dari Akun</span>
                        </button>
                    </div>
                </div>

                {/* SISI KANAN: FORMULIR UTAMA & PENGATURAN (lg:col-span-8 xl:col-span-8) */}
                <div className="lg:col-span-8 xl:col-span-8 space-y-5">
                    {/* TAB 1: DATA PROFIL */}
                    {activeTab === 'profile' && (
                        <div className="space-y-5">
                            {/* Card 1: Formulir Data Diri */}
                            <div className="bg-white rounded-2xl border border-neutral-200/90 p-4 sm:p-6 shadow-2xs space-y-5">
                                <div className="border-b border-neutral-100 pb-3">
                                    <h2 className="text-sm sm:text-base font-bold text-neutral-900">
                                        Data Profil Pengguna
                                    </h2>
                                    <p className="text-xs text-neutral-500 mt-0.5">
                                        Perbarui nama lengkap dan nama pengguna Anda.
                                    </p>
                                </div>

                                <form onSubmit={handleSaveProfile} noValidate className="space-y-4">
                                    {profileFormError && (
                                        <div role="alert" className="p-3 rounded-xl bg-red-50/70 border border-red-300 text-xs text-[#D6001C] flex items-center gap-2">
                                            <AlertCircle className="w-4 h-4 shrink-0" />
                                            <span className="font-medium">{profileFormError}</span>
                                        </div>
                                    )}
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-xs font-bold text-neutral-700 mb-1.5">
                                                Nama Lengkap <span className="text-[#D6001C]">*</span>
                                            </label>
                                            <div className="relative">
                                                <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400 pointer-events-none" />
                                                <input
                                                    type="text"
                                                    value={profileData.name}
                                                    onChange={(e) => {
                                                        setProfileData({ ...profileData, name: e.target.value });
                                                        if (profileFormError) setProfileFormError(null);
                                                    }}
                                                    placeholder="Nama Lengkap"
                                                    className={clsx(
                                                        'w-full h-10 pl-10 pr-3.5 rounded-xl border bg-white text-xs sm:text-sm font-semibold text-neutral-900 focus:outline-none transition-colors shadow-2xs',
                                                        profileFormError && !profileData.name.trim()
                                                            ? 'border-red-500 focus:border-red-600'
                                                            : 'border-neutral-200 focus:border-[#D6001C]'
                                                    )}
                                                />
                                            </div>
                                        </div>

                                        <div>
                                            <label className="block text-xs font-bold text-neutral-700 mb-1.5">
                                                Username Akun <span className="text-[#D6001C]">*</span>
                                            </label>
                                            <div className="relative">
                                                <Hash className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400 pointer-events-none" />
                                                <input
                                                    type="text"
                                                    value={profileData.username}
                                                    onChange={(e) => {
                                                        setProfileData({ ...profileData, username: e.target.value.toLowerCase().replace(/\s+/g, '.') });
                                                        if (profileFormError) setProfileFormError(null);
                                                    }}
                                                    placeholder="Username"
                                                    className={clsx(
                                                        'w-full h-10 pl-10 pr-3.5 rounded-xl border bg-white text-xs sm:text-sm font-semibold font-mono text-neutral-900 focus:outline-none transition-colors shadow-2xs',
                                                        profileFormError && !profileData.username.trim()
                                                            ? 'border-red-500 focus:border-red-600'
                                                            : 'border-neutral-200 focus:border-[#D6001C]'
                                                    )}
                                                />
                                            </div>
                                        </div>
                                    </div>

                                    <div className="pt-2 flex justify-end">
                                        <button
                                            type="submit"
                                            disabled={isSavingProfile}
                                            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 h-9.5 px-5 rounded-xl bg-[#D6001C] hover:bg-[#B80018] active:scale-[0.98] text-white text-xs font-semibold shadow-xs transition-all cursor-pointer disabled:opacity-50"
                                        >
                                            {isSavingProfile ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                                            <span>{isSavingProfile ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
                                        </button>
                                    </div>
                                </form>
                            </div>

                            {/* Card 2: Data Sekolah Resmi */}
                            <div className="bg-white rounded-2xl border border-neutral-200/90 p-4 sm:p-6 shadow-2xs space-y-4">
                                <div className="border-b border-neutral-100 pb-3">
                                    <h2 className="text-sm sm:text-base font-bold text-neutral-900">
                                        Informasi Akademik &amp; Data Akun
                                    </h2>
                                    <p className="text-xs text-neutral-500 mt-0.5">
                                        Data resmi akun Anda yang terdaftar di sistem SMK Telkom Sidoarjo.
                                    </p>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                                    <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200/70 space-y-1">
                                        <span className="text-neutral-500 text-[11px] font-medium block">Nomor Induk / NISN</span>
                                        <div className="flex items-center justify-between">
                                            <span className="font-mono font-bold text-neutral-900 text-sm">{displayIdentifier}</span>
                                            {displayIdentifier !== '-' && (
                                                <button
                                                    type="button"
                                                    onClick={handleCopyIdentifier}
                                                    className="p-1 text-neutral-400 hover:text-neutral-700 transition-colors cursor-pointer rounded"
                                                    title="Salin Nomor Induk"
                                                >
                                                    {copiedIdentifier ? (
                                                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                                                    ) : (
                                                        <Copy className="w-3.5 h-3.5" />
                                                    )}
                                                </button>
                                            )}
                                        </div>
                                    </div>

                                    <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200/70 space-y-1">
                                        <span className="text-neutral-500 text-[11px] font-medium block">Bidang Keahlian</span>
                                        <span className="font-bold text-neutral-900 text-sm block truncate">{displaySubject}</span>
                                    </div>

                                    <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200/70 space-y-1">
                                        <span className="text-neutral-500 text-[11px] font-medium block">Email Terdaftar</span>
                                        <span className="font-mono font-bold text-neutral-900 text-xs sm:text-sm block truncate">{profileData.email || '-'}</span>
                                    </div>

                                    {currentRole === 'student' && user?.class ? (
                                        <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200/70 space-y-1">
                                            <span className="text-neutral-500 text-[11px] font-medium block">Kelas Siswa</span>
                                            <span className="font-mono font-bold text-neutral-900 text-sm block">{user.class}</span>
                                        </div>
                                    ) : (
                                        <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200/70 space-y-1">
                                            <span className="text-neutral-500 text-[11px] font-medium block">Peran Sistem</span>
                                            <span className="font-bold text-neutral-900 text-sm block">
                                                {currentRole === 'admin' ? 'Super Admin' :
                                                 currentRole === 'industry_mentor' ? 'Pengajar Industri' :
                                                 currentRole === 'internal_mentor' ? 'Pengajar Internal' : 'Siswa DTP'}
                                            </span>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* TAB 2: KEAMANAN AKUN */}
                    {activeTab === 'security' && (
                        <div className="bg-white rounded-2xl border border-neutral-200/90 p-4 sm:p-6 shadow-2xs space-y-5">
                            <div className="border-b border-neutral-100 pb-3">
                                <h2 className="text-sm sm:text-base font-bold text-neutral-900">
                                    Pembaruan Kata Sandi
                                </h2>
                                <p className="text-xs text-neutral-500 mt-0.5">
                                    Pastikan kata sandi baru Anda kuat dan sulit ditebak untuk melindungi akses akun.
                                </p>
                            </div>

                            <form onSubmit={handleSavePassword} noValidate className="space-y-4 max-w-xl">
                                {passwordFormError && (
                                    <div role="alert" className="p-3 rounded-xl bg-red-50/70 border border-red-300 text-xs text-[#D6001C] flex items-center gap-2">
                                        <AlertCircle className="w-4 h-4 shrink-0" />
                                        <span className="font-medium">{passwordFormError}</span>
                                    </div>
                                )}
                                <div>
                                    <label className="block text-xs font-bold text-neutral-700 mb-1.5">
                                        Kata Sandi Baru <span className="text-[#D6001C]">*</span>
                                    </label>
                                    <div className="relative">
                                        <KeyRound className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400 pointer-events-none" />
                                        <input
                                            type="password"
                                            value={passwordData.new}
                                            onChange={(e) => {
                                                setPasswordData({ ...passwordData, new: e.target.value });
                                                if (passwordFormError) setPasswordFormError(null);
                                            }}
                                            placeholder="Minimal 6 karakter"
                                            className={clsx(
                                                'w-full h-10 pl-10 pr-3.5 rounded-xl border bg-white text-xs sm:text-sm text-neutral-900 focus:outline-none transition-colors shadow-2xs',
                                                passwordFormError && (!passwordData.new || passwordData.new.length < 6)
                                                    ? 'border-red-500 focus:border-red-600'
                                                    : 'border-neutral-200 focus:border-[#D6001C]'
                                            )}
                                        />
                                    </div>

                                    {passwordData.new && (
                                        <div className="space-y-1.5 mt-2.5">
                                            <div className="flex items-center gap-1.5">
                                                {[1, 2, 3, 4].map((step) => (
                                                    <div
                                                        key={step}
                                                        className={clsx(
                                                            "h-1.5 flex-1 rounded-full transition-all",
                                                            step <= strength.score ? strength.color : "bg-neutral-100"
                                                        )}
                                                    />
                                                ))}
                                            </div>
                                            <div className="flex items-center justify-between text-[11px]">
                                                <span className="text-neutral-500">Kekuatan Sandi:</span>
                                                <span className="font-bold text-neutral-800">{strength.label}</span>
                                            </div>
                                        </div>
                                    )}
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-neutral-700 mb-1.5">
                                        Konfirmasi Kata Sandi Baru <span className="text-[#D6001C]">*</span>
                                    </label>
                                    <div className="relative">
                                        <KeyRound className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400 pointer-events-none" />
                                        <input
                                            type="password"
                                            value={passwordData.confirm}
                                            onChange={(e) => {
                                                setPasswordData({ ...passwordData, confirm: e.target.value });
                                                if (passwordFormError) setPasswordFormError(null);
                                            }}
                                            placeholder="Ketik ulang kata sandi baru"
                                            className={clsx(
                                                'w-full h-10 pl-10 pr-3.5 rounded-xl border bg-white text-xs sm:text-sm text-neutral-900 focus:outline-none transition-colors shadow-2xs',
                                                passwordFormError && (!passwordData.confirm || passwordData.new !== passwordData.confirm)
                                                    ? 'border-red-500 focus:border-red-600'
                                                    : 'border-neutral-200 focus:border-[#D6001C]'
                                            )}
                                        />
                                    </div>
                                </div>

                                <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200/80 text-[11px] text-neutral-600 space-y-1">
                                    <span className="font-bold text-neutral-800 block">Saran Keamanan Kata Sandi:</span>
                                    <p>Gunakan kombinasi minimal 6-8 karakter dengan gabungan huruf besar, angka, dan simbol.</p>
                                </div>

                                <div className="pt-2 flex justify-end">
                                    <button
                                        type="submit"
                                        disabled={isSavingPassword || !passwordData.new}
                                        className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 h-9.5 px-5 rounded-xl bg-[#D6001C] hover:bg-[#B80018] active:scale-[0.98] text-white text-xs font-semibold shadow-xs transition-all cursor-pointer disabled:opacity-50"
                                    >
                                        {isSavingPassword ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Lock className="w-3.5 h-3.5" />}
                                        <span>{isSavingPassword ? 'Memperbarui...' : 'Update Password'}</span>
                                    </button>
                                </div>
                            </form>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
