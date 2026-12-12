'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import clsx from 'clsx';
import {
    AlertCircle,
    ArrowRight,
    ChevronRight,
    Edit3,
    FileSpreadsheet,
    Loader2,
    Plus,
    Trash2,
    Users,
} from 'lucide-react';
import { AppUserDTO, SubjectDTO } from '@/types/api';
import { getSafeAvatarUrl, shouldBypassImageOptimization } from '@/utils/imageHelper';
import { UserAuthErrorInfo } from './types';

const USERS_PAGE_SIZE = 24;

interface UserListSectionProps {
    users: AppUserDTO[];
    filteredUsers: AppUserDTO[];
    subjects: SubjectDTO[];
    isLoading: boolean;
    authError: UserAuthErrorInfo | null;
    selectedUserId: string | null;
    onRetry: () => void;
    onOpenAdd: () => void;
    onOpenImport: () => void;
    onOpenDetail: (user: AppUserDTO) => void;
    onOpenEdit: (user: AppUserDTO, e: React.MouseEvent) => void;
    onPromptDelete: (userId: string, userName: string, e: React.MouseEvent) => void;
}

const ROLE_TEXT: Record<AppUserDTO['role'], string> = {
    admin: 'Admin',
    internal_mentor: 'Guru Internal',
    industry_mentor: 'Mentor Industri',
    student: 'Siswa',
};

/**
 * Tampilan tabel pengguna desktop (flush edge-to-edge) dan dense single-row list mobile bergaya native.
 */
export function UserListSection({
    users,
    filteredUsers,
    subjects,
    isLoading,
    authError,
    selectedUserId,
    onRetry,
    onOpenAdd,
    onOpenImport,
    onOpenDetail,
    onOpenEdit,
    onPromptDelete,
}: UserListSectionProps) {
    const filterKey = `${filteredUsers.length}:${filteredUsers[0]?.id || ''}`;
    const [pagination, setPagination] = useState<{ key: string; limit: number }>({
        key: '',
        limit: USERS_PAGE_SIZE,
    });
    const visibleLimit = pagination.key === filterKey ? pagination.limit : USERS_PAGE_SIZE;
    const visibleUsers = filteredUsers.slice(0, visibleLimit);
    const remainingCount = Math.max(0, filteredUsers.length - visibleUsers.length);

    return (
        <>
            {/* 1. DESKTOP VIEW: SEAMLESS FLUSH MASTER TABLE */}
            <div className="hidden lg:block -mx-3.5 sm:-mx-6 lg:-mx-7 2xl:-mx-9 overflow-x-auto border-b border-neutral-200/80 bg-white !mt-0">
                <table className="w-full min-w-[880px] text-left border-collapse text-xs">
                    <thead>
                        <tr className="border-b border-neutral-200 text-[11px] font-bold text-neutral-500 uppercase tracking-wider bg-neutral-50/70 whitespace-nowrap">
                            <th className="py-3 pl-3.5 sm:pl-6 lg:pl-7 2xl:pl-9 pr-3 min-w-[220px]">Pengguna</th>
                            <th className="py-3 px-3 lg:px-4 min-w-[140px]">Nomor Induk</th>
                            <th className="py-3 px-3 lg:px-4 min-w-[140px]">Role</th>
                            <th className="py-3 px-3 lg:px-4 min-w-[210px]">Bidang &amp; Keterangan</th>
                            <th className="py-3 px-3 lg:px-4 w-28 text-center">Status</th>
                            <th className="py-3 pr-3.5 sm:pr-6 lg:pr-7 2xl:pr-9 pl-3 text-right w-28">Aksi</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-200/70">
                        {isLoading ? (
                            <tr>
                                <td colSpan={6} className="py-12 text-center text-neutral-400">
                                    <div className="flex items-center justify-center gap-2">
                                        <Loader2 className="h-4 w-4 animate-spin text-[#D6001C]" />
                                        <span>Memuat data pengguna...</span>
                                    </div>
                                </td>
                            </tr>
                        ) : users.length === 0 ? (
                            authError ? (
                                <tr>
                                    <td colSpan={6} className="py-16 text-center">
                                        <div className="flex flex-col items-center justify-center max-w-md mx-auto px-4">
                                            <div className="h-11 w-11 rounded-full bg-red-50 text-[#D6001C] flex items-center justify-center mb-3 border border-red-200">
                                                <AlertCircle className="h-5 w-5" />
                                            </div>
                                            <p className="text-sm font-bold text-neutral-900">{authError.title}</p>
                                            <p className="text-xs text-neutral-500 mt-1 leading-relaxed">
                                                {authError.message}
                                            </p>
                                            <div className="flex items-center gap-2 mt-4">
                                                {authError.actionUrl === '#retry' ? (
                                                    <button
                                                        type="button"
                                                        onClick={onRetry}
                                                        className="px-4 py-2 bg-neutral-900 hover:bg-black text-white font-semibold rounded-lg text-xs cursor-pointer"
                                                    >
                                                        {authError.actionLabel}
                                                    </button>
                                                ) : (
                                                    <Link
                                                        href={authError.actionUrl}
                                                        className="px-4 py-2 bg-[#D6001C] hover:bg-[#A30015] text-white font-semibold rounded-lg text-xs cursor-pointer inline-flex items-center gap-1.5"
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
                                <tr>
                                    <td colSpan={6} className="py-16 text-center">
                                        <div className="flex flex-col items-center justify-center max-w-sm mx-auto px-4">
                                            <div className="h-11 w-11 rounded-full bg-neutral-100 flex items-center justify-center text-neutral-400 mb-3">
                                                <Users className="h-5 w-5" />
                                            </div>
                                            <p className="text-sm font-semibold text-neutral-800">
                                                Data belum ada, silakan tambahkan data pengguna
                                            </p>
                                            <p className="text-xs text-neutral-500 mt-1 leading-relaxed">
                                                Gunakan tombol &ldquo;Tambah User&rdquo; untuk input manual atau &ldquo;Impor .xlsx/.csv&rdquo; untuk impor massal.
                                            </p>
                                            <div className="flex items-center gap-2 mt-4">
                                                <button
                                                    type="button"
                                                    onClick={onOpenAdd}
                                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#D6001C] hover:bg-[#A30015] text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                                                >
                                                    <Plus className="h-3.5 w-3.5" />
                                                    <span>Tambah Pengguna</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={onOpenImport}
                                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-neutral-300 hover:bg-neutral-50 text-neutral-700 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                                                >
                                                    <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                                                    <span>Impor Excel/CSV</span>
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
                            visibleUsers.map((user) => {
                                const isSelected = selectedUserId === user.id;
                                const avatarSrc = getSafeAvatarUrl(user.foto_profil || user.avatar, user.name);
                                const subjectName =
                                    user.subject || subjects.find((s) => s.id === user.bidang_id)?.name;

                                return (
                                    <tr
                                        key={user.id}
                                        onClick={() => onOpenDetail(user)}
                                        className={clsx(
                                            'group cursor-pointer transition-colors',
                                            isSelected ? 'bg-red-50/70' : 'hover:bg-neutral-50/80'
                                        )}
                                    >
                                        {/* Pengguna */}
                                        <td className="py-3.5 pl-3.5 sm:pl-6 lg:pl-7 2xl:pl-9 pr-3 align-middle">
                                            <div className="flex items-center gap-3">
                                                <div className="relative h-9 w-9 rounded-full overflow-hidden bg-neutral-100 shrink-0 border border-neutral-200">
                                                    <Image
                                                        src={avatarSrc}
                                                        alt={user.name}
                                                        fill
                                                        sizes="36px"
                                                        loading="lazy"
                                                        unoptimized={shouldBypassImageOptimization(avatarSrc)}
                                                        className="object-cover"
                                                    />
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="font-semibold text-neutral-900 text-sm group-hover:text-[#D6001C] transition-colors truncate">
                                                        {user.name}
                                                    </p>
                                                    <p className="text-[11px] text-neutral-500 font-mono truncate mt-0.5">
                                                        @{user.username}
                                                    </p>
                                                </div>
                                            </div>
                                        </td>

                                        {/* Nomor Induk / NIS */}
                                        <td className="py-3.5 px-3 lg:px-4 align-middle whitespace-nowrap">
                                            <span className="font-mono text-xs font-medium text-neutral-700 whitespace-nowrap">
                                                {user.identifier || '-'}
                                            </span>
                                        </td>

                                        {/* Role */}
                                        <td className="py-3.5 px-3 lg:px-4 align-middle whitespace-nowrap">
                                            <span
                                                className={clsx(
                                                    'text-xs font-semibold whitespace-nowrap',
                                                    user.role === 'admin'
                                                        ? 'text-[#D6001C]'
                                                        : user.role === 'industry_mentor'
                                                        ? 'text-neutral-900'
                                                        : 'text-neutral-700'
                                                )}
                                            >
                                                {ROLE_TEXT[user.role]}
                                            </span>
                                        </td>

                                        {/* Bidang & Keterangan */}
                                        <td className="py-3.5 px-3 lg:px-4 align-middle">
                                            <div className="min-w-0">
                                                {user.role === 'student' ? (
                                                    <>
                                                        <p className="font-medium text-neutral-900 text-xs lg:text-[13px] truncate">
                                                            {subjectName || 'Belum memilih bidang'}
                                                        </p>
                                                        {(user.class || user.angkatan) && (
                                                            <p className="text-[11px] text-neutral-500 font-mono mt-0.5 truncate">
                                                                {[user.class, user.angkatan ? `Angk. ${user.angkatan}` : '']
                                                                    .filter(Boolean)
                                                                    .join(' • ')}
                                                            </p>
                                                        )}
                                                    </>
                                                ) : user.role === 'industry_mentor' ? (
                                                    <>
                                                        <p className="font-medium text-neutral-900 text-xs lg:text-[13px] truncate">
                                                            {subjectName || 'Semua Bidang'}
                                                        </p>
                                                        <p className="text-[11px] text-neutral-500 mt-0.5 truncate">
                                                            {[
                                                                user.mitra || '',
                                                                `Rp ${(user.tarif_per_sesi || 0).toLocaleString('id-ID')}/sesi`,
                                                            ]
                                                                .filter(Boolean)
                                                                .join(' • ')}
                                                        </p>
                                                    </>
                                                ) : user.role === 'internal_mentor' ? (
                                                    <>
                                                        <p className="font-medium text-neutral-900 text-xs lg:text-[13px] truncate">
                                                            {subjectName || 'Pengajar Internal DTP'}
                                                        </p>
                                                        <p className="text-[11px] text-neutral-500 mt-0.5">
                                                            Pengajar Internal (Rabu)
                                                        </p>
                                                    </>
                                                ) : (
                                                    <p className="text-xs font-medium text-neutral-600">
                                                        Administrator Sistem
                                                    </p>
                                                )}
                                            </div>
                                        </td>

                                        {/* Status */}
                                        <td className="py-3.5 px-3 lg:px-4 align-middle text-center whitespace-nowrap">
                                            <span
                                                className={clsx(
                                                    'inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap',
                                                    user.status === 'active' ? 'text-emerald-700' : 'text-neutral-500'
                                                )}
                                            >
                                                <span
                                                    className={clsx(
                                                        'w-1.5 h-1.5 rounded-full',
                                                        user.status === 'active' ? 'bg-emerald-500' : 'bg-neutral-400'
                                                    )}
                                                />
                                                <span>{user.status === 'active' ? 'Aktif' : 'Nonaktif'}</span>
                                            </span>
                                        </td>

                                        {/* Aksi */}
                                        <td className="py-3.5 pr-3.5 sm:pr-6 lg:pr-7 2xl:pr-9 pl-3 align-middle text-right">
                                            <div
                                                className="flex items-center justify-end gap-1"
                                                onClick={(e) => e.stopPropagation()}
                                            >
                                                <button
                                                    type="button"
                                                    onClick={(e) => onOpenEdit(user, e)}
                                                    className="p-1.5 text-neutral-400 hover:text-neutral-900 hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer"
                                                    title="Edit Pengguna"
                                                >
                                                    <Edit3 className="h-4 w-4" />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={(e) => onPromptDelete(user.id, user.name, e)}
                                                    className="p-1.5 text-neutral-400 hover:text-[#D6001C] hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer"
                                                    title="Hapus Pengguna"
                                                >
                                                    <Trash2 className="h-4 w-4" />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => onOpenDetail(user)}
                                                    className="p-1.5 text-neutral-400 hover:text-[#D6001C] hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer"
                                                    title="Lihat Detail Pengguna"
                                                    aria-label={`Lihat detail ${user.name}`}
                                                >
                                                    <ChevronRight className="h-4 w-4" />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })
                        )}
                    </tbody>
                </table>
            </div>

            {/* 2. MOBILE & TABLET VIEW: NATIVE DENSE LIST (Meniru pola Pemetaan Siswa, tap baris untuk Detail/Edit/Hapus) */}
            <div className="block lg:hidden bg-white border-b border-neutral-200/80 divide-y divide-neutral-100 -mx-3.5 sm:-mx-6 !mt-0">
                {isLoading ? (
                    <div className="p-8 text-center text-neutral-400 text-xs flex items-center justify-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin text-[#D6001C]" />
                        <span>Memuat data pengguna...</span>
                    </div>
                ) : users.length === 0 ? (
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
                                        onClick={onRetry}
                                        className="px-4 py-2 bg-neutral-900 hover:bg-black text-white font-semibold rounded-lg text-xs"
                                    >
                                        {authError.actionLabel}
                                    </button>
                                ) : (
                                    <Link
                                        href={authError.actionUrl}
                                        className="px-4 py-2 bg-[#D6001C] hover:bg-[#A30015] text-white font-semibold rounded-lg text-xs inline-flex items-center gap-1.5"
                                    >
                                        <span>{authError.actionLabel}</span>
                                        <ArrowRight className="h-3 w-3" />
                                    </Link>
                                )}
                            </div>
                        </div>
                    ) : (
                        <div className="p-8 text-center text-neutral-500 text-xs flex flex-col items-center justify-center">
                            <Users className="h-8 w-8 text-neutral-300 mb-2" />
                            <p className="font-semibold text-neutral-800">
                                Data belum ada, silakan tambahkan data pengguna
                            </p>
                            <p className="text-[11px] text-neutral-400 mt-1 max-w-xs">
                                Gunakan tombol + Tambah atau menu ••• untuk Impor Excel/CSV.
                            </p>
                        </div>
                    )
                ) : filteredUsers.length === 0 ? (
                    <div className="p-8 text-center text-neutral-400 text-xs">
                        Tidak ada pengguna yang sesuai dengan pencarian atau filter.
                    </div>
                ) : (
                    visibleUsers.map((user) => {
                        const isSelected = selectedUserId === user.id;
                        const subjectName = user.subject || subjects.find((s) => s.id === user.bidang_id)?.name;
                        const avatarSrc = getSafeAvatarUrl(user.foto_profil || user.avatar, user.name);

                        const subParts: string[] = [];
                        subParts.push(ROLE_TEXT[user.role]);
                        if (user.role === 'student') {
                            if (subjectName) subParts.push(subjectName);
                            if (user.class) subParts.push(user.class);
                        } else if (user.role === 'internal_mentor') {
                            if (subjectName) subParts.push(subjectName);
                        } else if (user.role === 'industry_mentor') {
                            if (subjectName) subParts.push(subjectName);
                            if (user.mitra) subParts.push(user.mitra);
                        }

                        return (
                            <button
                                key={user.id}
                                type="button"
                                onClick={() => onOpenDetail(user)}
                                className={clsx(
                                    'w-full text-left py-2.5 px-3.5 sm:px-6 flex items-center justify-between gap-2.5 transition-colors active:bg-neutral-100/80 cursor-pointer',
                                    isSelected ? 'bg-red-50/60' : 'bg-white hover:bg-neutral-50'
                                )}
                            >
                                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                    <div className="relative shrink-0">
                                        <Image
                                            src={avatarSrc}
                                            alt={user.name}
                                            width={32}
                                            height={32}
                                            loading="lazy"
                                            unoptimized={shouldBypassImageOptimization(avatarSrc)}
                                            className="w-8 h-8 rounded-full object-cover border border-neutral-200"
                                        />
                                        <span
                                            className={clsx(
                                                'absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-white',
                                                user.status === 'active' ? 'bg-emerald-500' : 'bg-neutral-400'
                                            )}
                                        />
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-1.5 min-w-0">
                                            <p className="text-[13px] font-semibold text-neutral-900 truncate">
                                                {user.name}
                                            </p>
                                            {user.identifier && user.identifier !== '-' && (
                                                <span className="text-[10px] font-mono text-neutral-400 shrink-0">
                                                    {user.identifier}
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-[11px] text-neutral-500 truncate mt-0.5">
                                            {subParts.join(' • ')}
                                        </p>
                                    </div>
                                </div>

                                <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
                            </button>
                        );
                    })
                )}
            </div>

            {!isLoading && remainingCount > 0 && (
                <div className="-mx-3.5 sm:-mx-6 lg:-mx-7 2xl:-mx-9 px-3.5 sm:px-6 lg:px-7 2xl:px-9 py-3 bg-white border-b border-neutral-200/80 flex items-center justify-center !mt-0">
                    <button
                        type="button"
                        onClick={() =>
                            setPagination({
                                key: filterKey,
                                limit: visibleLimit + USERS_PAGE_SIZE,
                            })
                        }
                        className="h-9 px-4 rounded-lg bg-neutral-50 hover:bg-neutral-100 border border-neutral-200 text-xs font-semibold text-neutral-800 transition-colors cursor-pointer"
                    >
                        Tampilkan Lebih Banyak ({remainingCount} tersisa)
                    </button>
                </div>
            )}
        </>
    );
}
