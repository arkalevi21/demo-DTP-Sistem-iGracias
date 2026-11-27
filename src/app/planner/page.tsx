'use client';

import { useState, useEffect } from 'react';
import {
    Plus,
    X,
    Edit3,
    Trash2,
    Search,
    CheckCircle2,
    AlertCircle,
    BookOpen,
    Loader2,
    RotateCcw,
    Users,
    GraduationCap
} from 'lucide-react';
import clsx from 'clsx';
import { useSidebar } from '@/components/SidebarContext';
import { SubjectDTO } from '@/types/api';
import { Mentor, Student } from '@/types';
import { subjectService } from '@/services/subjectService';
import { scheduleService } from '@/services/scheduleService';
import { studentService } from '@/services/studentService';
import { materialService } from '@/services/materialService';

export default function PlannerPage() {
    const { userRole } = useSidebar();
    const isAdmin = userRole === 'admin';

    const [subjects, setSubjects] = useState<SubjectDTO[]>([]);
    const [allMentors, setAllMentors] = useState<Mentor[]>([]);
    const [allStudents, setAllStudents] = useState<Student[]>([]);
    const [allMaterials, setAllMaterials] = useState<import('@/types').Material[]>([]);
    const [searchQuery, setSearchQuery] = useState('');
    const [isLoading, setIsLoading] = useState(true);

    // Drawer state: formulir slide-over untuk tambah dan edit bidang
    const [drawerState, setDrawerState] = useState<{
        isOpen: boolean;
        mode: 'edit' | 'add';
        subjectId: string | null;
    }>({
        isOpen: false,
        mode: 'add',
        subjectId: null,
    });

    // Toast feedback dengan tipe success / error
    const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

    // Form state: Kode, Nama, dan Deskripsi
    const [formCode, setFormCode] = useState('');
    const [formName, setFormName] = useState('');
    const [formDesc, setFormDesc] = useState('');
    const [formError, setFormError] = useState<string | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);

    // Fitur Pemulihan (Restore) & Keranjang Sampah Bidang Terhapus
    const [trashedSubjects, setTrashedSubjects] = useState<SubjectDTO[]>([]);
    const [isRestoreModalOpen, setIsRestoreModalOpen] = useState(false);
    const [selectedRestoreIds, setSelectedRestoreIds] = useState<string[]>([]);
    const [isRestoring, setIsRestoring] = useState(false);

    // AF2.5: Modal konfirmasi hapus data
    const [deleteModal, setDeleteModal] = useState<{
        isOpen: boolean;
        subjectId: string;
        subjectName: string;
        linkedCounts?: {
            students: number;
            mentors: number;
            materials: number;
        };
    }>({
        isOpen: false,
        subjectId: '',
        subjectName: '',
    });

    // Inisialisasi data dari subjectService (mendukung backend Laravel & fallback local)
    useEffect(() => {
        const loadSubjects = async () => {
            try {
                setIsLoading(true);
                const [data, mentors, studentsData, materialsData, trashData] = await Promise.all([
                    subjectService.getAll(),
                    scheduleService.getMentors(),
                    studentService.getAll(),
                    materialService.getAll().catch(() => []),
                    subjectService.getTrash().catch(() => []),
                ]);
                setSubjects(data);
                setAllMentors(mentors);
                setAllStudents((studentsData || []).filter((s) => s.role === 'student' || (s.role as string) === 'siswa'));
                setAllMaterials(materialsData || []);
                setTrashedSubjects(trashData || []);
            } catch {
                showToast('Gagal memuat data bidang', 'error');
            } finally {
                setIsLoading(false);
            }
        };
        loadSubjects();
    }, []);

    const showToast = (message: string, type: 'success' | 'error' = 'success') => {
        setToast({ message, type });
        setTimeout(() => setToast(null), 3200);
    };

    // Buka mode edit di form drawer (AF2.4 Langkah 1 & 2: form berisi data lama)
    const handleOpenEdit = (subject: SubjectDTO, e?: React.MouseEvent) => {
        if (e) e.stopPropagation();
        setFormCode(subject.code);
        setFormName(subject.name);
        setFormDesc(subject.description || '');
        setFormError(null);
        setDrawerState({
            isOpen: true,
            mode: 'edit',
            subjectId: subject.id,
        });
    };

    // Buka mode tambah bidang baru di form drawer
    const handleOpenAdd = () => {
        setFormCode(`BD-0${subjects.length + 1}`);
        setFormName('');
        setFormDesc('');
        setFormError(null);
        setDrawerState({
            isOpen: true,
            mode: 'add',
            subjectId: null,
        });
    };

    const handleCloseDrawer = () => {
        setDrawerState({
            isOpen: false,
            mode: 'add',
            subjectId: null,
        });
        setFormError(null);
    };

    /**
     * AF2.2, AF2.3, & AF2.4: Validasi dan Simpan Perubahan / Tambah Bidang
     */
    const handleSaveSubject = async (e: React.FormEvent) => {
        e.preventDefault();
        setFormError(null);

        const trimmedName = formName.trim();
        const trimmedCode = formCode.trim().toUpperCase();
        const trimmedDesc = formDesc.trim();

        // AF2.2 (Form Tambah Kosong): Jika Nama Bidang kosong, sistem menampilkan "Nama Bidang wajib diisi"
        if (!trimmedName) {
            const err = 'Nama Bidang wajib diisi';
            setFormError(err);
            showToast(err, 'error');
            return;
        }

        // AF2.3 (Nama Duplikat): Jika Nama Bidang sudah ada, sistem menolak dengan pesan "Nama Bidang sudah terdaftar"
        const isDuplicateName = subjects.some(
            (s) =>
                s.name.trim().toLowerCase() === trimmedName.toLowerCase() &&
                (drawerState.mode === 'edit' ? s.id !== activeSubject?.id : true)
        );

        if (isDuplicateName) {
            const err = 'Nama Bidang sudah terdaftar';
            setFormError(err);
            showToast(err, 'error');
            return;
        }

        // Validasi kode bidang jika ada
        if (trimmedCode) {
            const isDuplicateCode = subjects.some(
                (s) =>
                    s.code.trim().toUpperCase() === trimmedCode &&
                    (drawerState.mode === 'edit' ? s.id !== activeSubject?.id : true)
            );
            if (isDuplicateCode) {
                const err = 'Kode Bidang sudah digunakan';
                setFormError(err);
                showToast(err, 'error');
                return;
            }
        }

        setIsSubmitting(true);
        try {
            if (drawerState.mode === 'edit' && activeSubject) {
                // AF2.4 (Edit/Update Data):
                // 3. Admin mengubah informasi.
                // 4. Admin mengklik "Simpan Perubahan".
                // 5. Sistem memvalidasi input.
                // 6. Sistem menyimpan pembaruan dan menampilkan "Data Berhasil Disimpan".
                const updated = await subjectService.update(activeSubject.id, {
                    code: trimmedCode || activeSubject.code,
                    name: trimmedName,
                    description: trimmedDesc,
                    mentorId: activeSubject.mentorId,
                });

                setSubjects((prev) =>
                    prev.map((s) => (s.id === updated.id ? { ...s, ...updated } : s))
                );
                showToast('Data Berhasil Disimpan', 'success');
                handleCloseDrawer();
            } else if (drawerState.mode === 'add') {
                const created = await subjectService.create({
                    code: trimmedCode || `BD-0${subjects.length + 1}`,
                    name: trimmedName,
                    description: trimmedDesc,
                    mentorId: null,
                });

                setSubjects((prev) => [created, ...prev]);
                showToast('Data Berhasil Disimpan', 'success');
                handleCloseDrawer();
            }
        } catch (err: unknown) {
            let msg = err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan bidang';
            const errObj = err as { code?: string; errors?: { nama_bidang?: unknown; name?: unknown } };
            // AF2.3 (Nama Duplikat): Normalisasi pesan error duplikasi nama bidang
            if (
                errObj?.code === 'AF2.3' ||
                msg.toLowerCase().includes('already been taken') ||
                msg.toLowerCase().includes('sudah terdaftar') ||
                msg.toLowerCase().includes('duplikat') ||
                msg.toLowerCase().includes('duplicate') ||
                (errObj?.errors && (errObj.errors.nama_bidang || errObj.errors.name))
            ) {
                msg = 'Nama Bidang sudah terdaftar';
            }
            setFormError(msg);
            showToast(msg, 'error');
        } finally {
            setIsSubmitting(false);
        }
    };

    /**
     * AF2.5 (Hapus Data - Aturan Bisnis Baru: Tetap boleh dihapus walau memiliki relasi):
     * 1. Pada daftar bidang, Admin mengklik "Hapus".
     * 2. Sistem menampilkan konfirmasi "Yakin ingin menghapus bidang ini?".
     * 3. Jika "Ya" -> Data dihapus (soft-delete/arsip) -> Pesan "Data Berhasil Dihapus".
     * 4. Jika "Tidak" -> Batal.
     */
    const handlePromptDelete = (id: string, name: string, e?: React.MouseEvent) => {
        if (e) e.stopPropagation();
        const targetSub = subjects.find((s) => s.id === id);
        const studentCount = allStudents.filter(
            (st) => (!st.role || (st.role as string) === 'siswa' || st.role === 'student') && st.bidang_id === id
        ).length;
        const mentorCount = (targetSub?.pengajar?.length || 0) + (allMentors.filter((m) => (m as Mentor & { bidang_id?: string }).bidang_id === id || m.id === targetSub?.mentorId).length > 0 ? 1 : 0);
        const materialCount = allMaterials.filter(
            (m) => m.bidang_id === id || (m.subject && targetSub?.name && m.subject.toLowerCase() === targetSub.name.toLowerCase())
        ).length;

        setDeleteModal({
            isOpen: true,
            subjectId: id,
            subjectName: name,
            linkedCounts: {
                students: studentCount,
                mentors: mentorCount,
                materials: materialCount,
            },
        });
    };

    const handleConfirmDelete = async () => {
        if (!deleteModal.subjectId || isDeleting) return;
        const targetId = deleteModal.subjectId;
        const targetSub = subjects.find((s) => s.id === targetId);
        setIsDeleting(true);
        try {
            await subjectService.delete(targetId, targetSub);
            setSubjects((prev) => prev.filter((s) => s.id !== targetId));
            if (targetSub) {
                setTrashedSubjects((prev) => [
                    { ...targetSub, deleted_at: new Date().toISOString() },
                    ...prev.filter((t) => t.id !== targetId),
                ]);
            }
            if (drawerState.subjectId === targetId) {
                handleCloseDrawer();
            }
            showToast('Data Berhasil Dihapus', 'success');
            setDeleteModal({ isOpen: false, subjectId: '', subjectName: '' });
        } catch (err: unknown) {
            const rawMsg = err instanceof Error ? err.message : 'Gagal menghapus data bidang';
            showToast(rawMsg, 'error');
        } finally {
            setIsDeleting(false);
        }
    };

    const handleCancelDelete = () => {
        if (isDeleting) return;
        setDeleteModal({ isOpen: false, subjectId: '', subjectName: '' });
    };

    /**
     * AF2.6 (Fitur Restore / Pemulihan Data Bidang Terhapus):
     * Admin dapat membuka daftar bidang terhapus dan memilih bidang mana yang ingin dipulihkan.
     */
    const handleOpenRestoreModal = async () => {
        try {
            const trash = await subjectService.getTrash();
            setTrashedSubjects(trash);
        } catch {
            // fallback state lokal yang ada
        }
        setSelectedRestoreIds([]);
        setIsRestoreModalOpen(true);
    };

    const handleToggleSelectRestore = (id: string) => {
        setSelectedRestoreIds((prev) =>
            prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
        );
    };

    const handleSelectAllRestore = () => {
        if (selectedRestoreIds.length === trashedSubjects.length) {
            setSelectedRestoreIds([]);
        } else {
            setSelectedRestoreIds(trashedSubjects.map((t) => t.id));
        }
    };

    const handleRestoreSingle = async (id: string) => {
        setIsRestoring(true);
        try {
            const restored = await subjectService.restore(id);
            setSubjects((prev) =>
                [...prev.filter((s) => s.id !== restored.id), restored].sort((a, b) =>
                    a.name.localeCompare(b.name)
                )
            );
            setTrashedSubjects((prev) => prev.filter((s) => s.id !== id));
            setSelectedRestoreIds((prev) => prev.filter((x) => x !== id));
            showToast(`Bidang "${restored.name}" berhasil dipulihkan`, 'success');
        } catch (err) {
            showToast(err instanceof Error ? err.message : 'Gagal memulihkan bidang', 'error');
        } finally {
            setIsRestoring(false);
        }
    };

    const handleRestoreSelected = async () => {
        if (selectedRestoreIds.length === 0 || isRestoring) return;
        setIsRestoring(true);
        try {
            const restoredList = await subjectService.restoreBulk(selectedRestoreIds);
            const restoredIds = new Set(restoredList.map((r) => r.id));
            setSubjects((prev) =>
                [...prev.filter((s) => !restoredIds.has(s.id)), ...restoredList].sort((a, b) =>
                    a.name.localeCompare(b.name)
                )
            );
            setTrashedSubjects((prev) => prev.filter((s) => !restoredIds.has(s.id)));
            showToast(`${restoredList.length} bidang berhasil dipulihkan`, 'success');
            setSelectedRestoreIds([]);
            if (trashedSubjects.length <= selectedRestoreIds.length) {
                setIsRestoreModalOpen(false);
            }
        } catch (err) {
            showToast(err instanceof Error ? err.message : 'Gagal memulihkan bidang terpilih', 'error');
        } finally {
            setIsRestoring(false);
        }
    };

    // Filter daftar bidang
    const filteredSubjects = subjects.filter((s) => {
        const query = searchQuery.toLowerCase();
        return (
            s.name.toLowerCase().includes(query) ||
            s.code.toLowerCase().includes(query) ||
            (s.description || '').toLowerCase().includes(query)
        );
    });

    // Detail Bidang Terpilih (untuk form edit)
    const activeSubject = subjects.find((s) => s.id === drawerState.subjectId) || null;

    return (
        <div className="w-full space-y-4 pb-12">
            {/* TOAST FEEDBACK (Success & Error AF2) */}
            {toast && (
                <div
                    className={clsx(
                        "fixed bottom-5 right-5 sm:bottom-6 sm:right-6 z-50 flex items-center gap-2.5 px-4 py-2.5 rounded-xl shadow-xl text-xs font-semibold animate-in fade-in slide-in-from-bottom-2 duration-200 border",
                        toast.type === 'error'
                            ? "bg-neutral-900 text-red-400 border-red-900/50"
                            : "bg-neutral-900 text-white border-neutral-800"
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
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4 pt-1">
                <div>
                    <div className="flex items-center gap-2">
                        <h1 className="text-2xl sm:text-3xl font-extrabold text-neutral-900 tracking-tight">
                            Kelola Bidang Keahlian DTP
                        </h1>
                        <span className="text-[10px] sm:text-[11px] font-bold px-2 py-0.5 rounded-full bg-neutral-100 text-neutral-600 font-mono shrink-0">
                            {subjects.length} Bidang
                        </span>
                    </div>
                    <p className="text-xs text-neutral-500 mt-0.5 line-clamp-1 sm:line-clamp-none">
                        Master kurikulum keahlian vokasi DTP SMK Telkom Sidoarjo • Pengajar pembina &amp; penempatan siswa.
                    </p>
                </div>

                {isAdmin && (
                    <div className="flex items-center gap-2 shrink-0">
                        <button
                            type="button"
                            onClick={handleOpenRestoreModal}
                            className="inline-flex items-center justify-center gap-1.5 h-8.5 sm:h-9 px-3 sm:px-3.5 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 font-semibold text-xs rounded-xl border border-neutral-200 transition-all cursor-pointer active:scale-95"
                            title="Pulihkan Bidang Terhapus"
                        >
                            <RotateCcw className="h-3.5 w-3.5 text-neutral-600" />
                            <span>Pulihkan Bidang</span>
                            {trashedSubjects.length > 0 && (
                                <span className="ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold bg-[#D6001C] text-white">
                                    {trashedSubjects.length}
                                </span>
                            )}
                        </button>
                        <button
                            type="button"
                            onClick={handleOpenAdd}
                            className="hidden sm:inline-flex items-center justify-center gap-1.5 h-8.5 sm:h-9 px-3.5 sm:px-4 bg-[#D6001C] hover:bg-[#A30015] active:scale-95 text-white font-bold text-xs rounded-xl shadow-2xs transition-all cursor-pointer"
                        >
                            <Plus className="h-3.5 w-3.5" />
                            <span>Tambah Bidang Baru</span>
                        </button>
                    </div>
                )}
            </div>

            {/* TOP KPI METRICS: EDGE-TO-EDGE FLAT STRIP (COMPACT HORIZONTAL 3-COL STRIP) */}
            <div className="-mx-4 sm:-mx-6 lg:-mx-7 2xl:-mx-9 px-4 sm:px-6 lg:px-7 2xl:px-9 border-t border-b border-neutral-200/80 bg-white py-2.5 sm:py-4 mt-1.5 sm:mt-2 mb-0">
                <div className="grid grid-cols-3 divide-x divide-neutral-200">
                    <div className="px-2 sm:px-4 first:pl-0">
                        <div className="flex items-center justify-between">
                            <span className="text-[10px] sm:text-[11px] font-semibold text-neutral-400 uppercase tracking-wider block truncate">
                                Bidang
                            </span>
                            <BookOpen className="w-4 h-4 text-neutral-400 shrink-0 hidden sm:block" />
                        </div>
                        <div className="mt-0.5 sm:mt-1 flex items-baseline gap-1">
                            <span className="text-lg sm:text-2xl lg:text-3xl font-bold font-mono text-neutral-900 tracking-tight">{subjects.length}</span>
                            <span className="text-[10px] sm:text-xs text-neutral-500">Bidang</span>
                        </div>
                        <p className="hidden sm:block text-[11px] text-neutral-400 mt-0.5">Master kurikulum keahlian DTP</p>
                    </div>

                    <div className="px-2 sm:px-4">
                        <div className="flex items-center justify-between">
                            <span className="text-[10px] sm:text-[11px] font-semibold text-neutral-400 uppercase tracking-wider block truncate">
                                Siswa
                            </span>
                            <Users className="w-4 h-4 text-neutral-400 shrink-0 hidden sm:block" />
                        </div>
                        <div className="mt-0.5 sm:mt-1 flex items-baseline gap-1">
                            <span className="text-lg sm:text-2xl lg:text-3xl font-bold font-mono text-neutral-900 tracking-tight">{allStudents.length}</span>
                            <span className="text-[10px] sm:text-xs text-neutral-500">Siswa</span>
                        </div>
                        <p className="hidden sm:block text-[11px] text-neutral-400 mt-0.5">Terpetakan di bidang keahlian</p>
                    </div>

                    <div className="px-2 sm:px-4 last:pr-0">
                        <div className="flex items-center justify-between">
                            <span className="text-[10px] sm:text-[11px] font-semibold text-neutral-400 uppercase tracking-wider block truncate">
                                Pengajar
                            </span>
                            <GraduationCap className="w-4 h-4 text-neutral-400 shrink-0 hidden sm:block" />
                        </div>
                        <div className="mt-0.5 sm:mt-1 flex items-baseline gap-1">
                            <span className="text-lg sm:text-2xl lg:text-3xl font-bold font-mono text-neutral-900 tracking-tight">{allMentors.length}</span>
                            <span className="text-[10px] sm:text-xs text-neutral-500">Guru</span>
                        </div>
                        <p className="hidden sm:block text-[11px] text-neutral-400 mt-0.5">Guru internal &amp; mentor industri</p>
                    </div>
                </div>
            </div>

            {/* SEARCH TOOLBAR: FLUSH EDGE-TO-EDGE (NO GAP WITH LEFT, TOP, BOTTOM) */}
            <div className="-mx-4 sm:-mx-6 lg:-mx-7 2xl:-mx-9 px-4 sm:px-6 lg:px-7 2xl:px-9 border-b border-neutral-200/80 bg-white py-2 sm:py-2.5 flex items-center justify-between gap-3 !mt-0">
                <div className="relative w-full sm:max-w-md flex items-center">
                    <Search className="h-3.5 w-3.5 text-neutral-400 shrink-0 pointer-events-none" />
                    <input
                        type="text"
                        placeholder="Cari bidang, kode, atau materi..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full h-8 pl-2.5 pr-3 text-xs bg-transparent border-0 focus:outline-none text-neutral-900 placeholder:text-neutral-400"
                    />
                    {searchQuery && (
                        <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            className="p-1 text-neutral-400 hover:text-neutral-700 rounded-full cursor-pointer"
                            title="Hapus pencarian"
                        >
                            <X className="h-3 w-3" />
                        </button>
                    )}
                </div>
            </div>

            {/* 1. DESKTOP VIEW: SEAMLESS MASTER TABLE (Edge-to-Edge without boxed card) */}
            <div className="hidden md:block -mx-4 sm:-mx-6 lg:-mx-7 2xl:-mx-9 overflow-x-auto border-b border-neutral-200/80 bg-white !mt-0">
                <table className="w-full text-left border-collapse text-xs">
                    <thead>
                        <tr className="border-b border-neutral-200 text-xs font-bold text-neutral-500 uppercase tracking-wider bg-neutral-50/70">
                            <th className="py-3.5 lg:py-4 pl-4 sm:pl-6 lg:pl-7 2xl:pl-9 pr-3.5 w-32">Kode</th>
                            <th className="py-3.5 lg:py-4 px-3 lg:px-4">Nama Bidang &amp; Deskripsi</th>
                            <th className="py-3.5 lg:py-4 px-3 lg:px-4 w-36 text-center">Siswa Terdaftar</th>
                            {isAdmin && <th className="py-3.5 lg:py-4 pr-4 sm:pr-6 lg:pr-7 2xl:pr-9 pl-3.5 w-28 text-right">Aksi</th>}
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-200/70">
                            {isLoading ? (
                                <tr>
                                    <td colSpan={isAdmin ? 4 : 3} className="py-12 text-center text-neutral-400">
                                        <div className="flex items-center justify-center gap-2">
                                            <Loader2 className="h-4 w-4 animate-spin text-red-600" />
                                            <span>Memuat data bidang...</span>
                                        </div>
                                    </td>
                                </tr>
                            ) : subjects.length === 0 ? (
                                <tr>
                                    <td colSpan={isAdmin ? 4 : 3} className="py-14 text-center">
                                        <div className="max-w-xs mx-auto text-neutral-400">
                                            <BookOpen className="h-8 w-8 mx-auto mb-2 text-neutral-300" />
                                            <p className="text-xs font-semibold text-neutral-700">
                                                Data belum ada, silakan tambahkan data bidang
                                            </p>
                                            {isAdmin && (
                                                <button
                                                    type="button"
                                                    onClick={handleOpenAdd}
                                                    className="mt-3.5 inline-flex items-center gap-1.5 h-8 px-3 bg-[#D6001C] hover:bg-[#A30015] text-white font-semibold text-xs rounded-lg transition-colors cursor-pointer"
                                                >
                                                    <Plus className="h-3.5 w-3.5" />
                                                    <span>Tambah Bidang Baru</span>
                                                </button>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            ) : filteredSubjects.length === 0 ? (
                                <tr>
                                    <td colSpan={isAdmin ? 4 : 3} className="py-12 text-center text-neutral-400">
                                        Tidak ada bidang yang sesuai dengan pencarian.
                                    </td>
                                </tr>
                            ) : (
                                filteredSubjects.map((subject) => {
                                    const isSelected = drawerState.isOpen && drawerState.subjectId === subject.id;
                                    const studentCount = allStudents.filter(
                                        (st) =>
                                            (!st.role || (st.role as string) === 'siswa' || st.role === 'student') &&
                                            st.bidang_id === subject.id
                                    ).length;

                                    return (
                                        <tr
                                            key={subject.id}
                                            className={clsx(
                                                "transition-colors group",
                                                isSelected
                                                    ? "bg-red-50/70"
                                                    : "hover:bg-neutral-50/80"
                                            )}
                                        >
                                            {/* Kode Bidang */}
                                            <td className="py-3.5 lg:py-4.5 pl-4 sm:pl-6 lg:pl-7 2xl:pl-9 pr-3.5 align-middle">
                                                <span className="font-mono text-xs lg:text-[13px] font-bold px-2.5 py-1 rounded bg-neutral-100 text-neutral-700 border border-neutral-200">
                                                    {subject.code}
                                                </span>
                                            </td>

                                            {/* Nama Bidang & Deskripsi */}
                                            <td className="py-3.5 lg:py-4.5 px-3 lg:px-4 align-middle">
                                                <div className="min-w-0">
                                                    <h3 className="font-bold text-neutral-900 text-sm lg:text-[15px]">
                                                        {subject.name}
                                                    </h3>
                                                    <p className="text-xs lg:text-[13px] text-neutral-500 line-clamp-1 mt-0.5">
                                                        {subject.description || 'Tidak ada deskripsi'}
                                                    </p>
                                                </div>
                                            </td>

                                            {/* Siswa Terdaftar */}
                                            <td className="py-3.5 lg:py-4.5 px-3 lg:px-4 align-middle text-center">
                                                <span className="font-mono text-xs font-semibold px-2.5 py-1 rounded-full bg-neutral-100 text-neutral-700">
                                                    {studentCount} Siswa
                                                </span>
                                            </td>

                                            {/* Aksi: Edit & Hapus (AF2.4 & AF2.5) */}
                                            {isAdmin && (
                                                <td className="py-3.5 lg:py-4.5 pr-4 sm:pr-6 lg:pr-7 2xl:pr-9 pl-3.5 align-middle text-right">
                                                    <div className="flex items-center justify-end gap-1.5">
                                                        <button
                                                            type="button"
                                                            onClick={(e) => handleOpenEdit(subject, e)}
                                                            className="p-1.5 text-neutral-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                                                            title="Edit Bidang"
                                                        >
                                                            <Edit3 className="h-4 w-4" />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={(e) => handlePromptDelete(subject.id, subject.name, e)}
                                                            className="p-1.5 text-neutral-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                                                            title="Hapus Bidang"
                                                        >
                                                            <Trash2 className="h-4 w-4" />
                                                        </button>
                                                    </div>
                                                </td>
                                            )}
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
            </div>

            {/* 2. MOBILE VIEW: COMPACT & NEAT FLAT LIST (No bulky cards) */}
            <div className="md:hidden bg-white border-b border-neutral-200/80 divide-y divide-neutral-100 -mx-4 sm:-mx-6 lg:-mx-7 2xl:-mx-9 !mt-0">
                {isLoading ? (
                    <div className="p-6 text-center text-neutral-400 text-xs flex items-center justify-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin text-red-600" />
                        <span>Memuat data bidang...</span>
                    </div>
                ) : subjects.length === 0 ? (
                    <div className="p-8 text-center text-neutral-400 text-xs">
                        <BookOpen className="h-7 w-7 mx-auto mb-2 text-neutral-300" />
                        <p className="font-semibold text-neutral-700">
                            Data belum ada, silakan tambahkan data bidang
                        </p>
                        {isAdmin && (
                            <button
                                type="button"
                                onClick={handleOpenAdd}
                                className="mt-3 inline-flex items-center gap-1.5 h-8 px-3.5 bg-[#D6001C] hover:bg-[#A30015] text-white font-semibold text-xs rounded-lg transition-colors cursor-pointer"
                            >
                                <Plus className="h-3.5 w-3.5" />
                                <span>Tambah Bidang</span>
                            </button>
                        )}
                    </div>
                ) : filteredSubjects.length === 0 ? (
                    <div className="p-6 text-center text-neutral-400 text-xs">
                        Tidak ada bidang yang sesuai dengan pencarian.
                    </div>
                ) : (
                    filteredSubjects.map((subject) => {
                        const isSelected = drawerState.isOpen && drawerState.subjectId === subject.id;
                        const studentCount = allStudents.filter(
                            (st) => (!st.role || (st.role as string) === 'siswa' || st.role === 'student') && st.bidang_id === subject.id
                        ).length;

                        return (
                            <div
                                key={subject.id}
                                className={clsx(
                                    "flex items-center justify-between gap-2.5 px-4 py-2.5 transition-colors",
                                    isSelected ? "bg-red-50/60" : "bg-white"
                                )}
                            >
                                {/* Left: Distinct Crisp Code Badge */}
                                <span className="font-mono text-[10px] font-bold text-neutral-700 bg-neutral-100 border border-neutral-200/80 px-2 py-1 rounded shrink-0 min-w-[38px] text-center">
                                    {subject.code}
                                </span>

                                {/* Center: Compact Subject Info */}
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center justify-between gap-1.5">
                                        <h3 className="text-xs font-bold text-neutral-900 truncate">
                                            {subject.name}
                                        </h3>
                                        <span className="font-mono text-[10px] font-medium text-neutral-400 shrink-0">
                                            {studentCount} siswa
                                        </span>
                                    </div>
                                    <p className="text-[11px] text-neutral-500 truncate mt-0.5">
                                        {subject.description || 'Tidak ada kurikulum/deskripsi'}
                                    </p>
                                </div>

                                {/* Right: Admin Quick Actions */}
                                {isAdmin && (
                                    <div className="flex items-center gap-0.5 shrink-0 pl-1" onClick={(e) => e.stopPropagation()}>
                                        <button
                                            type="button"
                                            onClick={(e) => handleOpenEdit(subject, e)}
                                            className="p-1.5 text-neutral-400 hover:text-blue-600 active:bg-blue-50 rounded transition-colors cursor-pointer"
                                            title="Edit Bidang"
                                        >
                                            <Edit3 className="h-3.5 w-3.5" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={(e) => handlePromptDelete(subject.id, subject.name, e)}
                                            className="p-1.5 text-neutral-400 hover:text-red-600 active:bg-red-50 rounded transition-colors cursor-pointer"
                                            title="Hapus Bidang"
                                        >
                                            <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                    </div>
                                )}
                            </div>
                        );
                    })
                )}
            </div>

            {/* FORM DRAWER (TAMBAH & EDIT BIDANG DI PANEL KANAN / BOTTOM SHEET DI MOBILE) */}
            {drawerState.isOpen && (
                <div
                    className="fixed inset-0 z-50 flex items-end sm:items-stretch justify-center sm:justify-end bg-black/50 backdrop-blur-2xs animate-in fade-in duration-200"
                    onClick={handleCloseDrawer}
                >
                    <div
                        className="w-full sm:max-w-md bg-white max-h-[92vh] sm:max-h-full sm:h-full rounded-t-3xl sm:rounded-none shadow-2xl flex flex-col border-t sm:border-t-0 sm:border-l border-neutral-200 animate-in slide-in-from-bottom sm:slide-in-from-right duration-300 overflow-hidden"
                        role="dialog"
                        aria-modal="true"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Mobile Pull Indicator */}
                        <div className="pt-3 pb-1 md:hidden flex justify-center bg-white shrink-0">
                            <div className="w-12 h-1.5 bg-neutral-300 rounded-full" />
                        </div>

                        {/* FORM HEADER */}
                        <div className="px-4 py-3.5 sm:px-5 sm:py-4 border-b border-neutral-200/80 bg-white shrink-0">
                            <div className="flex items-center justify-between gap-3">
                                <div className="min-w-0">
                                    <h2 className="text-sm sm:text-base font-bold text-neutral-900 tracking-tight truncate">
                                        {drawerState.mode === 'edit'
                                            ? 'Edit Bidang Keahlian'
                                            : 'Tambah Bidang Baru'}
                                    </h2>
                                    <p className="text-[11px] text-neutral-500 leading-tight truncate">
                                        {drawerState.mode === 'edit'
                                            ? 'Perbarui kurikulum dan silabus materi'
                                            : 'Buat bidang keahlian kurikulum baru'}
                                    </p>
                                </div>

                                <button
                                    type="button"
                                    onClick={handleCloseDrawer}
                                    className="p-1.5 text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 rounded-full transition-colors cursor-pointer shrink-0"
                                    aria-label="Tutup form"
                                >
                                    <X className="h-4 w-4" />
                                </button>
                            </div>
                        </div>

                        {/* FORM BODY */}
                        <form
                            id="drawer-subject-form"
                            onSubmit={handleSaveSubject}
                            noValidate
                            className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6 space-y-4 bg-white"
                        >
                            {/* AF2.2 & AF2.3 Error Alert Banner */}
                            {formError && (
                                <div
                                    role="alert"
                                    className="flex items-start gap-2.5 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs animate-in fade-in duration-150"
                                >
                                    <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                                    <div className="flex-1">
                                        <p className="font-semibold">{formError}</p>
                                        <p className="text-[11px] text-red-600/80 mt-0.5">
                                            Pastikan nama bidang diisi dan belum terdaftar pada sistem.
                                        </p>
                                    </div>
                                </div>
                            )}

                            {/* 1. Kode Bidang */}
                            <div>
                                <div className="flex items-center justify-between mb-1.5">
                                    <label className="block text-xs font-semibold text-neutral-700">
                                        Kode Bidang <span className="text-[#D6001C]">*</span>
                                    </label>
                                    <span className="text-[10px] text-neutral-400 font-mono">Format Unik</span>
                                </div>
                                <input
                                    type="text"
                                    placeholder="Contoh: FO-01"
                                    value={formCode}
                                    onChange={(e) => {
                                        setFormCode(e.target.value.toUpperCase());
                                        if (formError && formError.includes('Kode')) setFormError(null);
                                    }}
                                    className="w-full h-9 px-3 rounded-xl border border-neutral-200 bg-white text-xs sm:text-sm font-bold font-mono text-neutral-900 uppercase tracking-wider focus:border-[#D6001C] focus:outline-none transition-colors"
                                />
                                <p className="text-[11px] text-neutral-400 mt-1">
                                    Singkatan 2–4 karakter, misalnya: FO-01, WD-02, RPL-01.
                                </p>
                            </div>

                            {/* 2. Nama Bidang */}
                            <div>
                                <div className="flex items-center justify-between mb-1.5">
                                    <label className="block text-xs font-semibold text-neutral-700">
                                        Nama Bidang Keahlian <span className="text-[#D6001C]">*</span>
                                    </label>
                                    <span className="text-[10px] text-red-500 font-medium">Wajib diisi</span>
                                </div>
                                <input
                                    type="text"
                                    placeholder="Contoh: Fiber Optic & Jaringan Akses"
                                    value={formName}
                                    onChange={(e) => {
                                        setFormName(e.target.value);
                                        if (formError && formError.includes('Nama')) setFormError(null);
                                    }}
                                    className={clsx(
                                        "w-full h-9 px-3 rounded-xl border bg-white text-xs sm:text-sm font-semibold text-neutral-900 focus:outline-none transition-colors",
                                        formError && formError.includes('Nama')
                                            ? "border-red-500 focus:border-red-600"
                                            : "border-neutral-200 focus:border-[#D6001C]"
                                    )}
                                />
                                <p className="text-[11px] text-neutral-400 mt-1">
                                    Nama resmi mata pelajaran yang tampil pada jadwal dan sertifikat siswa.
                                </p>
                            </div>

                            {/* 3. Deskripsi & Silabus Materi */}
                            <div>
                                <div className="flex items-center justify-between mb-1.5">
                                    <label className="block text-xs font-semibold text-neutral-700">
                                        Deskripsi &amp; Capaian Materi
                                    </label>
                                    <span className="text-[10px] text-neutral-400 font-mono">
                                        {formDesc.length} karakter
                                    </span>
                                </div>
                                <textarea
                                    rows={4}
                                    placeholder="Tuliskan ringkasan silabus materi, kompetensi keahlian, atau alat praktik yang dipelajari siswa..."
                                    value={formDesc}
                                    onChange={(e) => setFormDesc(e.target.value)}
                                    className="w-full p-3 rounded-xl border border-neutral-200 bg-white text-xs text-neutral-700 leading-relaxed focus:border-[#D6001C] focus:outline-none transition-colors resize-none"
                                />
                                <p className="text-[11px] text-neutral-400 mt-1">
                                    Opsional. Memberikan gambaran ringkas kurikulum bagi siswa dan mentor.
                                </p>
                            </div>
                        </form>

                        {/* FORM FOOTER: Single Primary Action Button */}
                        <div className="p-3.5 sm:p-4 border-t border-neutral-200/80 bg-white shrink-0">
                            <button
                                type="submit"
                                form="drawer-subject-form"
                                disabled={isSubmitting}
                                className="w-full sm:w-auto sm:ml-auto px-6 py-2.5 sm:py-2 text-xs font-bold text-white bg-[#D6001C] hover:bg-[#A30015] active:scale-98 disabled:opacity-50 rounded-xl shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer min-w-[140px]"
                            >
                                {isSubmitting ? (
                                    <>
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                        <span>Menyimpan...</span>
                                    </>
                                ) : drawerState.mode === 'edit' ? (
                                    <span>Simpan Perubahan</span>
                                ) : (
                                    <span>Tambah Bidang</span>
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* AF2.5: MODAL KONFIRMASI HAPUS DATA BIDANG */}
            {deleteModal.isOpen && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-2xs animate-in fade-in duration-150 cursor-pointer"
                    onClick={() => !isDeleting && handleCancelDelete()}
                >
                    <div
                        className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-xl border border-neutral-200/90 space-y-3.5 animate-in zoom-in-95 duration-150 cursor-default"
                        role="dialog"
                        aria-modal="true"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-2">
                                <Trash2 className="w-5 h-5 text-[#D6001C] shrink-0" />
                                <h3 className="text-sm sm:text-base font-bold text-neutral-900 leading-tight">
                                    Hapus Bidang?
                                </h3>
                            </div>
                            <button
                                type="button"
                                disabled={isDeleting}
                                onClick={handleCancelDelete}
                                className="p-1 text-neutral-400 hover:text-neutral-700 rounded-lg hover:bg-neutral-100 transition-colors cursor-pointer disabled:opacity-50"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <div className="space-y-2.5 text-xs leading-relaxed">
                            <p className="text-neutral-700">
                                Yakin ingin menghapus bidang ini (<strong className="text-neutral-900 font-semibold">{deleteModal.subjectName}</strong>)?
                            </p>
                            {deleteModal.linkedCounts &&
                                (deleteModal.linkedCounts.students > 0 ||
                                    deleteModal.linkedCounts.mentors > 0 ||
                                    deleteModal.linkedCounts.materials > 0) && (
                                    <div className="space-y-1.5 pt-0.5">
                                        <p className="text-neutral-800 font-medium">
                                            Bidang ini masih memiliki data terhubung:
                                        </p>
                                        <ul className="space-y-1 text-neutral-900 pl-1">
                                            {deleteModal.linkedCounts.students > 0 && (
                                                <li className="flex items-center gap-2">
                                                    <span className="w-1.5 h-1.5 rounded-full bg-neutral-400 shrink-0" />
                                                    <span>{deleteModal.linkedCounts.students} siswa terdaftar</span>
                                                </li>
                                            )}
                                            {deleteModal.linkedCounts.mentors > 0 && (
                                                <li className="flex items-center gap-2">
                                                    <span className="w-1.5 h-1.5 rounded-full bg-neutral-400 shrink-0" />
                                                    <span>{deleteModal.linkedCounts.mentors} pengajar ditugaskan</span>
                                                </li>
                                            )}
                                            {deleteModal.linkedCounts.materials > 0 && (
                                                <li className="flex items-center gap-2">
                                                    <span className="w-1.5 h-1.5 rounded-full bg-neutral-400 shrink-0" />
                                                    <span>{deleteModal.linkedCounts.materials} materi pembelajaran</span>
                                                </li>
                                            )}
                                        </ul>
                                    </div>
                                )}
                        </div>

                        <div className="flex items-center justify-end gap-2 pt-1">
                            <button
                                type="button"
                                disabled={isDeleting}
                                onClick={handleCancelDelete}
                                className="h-9 px-4 rounded-xl text-xs font-semibold text-neutral-700 bg-neutral-100 hover:bg-neutral-200 transition-colors cursor-pointer disabled:opacity-50"
                            >
                                Batal
                            </button>
                            <button
                                type="button"
                                disabled={isDeleting}
                                onClick={handleConfirmDelete}
                                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl text-xs font-bold text-white bg-[#D6001C] hover:bg-[#A30015] active:scale-[0.98] transition-all cursor-pointer shadow-2xs disabled:opacity-50"
                            >
                                {isDeleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                                <span>{isDeleting ? 'Menghapus...' : 'Hapus'}</span>
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* AF2.6: MODAL FITUR RESTORE / PEMULIHAN BIDANG TERHAPUS */}
            {isRestoreModalOpen && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-2xs animate-in fade-in duration-150 cursor-pointer"
                    onClick={() => !isRestoring && setIsRestoreModalOpen(false)}
                >
                    <div
                        className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-xl border border-neutral-200/90 space-y-4 animate-in zoom-in-95 duration-150 cursor-default"
                        role="dialog"
                        aria-modal="true"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-start justify-between gap-3 pb-3 border-b border-neutral-100">
                            <div className="flex items-center gap-2.5">
                                <div className="w-8 h-8 rounded-lg bg-neutral-100 text-neutral-700 flex items-center justify-center">
                                    <RotateCcw className="w-4 h-4" />
                                </div>
                                <div>
                                    <h3 className="text-sm sm:text-base font-bold text-neutral-900 leading-tight">
                                        Pulihkan Bidang Keahlian
                                    </h3>
                                    <p className="text-[11px] text-neutral-500 mt-0.5">
                                        Pilih bidang yang ingin dikembalikan ke daftar aktif sistem
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                disabled={isRestoring}
                                onClick={() => setIsRestoreModalOpen(false)}
                                className="p-1 text-neutral-400 hover:text-neutral-700 rounded-lg hover:bg-neutral-100 transition-colors cursor-pointer disabled:opacity-50"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        {trashedSubjects.length === 0 ? (
                            <div className="py-10 text-center space-y-2">
                                <div className="w-10 h-10 rounded-full bg-neutral-100 text-neutral-400 mx-auto flex items-center justify-center">
                                    <RotateCcw className="w-5 h-5" />
                                </div>
                                <p className="text-xs font-semibold text-neutral-700">
                                    Tidak Ada Bidang di Arsip Terhapus
                                </p>
                                <p className="text-[11px] text-neutral-400 max-w-xs mx-auto">
                                    Seluruh bidang saat ini berstatus aktif dan terdaftar pada tabel utama.
                                </p>
                            </div>
                        ) : (
                            <div className="space-y-3">
                                {/* Action Bar: Pilih Semua & Pulihkan Terpilih */}
                                <div className="flex items-center justify-between gap-2 text-xs bg-neutral-50 p-2.5 rounded-xl border border-neutral-100">
                                    <label className="flex items-center gap-2 cursor-pointer select-none font-medium text-neutral-700">
                                        <input
                                            type="checkbox"
                                            checked={
                                                selectedRestoreIds.length === trashedSubjects.length &&
                                                trashedSubjects.length > 0
                                            }
                                            onChange={handleSelectAllRestore}
                                            className="w-3.5 h-3.5 rounded border-neutral-300 text-[#D6001C] focus:ring-[#D6001C]"
                                        />
                                        <span>Pilih Semua ({selectedRestoreIds.length}/{trashedSubjects.length})</span>
                                    </label>
                                    <button
                                        type="button"
                                        disabled={selectedRestoreIds.length === 0 || isRestoring}
                                        onClick={handleRestoreSelected}
                                        className="inline-flex items-center gap-1.5 h-7.5 px-3 rounded-lg text-xs font-bold text-white bg-[#D6001C] hover:bg-[#A30015] disabled:opacity-40 transition-all cursor-pointer shadow-2xs"
                                    >
                                        {isRestoring && <Loader2 className="w-3 h-3 animate-spin" />}
                                        <span>Pulihkan Terpilih ({selectedRestoreIds.length})</span>
                                    </button>
                                </div>

                                {/* List Bidang Terhapus */}
                                <div className="max-h-64 overflow-y-auto divide-y divide-neutral-100 border border-neutral-200 rounded-xl">
                                    {trashedSubjects.map((sub) => {
                                        const isSelected = selectedRestoreIds.includes(sub.id);
                                        return (
                                            <div
                                                key={sub.id}
                                                className="p-3 flex items-center justify-between gap-3 hover:bg-neutral-50/70 transition-colors"
                                            >
                                                <div className="flex items-center gap-2.5 min-w-0">
                                                    <input
                                                        type="checkbox"
                                                        checked={isSelected}
                                                        onChange={() => handleToggleSelectRestore(sub.id)}
                                                        className="w-3.5 h-3.5 rounded border-neutral-300 text-[#D6001C] focus:ring-[#D6001C] cursor-pointer shrink-0"
                                                    />
                                                    <div className="min-w-0">
                                                        <div className="flex items-center gap-2">
                                                            <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-neutral-100 text-neutral-700 uppercase shrink-0">
                                                                {sub.code || 'DTP'}
                                                            </span>
                                                            <span className="text-xs font-bold text-neutral-900 truncate">
                                                                {sub.name}
                                                            </span>
                                                        </div>
                                                        {sub.description && (
                                                            <p className="text-[11px] text-neutral-500 truncate mt-0.5">
                                                                {sub.description}
                                                            </p>
                                                        )}
                                                    </div>
                                                </div>

                                                <button
                                                    type="button"
                                                    disabled={isRestoring}
                                                    onClick={() => handleRestoreSingle(sub.id)}
                                                    className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg text-[11px] font-semibold text-neutral-700 bg-neutral-100 hover:bg-neutral-200 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                                                >
                                                    <RotateCcw className="w-3 h-3 text-neutral-600" />
                                                    <span>Pulihkan</span>
                                                </button>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        <div className="flex items-center justify-end pt-2 border-t border-neutral-100">
                            <button
                                type="button"
                                disabled={isRestoring}
                                onClick={() => setIsRestoreModalOpen(false)}
                                className="h-8.5 px-4 rounded-xl text-xs font-semibold text-neutral-700 bg-neutral-100 hover:bg-neutral-200 transition-colors cursor-pointer disabled:opacity-50"
                            >
                                Tutup
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* FLOATING ACTION BUTTON (FAB) TAMBAH BIDANG DI MOBILE */}
            {isAdmin && !drawerState.isOpen && (
                <button
                    type="button"
                    onClick={handleOpenAdd}
                    aria-label="Tambah Bidang Baru"
                    className="sm:hidden fixed bottom-6 right-6 z-40 flex items-center gap-2 h-12 px-4.5 rounded-full bg-[#D6001C] hover:bg-[#A30015] active:scale-95 text-white shadow-xl shadow-red-900/30 transition-all cursor-pointer font-bold text-xs"
                >
                    <Plus className="h-5 w-5 stroke-[2.5]" />
                    <span>Tambah Bidang</span>
                </button>
            )}
        </div>
    );
}
