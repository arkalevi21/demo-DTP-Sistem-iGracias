'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useSidebar } from '@/components/SidebarContext';
import Image from 'next/image';
import {
    User,
    Lock,
    KeyRound,
    Loader2,
    Camera,
    Hash,
    Save,
    Copy,
    Check,
    LogOut,
    Trash2,
    X,
} from 'lucide-react';
import clsx from 'clsx';
import { authService } from '@/services/authService';
import { authStorage } from '@/services/apiClient';
import { userService } from '@/services/userService';
import { AppUserDTO } from '@/types';
import { getSafeAvatarUrl } from '@/utils/imageHelper';
import { FormNotice, Toast } from '@/components/ui/Toast';
import {
    IMAGE_UPLOAD_EXTENSIONS,
    isValidUsernameFormat,
    validateUploadFile,
} from '@/utils/fileValidation';

type TabKey = 'profile' | 'security';

export default function SettingsPage() {
    const router = useRouter();
    const { userRole } = useSidebar();
    const currentRole = userRole || 'admin';

    const [activeTab, setActiveTab] = useState<TabKey>('profile');
    const [user, setUser] = useState<AppUserDTO | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    const [profileData, setProfileData] = useState({
        name: '',
        username: '',
        email: '',
    });
    const [selectedPhoto, setSelectedPhoto] = useState<File | null>(null);
    const [photoPreview, setPhotoPreview] = useState<string | null>(null);
    const [isRemovingPhoto, setIsRemovingPhoto] = useState(false);
    const [profileFormError, setProfileFormError] = useState<string | null>(null);
    const [isSavingProfile, setIsSavingProfile] = useState(false);

    const isStudent = currentRole === 'student';

    const [passwordData, setPasswordData] = useState({ new: '', confirm: '' });
    const [passwordFormError, setPasswordFormError] = useState<string | null>(null);
    const [isSavingPassword, setIsSavingPassword] = useState(false);

    const [showLogoutModal, setShowLogoutModal] = useState(false);
    const [isLoggingOut, setIsLoggingOut] = useState(false);

    const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
    const [copiedIdentifier, setCopiedIdentifier] = useState(false);

    const fileInputRef = useRef<HTMLInputElement>(null);

    const showToast = useCallback((message: string, type: 'success' | 'error' = 'success') => {
        setToast({ message, type });
        setTimeout(() => setToast(null), 3500);
    }, []);

    const loadUserData = useCallback(async () => {
        try {
            const currentUser = (await authService.getCurrentUser().catch(() => null)) || authStorage.getUser();
            if (currentUser) {
                let dbUser: AppUserDTO | null = null;
                const userId = currentUser.id || currentUser.id_user;
                const username = currentUser.username;

                if (currentUser.role !== 'student') {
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
                    }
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
                    email: merged.email || '',
                });
            }
        } catch {
            showToast('Gagal memuat profil terbaru dari server.', 'error');
        } finally {
            setIsLoading(false);
        }
    }, [showToast]);

    useEffect(() => {
        loadUserData();
    }, [loadUserData]);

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

    const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            const fileErr = validateUploadFile(file, {
                allowedExtensions: IMAGE_UPLOAD_EXTENSIONS,
                maxSizeMb: 5,
                label: 'Foto profil',
            });
            if (fileErr) {
                showToast(fileErr, 'error');
                if (fileInputRef.current) fileInputRef.current.value = '';
                return;
            }
            setSelectedPhoto(file);
            if (photoPreview) URL.revokeObjectURL(photoPreview);
            setPhotoPreview(URL.createObjectURL(file));
        }
    };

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

        if (!isValidUsernameFormat(trimmedUsername)) {
            const msg = 'Username harus 3–50 karakter dan hanya boleh huruf, angka, titik, underscore, atau strip.';
            setProfileFormError(msg);
            showToast(msg, 'error');
            return;
        }

        setIsSavingProfile(true);
        try {
            let updated: Awaited<ReturnType<typeof authService.updateProfile>> | null = null;
            if (selectedPhoto) {
                const formData = new FormData();
                if (!isStudent) {
                    formData.append('nama_lengkap', trimmedName);
                }
                formData.append('username', trimmedUsername);
                formData.append('foto_profil', selectedPhoto);
                updated = await authService.updateProfile(formData);
            } else {
                updated = await authService.updateProfile({
                    ...(isStudent ? {} : { nama_lengkap: trimmedName }),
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

    const handleSavePassword = async (e: React.FormEvent) => {
        e.preventDefault();
        setPasswordFormError(null);

        if (!passwordData.new.trim() || !passwordData.confirm.trim()) {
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
                ...(isStudent ? {} : { nama_lengkap: profileData.name || user?.nama_lengkap || user?.name || 'User' }),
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
        currentRole === 'admin' ? 'Admin DTP' :
        currentRole === 'industry_mentor' ? 'Mentor Industri' :
        currentRole === 'internal_mentor' ? 'Guru Internal' : 'Siswa'
    );

    const displayIdentifier =
        user?.nomor_induk && user.nomor_induk !== '-'
            ? user.nomor_induk
            : user?.identifier && user.identifier !== '-' && user.identifier !== user?.username
            ? user.identifier
            : user?.nim || user?.nisn || user?.nip || user?.username || '-';
    const displaySubject = user?.subject || (currentRole === 'admin' ? 'Manajemen Sistem' : '-');
    const displayAvatar = photoPreview || getSafeAvatarUrl(user?.foto_profil || user?.avatar, displayName);
    const hasCustomAvatar = Boolean(
        user?.foto_profil &&
        !String(user.foto_profil).includes('ui-avatars.com')
    );

    const handleRemovePhoto = async () => {
        if (isRemovingPhoto || !hasCustomAvatar) return;
        setIsRemovingPhoto(true);
        setProfileFormError(null);
        try {
            await authService.updateProfile({
                ...(isStudent ? {} : { nama_lengkap: profileData.name || user?.nama_lengkap || displayName }),
                username: profileData.username || user?.username || 'user',
                remove_foto_profil: true,
            });
            setUser((prev) => (prev ? { ...prev, foto_profil: null, avatar: '' } : prev));
            setSelectedPhoto(null);
            if (photoPreview) URL.revokeObjectURL(photoPreview);
            setPhotoPreview(null);
            if (fileInputRef.current) fileInputRef.current.value = '';
            showToast('Foto profil berhasil dihapus', 'success');
            await loadUserData();
        } catch (err: unknown) {
            const msg = (err instanceof Error ? err.message : '') || 'Gagal menghapus foto profil';
            showToast(msg, 'error');
        } finally {
            setIsRemovingPhoto(false);
        }
    };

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
            <div className="hidden md:flex lg:hidden flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2 border-b border-neutral-200/80">
                <div>
                    <h1 className="text-xl sm:text-2xl font-extrabold text-neutral-900 tracking-tight">
                        Pengaturan Akun
                    </h1>
                </div>
                <div className="flex items-center gap-2">
                    <span className="text-[11px] font-mono px-2.5 py-1 rounded-lg bg-neutral-100 text-neutral-700 font-bold border border-neutral-200/70">
                        {currentRole === 'admin' ? 'Admin DTP' :
                         currentRole === 'industry_mentor' ? 'Mentor Industri' :
                         currentRole === 'internal_mentor' ? 'Guru Internal' : 'Siswa DTP'}
                    </span>
                </div>
            </div>

            {toast && (
                <Toast
                    message={toast.message}
                    variant={toast.type}
                    onClose={() => setToast(null)}
                />
            )}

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
                            Anda perlu masuk kembali untuk mengakses sistem.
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

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 xl:gap-7 items-start">
                <div className="lg:col-span-4 xl:col-span-4 space-y-4">
                    <div className="bg-white rounded-2xl border border-neutral-200/90 p-4 sm:p-5 shadow-2xs space-y-4">
                        <div className="flex items-center gap-3.5">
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
                                        {currentRole === 'admin' ? 'Admin DTP' :
                                         currentRole === 'industry_mentor' ? 'Mentor Industri' :
                                         currentRole === 'internal_mentor' ? 'Guru Internal' : 'Siswa DTP'}
                                    </span>
                                </div>
                            </div>
                        </div>

                        {hasCustomAvatar && !photoPreview && (
                            <div className="pt-2 border-t border-neutral-100 flex items-center justify-between gap-2">
                                <span className="text-[11px] text-neutral-500">
                                    Foto profil kustom aktif
                                </span>
                                <button
                                    type="button"
                                    onClick={handleRemovePhoto}
                                    disabled={isRemovingPhoto}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-neutral-200 bg-white hover:border-red-300 hover:text-[#D6001C] text-[11px] font-semibold text-neutral-700 transition-colors cursor-pointer disabled:opacity-50"
                                >
                                    {isRemovingPhoto ? (
                                        <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : (
                                        <Trash2 className="w-3 h-3" />
                                    )}
                                    <span>{isRemovingPhoto ? 'Menghapus...' : 'Hapus Foto'}</span>
                                </button>
                            </div>
                        )}

                        {photoPreview && (
                            <div className="p-2.5 rounded-xl bg-neutral-100 text-neutral-800 text-[11px] flex items-center justify-between gap-2">
                                <span>Foto baru dipilih. Simpan untuk menerapkan.</span>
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

                    </div>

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

                    <div className="bg-white rounded-2xl border border-neutral-200/90 p-4 shadow-2xs space-y-3">
                        <span className="text-[11px] font-bold text-neutral-700 uppercase tracking-wider block">
                            Sesi Akun
                        </span>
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

                <div className="lg:col-span-8 xl:col-span-8 space-y-5">
                    {activeTab === 'profile' && (
                        <div className="space-y-5">
                            <div className="bg-white rounded-2xl border border-neutral-200/90 p-4 sm:p-6 shadow-2xs space-y-5">
                                <div className="border-b border-neutral-100 pb-3">
                                    <h2 className="text-sm sm:text-base font-bold text-neutral-900">
                                        Data Profil Pengguna
                                    </h2>
                                </div>

                                <form onSubmit={handleSaveProfile} noValidate className="space-y-4">
                                    {profileFormError && (
                                        <FormNotice variant="error" onClose={() => setProfileFormError(null)}>
                                            {profileFormError}
                                        </FormNotice>
                                    )}
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div>
                                            <label className="flex items-center justify-between gap-2 text-xs font-bold text-neutral-700 mb-1.5">
                                                <span>
                                                    Nama Lengkap {!isStudent && <span className="text-[#D6001C]">*</span>}
                                                </span>
                                                {isStudent && (
                                                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-neutral-500 bg-neutral-100 px-1.5 py-0.5 rounded">
                                                        <Lock className="w-2.5 h-2.5" />
                                                        <span>Paten</span>
                                                    </span>
                                                )}
                                            </label>
                                            <div className="relative">
                                                <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400 pointer-events-none" />
                                                <input
                                                    type="text"
                                                    value={profileData.name}
                                                    readOnly={isStudent}
                                                    disabled={isStudent}
                                                    onChange={(e) => {
                                                        if (isStudent) return;
                                                        setProfileData({ ...profileData, name: e.target.value });
                                                        if (profileFormError) setProfileFormError(null);
                                                    }}
                                                    placeholder="Nama Lengkap"
                                                    className={clsx(
                                                        'w-full h-10 pl-10 pr-3.5 rounded-xl border text-base sm:text-sm font-semibold focus:outline-none transition-colors shadow-2xs',
                                                        isStudent
                                                            ? 'border-neutral-200 bg-neutral-50 text-neutral-600 cursor-not-allowed'
                                                            : profileFormError && !profileData.name.trim()
                                                            ? 'bg-white text-neutral-900 border-red-500 focus:border-red-600'
                                                            : 'bg-white text-neutral-900 border-neutral-200 focus:border-[#D6001C]'
                                                    )}
                                                />
                                            </div>
                                            {isStudent && (
                                                <p className="text-[11px] text-neutral-500 mt-1">
                                                    Nama lengkap dan NIS/NIM bersifat paten. Hubungi Admin jika ada perbaikan data.
                                                </p>
                                            )}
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
                                                        'w-full h-10 pl-10 pr-3.5 rounded-xl border bg-white text-base sm:text-sm font-semibold font-mono text-neutral-900 focus:outline-none transition-colors shadow-2xs',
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

                            <div className="bg-white rounded-2xl border border-neutral-200/90 p-4 sm:p-6 shadow-2xs space-y-4">
                                <div className="border-b border-neutral-100 pb-3">
                                    <h2 className="text-sm sm:text-base font-bold text-neutral-900">
                                        Informasi Akademik &amp; Data Akun
                                    </h2>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                                    <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200/70 space-y-1">
                                        <span className="text-neutral-500 text-[11px] font-medium block">
                                            {currentRole === 'student' ? 'NIS / NISN' : 'NIP / Nomor Induk'}
                                        </span>
                                        <div className="flex items-center justify-between">
                                            <span className="font-mono font-bold text-neutral-900 text-sm">{displayIdentifier}</span>
                                            {displayIdentifier !== '-' && (
                                                <button
                                                    type="button"
                                                    onClick={handleCopyIdentifier}
                                                    className="p-1 text-neutral-400 hover:text-neutral-700 transition-colors cursor-pointer rounded"
                                                    title="Salin Nomor Induk"
                                                    aria-label="Salin Nomor Induk"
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

                                    {currentRole !== 'admin' && (
                                        <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200/70 space-y-1">
                                            <span className="text-neutral-500 text-[11px] font-medium block">Bidang Keahlian</span>
                                            <span className="font-bold text-neutral-900 text-sm block truncate">{displaySubject}</span>
                                        </div>
                                    )}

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
                                                {currentRole === 'admin' ? 'Admin DTP' :
                                                 currentRole === 'industry_mentor' ? 'Mentor Industri' :
                                                 currentRole === 'internal_mentor' ? 'Guru Internal' : 'Siswa DTP'}
                                            </span>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}

                    {activeTab === 'security' && (
                        <div className="bg-white rounded-2xl border border-neutral-200/90 p-4 sm:p-6 shadow-2xs space-y-5">
                            <div className="border-b border-neutral-100 pb-3">
                                <h2 className="text-sm sm:text-base font-bold text-neutral-900">
                                    Pembaruan Kata Sandi
                                </h2>
                            </div>

                            <form onSubmit={handleSavePassword} noValidate className="space-y-4 max-w-xl">
                                {passwordFormError && (
                                    <FormNotice variant="error" onClose={() => setPasswordFormError(null)}>
                                        {passwordFormError}
                                    </FormNotice>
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
                                                'w-full h-10 pl-10 pr-3.5 rounded-xl border bg-white text-base sm:text-sm text-neutral-900 focus:outline-none transition-colors shadow-2xs',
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
                                                'w-full h-10 pl-10 pr-3.5 rounded-xl border bg-white text-base sm:text-sm text-neutral-900 focus:outline-none transition-colors shadow-2xs',
                                                passwordFormError && (!passwordData.confirm || passwordData.new !== passwordData.confirm)
                                                    ? 'border-red-500 focus:border-red-600'
                                                    : 'border-neutral-200 focus:border-[#D6001C]'
                                            )}
                                        />
                                    </div>
                                </div>

                                <p className="text-[11px] text-neutral-500">
                                    Minimal 6 karakter; kombinasikan huruf, angka, dan simbol.
                                </p>

                                <div className="pt-2 flex justify-end">
                                    <button
                                        type="submit"
                                        disabled={isSavingPassword || !passwordData.new}
                                        className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 h-9.5 px-5 rounded-xl bg-[#D6001C] hover:bg-[#B80018] active:scale-[0.98] text-white text-xs font-semibold shadow-xs transition-all cursor-pointer disabled:opacity-50"
                                    >
                                        {isSavingPassword ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Lock className="w-3.5 h-3.5" />}
                                        <span>{isSavingPassword ? 'Memperbarui...' : 'Perbarui Kata Sandi'}</span>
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
