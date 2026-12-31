'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import clsx from 'clsx';
import {
    ArrowLeft,
    Building2,
    ChevronRight,
    CreditCard,
    Eye,
    EyeOff,
    KeyRound,
    Loader2,
    RotateCcw,
    Trash2,
    X,
} from 'lucide-react';
import { AppUserDTO, SubjectDTO, UserRole } from '@/types/api';
import { getSafeAvatarUrl } from '@/utils/imageHelper';
import { FormNotice } from '@/components/ui/Toast';
import { ROLE_LABELS, ROLE_OPTIONS, UserFormData } from './types';

interface UserSlideOverDrawerProps {
    isOpen: boolean;
    mode: 'detail' | 'edit' | 'add';
    activeUser: AppUserDTO | null;
    addStep: 'select_role' | 'fill_form';
    setAddStep: (step: 'select_role' | 'fill_form') => void;
    formData: UserFormData;
    setFormData: React.Dispatch<React.SetStateAction<UserFormData>>;
    formError: string | null;
    setFormError: (err: string | null) => void;
    isSaving: boolean;
    subjects: SubjectDTO[];
    availableClasses?: string[];
    mitraCompanies?: string[];
    onClose: () => void;
    onSwitchToEdit: () => void;
    onDelete?: (user: AppUserDTO) => void;
    onResetPhoto?: (user: AppUserDTO) => void;
    isResettingPhoto?: boolean;
    onCancelEdit: () => void;
    onSelectRoleForAdd: (role: UserRole) => void;
    onSave: (e: React.FormEvent) => void;
}

export function UserSlideOverDrawer({
    isOpen,
    mode,
    activeUser,
    addStep,
    setAddStep,
    formData,
    setFormData,
    formError,
    setFormError,
    isSaving,
    subjects,
    availableClasses = [],
    mitraCompanies = [],
    onClose,
    onSwitchToEdit,
    onDelete,
    onResetPhoto,
    isResettingPhoto = false,
    onCancelEdit,
    onSelectRoleForAdd,
    onSave,
}: UserSlideOverDrawerProps) {
    const [showInitialPassword, setShowInitialPassword] = useState(false);

    if (!isOpen) return null;

    const hasCustomPhoto = Boolean(
        activeUser?.foto_profil &&
        !String(activeUser.foto_profil).includes('ui-avatars.com')
    );

    const handleGenerateRandomPassword = () => {
        const charset = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$';
        const length = 10;
        let result = '';
        if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
            const bytes = new Uint32Array(length);
            window.crypto.getRandomValues(bytes);
            for (let i = 0; i < length; i++) {
                result += charset[bytes[i] % charset.length];
            }
        } else {
            for (let i = 0; i < length; i++) {
                result += charset[Math.floor(Math.random() * charset.length)];
            }
        }
        setFormData((prev) => ({ ...prev, password: result }));
        setShowInitialPassword(true);
        setFormError(null);
    };

    return (
        <div
            className="fixed inset-0 z-50 flex items-center sm:items-stretch justify-center sm:justify-end p-3.5 sm:p-0 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200 overflow-hidden"
            onClick={onClose}
        >
            <div
                className="w-full max-w-[calc(100vw-1.75rem)] sm:max-w-md bg-white rounded-2xl sm:rounded-none sm:rounded-l-2xl shadow-2xl flex flex-col border sm:border-t-0 sm:border-l border-neutral-200 max-h-[86vh] sm:max-h-screen h-auto sm:h-full animate-in zoom-in-95 sm:slide-in-from-right duration-200 overflow-hidden"
                role="dialog"
                aria-modal="true"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="px-4 py-3.5 sm:px-5 sm:py-4 border-b border-neutral-100 bg-white shrink-0">
                    <div className="flex items-start justify-between gap-3">
                        {mode === 'detail' && activeUser ? (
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
                        ) : mode === 'edit' && activeUser ? (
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
                                    <h2 className="text-base sm:text-lg font-bold text-neutral-900 tracking-tight truncate">
                                        {formData.name || activeUser.name}
                                    </h2>
                                    <p className="text-xs text-neutral-500 font-mono truncate">
                                        @{formData.username || activeUser.username}
                                    </p>
                                </div>
                            </div>
                        ) : mode === 'add' && addStep === 'select_role' ? (
                            <div className="min-w-0">
                                <span className="text-[10px] font-bold text-neutral-600 bg-neutral-100 px-2 py-0.5 rounded font-mono">
                                    Langkah 1 dari 2
                                </span>
                                <h2 className="text-base sm:text-lg font-bold text-neutral-900 tracking-tight truncate mt-1">
                                    Pilih Role Pengguna
                                </h2>
                            </div>
                        ) : (
                            <div className="min-w-0">
                                <div className="flex items-center gap-1.5 mb-0.5">
                                    {mode === 'add' && (
                                        <button
                                            type="button"
                                            onClick={() => setAddStep('select_role')}
                                            className="p-0.5 -ml-1 text-neutral-400 hover:text-neutral-700 rounded transition-colors cursor-pointer"
                                            title="Kembali ke Pilihan Role"
                                        >
                                            <ArrowLeft className="h-3.5 w-3.5" />
                                        </button>
                                    )}
                                    <span className="text-[10px] font-bold text-[#D6001C] bg-white border border-red-300 px-2 py-0.5 rounded font-mono">
                                        {ROLE_LABELS[formData.role]}
                                    </span>
                                </div>
                                <h2 className="text-base sm:text-lg font-bold text-neutral-900 tracking-tight truncate">
                                    {mode === 'add' ? `Tambah ${ROLE_LABELS[formData.role]} Baru` : 'Edit Pengguna'}
                                </h2>
                            </div>
                        )}

                        <button
                            type="button"
                            onClick={onClose}
                            className="p-1.5 text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer shrink-0"
                            aria-label="Tutup panel"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    </div>
                </div>

                {mode === 'detail' && activeUser ? (
                    <>
                        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden touch-pan-y overscroll-x-none p-4 sm:p-6 space-y-6 bg-white">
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
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        <div>
                                            <span className="text-[11px] text-neutral-400 font-medium block">Username</span>
                                            <p className="text-xs sm:text-sm font-semibold font-mono text-neutral-900 mt-0.5 break-all">
                                                @{activeUser.username}
                                            </p>
                                        </div>
                                        <div>
                                            <span className="text-[11px] text-neutral-400 font-medium block">
                                                {activeUser.role === 'student' ? 'NIS / NISN' : 'NIP / Nomor Induk'}
                                            </span>
                                            <p className="text-xs sm:text-sm font-semibold font-mono text-neutral-900 mt-0.5 break-all">
                                                {activeUser.identifier}
                                            </p>
                                        </div>
                                    </div>
                                    <div>
                                        <span className="text-[11px] text-neutral-400 font-medium block">Role Akun</span>
                                        <p className="text-xs sm:text-sm font-semibold text-neutral-900 mt-0.5">
                                            {ROLE_LABELS[activeUser.role]}
                                        </p>
                                    </div>
                                    {activeUser.role === 'student' && (
                                        <div>
                                            <span className="text-[11px] text-neutral-400 font-medium block">Bidang Keahlian, Kelas &amp; Angkatan</span>
                                            <p className="text-xs sm:text-sm font-semibold text-neutral-900 mt-0.5">
                                                {activeUser.subject || subjects.find((s) => s.id === activeUser.bidang_id)?.name || 'Belum memilih bidang'}
                                                {activeUser.class ? ` • Kelas ${activeUser.class}` : ''}
                                                {activeUser.angkatan ? ` • Angkatan ${activeUser.angkatan}` : ''}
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
                                                <span className={clsx('w-1.5 h-1.5 rounded-full', activeUser.status === 'active' ? 'bg-emerald-500' : 'bg-neutral-400')} />
                                                <span>{activeUser.status === 'active' ? 'Aktif' : 'Nonaktif'}</span>
                                            </span>
                                        </div>
                                    </div>
                                    {hasCustomPhoto && onResetPhoto && (
                                        <div className="pt-2 border-t border-neutral-100 flex items-center justify-between gap-2">
                                            <div>
                                                <span className="text-[11px] text-neutral-400 font-medium block">Foto Profil</span>
                                                <span className="text-xs text-neutral-600">Foto kustom terpasang</span>
                                            </div>
                                            <button
                                                type="button"
                                                disabled={isResettingPhoto}
                                                onClick={() => onResetPhoto(activeUser)}
                                                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-neutral-200 bg-white hover:border-red-300 hover:text-[#D6001C] text-xs font-semibold text-neutral-700 transition-colors cursor-pointer disabled:opacity-50"
                                            >
                                                {isResettingPhoto ? (
                                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                                ) : (
                                                    <RotateCcw className="w-3.5 h-3.5" />
                                                )}
                                                <span>{isResettingPhoto ? 'Mereset...' : 'Reset Foto'}</span>
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>

                        <div className="p-3.5 sm:p-4 border-t border-neutral-100 bg-white flex items-center justify-between gap-2 shrink-0">
                            {onDelete && activeUser ? (
                                <button
                                    type="button"
                                    onClick={() => onDelete(activeUser)}
                                    className="h-9 px-3.5 text-xs font-semibold text-[#D6001C] bg-white border border-red-300 hover:bg-neutral-50 rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                                >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>Hapus</span>
                                </button>
                            ) : (
                                <div />
                            )}
                            <div className="flex items-center gap-2 shrink-0">
                                <button
                                    type="button"
                                    onClick={onSwitchToEdit}
                                    className="h-9 px-4 text-xs font-semibold text-neutral-700 bg-neutral-100 hover:bg-neutral-200 rounded-xl transition-colors cursor-pointer"
                                >
                                    Edit
                                </button>
                                <button
                                    type="button"
                                    onClick={onClose}
                                    className="h-9 px-4 text-xs font-bold text-white bg-neutral-900 hover:bg-black rounded-xl transition-colors cursor-pointer shadow-2xs"
                                >
                                    Tutup
                                </button>
                            </div>
                        </div>
                    </>
                ) : mode === 'add' && addStep === 'select_role' ? (
                    <>
                        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden touch-pan-y overscroll-x-none p-4 sm:p-6 space-y-3 bg-white">
                            <div className="space-y-2.5">
                                {ROLE_OPTIONS.map((opt) => (
                                    <button
                                        key={opt.key}
                                        type="button"
                                        onClick={() => onSelectRoleForAdd(opt.key)}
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
                                onClick={onClose}
                                className="h-9 px-4 text-xs font-semibold text-neutral-700 bg-neutral-100 hover:bg-neutral-200 rounded-xl transition-colors cursor-pointer"
                            >
                                Batal
                            </button>
                        </div>
                    </>
                ) : (
                    <form
                        id="drawer-user-form"
                        onSubmit={onSave}
                        noValidate
                        className="flex-1 flex flex-col min-h-0"
                    >
                        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden touch-pan-y overscroll-x-none p-4 sm:p-6 space-y-5 bg-white">
                            {formError && (
                                <FormNotice variant="error" onClose={() => setFormError(null)}>
                                    {formError}
                                </FormNotice>
                            )}

                            <div className="space-y-4">
                                <h3 className="text-xs font-bold text-neutral-900 border-b border-neutral-100 pb-2">
                                    Informasi Profil Pengguna
                                </h3>

                                <div>
                                    <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                                        Nama Lengkap <span className="text-[#D6001C]">*</span>
                                    </label>
                                    <input
                                        type="text"
                                        placeholder="Nama lengkap"
                                        value={formData.name}
                                        onChange={(e) => {
                                            setFormData({ ...formData, name: e.target.value });
                                            setFormError(null);
                                        }}
                                        className="w-full h-9 px-3 rounded-xl border border-neutral-200 bg-white text-xs sm:text-sm font-semibold text-neutral-900 focus:border-[#D6001C] focus:outline-none transition-colors"
                                    />
                                </div>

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

                                <div>
                                    <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                                        NIS / NIP / Nomor Induk <span className="text-[#D6001C]">*</span>
                                    </label>
                                    <input
                                        type="text"
                                        inputMode={formData.role === 'student' ? 'numeric' : 'text'}
                                        placeholder={formData.role === 'student' ? '202611001' : 'NIP / ID Pengajar'}
                                        value={formData.identifier}
                                        onChange={(e) => {
                                            const nextVal =
                                                formData.role === 'student'
                                                    ? e.target.value.replace(/\D/g, '')
                                                    : e.target.value;
                                            setFormData({ ...formData, identifier: nextVal });
                                            setFormError(null);
                                        }}
                                        className="w-full h-9 px-3 rounded-xl border border-neutral-200 bg-white text-xs sm:text-sm font-semibold font-mono text-neutral-900 focus:border-[#D6001C] focus:outline-none transition-colors"
                                    />
                                </div>

                                <div>
                                    <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                                        Role Akun <span className="text-[#D6001C]">*</span>
                                    </label>
                                    {mode === 'add' ? (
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
                                                    class: newRole === 'student' ? prev.class : '',
                                                    bidang_id: newRole === 'student' ? (prev.bidang_id || subjects[0]?.id || '') : prev.bidang_id,
                                                    tarif_per_sesi: newRole === 'industry_mentor' ? prev.tarif_per_sesi : '',
                                                }));
                                                setFormError(null);
                                            }}
                                            className="w-full h-9 px-3 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-900 focus:border-[#D6001C] focus:outline-none cursor-pointer"
                                        >
                                            <option value="admin">Admin DTP</option>
                                            <option value="internal_mentor">Guru Internal</option>
                                            <option value="industry_mentor">Mentor Industri</option>
                                            <option value="student">Siswa</option>
                                        </select>
                                    )}
                                </div>

                                {(formData.role === 'student' || formData.role === 'internal_mentor' || formData.role === 'industry_mentor') && (
                                    <div className="space-y-3 pt-1">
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
                                                            list="dtp-mitra-list"
                                                            placeholder="Pilih atau ketik perusahaan mitra..."
                                                            value={formData.mitra}
                                                            onChange={(e) => setFormData({ ...formData, mitra: e.target.value })}
                                                            className="w-full h-10 sm:h-9 pl-9 pr-3 rounded-xl border border-neutral-200 bg-white text-base sm:text-xs font-semibold text-neutral-900 focus:border-[#D6001C] focus:outline-none transition-colors"
                                                        />
                                                        <datalist id="dtp-mitra-list">
                                                            {mitraCompanies.map((comp) => (
                                                                <option key={comp} value={comp} />
                                                            ))}
                                                        </datalist>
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
                                                        Tarif Honor per Sesi <span className="text-[#D6001C]">*</span>
                                                    </label>
                                                    <div className="relative">
                                                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-neutral-500">
                                                            Rp
                                                        </span>
                                                        <input
                                                            type="text"
                                                            inputMode="numeric"
                                                            placeholder="Contoh: 150.000"
                                                            value={
                                                                formData.tarif_per_sesi === ''
                                                                    ? ''
                                                                    : Number(formData.tarif_per_sesi).toLocaleString('id-ID')
                                                            }
                                                            onChange={(e) => {
                                                                const digits = e.target.value.replace(/\D/g, '');
                                                                setFormData({
                                                                    ...formData,
                                                                    tarif_per_sesi: digits === '' ? '' : Number(digits),
                                                                });
                                                            }}
                                                            className="w-full h-9.5 pl-9 pr-14 rounded-xl border border-neutral-200 bg-white text-xs sm:text-sm font-semibold text-neutral-900 placeholder:font-normal placeholder:text-neutral-400 focus:border-[#D6001C] focus:outline-none font-mono transition-colors"
                                                        />
                                                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-medium text-neutral-400 pointer-events-none">
                                                            / sesi
                                                        </span>
                                                    </div>
                                                </div>
                                            </>
                                        )}

                                        <div>
                                            <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                                                {formData.role === 'student' ? 'Bidang Keahlian Siswa' : 'Bidang Kompetensi'}{' '}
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
                                                        {subj.name}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>

                                        {formData.role === 'student' && (
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                <div>
                                                    <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                                                        Kelas Siswa <span className="text-[#D6001C]">*</span>
                                                    </label>
                                                    <select
                                                        value={formData.class}
                                                        onChange={(e) => {
                                                            setFormData({ ...formData, class: e.target.value });
                                                            setFormError(null);
                                                        }}
                                                        className="w-full h-9 px-3 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-900 focus:border-[#D6001C] focus:outline-none cursor-pointer"
                                                    >
                                                        <option value="">-- Pilih Kelas Siswa --</option>
                                                        {Array.from(
                                                            new Set([
                                                                'XI DTP 1',
                                                                'XI DTP 2',
                                                                'XI DTP 3',
                                                                ...availableClasses,
                                                                ...(formData.class ? [formData.class] : []),
                                                            ])
                                                        ).map((cls) => (
                                                            <option key={cls} value={cls}>
                                                                {cls}
                                                            </option>
                                                        ))}
                                                    </select>
                                                </div>
                                                <div>
                                                    <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                                                        Angkatan
                                                    </label>
                                                    <input
                                                        type="text"
                                                        placeholder="2026"
                                                        value={formData.angkatan}
                                                        onChange={(e) => setFormData({ ...formData, angkatan: e.target.value })}
                                                        className="w-full h-9 px-3 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-900 focus:border-[#D6001C] focus:outline-none transition-colors"
                                                    />
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>

                            <div className="space-y-4 pt-2">
                                <h3 className="text-xs font-bold text-neutral-900 border-b border-neutral-100 pb-2">
                                    Informasi Sistem &amp; Akun
                                </h3>

                                <div>
                                    <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                                        Email Akun <span className="text-[#D6001C]">*</span>
                                    </label>
                                    <input
                                        type="text"
                                        inputMode="email"
                                        placeholder="user@smktelkom-sda.sch.id"
                                        value={formData.email}
                                        onChange={(e) => {
                                            setFormData({ ...formData, email: e.target.value });
                                            setFormError(null);
                                        }}
                                        className={clsx(
                                            'w-full h-10 sm:h-9 px-3 rounded-xl border bg-white text-base sm:text-xs text-neutral-900 focus:outline-none transition-colors',
                                            formError && formError.toLowerCase().includes('email')
                                                ? 'border-red-500 focus:border-red-600'
                                                : 'border-neutral-200 focus:border-[#D6001C]'
                                        )}
                                    />
                                </div>

                                <div>
                                    <div className="flex items-center justify-between gap-2 mb-1.5">
                                        <label className="block text-xs font-semibold text-neutral-700">
                                            {mode === 'edit' ? (
                                                <>
                                                    Kata Sandi Baru{' '}
                                                    <span className="text-neutral-400 font-normal">(Opsional)</span>
                                                </>
                                            ) : (
                                                <>
                                                    Kata Sandi Awal <span className="text-[#D6001C]">*</span>
                                                </>
                                            )}
                                        </label>
                                        <button
                                            type="button"
                                            onClick={handleGenerateRandomPassword}
                                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#D6001C] hover:underline cursor-pointer"
                                        >
                                            <KeyRound className="h-3 w-3" />
                                            <span>Buat Sandi Acak</span>
                                        </button>
                                    </div>
                                    <div className="relative">
                                        <input
                                            type={showInitialPassword ? 'text' : 'password'}
                                            placeholder={
                                                mode === 'edit'
                                                    ? 'Kosongkan jika tidak mengubah (min. 8 karakter)'
                                                    : 'Minimal 8 karakter'
                                            }
                                            value={formData.password || ''}
                                            onChange={(e) => {
                                                setFormData({ ...formData, password: e.target.value });
                                                setFormError(null);
                                            }}
                                            className={clsx(
                                                'w-full h-10 sm:h-9 pl-3 pr-9 rounded-xl border bg-white text-base sm:text-xs font-mono text-neutral-900 focus:outline-none transition-colors',
                                                formError && formError.toLowerCase().includes('sandi')
                                                    ? 'border-red-500 focus:border-red-600'
                                                    : 'border-neutral-200 focus:border-[#D6001C]'
                                            )}
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setShowInitialPassword((prev) => !prev)}
                                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 cursor-pointer"
                                            aria-label={showInitialPassword ? 'Sembunyikan sandi' : 'Tampilkan sandi'}
                                        >
                                            {showInitialPassword ? (
                                                <EyeOff className="h-3.5 w-3.5" />
                                            ) : (
                                                <Eye className="h-3.5 w-3.5" />
                                            )}
                                        </button>
                                    </div>
                                    {mode === 'edit' && (
                                        <p className="text-[11px] text-neutral-500 mt-1">
                                            Jika diisi, sandi pengguna akan langsung diganti dan sesi login lamanya otomatis keluar.
                                        </p>
                                    )}
                                </div>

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

                        <div className="p-3.5 sm:p-4 border-t border-neutral-100 bg-white flex items-center justify-between gap-2 shrink-0">
                            <div className="grid grid-cols-2 gap-2 w-full">
                                <button
                                    type="button"
                                    onClick={onCancelEdit}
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
                                            : mode === 'edit'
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
    );
}
