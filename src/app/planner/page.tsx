'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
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
    GraduationCap,
    ExternalLink,
    History,
    Sparkles,
    Eye,
} from 'lucide-react';
import clsx from 'clsx';
import { useSidebar } from '@/components/SidebarContext';
import { SubjectDTO } from '@/types/api';
import { Mentor, Student } from '@/types';
import { subjectService } from '@/services/subjectService';
import { scheduleService } from '@/services/scheduleService';
import { studentService } from '@/services/studentService';
import { materialService } from '@/services/materialService';
import { userService } from '@/services/userService';
import {
    OFFICIAL_DTP_BIDANG_PRESETS,
    BidangSemesterSnapshot,
    getBidangQuotas,
    setBidangQuota,
    getDefaultQuotaForBidangName,
    getBidangSemesterHistory,
    saveBidangSemesterSnapshot,
    fetchBidangSemesterHistory,
    syncBidangSemesterSnapshot,
    getSemesterSelectorOptions,
} from '@/utils/dtpMasterExtensions';
import { getAcademicYearLabel, getCurrentSemesterLabel } from '@/utils/dateHelpers';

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

    // Form state: Kode, Nama, Deskripsi, Target Kompetensi, Kuota, Pengampu & Siswa
    const [formCode, setFormCode] = useState('');
    const [formName, setFormName] = useState('');
    const [formDesc, setFormDesc] = useState('');
    const [formTargetKompetensi, setFormTargetKompetensi] = useState('');
    const [formQuota, setFormQuota] = useState<number>(25);
    const [formInternalMentorIds, setFormInternalMentorIds] = useState<string[]>([]);
    const [formIndustryMentorIds, setFormIndustryMentorIds] = useState<string[]>([]);
    const [formStudentIds, setFormStudentIds] = useState<string[]>([]);
    const [initialFormStudentIds, setInitialFormStudentIds] = useState<string[]>([]);
    const [studentSearchInDrawer, setStudentSearchInDrawer] = useState('');
    const [formError, setFormError] = useState<string | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isSeedingPresets, setIsSeedingPresets] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);

    // Master Ekstensi: Kuota Bidang, Profil Bidang & Riwayat Pengelolaan per Semester
    const [bidangQuotas, setBidangQuotas] = useState<Record<string, number>>({});
    const [semesterSnapshots, setSemesterSnapshots] = useState<BidangSemesterSnapshot[]>([]);
    const [selectedSemesterView, setSelectedSemesterView] = useState<string>('active');
    const [profileSubjectId, setProfileSubjectId] = useState<string | null>(null);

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
                const [data, mentors, studentsData, materialsData] = await Promise.all([
                    subjectService.getAll(),
                    scheduleService.getMentors(),
                    studentService.getAll(),
                    materialService.getAll().catch(() => []),
                ]);
                setSubjects(data);
                setAllMentors(mentors);
                const studentOnlyList = (studentsData || []).filter(
                    (s) => s.role === 'student' || (s.role as string) === 'siswa'
                );
                setAllStudents(studentOnlyList);
                setAllMaterials(materialsData || []);
                setTrashedSubjects(subjectService.getLocalTrashOnly());
                setBidangQuotas(getBidangQuotas());
                setSemesterSnapshots(getBidangSemesterHistory());
                fetchBidangSemesterHistory().then(setSemesterSnapshots).catch(() => {});

                if (typeof window !== 'undefined') {
                    const subjectIdParam = new URLSearchParams(window.location.search).get('subjectId');
                    if (subjectIdParam) {
                        const matched = (data || []).find((s) => String(s.id) === String(subjectIdParam));
                        if (matched) {
                            const assigned = resolveAssignedMentorIds(matched, mentors);
                            const mappedStudentIds = studentOnlyList
                                .filter((st) => st.bidang_id === matched.id)
                                .map((st) => st.id);
                            setFormCode(matched.code);
                            setFormName(matched.name);
                            setFormDesc(matched.description || '');
                            setFormTargetKompetensi(matched.target_kompetensi || '');
                            setFormQuota(
                                matched.kuota_siswa ??
                                    getBidangQuotas()[matched.id] ??
                                    getDefaultQuotaForBidangName(matched.name)
                            );
                            setFormInternalMentorIds(assigned.internalIds);
                            setFormIndustryMentorIds(assigned.industryIds);
                            setFormStudentIds(mappedStudentIds);
                            setInitialFormStudentIds(mappedStudentIds);
                            setStudentSearchInDrawer('');
                            setFormError(null);
                            setDrawerState({
                                isOpen: true,
                                mode: 'edit',
                                subjectId: matched.id,
                            });
                        }
                    }
                }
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

    const resolveAssignedMentorIds = (subject: SubjectDTO, mentorsList: Mentor[]) => {
        const internalIds = new Set<string>();
        const industryIds = new Set<string>();

        (subject.pengajar || []).forEach((p) => {
            const pid = p.id_user ? String(p.id_user) : '';
            if (!pid) return;
            const role = String(p.role || '').toLowerCase();
            if (role === 'pengajar_industri' || role === 'industry_mentor') {
                industryIds.add(pid);
            } else {
                internalIds.add(pid);
            }
        });

        mentorsList.forEach((m) => {
            if (m.bidang_id && String(m.bidang_id) === String(subject.id)) {
                if (m.type === 'industry' || String(m.role).toLowerCase().includes('industri')) {
                    industryIds.add(String(m.id));
                } else {
                    internalIds.add(String(m.id));
                }
            }
        });

        return {
            internalIds: Array.from(internalIds),
            industryIds: Array.from(industryIds),
        };
    };

    const getSubjectQuota = (subject: SubjectDTO): number => {
        return subject.kuota_siswa ?? bidangQuotas[subject.id] ?? getDefaultQuotaForBidangName(subject.name);
    };

    const toggleMentorId = (id: string, group: 'internal' | 'industry') => {
        const setter = group === 'internal' ? setFormInternalMentorIds : setFormIndustryMentorIds;
        setter((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
    };

    const toggleStudentId = (studentId: string) => {
        setFormStudentIds((prev) =>
            prev.includes(studentId) ? prev.filter((item) => item !== studentId) : [...prev, studentId]
        );
    };

    const handleApplyPreset = (presetName: string) => {
        const preset = OFFICIAL_DTP_BIDANG_PRESETS.find((p) => p.name === presetName);
        if (!preset) return;
        setFormCode(preset.code);
        setFormName(preset.name);
        setFormDesc(preset.description);
        setFormTargetKompetensi(preset.target_kompetensi);
        setFormQuota(preset.defaultQuota);
        setFormError(null);
    };

    const missingOfficialPresets = OFFICIAL_DTP_BIDANG_PRESETS.filter(
        (preset) => !subjects.some((s) => s.name.trim().toLowerCase() === preset.name.toLowerCase())
    );

    const handleSeedOfficialPresets = async () => {
        if (!isAdmin || isSeedingPresets || missingOfficialPresets.length === 0) return;
        setIsSeedingPresets(true);
        let addedCount = 0;
        const createdList: SubjectDTO[] = [];
        try {
            for (const preset of missingOfficialPresets) {
                try {
                    const created = await subjectService.create({
                        code: preset.code,
                        name: preset.name,
                        description: preset.description,
                        target_kompetensi: preset.target_kompetensi,
                        kuota_siswa: preset.defaultQuota,
                        mentorId: null,
                    });
                    const updatedQuotas = setBidangQuota(created.id, preset.defaultQuota);
                    setBidangQuotas(updatedQuotas);
                    void syncBidangSemesterSnapshot({
                        bidangId: created.id,
                        bidangName: created.name,
                        bidangCode: created.code,
                        semesterLabel: getCurrentSemesterLabel(),
                        academicYear: getAcademicYearLabel(),
                        internalMentors: [],
                        industryMentors: [],
                        targetKompetensi: preset.target_kompetensi,
                        studentCount: 0,
                        quota: preset.defaultQuota,
                        note: 'Inisialisasi 9 bidang DTP baku',
                    }).then(setSemesterSnapshots);
                    createdList.push({ ...created, kuota_siswa: preset.defaultQuota });
                    addedCount++;
                } catch {
                    // Lewati preset yang gagal / duplikat di backend
                }
            }
            if (createdList.length > 0) {
                setSubjects((prev) => [...createdList, ...prev]);
                setSemesterSnapshots(getBidangSemesterHistory());
                showToast(`${addedCount} bidang DTP resmi berhasil ditambahkan`, 'success');
            } else {
                showToast('Tidak ada bidang preset baru yang bisa ditambahkan', 'error');
            }
        } finally {
            setIsSeedingPresets(false);
        }
    };

    // Buka mode edit di form drawer (AF2.4 Langkah 1 & 2: form berisi data lama)
    const handleOpenEdit = (subject: SubjectDTO, e?: React.MouseEvent) => {
        if (e) e.stopPropagation();
        const assigned = resolveAssignedMentorIds(subject, allMentors);
        const mappedStudentIds = allStudents
            .filter((st) => st.bidang_id === subject.id)
            .map((st) => st.id);
        setFormCode(subject.code);
        setFormName(subject.name);
        setFormDesc(subject.description || '');
        setFormTargetKompetensi(subject.target_kompetensi || '');
        setFormQuota(getSubjectQuota(subject));
        setFormInternalMentorIds(assigned.internalIds);
        setFormIndustryMentorIds(assigned.industryIds);
        setFormStudentIds(mappedStudentIds);
        setInitialFormStudentIds(mappedStudentIds);
        setStudentSearchInDrawer('');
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
        setFormTargetKompetensi('');
        setFormQuota(25);
        setFormInternalMentorIds([]);
        setFormIndustryMentorIds([]);
        setFormStudentIds([]);
        setInitialFormStudentIds([]);
        setStudentSearchInDrawer('');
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
        const trimmedTarget = formTargetKompetensi.trim();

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

        const syncLocalMentors = (bidangId: string, bidangName: string) => {
            const internalSet = new Set(formInternalMentorIds);
            const industrySet = new Set(formIndustryMentorIds);
            setAllMentors((prev) =>
                prev.map((m) => {
                    const isIndustry = m.type === 'industry' || String(m.role).toLowerCase().includes('industri');
                    const isSelected = isIndustry ? industrySet.has(m.id) : internalSet.has(m.id);
                    if (isSelected) {
                        return { ...m, bidang_id: bidangId, subject: bidangName };
                    }
                    if (m.bidang_id === bidangId) {
                        return { ...m, bidang_id: null, subject: undefined };
                    }
                    return m;
                })
            );
        };

        const parsedQuota = Math.max(1, Math.min(200, Math.round(Number(formQuota) || 25)));
        if (formStudentIds.length > parsedQuota) {
            const err = `Jumlah siswa terpilih (${formStudentIds.length}) melebihi kuota (${parsedQuota})`;
            setFormError(err);
            showToast(err, 'error');
            return;
        }

        const syncStudentAssignments = async (bidangId: string, bidangName: string): Promise<number> => {
            const added = formStudentIds.filter((id) => !initialFormStudentIds.includes(id));
            const removed = initialFormStudentIds.filter((id) => !formStudentIds.includes(id));
            if (added.length === 0 && removed.length === 0) return 0;

            const succeededAdded = new Set<string>();
            const succeededRemoved = new Set<string>();
            let failedCount = 0;

            for (const sid of added) {
                try {
                    await userService.update(sid, { bidang_id: bidangId });
                    succeededAdded.add(sid);
                } catch {
                    failedCount++;
                }
            }
            for (const sid of removed) {
                try {
                    await userService.update(sid, { bidang_id: null });
                    succeededRemoved.add(sid);
                } catch {
                    failedCount++;
                }
            }

            if (succeededAdded.size > 0 || succeededRemoved.size > 0) {
                setAllStudents((prev) =>
                    prev.map((st) => {
                        if (succeededAdded.has(st.id)) {
                            return { ...st, bidang_id: bidangId, subject: bidangName };
                        }
                        if (succeededRemoved.has(st.id) && st.bidang_id === bidangId) {
                            return { ...st, bidang_id: undefined, subject: '-' };
                        }
                        return st;
                    })
                );
            }
            return failedCount;
        };

        const recordSemesterSnapshot = (bidang: SubjectDTO) => {
            const internalNames = allMentors
                .filter((m) => formInternalMentorIds.includes(m.id))
                .map((m) => m.name);
            const industryNames = allMentors
                .filter((m) => formIndustryMentorIds.includes(m.id))
                .map((m) => m.name);
            const nextHistory = saveBidangSemesterSnapshot({
                bidangId: bidang.id,
                bidangName: bidang.name,
                bidangCode: bidang.code,
                semesterLabel: getCurrentSemesterLabel(),
                academicYear: getAcademicYearLabel(),
                internalMentors: internalNames,
                industryMentors: industryNames,
                targetKompetensi: trimmedTarget,
                studentCount: formStudentIds.length,
                quota: parsedQuota,
                note: 'Pembaruan master bidang & penempatan',
            });
            setSemesterSnapshots(nextHistory);
            void syncBidangSemesterSnapshot({
                bidangId: bidang.id,
                bidangName: bidang.name,
                bidangCode: bidang.code,
                semesterLabel: getCurrentSemesterLabel(),
                academicYear: getAcademicYearLabel(),
                internalMentors: internalNames,
                industryMentors: industryNames,
                targetKompetensi: trimmedTarget,
                studentCount: formStudentIds.length,
                quota: parsedQuota,
                note: 'Pembaruan master bidang & penempatan',
            }).then(setSemesterSnapshots);
        };

        setIsSubmitting(true);
        try {
            if (drawerState.mode === 'edit' && activeSubject) {
                const updated = await subjectService.update(activeSubject.id, {
                    code: trimmedCode || activeSubject.code,
                    name: trimmedName,
                    description: trimmedDesc,
                    target_kompetensi: trimmedTarget || undefined,
                    kuota_siswa: parsedQuota,
                    mentorId: activeSubject.mentorId,
                    internal_mentor_ids: formInternalMentorIds,
                    industry_mentor_ids: formIndustryMentorIds,
                });

                const nextQuotas = setBidangQuota(updated.id, parsedQuota);
                setBidangQuotas(nextQuotas);
                syncLocalMentors(updated.id, updated.name);
                const failedStudents = await syncStudentAssignments(updated.id, updated.name);
                recordSemesterSnapshot(updated);
                setSubjects((prev) =>
                    prev.map((s) => (s.id === updated.id ? { ...s, ...updated, kuota_siswa: parsedQuota } : s))
                );
                if (failedStudents > 0) {
                    showToast(`Bidang disimpan, tetapi ${failedStudents} penempatan siswa gagal disinkronkan`, 'error');
                } else {
                    showToast('Data Berhasil Disimpan', 'success');
                }
                handleCloseDrawer();
            } else if (drawerState.mode === 'add') {
                const created = await subjectService.create({
                    code: trimmedCode || `BD-0${subjects.length + 1}`,
                    name: trimmedName,
                    description: trimmedDesc,
                    target_kompetensi: trimmedTarget || undefined,
                    kuota_siswa: parsedQuota,
                    mentorId: null,
                    internal_mentor_ids: formInternalMentorIds,
                    industry_mentor_ids: formIndustryMentorIds,
                });

                const nextQuotas = setBidangQuota(created.id, parsedQuota);
                setBidangQuotas(nextQuotas);
                syncLocalMentors(created.id, created.name);
                const failedStudents = await syncStudentAssignments(created.id, created.name);
                recordSemesterSnapshot(created);
                setSubjects((prev) => [{ ...created, kuota_siswa: parsedQuota }, ...prev]);
                if (failedStudents > 0) {
                    showToast(`Bidang dibuat, tetapi ${failedStudents} penempatan siswa gagal disinkronkan`, 'error');
                } else {
                    showToast('Data Berhasil Disimpan', 'success');
                }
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
        const mentorIds = new Set<string>();
        (targetSub?.pengajar || []).forEach((p) => mentorIds.add(String(p.id_user || p.id || p.nama_lengkap)));
        allMentors.forEach((m) => {
            const mBidangId = (m as Mentor & { bidang_id?: string }).bidang_id;
            if (mBidangId === id || m.id === targetSub?.mentorId) {
                mentorIds.add(String(m.id));
            }
        });
        const mentorCount = mentorIds.size;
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

    const resolveSubjectMetrics = (subject: SubjectDTO) => {
        const internalSet = new Set<string>();
        const industrySet = new Set<string>();

        (subject.pengajar || []).forEach((p) => {
            const role = String(p.role || '').toLowerCase();
            if (role === 'pengajar_internal' || role === 'internal_mentor') {
                if (p.nama_lengkap) internalSet.add(p.nama_lengkap);
            } else if (role === 'pengajar_industri' || role === 'industry_mentor') {
                if (p.nama_lengkap) industrySet.add(p.nama_lengkap);
            }
        });

        allMentors.forEach((m) => {
            const mBidangId = (m as Mentor & { bidang_id?: string }).bidang_id;
            const matchesSubject =
                mBidangId === subject.id ||
                m.id === subject.mentorId ||
                (m.subject && m.subject.toLowerCase() === subject.name.toLowerCase());
            if (!matchesSubject || !m.name) return;
            const roleStr = String(m.role || '').toLowerCase();
            if (roleStr.includes('industri')) {
                industrySet.add(m.name);
            } else {
                internalSet.add(m.name);
            }
        });

        const quota = getSubjectQuota(subject);
        const studentList = allStudents.filter(
            (st) =>
                (!st.role || (st.role as string) === 'siswa' || st.role === 'student') &&
                st.bidang_id === subject.id
        );
        const studentCount = studentList.length;

        const materialCount = allMaterials.filter(
            (m) =>
                m.bidang_id === subject.id ||
                (m.subject && m.subject.toLowerCase() === subject.name.toLowerCase())
        ).length;

        return {
            internalMentors: Array.from(internalSet),
            industryMentors: Array.from(industrySet),
            studentCount,
            studentList,
            quota,
            materialCount,
        };
    };

    const semesterFilterOptions = Array.from(
        new Set([
            ...getSemesterSelectorOptions(),
            ...semesterSnapshots.map((s) => s.semesterLabel),
        ])
    );

    const resolveEffectiveDisplay = (subject: SubjectDTO) => {
        const live = resolveSubjectMetrics(subject);
        if (selectedSemesterView === 'active') {
            return {
                ...live,
                targetKompetensi: subject.target_kompetensi || '',
                isSnapshot: false,
                snapshotMissing: false,
            };
        }
        const snap = semesterSnapshots.find(
            (s) => s.bidangId === subject.id && s.semesterLabel === selectedSemesterView
        );
        if (!snap) {
            return {
                ...live,
                internalMentors: [] as string[],
                industryMentors: [] as string[],
                studentCount: 0,
                quota: live.quota,
                targetKompetensi: subject.target_kompetensi || '',
                isSnapshot: true,
                snapshotMissing: true,
            };
        }
        return {
            ...live,
            internalMentors: snap.internalMentors,
            industryMentors: snap.industryMentors,
            studentCount: snap.studentCount,
            quota: snap.quota,
            targetKompetensi: snap.targetKompetensi,
            isSnapshot: true,
            snapshotMissing: false,
        };
    };

    const handleSaveManualSnapshot = (subject: SubjectDTO, targetSemesterLabel?: string) => {
        const metrics = resolveSubjectMetrics(subject);
        const semLabel = targetSemesterLabel || getCurrentSemesterLabel();
        const ayMatch = /(\d{4}\/\d{4})/.exec(semLabel);
        const nextHistory = saveBidangSemesterSnapshot({
            bidangId: subject.id,
            bidangName: subject.name,
            bidangCode: subject.code,
            semesterLabel: semLabel,
            academicYear: ayMatch ? ayMatch[1] : getAcademicYearLabel(),
            internalMentors: metrics.internalMentors,
            industryMentors: metrics.industryMentors,
            targetKompetensi: subject.target_kompetensi || '',
            studentCount: metrics.studentCount,
            quota: metrics.quota,
            note: 'Arsip semester tersimpan manual',
        });
        setSemesterSnapshots(nextHistory);
        void syncBidangSemesterSnapshot({
            bidangId: subject.id,
            bidangName: subject.name,
            bidangCode: subject.code,
            semesterLabel: semLabel,
            academicYear: ayMatch ? ayMatch[1] : getAcademicYearLabel(),
            internalMentors: metrics.internalMentors,
            industryMentors: metrics.industryMentors,
            targetKompetensi: subject.target_kompetensi || '',
            studentCount: metrics.studentCount,
            quota: metrics.quota,
            note: 'Arsip semester tersimpan manual',
        }).then(setSemesterSnapshots);
        showToast(`Arsip ${semLabel} untuk ${subject.name} berhasil disimpan`, 'success');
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

    // Detail Bidang Terpilih (untuk form edit & panel profil)
    const activeSubject = subjects.find((s) => s.id === drawerState.subjectId) || null;
    const profileSubject = subjects.find((s) => s.id === profileSubjectId) || null;
    const totalStudentQuota = subjects.reduce((acc, s) => acc + getSubjectQuota(s), 0);

    return (
        <div className="w-full space-y-4 pb-12">
            {/* TOAST FEEDBACK (Success & Error AF2) */}
            {toast && (
                <div
                    className={clsx(
                        "fixed bottom-22 left-4 right-4 sm:left-auto sm:right-6 md:bottom-6 z-50 flex items-center gap-2.5 px-4 py-2.5 rounded-xl shadow-xl text-xs font-semibold animate-in fade-in slide-in-from-bottom-2 duration-200 border",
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

            {/* TOP HEADER: Flat & Seamless (disembunyikan di mobile karena judul tampil di app bar & Pulihkan menyatu di toolbar) */}
            <div className="hidden md:flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4 pt-1">
                <div>
                    <div className="flex items-center gap-2">
                        <h1 className="text-xl sm:text-3xl font-extrabold text-neutral-900 tracking-tight">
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
                        {missingOfficialPresets.length > 0 && (
                            <button
                                type="button"
                                disabled={isSeedingPresets}
                                onClick={handleSeedOfficialPresets}
                                className="inline-flex items-center justify-center gap-1.5 h-8.5 sm:h-9 px-3 bg-white hover:bg-neutral-50 text-neutral-800 font-semibold text-xs rounded-xl border border-neutral-300 transition-all cursor-pointer active:scale-95 disabled:opacity-50"
                                title="Tambahkan preset baku 9 bidang DTP yang belum terdaftar"
                            >
                                {isSeedingPresets ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#D6001C]" />
                                ) : (
                                    <Sparkles className="h-3.5 w-3.5 text-[#D6001C]" />
                                )}
                                <span>Lengkapi 9 Bidang ({missingOfficialPresets.length})</span>
                            </button>
                        )}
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
                            className="hidden md:inline-flex items-center justify-center gap-1.5 h-8.5 sm:h-9 px-3.5 sm:px-4 bg-[#D6001C] hover:bg-[#B50018] active:scale-95 text-white font-bold text-xs rounded-xl shadow-2xs transition-all cursor-pointer"
                        >
                            <Plus className="h-3.5 w-3.5" />
                            <span>Tambah Bidang Baru</span>
                        </button>
                    </div>
                )}
            </div>

            {/* TOP KPI METRICS: EDGE-TO-EDGE FLAT STRIP (COMPACT HORIZONTAL 3-COL STRIP) */}
            <div className="-mx-3.5 sm:-mx-6 lg:-mx-7 2xl:-mx-9 px-3.5 sm:px-6 lg:px-7 2xl:px-9 -mt-3.5 md:mt-2 border-b md:border-t border-neutral-200/80 bg-white py-2.5 sm:py-4 mb-0">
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
                            <span className="text-[10px] sm:text-xs text-neutral-500">/ 9 DTP</span>
                        </div>
                        <p className="hidden sm:block text-[11px] text-neutral-400 mt-0.5">Standar bidang keahlian resmi DTP</p>
                    </div>

                    <div className="px-2 sm:px-4">
                        <div className="flex items-center justify-between">
                            <span className="text-[10px] sm:text-[11px] font-semibold text-neutral-400 uppercase tracking-wider block truncate">
                                Siswa &amp; Kuota
                            </span>
                            <Users className="w-4 h-4 text-neutral-400 shrink-0 hidden sm:block" />
                        </div>
                        <div className="mt-0.5 sm:mt-1 flex items-baseline gap-1">
                            <span className="text-lg sm:text-2xl lg:text-3xl font-bold font-mono text-neutral-900 tracking-tight">{allStudents.length}</span>
                            <span className="text-[10px] sm:text-xs text-neutral-500 font-mono">/ {totalStudentQuota || '-'}</span>
                        </div>
                        <p className="hidden sm:block text-[11px] text-neutral-400 mt-0.5">Keterisian kuota penempatan bidang</p>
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

            {/* SEARCH TOOLBAR, FILTER SEMESTER, & TOMBOL MOBILE: FLUSH EDGE-TO-EDGE */}
            <div className="-mx-3.5 sm:-mx-6 lg:-mx-7 2xl:-mx-9 px-3.5 sm:px-6 lg:px-7 2xl:px-9 border-b border-neutral-200/80 bg-white py-2 sm:py-2.5 flex flex-wrap items-center justify-between gap-2 !mt-0">
                <div className="relative flex-1 min-w-[180px] sm:max-w-md flex items-center">
                    <Search className="h-3.5 w-3.5 text-neutral-400 shrink-0 pointer-events-none" />
                    <input
                        type="text"
                        placeholder="Cari bidang, kode, atau kompetensi..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full h-9 sm:h-8 pl-2.5 pr-3 text-base sm:text-xs bg-transparent border-0 focus:outline-none text-neutral-900 placeholder:text-neutral-400"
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

                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    <div className="flex items-center gap-1.5">
                        <History className="h-3.5 w-3.5 text-neutral-400 hidden sm:block" />
                        <select
                            value={selectedSemesterView}
                            onChange={(e) => setSelectedSemesterView(e.target.value)}
                            aria-label="Riwayat pengelolaan per semester"
                            className="h-9 sm:h-8 px-2.5 rounded-lg border border-neutral-200 bg-white text-base sm:text-xs font-medium text-neutral-700 focus:border-[#D6001C] focus:outline-none cursor-pointer"
                        >
                            <option value="active">Data Aktif Saat Ini</option>
                            {semesterFilterOptions.map((sem) => (
                                <option key={sem} value={sem}>
                                    Arsip: {sem}
                                </option>
                            ))}
                        </select>
                    </div>

                    {isAdmin && missingOfficialPresets.length > 0 && (
                        <button
                            type="button"
                            disabled={isSeedingPresets}
                            onClick={handleSeedOfficialPresets}
                            className="md:hidden inline-flex items-center justify-center gap-1 h-9 px-2.5 bg-white hover:bg-neutral-50 text-neutral-800 font-semibold text-[11px] rounded-lg border border-neutral-300 transition-all cursor-pointer shrink-0"
                        >
                            <Sparkles className="h-3.5 w-3.5 text-[#D6001C]" />
                            <span>9 Bidang ({missingOfficialPresets.length})</span>
                        </button>
                    )}

                    {isAdmin && (
                        <button
                            type="button"
                            onClick={handleOpenRestoreModal}
                            className="md:hidden inline-flex items-center justify-center gap-1.5 h-9 px-2.5 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 font-semibold text-[11px] rounded-lg border border-neutral-200/90 transition-all cursor-pointer active:scale-95 shrink-0"
                            title="Pulihkan Bidang Terhapus"
                        >
                            <RotateCcw className="h-3.5 w-3.5 text-neutral-600" />
                            <span>Pulihkan</span>
                            {trashedSubjects.length > 0 && (
                                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold bg-[#A30015] text-white">
                                    {trashedSubjects.length}
                                </span>
                            )}
                        </button>
                    )}
                </div>
            </div>

            {selectedSemesterView !== 'active' && (
                <div className="-mx-3.5 sm:-mx-6 lg:-mx-7 2xl:-mx-9 px-3.5 sm:px-6 lg:px-7 2xl:px-9 py-2 border-b border-neutral-200 bg-neutral-50 flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-700 !mt-0">
                    <span>
                        Menampilkan riwayat pengelolaan bidang periode <strong className="text-neutral-900">{selectedSemesterView}</strong>.
                    </span>
                    <button
                        type="button"
                        onClick={() => setSelectedSemesterView('active')}
                        className="text-xs font-semibold text-[#D6001C] hover:underline cursor-pointer"
                    >
                        Kembali ke Data Aktif
                    </button>
                </div>
            )}

            {/* 1. DESKTOP VIEW: SEAMLESS MASTER TABLE (Edge-to-Edge without boxed card) */}
            <div className="hidden md:block -mx-4 sm:-mx-6 lg:-mx-7 2xl:-mx-9 overflow-x-auto border-b border-neutral-200/80 bg-white !mt-0">
                <table className="w-full text-left border-collapse text-xs">
                    <thead>
                        <tr className="border-b border-neutral-200 text-xs font-bold text-neutral-500 uppercase tracking-wider bg-neutral-50/70">
                            <th className="py-3.5 lg:py-4 pl-4 sm:pl-6 lg:pl-7 2xl:pl-9 pr-3.5 w-28">Kode</th>
                            <th className="py-3.5 lg:py-4 px-3 lg:px-4">Nama Bidang &amp; Deskripsi</th>
                            <th className="py-3.5 lg:py-4 px-3 lg:px-4 w-72">Pengampu (Rabu &amp; Kamis)</th>
                            <th className="py-3.5 lg:py-4 px-3 lg:px-4 w-48 text-center">Kuota Siswa &amp; Modul</th>
                            <th className="py-3.5 lg:py-4 pr-4 sm:pr-6 lg:pr-7 2xl:pr-9 pl-3.5 w-28 text-right">Aksi</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-200/70">
                            {isLoading ? (
                                <tr>
                                    <td colSpan={5} className="py-12 text-center text-neutral-400">
                                        <div className="flex items-center justify-center gap-2">
                                            <Loader2 className="h-4 w-4 animate-spin text-red-600" />
                                            <span>Memuat data bidang...</span>
                                        </div>
                                    </td>
                                </tr>
                            ) : subjects.length === 0 ? (
                                <tr>
                                    <td colSpan={5} className="py-14 text-center">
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
                                    <td colSpan={5} className="py-12 text-center text-neutral-400">
                                        Tidak ada bidang yang sesuai dengan pencarian.
                                    </td>
                                </tr>
                            ) : (
                                filteredSubjects.map((subject) => {
                                    const isSelected =
                                        (drawerState.isOpen && drawerState.subjectId === subject.id) ||
                                        profileSubjectId === subject.id;
                                    const {
                                        internalMentors,
                                        industryMentors,
                                        studentCount,
                                        quota,
                                        materialCount,
                                        targetKompetensi,
                                        snapshotMissing,
                                    } = resolveEffectiveDisplay(subject);
                                    const isQuotaFull = quota > 0 && studentCount >= quota;

                                    return (
                                        <tr
                                            key={subject.id}
                                            onClick={() => setProfileSubjectId(subject.id)}
                                            className={clsx(
                                                "transition-colors group cursor-pointer",
                                                isSelected
                                                    ? "bg-neutral-100"
                                                    : "hover:bg-neutral-50/80"
                                            )}
                                        >
                                            {/* Kode Bidang */}
                                            <td className="py-3.5 lg:py-4.5 pl-4 sm:pl-6 lg:pl-7 2xl:pl-9 pr-3.5 align-middle">
                                                <span className="font-mono text-xs lg:text-[13px] font-bold px-2.5 py-1 rounded bg-neutral-100 text-neutral-700 border border-neutral-200">
                                                    {subject.code}
                                                </span>
                                            </td>

                                            {/* Nama Bidang, Deskripsi & Target Kompetensi */}
                                            <td className="py-3.5 lg:py-4.5 px-3 lg:px-4 align-middle">
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-2 flex-wrap">
                                                        <h3 className="font-bold text-neutral-900 text-sm lg:text-[15px]">
                                                            {subject.name}
                                                        </h3>
                                                        {snapshotMissing && (
                                                            <span className="text-[10px] font-medium text-neutral-400 italic">
                                                                (Belum diarsipkan)
                                                            </span>
                                                        )}
                                                    </div>
                                                    <p className="text-xs lg:text-[13px] text-neutral-500 line-clamp-1 mt-0.5">
                                                        {subject.description || 'Tidak ada deskripsi'}
                                                    </p>
                                                    {targetKompetensi && (
                                                        <p className="text-[11px] text-neutral-700 line-clamp-1 mt-1">
                                                            <span className="font-semibold text-neutral-900">Target:</span> {targetKompetensi}
                                                        </p>
                                                    )}
                                                </div>
                                            </td>

                                            {/* Pengampu Rabu & Kamis */}
                                            <td className="py-3.5 lg:py-4.5 px-3 lg:px-4 align-middle">
                                                <div className="space-y-1 text-xs">
                                                    <div className="flex items-center gap-1.5 min-w-0">
                                                        <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-neutral-100 text-neutral-700 shrink-0">
                                                            Rabu
                                                        </span>
                                                        <span className={clsx('truncate', internalMentors.length > 0 ? 'font-semibold text-neutral-800' : 'text-neutral-400 italic')}>
                                                            {internalMentors.length > 0 ? internalMentors.join(', ') : 'Belum ada guru internal'}
                                                        </span>
                                                    </div>
                                                    <div className="flex items-center gap-1.5 min-w-0">
                                                        <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-neutral-900 text-white shrink-0">
                                                            Kamis
                                                        </span>
                                                        <span className={clsx('truncate', industryMentors.length > 0 ? 'font-semibold text-neutral-800' : 'text-neutral-400 italic')}>
                                                            {industryMentors.length > 0 ? industryMentors.join(', ') : 'Belum ada mentor industri'}
                                                        </span>
                                                    </div>
                                                </div>
                                            </td>

                                            {/* Siswa, Kuota & Modul */}
                                            <td className="py-3.5 lg:py-4.5 px-3 lg:px-4 align-middle text-center">
                                                <div className="flex items-center justify-center gap-1.5 flex-wrap">
                                                    <span
                                                        className={clsx(
                                                            'font-mono text-xs font-semibold px-2.5 py-1 rounded-full',
                                                            isQuotaFull
                                                                ? 'bg-white text-[#D6001C] border border-red-300'
                                                                : 'bg-neutral-100 text-neutral-700'
                                                        )}
                                                    >
                                                        {studentCount}/{quota} Siswa
                                                    </span>
                                                    <span className="font-mono text-xs font-semibold px-2.5 py-1 rounded-full bg-white border border-neutral-200 text-neutral-700">
                                                        {materialCount} Modul
                                                    </span>
                                                </div>
                                            </td>

                                            {/* Aksi: Profil, Edit & Hapus */}
                                            <td className="py-3.5 lg:py-4.5 pr-4 sm:pr-6 lg:pr-7 2xl:pr-9 pl-3.5 align-middle text-right" onClick={(e) => e.stopPropagation()}>
                                                <div className="flex items-center justify-end gap-1">
                                                    <button
                                                        type="button"
                                                        onClick={() => setProfileSubjectId(subject.id)}
                                                        className="p-1.5 text-neutral-400 hover:text-neutral-900 hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer"
                                                        title="Profil & Riwayat Semester"
                                                    >
                                                        <Eye className="h-4 w-4" />
                                                    </button>
                                                    {isAdmin && (
                                                        <>
                                                            <button
                                                                type="button"
                                                                onClick={(e) => handleOpenEdit(subject, e)}
                                                                className="p-1.5 text-neutral-400 hover:text-neutral-900 hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer"
                                                                title="Edit Bidang"
                                                            >
                                                                <Edit3 className="h-4 w-4" />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={(e) => handlePromptDelete(subject.id, subject.name, e)}
                                                                className="p-1.5 text-neutral-400 hover:text-[#D6001C] hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer"
                                                                title="Hapus Bidang"
                                                            >
                                                                <Trash2 className="h-4 w-4" />
                                                            </button>
                                                        </>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
            </div>

            {/* 2. MOBILE VIEW: COMPACT & NEAT FLAT LIST (No bulky cards) */}
            <div className="md:hidden bg-white border-b border-neutral-200/80 divide-y divide-neutral-100 -mx-3.5 sm:-mx-6 lg:-mx-7 2xl:-mx-9 !mt-0">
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
                        const isSelected =
                            (drawerState.isOpen && drawerState.subjectId === subject.id) ||
                            profileSubjectId === subject.id;
                        const {
                            internalMentors,
                            industryMentors,
                            studentCount,
                            quota,
                            materialCount,
                            targetKompetensi,
                        } = resolveEffectiveDisplay(subject);

                        return (
                            <div
                                key={subject.id}
                                onClick={() => setProfileSubjectId(subject.id)}
                                className={clsx(
                                    "flex items-center justify-between gap-2.5 px-4 py-3 transition-colors cursor-pointer",
                                    isSelected ? "bg-neutral-100" : "bg-white"
                                )}
                            >
                                {/* Left: Distinct Crisp Code Badge */}
                                <span className="font-mono text-[10px] font-bold text-neutral-700 bg-neutral-100 border border-neutral-200/80 px-2 py-1 rounded shrink-0 min-w-[44px] text-center">
                                    {subject.code}
                                </span>

                                {/* Center: Compact Subject Info + Kuota & Pengampu */}
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center justify-between gap-1.5">
                                        <h3 className="text-xs font-bold text-neutral-900 truncate">
                                            {subject.name}
                                        </h3>
                                        <span className="font-mono text-[10px] font-medium text-neutral-600 shrink-0">
                                            {studentCount}/{quota} siswa • {materialCount} modul
                                        </span>
                                    </div>
                                    <p className="text-[11px] text-neutral-500 truncate mt-0.5">
                                        {subject.description || 'Tidak ada kurikulum/deskripsi'}
                                    </p>
                                    {targetKompetensi && (
                                        <p className="text-[10px] text-neutral-600 truncate mt-0.5">
                                            Target: {targetKompetensi}
                                        </p>
                                    )}
                                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1 text-[10px] text-neutral-600">
                                        <span className={internalMentors.length > 0 ? 'text-neutral-800 font-medium truncate max-w-[140px]' : 'text-neutral-400 italic'}>
                                            Rabu: {internalMentors[0] || 'Belum diisi'}
                                        </span>
                                        <span className="text-neutral-300">•</span>
                                        <span className={industryMentors.length > 0 ? 'text-[#A30015] font-medium truncate max-w-[140px]' : 'text-neutral-400 italic'}>
                                            Kamis: {industryMentors[0] || 'Belum diisi'}
                                        </span>
                                    </div>
                                </div>

                                {/* Right: Admin & Profile Actions */}
                                <div className="flex items-center gap-0.5 shrink-0 pl-1" onClick={(e) => e.stopPropagation()}>
                                    <button
                                        type="button"
                                        onClick={() => setProfileSubjectId(subject.id)}
                                        className="p-2 text-neutral-500 hover:text-neutral-900 rounded transition-colors cursor-pointer"
                                        title="Profil Bidang"
                                    >
                                        <Eye className="h-4 w-4" />
                                    </button>
                                    {isAdmin && (
                                        <>
                                            <button
                                                type="button"
                                                onClick={(e) => handleOpenEdit(subject, e)}
                                                className="p-2 text-neutral-500 hover:text-neutral-900 rounded transition-colors cursor-pointer"
                                                title="Edit Bidang"
                                            >
                                                <Edit3 className="h-4 w-4" />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={(e) => handlePromptDelete(subject.id, subject.name, e)}
                                                className="p-2 text-neutral-500 hover:text-[#D6001C] rounded transition-colors cursor-pointer"
                                                title="Hapus Bidang"
                                            >
                                                <Trash2 className="h-4 w-4" />
                                            </button>
                                        </>
                                    )}
                                </div>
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
                                <h2 className="text-sm sm:text-base font-bold text-neutral-900 tracking-tight truncate">
                                    {drawerState.mode === 'edit' ? 'Edit Bidang' : 'Tambah Bidang'}
                                </h2>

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
                                    className="flex items-center gap-2 p-3 rounded-xl bg-white border border-red-300 text-[#D6001C] text-xs animate-in fade-in duration-150"
                                >
                                    <AlertCircle className="h-4 w-4 text-[#D6001C] shrink-0" />
                                    <p className="font-semibold">{formError}</p>
                                </div>
                            )}

                            {/* Preset Standar 9 Bidang DTP */}
                            {drawerState.mode === 'add' && (
                                <div>
                                    <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                                        Preset Standar 9 Bidang DTP
                                    </label>
                                    <select
                                        value={
                                            OFFICIAL_DTP_BIDANG_PRESETS.some((p) => p.name === formName)
                                                ? formName
                                                : ''
                                        }
                                        onChange={(e) => handleApplyPreset(e.target.value)}
                                        className="w-full h-10 sm:h-9 px-3 rounded-xl border border-neutral-200 bg-white text-base sm:text-xs font-medium text-neutral-800 focus:border-[#D6001C] focus:outline-none cursor-pointer"
                                    >
                                        <option value="">-- Pilih preset resmi DTP (opsional) --</option>
                                        {OFFICIAL_DTP_BIDANG_PRESETS.map((preset) => {
                                            const exists = subjects.some(
                                                (s) => s.name.trim().toLowerCase() === preset.name.toLowerCase()
                                            );
                                            return (
                                                <option key={preset.code} value={preset.name}>
                                                    {preset.name} ({preset.code}){exists ? ' • Sudah terdaftar' : ''}
                                                </option>
                                            );
                                        })}
                                    </select>
                                </div>
                            )}

                            {/* 1. Kode Bidang & Kuota Maksimal */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                                        Kode Bidang <span className="text-[#D6001C]">*</span>
                                    </label>
                                    <input
                                        type="text"
                                        placeholder="PRG-01"
                                        value={formCode}
                                        onChange={(e) => {
                                            setFormCode(e.target.value.toUpperCase());
                                            if (formError && formError.includes('Kode')) setFormError(null);
                                        }}
                                        className="w-full h-10 sm:h-9 px-3 rounded-xl border border-neutral-200 bg-white text-base sm:text-xs font-bold font-mono text-neutral-900 uppercase tracking-wider focus:border-[#D6001C] focus:outline-none transition-colors"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                                        Kuota Siswa
                                    </label>
                                    <input
                                        type="number"
                                        min={1}
                                        max={200}
                                        value={formQuota}
                                        onChange={(e) => setFormQuota(Math.max(1, Number(e.target.value) || 1))}
                                        className="w-full h-10 sm:h-9 px-3 rounded-xl border border-neutral-200 bg-white text-base sm:text-xs font-mono font-bold text-neutral-900 focus:border-[#D6001C] focus:outline-none transition-colors"
                                    />
                                </div>
                            </div>

                            {/* 2. Nama Bidang */}
                            <div>
                                <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                                    Nama Bidang <span className="text-[#D6001C]">*</span>
                                </label>
                                <input
                                    type="text"
                                    placeholder="Nama bidang"
                                    value={formName}
                                    onChange={(e) => {
                                        setFormName(e.target.value);
                                        if (formError && formError.includes('Nama')) setFormError(null);
                                    }}
                                    className={clsx(
                                        "w-full h-10 sm:h-9 px-3 rounded-xl border bg-white text-base sm:text-xs font-semibold text-neutral-900 focus:outline-none transition-colors",
                                        formError && formError.includes('Nama')
                                            ? "border-red-500 focus:border-red-600"
                                            : "border-neutral-200 focus:border-[#D6001C]"
                                    )}
                                />
                            </div>

                            {/* 3. Deskripsi */}
                            <div>
                                <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                                    Deskripsi
                                </label>
                                <textarea
                                    rows={3}
                                    placeholder="Ringkasan profil keahlian bidang..."
                                    value={formDesc}
                                    onChange={(e) => setFormDesc(e.target.value)}
                                    className="w-full p-3 rounded-xl border border-neutral-200 bg-white text-base sm:text-xs text-neutral-700 leading-relaxed focus:border-[#D6001C] focus:outline-none transition-colors resize-none"
                                />
                            </div>

                            {/* 4. Target Kompetensi */}
                            <div>
                                <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                                    Target Kompetensi Umum
                                </label>
                                <textarea
                                    rows={2}
                                    placeholder="Capaian kompetensi umum lulusan bidang..."
                                    value={formTargetKompetensi}
                                    onChange={(e) => setFormTargetKompetensi(e.target.value)}
                                    className="w-full p-3 rounded-xl border border-neutral-200 bg-white text-base sm:text-xs text-neutral-700 leading-relaxed focus:border-[#D6001C] focus:outline-none transition-colors resize-none"
                                />
                            </div>

                            {/* 5. Pengampu Bidang */}
                            <div className="pt-2 border-t border-neutral-100 space-y-3">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-bold text-neutral-900">
                                        Pengampu Bidang
                                    </span>
                                    <Link
                                        href="/users"
                                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#D6001C] hover:underline shrink-0"
                                    >
                                        <span>Kelola Akun</span>
                                        <ExternalLink className="w-3 h-3" />
                                    </Link>
                                </div>

                                {(
                                    [
                                        {
                                            key: 'internal' as const,
                                            label: 'Guru Internal (Rabu)',
                                            mentors: allMentors.filter(
                                                (m) => m.type !== 'industry' && !String(m.role).toLowerCase().includes('industri')
                                            ),
                                            selectedIds: formInternalMentorIds,
                                        },
                                        {
                                            key: 'industry' as const,
                                            label: 'Mentor Industri (Kamis)',
                                            mentors: allMentors.filter(
                                                (m) => m.type === 'industry' || String(m.role).toLowerCase().includes('industri')
                                            ),
                                            selectedIds: formIndustryMentorIds,
                                        },
                                    ]
                                ).map((group) => (
                                    <div key={group.key} className="space-y-1.5">
                                        <div className="flex items-center justify-between text-[11px]">
                                            <span className="font-semibold text-neutral-700">{group.label}</span>
                                            <span className="font-mono text-neutral-400">
                                                {group.selectedIds.length} dipilih
                                            </span>
                                        </div>

                                        {group.mentors.length === 0 ? (
                                            <p className="text-[11px] text-neutral-400 italic p-2.5 rounded-xl bg-neutral-50 border border-neutral-200/70">
                                                Belum ada akun pengajar.
                                            </p>
                                        ) : (
                                            <div className="max-h-36 overflow-y-auto divide-y divide-neutral-100 rounded-xl border border-neutral-200 bg-white">
                                                {group.mentors.map((mentor) => {
                                                    const isChecked = group.selectedIds.includes(mentor.id);
                                                    const otherBidangName =
                                                        mentor.bidang_id &&
                                                        mentor.bidang_id !== drawerState.subjectId
                                                            ? subjects.find((s) => s.id === mentor.bidang_id)?.name || mentor.subject
                                                            : null;

                                                    return (
                                                        <label
                                                            key={mentor.id}
                                                            className={clsx(
                                                                'flex items-center justify-between gap-2 px-3 py-2 text-xs cursor-pointer transition-colors',
                                                                isChecked ? 'bg-neutral-50' : 'hover:bg-neutral-50/70'
                                                            )}
                                                        >
                                                            <div className="flex items-center gap-2.5 min-w-0">
                                                                <input
                                                                    type="checkbox"
                                                                    checked={isChecked}
                                                                    onChange={() => toggleMentorId(mentor.id, group.key)}
                                                                    className="h-3.5 w-3.5 rounded border-neutral-300 accent-[#D6001C] shrink-0 cursor-pointer"
                                                                />
                                                                <div className="min-w-0">
                                                                    <p className="font-semibold text-neutral-900 truncate">
                                                                        {mentor.name}
                                                                    </p>
                                                                    <p className="text-[10px] text-neutral-500 truncate">
                                                                        {mentor.company || (group.key === 'industry' ? 'Mitra Industri' : 'SMK Telkom')}
                                                                        {otherBidangName ? ` • Saat ini: ${otherBidangName}` : ''}
                                                                    </p>
                                                                </div>
                                                            </div>
                                                            {isChecked && (
                                                                <span className="text-[10px] font-semibold text-emerald-700 bg-white border border-emerald-300 px-1.5 py-0.5 rounded shrink-0">
                                                                    Aktif
                                                                </span>
                                                            )}
                                                        </label>
                                                    );
                                                })}
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>

                            {/* 7. Daftar Siswa & Kuota Penempatan Langsung */}
                            <div className="pt-2 border-t border-neutral-100 space-y-2.5">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-bold text-neutral-900">
                                        Daftar Siswa Bidang
                                    </span>
                                    <span
                                        className={clsx(
                                            'text-[11px] font-mono font-semibold px-2 py-0.5 rounded-full',
                                            formStudentIds.length > formQuota
                                                ? 'bg-white text-[#D6001C] border border-red-300'
                                                : 'bg-neutral-100 text-neutral-700'
                                        )}
                                    >
                                        {formStudentIds.length} / {formQuota} Kuota
                                    </span>
                                </div>

                                <input
                                    type="text"
                                    value={studentSearchInDrawer}
                                    onChange={(e) => setStudentSearchInDrawer(e.target.value)}
                                    placeholder="Cari nama atau kelas siswa..."
                                    className="w-full h-9 px-3 rounded-xl border border-neutral-200 bg-white text-base sm:text-xs text-neutral-800 focus:border-[#D6001C] focus:outline-none"
                                />

                                {allStudents.length === 0 ? (
                                    <p className="text-[11px] text-neutral-400 italic p-2.5 rounded-xl bg-neutral-50 border border-neutral-200/70">
                                        Belum ada akun siswa terdaftar.
                                    </p>
                                ) : (
                                    <div className="max-h-44 overflow-y-auto divide-y divide-neutral-100 rounded-xl border border-neutral-200 bg-white">
                                        {allStudents
                                            .filter((st) => {
                                                const q = studentSearchInDrawer.trim().toLowerCase();
                                                if (!q) return true;
                                                return (
                                                    st.name.toLowerCase().includes(q) ||
                                                    (st.class || '').toLowerCase().includes(q) ||
                                                    (st.identifier || st.username || '').toLowerCase().includes(q)
                                                );
                                            })
                                            .map((student) => {
                                                const isChecked = formStudentIds.includes(student.id);
                                                const otherBidang =
                                                    student.bidang_id && student.bidang_id !== drawerState.subjectId
                                                        ? subjects.find((s) => s.id === student.bidang_id)?.name || student.subject
                                                        : null;
                                                return (
                                                    <label
                                                        key={student.id}
                                                        className={clsx(
                                                            'flex items-center justify-between gap-2 px-3 py-2 text-xs cursor-pointer transition-colors',
                                                            isChecked ? 'bg-neutral-50' : 'hover:bg-neutral-50/70'
                                                        )}
                                                    >
                                                        <div className="flex items-center gap-2.5 min-w-0">
                                                            <input
                                                                type="checkbox"
                                                                checked={isChecked}
                                                                onChange={() => toggleStudentId(student.id)}
                                                                className="h-3.5 w-3.5 rounded border-neutral-300 accent-[#D6001C] shrink-0 cursor-pointer"
                                                            />
                                                            <div className="min-w-0">
                                                                <p className="font-semibold text-neutral-900 truncate">
                                                                    {student.name}
                                                                </p>
                                                                <p className="text-[10px] text-neutral-500 truncate">
                                                                    {student.class || '-'}
                                                                    {otherBidang ? ` • Sebelumnya: ${otherBidang}` : ''}
                                                                </p>
                                                            </div>
                                                        </div>
                                                        {isChecked && (
                                                            <span className="text-[10px] font-semibold text-neutral-800 bg-white border border-neutral-300 px-1.5 py-0.5 rounded shrink-0">
                                                                Terdaftar
                                                            </span>
                                                        )}
                                                    </label>
                                                );
                                            })}
                                    </div>
                                )}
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

            {/* PROFIL BIDANG & RIWAYAT PENGELOLAAN PER SEMESTER */}
            {profileSubject && (() => {
                const live = resolveSubjectMetrics(profileSubject);
                const historyList = semesterSnapshots.filter((h) => h.bidangId === profileSubject.id);
                const fillPercent = live.quota > 0 ? Math.min(100, Math.round((live.studentCount / live.quota) * 100)) : 0;

                return (
                    <div
                        className="fixed inset-0 z-50 flex items-end sm:items-stretch justify-center sm:justify-end bg-black/50 backdrop-blur-2xs animate-in fade-in duration-200"
                        onClick={() => setProfileSubjectId(null)}
                    >
                        <div
                            className="w-full sm:max-w-lg bg-white max-h-[92vh] sm:max-h-full sm:h-full rounded-t-3xl sm:rounded-none shadow-2xl flex flex-col border-t sm:border-t-0 sm:border-l border-neutral-200 overflow-hidden"
                            role="dialog"
                            aria-modal="true"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div className="pt-3 pb-1 md:hidden flex justify-center bg-white shrink-0">
                                <div className="w-12 h-1.5 bg-neutral-300 rounded-full" />
                            </div>

                            <div className="px-4 py-3.5 sm:px-5 sm:py-4 border-b border-neutral-200/80 flex items-start justify-between gap-3 shrink-0">
                                <div className="min-w-0">
                                    <div className="flex items-center gap-2">
                                        <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-neutral-100 text-neutral-800 border border-neutral-200">
                                            {profileSubject.code}
                                        </span>
                                        <span className="text-[11px] font-medium text-neutral-500">
                                            Profil Bidang
                                        </span>
                                    </div>
                                    <h2 className="text-base sm:text-lg font-bold text-neutral-900 mt-1 truncate">
                                        {profileSubject.name}
                                    </h2>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                    {isAdmin && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setProfileSubjectId(null);
                                                handleOpenEdit(profileSubject);
                                            }}
                                            className="h-8 px-3 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-50 text-xs font-semibold text-neutral-800 cursor-pointer"
                                        >
                                            Edit Bidang
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => setProfileSubjectId(null)}
                                        className="p-1.5 text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 rounded-full cursor-pointer"
                                        aria-label="Tutup profil bidang"
                                    >
                                        <X className="h-4 w-4" />
                                    </button>
                                </div>
                            </div>

                            <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-neutral-200/70">
                                {/* Ringkasan Profil & Target Kompetensi */}
                                <div className="p-5 space-y-3">
                                    <p className="text-xs text-neutral-700 leading-relaxed">
                                        {profileSubject.description || 'Belum ada deskripsi bidang.'}
                                    </p>
                                    <div className="text-xs pt-1">
                                        <span className="text-[11px] text-neutral-400 block">Keterisian Kuota</span>
                                        <span className="font-mono font-bold text-neutral-900 mt-0.5 block">
                                            {live.studentCount} / {live.quota} siswa ({fillPercent}%)
                                        </span>
                                    </div>
                                    <div className="w-full h-1.5 rounded-full bg-neutral-100 overflow-hidden">
                                        <div
                                            className={clsx(
                                                'h-full rounded-full transition-all',
                                                fillPercent >= 100 ? 'bg-[#D6001C]' : 'bg-neutral-900'
                                            )}
                                            style={{ width: `${fillPercent}%` }}
                                        />
                                    </div>
                                    {profileSubject.target_kompetensi && (
                                        <div className="pt-1">
                                            <span className="text-[11px] font-semibold text-neutral-500 block">
                                                Target Kompetensi Umum
                                            </span>
                                            <p className="text-xs text-neutral-800 mt-0.5 leading-relaxed">
                                                {profileSubject.target_kompetensi}
                                            </p>
                                        </div>
                                    )}
                                </div>

                                {/* Pengampu Rabu & Kamis */}
                                <div className="p-5 space-y-2.5 text-xs">
                                    <h3 className="text-xs font-bold text-neutral-900 uppercase tracking-wider">
                                        Pengampu Sesi
                                    </h3>
                                    <div className="space-y-1.5">
                                        <div className="flex items-start justify-between gap-3">
                                            <span className="text-neutral-500 shrink-0">Guru Internal (Rabu)</span>
                                            <span className="font-semibold text-neutral-900 text-right">
                                                {live.internalMentors.length > 0 ? live.internalMentors.join(', ') : 'Belum ditetapkan'}
                                            </span>
                                        </div>
                                        <div className="flex items-start justify-between gap-3">
                                            <span className="text-neutral-500 shrink-0">Mentor Industri (Kamis)</span>
                                            <span className="font-semibold text-neutral-900 text-right">
                                                {live.industryMentors.length > 0 ? live.industryMentors.join(', ') : 'Belum ditetapkan'}
                                            </span>
                                        </div>
                                    </div>
                                </div>

                                {/* Daftar Siswa Bidang */}
                                <div className="p-5 space-y-2.5">
                                    <div className="flex items-center justify-between gap-2">
                                        <h3 className="text-xs font-bold text-neutral-900 uppercase tracking-wider">
                                            Daftar Siswa ({live.studentList.length})
                                        </h3>
                                        {isAdmin && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setProfileSubjectId(null);
                                                    handleOpenEdit(profileSubject);
                                                }}
                                                className="text-[11px] font-semibold text-[#D6001C] hover:underline cursor-pointer"
                                            >
                                                Atur Siswa &amp; Kuota
                                            </button>
                                        )}
                                    </div>
                                    {live.studentList.length === 0 ? (
                                        <p className="text-xs text-neutral-400 italic">
                                            Belum ada siswa yang dipetakan ke bidang ini.
                                        </p>
                                    ) : (
                                        <div className="max-h-48 overflow-y-auto divide-y divide-neutral-100 border border-neutral-200 rounded-xl">
                                            {live.studentList.map((st) => (
                                                <div key={st.id} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                                                    <div className="min-w-0">
                                                        <p className="font-semibold text-neutral-900 truncate">{st.name}</p>
                                                        <p className="text-[10px] text-neutral-500">{st.class || '-'}</p>
                                                    </div>
                                                    <span className="text-[10px] font-mono text-neutral-600 shrink-0">
                                                        {st.identifier || st.username || '-'}
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                {/* Riwayat Pengelolaan Per Semester */}
                                <div className="p-5 space-y-3">
                                    <div className="flex items-center justify-between gap-2">
                                        <h3 className="text-xs font-bold text-neutral-900 uppercase tracking-wider">
                                            Riwayat Pengelolaan per Semester
                                        </h3>
                                        {isAdmin && (
                                            <button
                                                type="button"
                                                onClick={() => handleSaveManualSnapshot(profileSubject)}
                                                className="h-7 px-2.5 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-[11px] font-semibold text-neutral-800 cursor-pointer"
                                            >
                                                Simpan Arsip Semester Ini
                                            </button>
                                        )}
                                    </div>
                                    {historyList.length === 0 ? (
                                        <p className="text-xs text-neutral-400 italic">
                                            Belum ada arsip semester tersimpan. Simpan perubahan bidang atau tekan &ldquo;Simpan Arsip Semester Ini&rdquo;.
                                        </p>
                                    ) : (
                                        <div className="divide-y divide-neutral-100 border border-neutral-200 rounded-xl">
                                            {historyList.map((snap) => (
                                                <div key={snap.id} className="p-3 space-y-1 text-xs">
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span className="font-bold text-neutral-900">
                                                            {snap.semesterLabel}
                                                        </span>
                                                        <span className="font-mono text-[11px] text-neutral-600">
                                                            {snap.studentCount}/{snap.quota} siswa
                                                        </span>
                                                    </div>
                                                    <p className="text-[11px] text-neutral-600">
                                                        Rabu: {snap.internalMentors.join(', ') || '-'} • Kamis: {snap.industryMentors.join(', ') || '-'}
                                                    </p>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                );
            })()}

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

            {/* FLOATING ACTION BUTTON (FAB) TAMBAH BIDANG DI MOBILE (di atas dock bawah Admin) */}
            {isAdmin && !drawerState.isOpen && (
                <button
                    type="button"
                    onClick={handleOpenAdd}
                    aria-label="Tambah Bidang Baru"
                    className="md:hidden fixed bottom-22 right-4 z-30 flex items-center gap-2 h-11 px-4 rounded-full bg-[#D6001C] hover:bg-[#B50018] active:scale-95 text-white shadow-xl shadow-red-600/25 transition-all cursor-pointer font-bold text-xs"
                >
                    <Plus className="h-4.5 w-4.5 stroke-[2.5]" />
                    <span>Tambah Bidang</span>
                </button>
            )}
        </div>
    );
}
