'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import clsx from 'clsx';
import {
    AlertCircle,
    ArrowRight,
    Ban,
    Check,
    ChevronRight,
    Edit3,
    FileSpreadsheet,
    Loader2,
    Plus,
    Trash2,
    UserCheck,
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
    isSelectionMode?: boolean;
    selectedIds?: Set<string>;
    currentActorId?: string;
    onToggleSelectUser?: (userId: string) => void;
    onSelectAllToggle?: (selectableIds: string[]) => void;
    onExitSelectionMode?: () => void;
    onOpenBulkAction?: (action: 'deactivate' | 'activate' | 'delete') => void;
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

export function UserListSection({
    users,
    filteredUsers,
    subjects,
    isLoading,
    authError,
    selectedUserId,
    isSelectionMode = false,
    selectedIds,
    currentActorId = '',
    onToggleSelectUser,
    onSelectAllToggle,
    onExitSelectionMode,
    onOpenBulkAction,
    onRetry,
    onOpenAdd,
    onOpenImport,
    onOpenDetail,
    onOpenEdit,
    onPromptDelete,
}: UserListSectionProps) {
    const [issueFilter, setIssueFilter] = useState<'all' | 'no_bidang' | 'inactive'>('all');

    const isMissingBidang = (u: AppUserDTO) =>
        u.role !== 'admin' && !u.subject && !subjects.some((s) => s.id === u.bidang_id);

    const noBidangCount = filteredUsers.filter(isMissingBidang).length;
    const inactiveCount = filteredUsers.filter((u) => u.status !== 'active').length;

    const effectiveIssueFilter =
        (issueFilter === 'no_bidang' && noBidangCount === 0) ||
        (issueFilter === 'inactive' && inactiveCount === 0)
            ? 'all'
            : issueFilter;

    const scopedUsers =
        effectiveIssueFilter === 'no_bidang'
            ? filteredUsers.filter(isMissingBidang)
            : effectiveIssueFilter === 'inactive'
            ? filteredUsers.filter((u) => u.status !== 'active')
            : filteredUsers;

    const filterKey = `${scopedUsers.length}:${scopedUsers[0]?.id || ''}:${effectiveIssueFilter}`;
    const [pagination, setPagination] = useState<{ key: string; limit: number }>({
        key: '',
        limit: USERS_PAGE_SIZE,
    });
    const visibleLimit = pagination.key === filterKey ? pagination.limit : USERS_PAGE_SIZE;
    const visibleUsers = scopedUsers.slice(0, visibleLimit);
    const remainingCount = Math.max(0, scopedUsers.length - visibleUsers.length);

    const isSelfUser = (u: AppUserDTO): boolean =>
        Boolean(currentActorId && (String(u.id) === String(currentActorId) || String(u.id_user || '') === String(currentActorId)));

    const selectableIds = scopedUsers.filter((u) => !isSelfUser(u)).map((u) => String(u.id));
    const selectedCount = selectedIds ? selectedIds.size : 0;
    const allSelectableChecked = selectableIds.length > 0 && selectableIds.every((id) => selectedIds?.has(id));

    return (
        <>
            {isSelectionMode && (
                <div className="px-3.5 sm:px-5 py-2.5 border-b border-neutral-200 border-l-4 border-l-[#D6001C] bg-neutral-50/90 flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex items-center gap-3 min-w-0">
                        <button
                            type="button"
                            onClick={() => onSelectAllToggle?.(selectableIds)}
                            disabled={selectableIds.length === 0}
                            className="inline-flex items-center gap-2 h-8 px-2.5 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-100 text-xs font-semibold text-neutral-800 transition-colors cursor-pointer disabled:opacity-50"
                        >
                            <span
                                className={clsx(
                                    'w-4 h-4 rounded flex items-center justify-center border transition-colors',
                                    allSelectableChecked
                                        ? 'bg-neutral-900 border-neutral-900 text-white'
                                        : 'bg-white border-neutral-300'
                                )}
                            >
                                {allSelectableChecked && <Check className="w-3 h-3 stroke-[3]" />}
                            </span>
                            <span>{allSelectableChecked ? 'Batal Pilih Semua' : 'Pilih Semua'}</span>
                        </button>
                        <span className="text-xs font-mono font-bold text-neutral-700">
                            {selectedCount} dipilih
                        </span>
                    </div>

                    <div className="flex items-center flex-wrap gap-1.5">
                        <button
                            type="button"
                            disabled={selectedCount === 0}
                            onClick={() => onOpenBulkAction?.('deactivate')}
                            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-100 text-xs font-semibold text-neutral-800 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                            <Ban className="w-3.5 h-3.5 text-neutral-500" />
                            <span>Nonaktifkan</span>
                        </button>
                        <button
                            type="button"
                            disabled={selectedCount === 0}
                            onClick={() => onOpenBulkAction?.('activate')}
                            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-100 text-xs font-semibold text-neutral-800 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                            <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Aktifkan</span>
                        </button>
                        <button
                            type="button"
                            disabled={selectedCount === 0}
                            onClick={() => onOpenBulkAction?.('delete')}
                            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#D6001C] hover:bg-[#A30015] text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Hapus</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => onExitSelectionMode?.()}
                            className="h-8 px-2.5 rounded-lg text-xs font-semibold text-neutral-600 hover:text-neutral-900 hover:bg-neutral-200/60 transition-colors cursor-pointer"
                        >
                            Selesai
                        </button>
                    </div>
                </div>
            )}
            {!isLoading && (noBidangCount > 0 || inactiveCount > 0) && (
                <div className="px-3.5 sm:px-5 py-2.5 border-b border-neutral-200/80 bg-neutral-50/70 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs text-neutral-900">
                        <span className="w-2 h-2 rounded-full bg-[#D6001C] shrink-0" />
                        <span className="font-bold">Perlu Tindakan</span>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                        {noBidangCount > 0 && (
                            <button
                                type="button"
                                onClick={() =>
                                    setIssueFilter((prev) => (prev === 'no_bidang' ? 'all' : 'no_bidang'))
                                }
                                className={clsx(
                                    'h-8 px-2.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer inline-flex items-center gap-1.5',
                                    effectiveIssueFilter === 'no_bidang'
                                        ? 'bg-[#D6001C] text-white border-[#D6001C]'
                                        : 'bg-white text-neutral-800 border-neutral-200 hover:bg-neutral-100'
                                )}
                            >
                                <span>Belum Ada Bidang</span>
                                <span
                                    className={clsx(
                                        'font-mono text-[11px] font-bold px-1.5 rounded',
                                        effectiveIssueFilter === 'no_bidang'
                                            ? 'bg-white/20 text-white'
                                            : 'bg-neutral-100 text-[#D6001C]'
                                    )}
                                >
                                    {noBidangCount}
                                </span>
                            </button>
                        )}
                        {inactiveCount > 0 && (
                            <button
                                type="button"
                                onClick={() =>
                                    setIssueFilter((prev) => (prev === 'inactive' ? 'all' : 'inactive'))
                                }
                                className={clsx(
                                    'h-8 px-2.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer inline-flex items-center gap-1.5',
                                    effectiveIssueFilter === 'inactive'
                                        ? 'bg-neutral-900 text-white border-neutral-900'
                                        : 'bg-white text-neutral-800 border-neutral-200 hover:bg-neutral-100'
                                )}
                            >
                                <span>Akun Nonaktif</span>
                                <span
                                    className={clsx(
                                        'font-mono text-[11px] font-bold px-1.5 rounded',
                                        effectiveIssueFilter === 'inactive'
                                            ? 'bg-white/20 text-white'
                                            : 'bg-neutral-100 text-neutral-700'
                                    )}
                                >
                                    {inactiveCount}
                                </span>
                            </button>
                        )}
                    </div>
                </div>
            )}

            <div className="hidden lg:block overflow-x-auto bg-white">
                <table className="w-full min-w-[880px] text-left border-collapse text-xs">
                    <thead>
                        <tr className="border-b border-neutral-200 text-[11px] font-bold text-neutral-500 uppercase tracking-wider bg-neutral-50/70 whitespace-nowrap">
                            {isSelectionMode && (
                                <th className="py-3 pl-3.5 sm:pl-5 pr-1 w-10">
                                    <button
                                        type="button"
                                        onClick={() => onSelectAllToggle?.(selectableIds)}
                                        disabled={selectableIds.length === 0}
                                        aria-label="Pilih semua pengguna"
                                        className="w-5 h-5 rounded flex items-center justify-center border border-neutral-300 bg-white hover:border-neutral-500 cursor-pointer disabled:opacity-40"
                                    >
                                        {allSelectableChecked && <Check className="w-3.5 h-3.5 text-neutral-900 stroke-[3]" />}
                                    </button>
                                </th>
                            )}
                            <th className={clsx('py-3 pr-3 min-w-[220px]', isSelectionMode ? 'pl-2' : 'pl-3.5 sm:pl-5')}>Pengguna</th>
                            <th className="py-3 px-3 lg:px-4 min-w-[140px]">Nomor Induk</th>
                            <th className="py-3 px-3 lg:px-4 min-w-[140px]">Role</th>
                            <th className="py-3 px-3 lg:px-4 min-w-[210px]">Bidang &amp; Keterangan</th>
                            <th className="py-3 px-3 lg:px-4 w-28 text-center">Status</th>
                            <th className="py-3 pr-3.5 sm:pr-5 pl-3 text-right w-28">Aksi</th>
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
                                            <div className="h-11 w-11 rounded-full bg-white text-[#D6001C] flex items-center justify-center mb-3 border border-red-300">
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
                                                Belum ada data pengguna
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
                                    Tidak ada pengguna ditemukan.
                                </td>
                            </tr>
                        ) : (
                            visibleUsers.map((user) => {
                                const isSelected = selectedUserId === user.id;
                                const isChecked = Boolean(selectedIds?.has(String(user.id)));
                                const selfRow = isSelfUser(user);
                                const avatarSrc = getSafeAvatarUrl(user.foto_profil || user.avatar, user.name);
                                const subjectName =
                                    user.subject || subjects.find((s) => s.id === user.bidang_id)?.name;

                                return (
                                    <tr
                                        key={user.id}
                                        onClick={() => {
                                            if (isSelectionMode) {
                                                if (!selfRow) onToggleSelectUser?.(String(user.id));
                                                return;
                                            }
                                            onOpenDetail(user);
                                        }}
                                        className={clsx(
                                            'group cursor-pointer transition-colors',
                                            isSelectionMode && isChecked
                                                ? 'bg-red-50/40'
                                                : isSelected
                                                ? 'bg-neutral-100 border-l-2 border-l-[#D6001C]'
                                                : 'hover:bg-neutral-50/80'
                                        )}
                                    >
                                        {isSelectionMode && (
                                            <td className="py-3.5 pl-3.5 sm:pl-5 pr-1 align-middle" onClick={(e) => e.stopPropagation()}>
                                                <button
                                                    type="button"
                                                    disabled={selfRow}
                                                    onClick={() => !selfRow && onToggleSelectUser?.(String(user.id))}
                                                    aria-label={`Pilih ${user.name}`}
                                                    title={selfRow ? 'Akun Anda sendiri tidak dapat dipilih untuk aksi massal' : `Pilih ${user.name}`}
                                                    className={clsx(
                                                        'w-5 h-5 rounded flex items-center justify-center border transition-colors',
                                                        selfRow
                                                            ? 'bg-neutral-100 border-neutral-200 cursor-not-allowed opacity-50'
                                                            : isChecked
                                                            ? 'bg-[#D6001C] border-[#D6001C] text-white cursor-pointer'
                                                            : 'bg-white border-neutral-300 hover:border-neutral-500 cursor-pointer'
                                                    )}
                                                >
                                                    {isChecked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                                                </button>
                                            </td>
                                        )}
                                        <td className={clsx('py-3.5 pr-3 align-middle', isSelectionMode ? 'pl-2' : 'pl-3.5 sm:pl-5')}>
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

                                        <td className="py-3.5 px-3 lg:px-4 align-middle whitespace-nowrap">
                                            <span className="font-mono text-xs font-medium text-neutral-700 whitespace-nowrap">
                                                {user.identifier || '-'}
                                            </span>
                                        </td>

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
                                                            {subjectName || 'Guru Internal DTP'}
                                                        </p>
                                                        <p className="text-[11px] text-neutral-500 mt-0.5">
                                                            Guru Internal (Rabu)
                                                        </p>
                                                    </>
                                                ) : (
                                                    <p className="text-xs font-medium text-neutral-600">
                                                        Administrator Sistem
                                                    </p>
                                                )}
                                            </div>
                                        </td>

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

                                        <td className="py-3.5 pr-3.5 sm:pr-5 pl-3 align-middle text-right">
                                            <div
                                                className="flex items-center justify-end gap-1"
                                                onClick={(e) => e.stopPropagation()}
                                            >
                                                <button
                                                    type="button"
                                                    onClick={(e) => onOpenEdit(user, e)}
                                                    className="p-1.5 text-neutral-400 hover:text-neutral-900 hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer"
                                                    title="Edit Pengguna"
                                                    aria-label={`Edit ${user.name}`}
                                                >
                                                    <Edit3 className="h-4 w-4" aria-hidden="true" />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={(e) => onPromptDelete(user.id, user.name, e)}
                                                    className="p-1.5 text-neutral-400 hover:text-[#D6001C] hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer"
                                                    title="Hapus Pengguna"
                                                    aria-label={`Hapus ${user.name}`}
                                                >
                                                    <Trash2 className="h-4 w-4" aria-hidden="true" />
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

            <div className="block lg:hidden bg-white divide-y divide-neutral-100">
                {isLoading ? (
                    <div className="p-8 text-center text-neutral-400 text-xs flex items-center justify-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin text-[#D6001C]" />
                        <span>Memuat data pengguna...</span>
                    </div>
                ) : users.length === 0 ? (
                    authError ? (
                        <div className="p-6 text-center text-xs flex flex-col items-center justify-center">
                            <div className="h-10 w-10 rounded-full bg-white text-[#D6001C] flex items-center justify-center mb-2 border border-red-300">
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
                                Belum ada data pengguna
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
                        const isChecked = Boolean(selectedIds?.has(String(user.id)));
                        const selfRow = isSelfUser(user);
                        const subjectName = user.subject || subjects.find((s) => s.id === user.bidang_id)?.name;
                        const avatarSrc = getSafeAvatarUrl(user.foto_profil || user.avatar, user.name);
                        const needsBidang = user.role !== 'admin' && !subjectName;

                        const secondaryInfo =
                            subjectName ||
                            (user.role === 'admin'
                                ? 'Administrator Sistem'
                                : user.role === 'industry_mentor' && user.mitra
                                ? user.mitra
                                : 'Belum ada bidang');

                        return (
                            <div
                                key={user.id}
                                onClick={() => {
                                    if (isSelectionMode) {
                                        if (!selfRow) onToggleSelectUser?.(String(user.id));
                                        return;
                                    }
                                    onOpenDetail(user);
                                }}
                                className={clsx(
                                    'w-full text-left py-2.5 px-3.5 sm:px-6 flex items-center justify-between gap-2.5 transition-colors active:bg-neutral-100/80 cursor-pointer',
                                    isSelectionMode && isChecked
                                        ? 'bg-red-50/40'
                                        : isSelected
                                        ? 'bg-neutral-100 border-l-3 border-l-[#D6001C]'
                                        : needsBidang
                                        ? 'bg-white border-l-3 border-l-[#D6001C] hover:bg-neutral-50'
                                        : 'bg-white hover:bg-neutral-50'
                                )}
                            >
                                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                    {isSelectionMode && (
                                        <span
                                            className={clsx(
                                                'w-5 h-5 rounded flex items-center justify-center border shrink-0 transition-colors',
                                                selfRow
                                                    ? 'bg-neutral-100 border-neutral-200 opacity-50'
                                                    : isChecked
                                                    ? 'bg-[#D6001C] border-[#D6001C] text-white'
                                                    : 'bg-white border-neutral-300'
                                            )}
                                        >
                                            {isChecked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                                        </span>
                                    )}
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
                                            {user.status !== 'active' && (
                                                <span className="text-[10px] font-semibold px-1.5 py-0.2 rounded bg-neutral-100 text-neutral-500 shrink-0">
                                                    Nonaktif
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-[11px] text-neutral-500 truncate mt-0.5">
                                            <span>{ROLE_TEXT[user.role]}</span>
                                            <span> &bull; </span>
                                            <span className={needsBidang ? 'text-[#D6001C] font-semibold' : undefined}>
                                                {secondaryInfo}
                                            </span>
                                        </p>
                                    </div>
                                </div>

                                <div className="flex items-center gap-1 shrink-0">
                                    <button
                                        type="button"
                                        onClick={(e) => onOpenEdit(user, e)}
                                        className="w-8 h-8 rounded-lg flex items-center justify-center text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 transition-colors cursor-pointer"
                                        title={`Edit ${user.name}`}
                                        aria-label={`Edit ${user.name}`}
                                    >
                                        <Edit3 className="w-3.5 h-3.5" />
                                    </button>
                                    <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
                                </div>
                            </div>
                        );
                    })
                )}
            </div>

            {!isLoading && remainingCount > 0 && (
                <div className="px-3.5 sm:px-5 py-3 bg-neutral-50/40 border-t border-neutral-100 flex items-center justify-center">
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
