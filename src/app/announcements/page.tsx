'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
    Megaphone,
    Plus,
    Search,
    Edit2,
    Trash2,
    Clock,
    User as UserIcon,
    Loader2,
    Send,
    ShieldAlert,
} from 'lucide-react';
import { useSidebar } from '@/components/SidebarContext';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingState } from '@/components/ui/LoadingState';
import { Modal } from '@/components/ui/Modal';
import { FormNotice, Toast } from '@/components/ui/Toast';
import { AnnouncementDTO, announcementService } from '@/services/announcementService';
import { formatIndoNotificationDate } from '@/services/notificationService';

interface AnnouncementFormState {
    title: string;
    content: string;
}

const EMPTY_FORM: AnnouncementFormState = {
    title: '',
    content: '',
};

const TITLE_MAX = 180;
const CONTENT_MAX = 3000;

export default function AnnouncementsPage() {
    const { userRole } = useSidebar();
    const isAdmin = userRole === 'admin';

    const [announcements, setAnnouncements] = useState<AnnouncementDTO[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [searchQuery, setSearchQuery] = useState('');

    const [modalState, setModalState] = useState<{
        isOpen: boolean;
        mode: 'create' | 'edit';
        id?: string;
    }>({ isOpen: false, mode: 'create' });

    const [formState, setFormState] = useState<AnnouncementFormState>(EMPTY_FORM);
    const [formError, setFormError] = useState<string | null>(null);
    const [isSaving, setIsSaving] = useState(false);

    const [deleteTarget, setDeleteTarget] = useState<AnnouncementDTO | null>(null);
    const [isDeleting, setIsDeleting] = useState(false);

    const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
    const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const showToast = useCallback((message: string, type: 'success' | 'error' = 'success') => {
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        setToast({ message, type });
        toastTimerRef.current = setTimeout(() => setToast(null), 3500);
    }, []);

    useEffect(() => {
        return () => {
            if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        };
    }, []);

    const loadAnnouncements = useCallback(async () => {
        setIsLoading(true);
        setLoadError(null);
        try {
            const list = await announcementService.getAll();
            setAnnouncements(list);
        } catch (err: unknown) {
            setLoadError((err instanceof Error ? err.message : '') || 'Gagal memuat daftar pengumuman.');
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        if (isAdmin) {
            void loadAnnouncements();
        } else if (userRole) {
            setIsLoading(false);
        }
    }, [isAdmin, userRole, loadAnnouncements]);

    const filteredAnnouncements = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return announcements;
        return announcements.filter(
            (item) =>
                item.title.toLowerCase().includes(q) ||
                item.content.toLowerCase().includes(q) ||
                item.adminName.toLowerCase().includes(q)
        );
    }, [announcements, searchQuery]);

    const openCreateModal = () => {
        setFormState(EMPTY_FORM);
        setFormError(null);
        setModalState({ isOpen: true, mode: 'create' });
    };

    const openEditModal = (item: AnnouncementDTO) => {
        setFormState({ title: item.title, content: item.content });
        setFormError(null);
        setModalState({ isOpen: true, mode: 'edit', id: item.id });
    };

    const closeFormModal = () => {
        if (isSaving) return;
        setModalState({ isOpen: false, mode: 'create' });
        setFormError(null);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setFormError(null);

        const title = formState.title.trim();
        const content = formState.content.trim();

        if (!title) {
            setFormError('Judul pengumuman wajib diisi.');
            return;
        }
        if (title.length > TITLE_MAX) {
            setFormError(`Judul pengumuman maksimal ${TITLE_MAX} karakter.`);
            return;
        }
        if (!content) {
            setFormError('Isi pengumuman wajib diisi.');
            return;
        }
        if (content.length > CONTENT_MAX) {
            setFormError(`Isi pengumuman maksimal ${CONTENT_MAX} karakter.`);
            return;
        }

        setIsSaving(true);
        try {
            if (modalState.mode === 'edit' && modalState.id) {
                const updated = await announcementService.update(modalState.id, { title, content });
                setAnnouncements((prev) =>
                    prev.map((item) => (item.id === updated.id ? updated : item))
                );
                setModalState({ isOpen: false, mode: 'create' });
                showToast('Pengumuman dan notifikasi terkait berhasil diperbarui.', 'success');
            } else {
                const created = await announcementService.create({ title, content });
                setAnnouncements((prev) => [created, ...prev]);
                setModalState({ isOpen: false, mode: 'create' });
                showToast('Pengumuman diterbitkan ke notifikasi seluruh pengguna.', 'success');
            }
        } catch (err: unknown) {
            setFormError((err instanceof Error ? err.message : '') || 'Gagal menyimpan pengumuman.');
        } finally {
            setIsSaving(false);
        }
    };

    const handleConfirmDelete = async () => {
        if (!deleteTarget || isDeleting) return;
        setIsDeleting(true);
        try {
            await announcementService.delete(deleteTarget.id);
            setAnnouncements((prev) => prev.filter((item) => item.id !== deleteTarget.id));
            setDeleteTarget(null);
            showToast('Pengumuman dan notifikasi terkait berhasil dihapus.', 'success');
        } catch (err: unknown) {
            showToast((err instanceof Error ? err.message : '') || 'Gagal menghapus pengumuman.', 'error');
        } finally {
            setIsDeleting(false);
        }
    };

    if (userRole && !isAdmin) {
        return (
            <div className="max-w-3xl mx-auto py-12">
                <EmptyState
                    icon={ShieldAlert}
                    title="Akses Terbatas"
                    description="Halaman kelola pengumuman hanya dapat diakses oleh Admin."
                />
            </div>
        );
    }

    if (isLoading) {
        return (
            <div className="max-w-4xl mx-auto py-12">
                <LoadingState message="Memuat daftar pengumuman..." />
            </div>
        );
    }

    return (
        <div className="w-full max-w-[1680px] mx-auto pb-24">
            <Toast
                message={toast?.message ?? null}
                variant={toast?.type}
                onClose={() => setToast(null)}
            />

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
                <div className="relative flex-1 max-w-md">
                    <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Cari judul atau isi pengumuman..."
                        className="w-full h-10 pl-10 pr-4 rounded-xl bg-white border border-neutral-200 text-xs text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:border-[#D6001C]"
                    />
                </div>
                <div className="flex items-center justify-between sm:justify-end gap-3">
                    <span className="text-xs font-medium text-neutral-500">
                        Total <strong className="text-neutral-900">{filteredAnnouncements.length}</strong> pengumuman
                    </span>
                    <button
                        type="button"
                        onClick={openCreateModal}
                        className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-[#D6001C] hover:bg-[#A30015] text-white text-xs font-bold transition-colors cursor-pointer shrink-0"
                    >
                        <Plus className="w-4 h-4" />
                        <span>Buat Pengumuman</span>
                    </button>
                </div>
            </div>

            {loadError && (
                <div className="mb-4">
                    <FormNotice variant="error" onClose={() => setLoadError(null)}>
                        {loadError}
                    </FormNotice>
                </div>
            )}

            {filteredAnnouncements.length === 0 ? (
                <EmptyState
                    icon={Megaphone}
                    title={searchQuery.trim() ? 'Pengumuman Tidak Ditemukan' : 'Belum Ada Pengumuman'}
                    description={
                        searchQuery.trim()
                            ? 'Tidak ada pengumuman yang sesuai dengan kata kunci pencarian.'
                            : 'Terbitkan pengumuman resmi agar seluruh siswa dan pengajar menerima pemberitahuan terbaru.'
                    }
                    actionLabel={!searchQuery.trim() ? 'Buat Pengumuman Pertama' : undefined}
                    onAction={!searchQuery.trim() ? openCreateModal : undefined}
                />
            ) : (
                <>
                    <div className="-mx-3.5 sm:-mx-6 md:hidden bg-white border-y border-neutral-200 divide-y divide-neutral-100">
                        {filteredAnnouncements.map((item) => {
                            const formatted = formatIndoNotificationDate(item.createdAt);
                            return (
                                <div key={item.id} className="px-3.5 sm:px-6 py-4 space-y-2.5">
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <h3 className="text-sm font-bold text-neutral-900 leading-snug">
                                                {item.title}
                                            </h3>
                                            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-neutral-500">
                                                <span className="inline-flex items-center gap-1">
                                                    <UserIcon className="w-3 h-3" />
                                                    {item.adminName}
                                                </span>
                                                <span className="inline-flex items-center gap-1 font-mono">
                                                    <Clock className="w-3 h-3" />
                                                    {formatted.timeLabel}
                                                </span>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-1 shrink-0">
                                            <button
                                                type="button"
                                                onClick={() => openEditModal(item)}
                                                className="p-2 rounded-lg text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 transition-colors cursor-pointer"
                                                aria-label={`Edit ${item.title}`}
                                            >
                                                <Edit2 className="w-4 h-4" />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setDeleteTarget(item)}
                                                className="p-2 rounded-lg text-neutral-500 hover:text-[#D6001C] hover:bg-red-50 transition-colors cursor-pointer"
                                                aria-label={`Hapus ${item.title}`}
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        </div>
                                    </div>
                                    <p className="text-xs text-neutral-600 leading-relaxed whitespace-pre-line">
                                        {item.content}
                                    </p>
                                </div>
                            );
                        })}
                    </div>

                    <div className="hidden md:block bg-white border border-neutral-200/90 rounded-2xl shadow-2xs overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="border-b border-neutral-100 bg-neutral-50/70 text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                                        <th className="py-3.5 px-5 w-[48%]">Pengumuman</th>
                                        <th className="py-3.5 px-4 w-[20%]">Penerbit</th>
                                        <th className="py-3.5 px-4 w-[20%]">Waktu Terbit</th>
                                        <th className="py-3.5 px-5 text-right w-[12%]">Aksi</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-neutral-100 text-sm">
                                    {filteredAnnouncements.map((item) => {
                                        const formatted = formatIndoNotificationDate(item.createdAt);
                                        return (
                                            <tr key={item.id} className="hover:bg-neutral-50/70 transition-colors align-top">
                                                <td className="py-4 px-5">
                                                    <p className="font-bold text-neutral-900 mb-1">
                                                        {item.title}
                                                    </p>
                                                    <p className="text-xs text-neutral-600 leading-relaxed whitespace-pre-line line-clamp-3">
                                                        {item.content}
                                                    </p>
                                                </td>
                                                <td className="py-4 px-4">
                                                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-700">
                                                        <UserIcon className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                                                        {item.adminName}
                                                    </span>
                                                </td>
                                                <td className="py-4 px-4">
                                                    <span className="inline-flex items-center gap-1.5 text-xs font-mono text-neutral-600">
                                                        <Clock className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                                                        {formatted.timeLabel}
                                                    </span>
                                                </td>
                                                <td className="py-4 px-5 text-right">
                                                    <div className="inline-flex items-center justify-end gap-1">
                                                        <button
                                                            type="button"
                                                            onClick={() => openEditModal(item)}
                                                            className="p-2 rounded-lg text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 transition-colors cursor-pointer"
                                                            title="Edit pengumuman"
                                                        >
                                                            <Edit2 className="w-4 h-4" />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => setDeleteTarget(item)}
                                                            className="p-2 rounded-lg text-neutral-500 hover:text-[#D6001C] hover:bg-red-50 transition-colors cursor-pointer"
                                                            title="Hapus pengumuman"
                                                        >
                                                            <Trash2 className="w-4 h-4" />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </>
            )}

            <Modal
                isOpen={modalState.isOpen}
                onClose={closeFormModal}
                title={modalState.mode === 'edit' ? 'Edit Pengumuman' : 'Buat Pengumuman'}
                description={
                    modalState.mode === 'edit'
                        ? 'Perubahan akan memperbarui isi notifikasi di akun pengguna tanpa mereset status terbaca.'
                        : 'Pengumuman dikirim otomatis ke notifikasi paling atas seluruh pengguna aktif.'
                }
                size="md"
                footer={
                    <>
                        <button
                            type="button"
                            disabled={isSaving}
                            onClick={closeFormModal}
                            className="h-9 px-4 rounded-xl text-xs font-semibold text-neutral-700 bg-neutral-100 hover:bg-neutral-200 transition-colors cursor-pointer disabled:opacity-50"
                        >
                            Batal
                        </button>
                        <button
                            type="submit"
                            form="announcement-crud-form"
                            disabled={isSaving}
                            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl text-xs font-bold text-white bg-[#D6001C] hover:bg-[#A30015] transition-colors cursor-pointer disabled:opacity-50"
                        >
                            {isSaving ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                                <Send className="w-3.5 h-3.5" />
                            )}
                            <span>
                                {isSaving
                                    ? 'Menyimpan...'
                                    : modalState.mode === 'edit'
                                    ? 'Simpan Perubahan'
                                    : 'Terbitkan Pengumuman'}
                            </span>
                        </button>
                    </>
                }
            >
                <div className="space-y-4">
                    {formError && (
                        <FormNotice variant="error" onClose={() => setFormError(null)}>
                            {formError}
                        </FormNotice>
                    )}

                    <form id="announcement-crud-form" onSubmit={handleSubmit} className="space-y-3.5">
                        <div>
                            <div className="flex items-center justify-between mb-1">
                                <label className="block text-xs font-bold text-neutral-700">
                                    Judul Pengumuman <span className="text-[#D6001C]">*</span>
                                </label>
                                <span className="text-[11px] font-mono text-neutral-400">
                                    {formState.title.length}/{TITLE_MAX}
                                </span>
                            </div>
                            <input
                                type="text"
                                maxLength={TITLE_MAX}
                                value={formState.title}
                                onChange={(e) => {
                                    setFormState((prev) => ({ ...prev, title: e.target.value }));
                                    if (formError) setFormError(null);
                                }}
                                placeholder="Contoh: Perubahan Jadwal Sesi Industri Minggu Ini"
                                className="w-full h-10 px-3 rounded-xl border border-neutral-200 text-xs text-neutral-900 focus:outline-none focus:border-[#D6001C]"
                            />
                        </div>

                        <div>
                            <div className="flex items-center justify-between mb-1">
                                <label className="block text-xs font-bold text-neutral-700">
                                    Isi Pengumuman <span className="text-[#D6001C]">*</span>
                                </label>
                                <span className="text-[11px] font-mono text-neutral-400">
                                    {formState.content.length}/{CONTENT_MAX}
                                </span>
                            </div>
                            <textarea
                                rows={5}
                                maxLength={CONTENT_MAX}
                                value={formState.content}
                                onChange={(e) => {
                                    setFormState((prev) => ({ ...prev, content: e.target.value }));
                                    if (formError) setFormError(null);
                                }}
                                placeholder="Tulis isi pengumuman resmi untuk seluruh siswa dan pengajar..."
                                className="w-full p-3 rounded-xl border border-neutral-200 text-xs text-neutral-900 focus:outline-none focus:border-[#D6001C] resize-none"
                            />
                        </div>
                    </form>
                </div>
            </Modal>

            <Modal
                isOpen={Boolean(deleteTarget)}
                onClose={() => !isDeleting && setDeleteTarget(null)}
                title="Hapus Pengumuman?"
                description="Menghapus pengumuman ini juga akan menghapus notifikasi pengumuman terkait dari seluruh akun pengguna."
                size="sm"
                footer={
                    <>
                        <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => setDeleteTarget(null)}
                            className="h-9 px-4 rounded-xl text-xs font-semibold text-neutral-700 bg-neutral-100 hover:bg-neutral-200 transition-colors cursor-pointer disabled:opacity-50"
                        >
                            Batal
                        </button>
                        <button
                            type="button"
                            disabled={isDeleting}
                            onClick={handleConfirmDelete}
                            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl text-xs font-bold text-white bg-[#D6001C] hover:bg-[#A30015] transition-colors cursor-pointer disabled:opacity-50"
                        >
                            {isDeleting ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                                <Trash2 className="w-3.5 h-3.5" />
                            )}
                            <span>{isDeleting ? 'Menghapus...' : 'Ya, Hapus'}</span>
                        </button>
                    </>
                }
            >
                {deleteTarget && (
                    <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200 space-y-1">
                        <p className="text-xs font-bold text-neutral-900">{deleteTarget.title}</p>
                        <p className="text-xs text-neutral-600 line-clamp-2">{deleteTarget.content}</p>
                    </div>
                )}
            </Modal>
        </div>
    );
}
