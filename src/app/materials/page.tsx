'use client';

import { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import {
    ChevronDown,
    ChevronRight, ChevronLeft, Check, CheckCircle2, X,
    Search,
} from 'lucide-react';
import clsx from 'clsx';
import { Toast, FormNotice } from '@/components/ui/Toast';
import { useSidebar } from '@/components/SidebarContext';
import { MaterialTimelineView, MaterialSessionSlot } from '@/components/features/materials/MaterialTimelineView';
import { MaterialFormDrawer, SessionDateOption } from '@/components/features/materials/MaterialFormDrawer';
import { MaterialDeleteModal } from '@/components/features/materials/MaterialDeleteModal';
import {
    AttachmentDraftItem,
    createEmptyAttachmentDraft,
    validateAttachmentDrafts,
} from '@/components/features/materials/MaterialAttachmentListEditor';
import { materialService } from '@/services/materialService';
import { subjectService } from '@/services/subjectService';
import { authService, authStorage } from '@/services/authService';
import { Material, TeachingDay } from '@/types';
import { SubjectDTO } from '@/types/api';
import { generateMonthOptions } from '@/utils/dateHelpers';

const MONTH_NAMES_ID = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

type SessionSlot = MaterialSessionSlot;

function formatIndonesianDate(dateStr?: string | null): string {
    if (!dateStr) return '-';
    try {
        const parts = String(dateStr).split('T')[0].split('-');
        if (parts.length === 3) {
            const year = parseInt(parts[0], 10);
            const month = parseInt(parts[1], 10) - 1;
            const day = parseInt(parts[2], 10);
            const d = new Date(year, month, day);
            const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
            const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
            const dayName = days[d.getDay()];
            const monthName = months[month];
            return `${dayName}, ${day} ${monthName} ${year}`;
        }
        return String(dateStr);
    } catch {
        return String(dateStr);
    }
}

function parseLocalWeekday(rawDate?: string | null): number {
    if (!rawDate) return -1;
    const datePart = String(rawDate).split('T')[0];
    const parts = datePart.split('-');
    if (parts.length === 3) {
        const y = parseInt(parts[0], 10);
        const m = parseInt(parts[1], 10) - 1;
        const d = parseInt(parts[2], 10);
        const parsed = new Date(y, m, d);
        return isNaN(parsed.getTime()) ? -1 : parsed.getDay();
    }
    const parsed = new Date(rawDate);
    return isNaN(parsed.getTime()) ? -1 : parsed.getDay();
}

function formatSessionDateIso(d: Date): string {
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
}

function buildWedThuDateOptions(
    centerYear: number,
    centerMonth: number,
    extraDate?: string
): SessionDateOption[] {
    const options: SessionDateOption[] = [];
    const seen = new Set<string>();
    const start = new Date(centerYear, centerMonth - 3, 1);
    const end = new Date(centerYear, centerMonth + 4, 0);

    const cur = new Date(start);
    while (cur <= end) {
        const day = cur.getDay();
        if (day === 3 || day === 4) {
            const iso = formatSessionDateIso(cur);
            if (!seen.has(iso)) {
                seen.add(iso);
                options.push({
                    value: iso,
                    label: cur.toLocaleDateString('id-ID', {
                        weekday: 'long',
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                    }),
                    teachingType: day === 4 ? 'Industrial' : 'Internal',
                });
            }
        }
        cur.setDate(cur.getDate() + 1);
    }

    if (extraDate && !seen.has(extraDate)) {
        const day = parseLocalWeekday(extraDate);
        if (day === 3 || day === 4) {
            const parts = extraDate.split('-');
            const parsed = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
            if (!Number.isNaN(parsed.getTime())) {
                options.push({
                    value: extraDate,
                    label: parsed.toLocaleDateString('id-ID', {
                        weekday: 'long',
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                    }),
                    teachingType: day === 4 ? 'Industrial' : 'Internal',
                });
                options.sort((a, b) => a.value.localeCompare(b.value));
            }
        }
    }

    return options;
}

function getNearestWedThuIso(base = new Date()): string {
    const d = new Date(base.getFullYear(), base.getMonth(), base.getDate());
    for (let i = 0; i < 7; i++) {
        const day = d.getDay();
        if (day === 3 || day === 4) return formatSessionDateIso(d);
        d.setDate(d.getDate() + 1);
    }
    return formatSessionDateIso(base);
}

export default function MaterialsPage() {
    const { userRole } = useSidebar();
    const isAdmin = userRole === 'admin';
    const isStudent = userRole === 'student';
    const isTeacher = userRole === 'internal_mentor' || userRole === 'industry_mentor' || isAdmin;
    const defaultTeachingType: 'all' | 'Internal' | 'Industrial' = 'all';

    const [materials, setMaterials] = useState<Material[]>([]);
    const [subjects, setSubjects] = useState<SubjectDTO[]>([]);
    const [currentUser, setCurrentUser] = useState<(import('@/types').AppUserDTO & {
        bidang_kompetensi?: { id_bidang?: string; nama_bidang?: string };
        bidang?: { id_bidang?: string; nama_bidang?: string };
    }) | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    const [selectedFilterSubject, setSelectedFilterSubject] = useState<string>('all');
    const [selectedTeachingType, setSelectedTeachingType] = useState<'all' | 'Internal' | 'Industrial'>(
        defaultTeachingType
    );
    const [searchQuery, setSearchQuery] = useState('');
    const [viewMode, setViewMode] = useState<'roadmap' | 'all'>('roadmap');

    const [selectedYear, setSelectedYear] = useState<number>(() => new Date().getFullYear());
    const [selectedMonth, setSelectedMonth] = useState<number>(() => new Date().getMonth());
    const [isMonthDropdownOpen, setIsMonthDropdownOpen] = useState(false);
    const monthPickerRef = useRef<HTMLDivElement>(null);
    const monthOptions = useMemo(() => generateMonthOptions(12, 3), []);

    useEffect(() => {
        if (!isMonthDropdownOpen) return;
        const handleClickOutside = (event: MouseEvent) => {
            if (monthPickerRef.current && !monthPickerRef.current.contains(event.target as Node)) {
                setIsMonthDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [isMonthDropdownOpen]);

    const [isDrawerOpen, setIsDrawerOpen] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);

    const [formSubjectId, setFormSubjectId] = useState('');
    const [formDate, setFormDate] = useState('');
    const [formTeachingType, setFormTeachingType] = useState<'Internal' | 'Industrial'>('Internal');
    const [formTitle, setFormTitle] = useState('');
    const [formDescription, setFormDescription] = useState('');
    const [formChallenge, setFormChallenge] = useState('');
    const [formAttachments, setFormAttachments] = useState<AttachmentDraftItem[]>(() => [
        createEmptyAttachmentDraft('file'),
    ]);

    const [deleteModal, setDeleteModal] = useState<{ isOpen: boolean; id: string | null; title: string }>({
        isOpen: false,
        id: null,
        title: '',
    });
    const [isDeleting, setIsDeleting] = useState(false);

    const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
    const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);

    const showToast = (message: string, type: 'success' | 'error' = 'success') => {
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        setToast({ message, type });
        toastTimerRef.current = setTimeout(() => setToast(null), 3500);
    };

    useEffect(() => {
        return () => {
            if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        };
    }, []);

    const loadData = useCallback(async () => {
        setIsLoading(true);
        setLoadError(null);
        try {
            let matFailed = false;
            const [mats, subs, user] = await Promise.all([
                materialService.getAll().catch(() => {
                    matFailed = true;
                    return [];
                }),
                subjectService.getAll().catch(() => []),
                authService.getCurrentUser().catch(() => authStorage.getUser()),
            ]);
            setMaterials(mats || []);
            setSubjects(subs || []);
            const activeUser = user || authStorage.getUser();
            if (activeUser) {
                setCurrentUser(activeUser);
            }
            if (subs && subs.length > 0) {
                setFormSubjectId((prev) => prev || subs[0].id);
            }
            if (matFailed) {
                setLoadError('Gagal memuat daftar materi pembelajaran dari server. Periksa koneksi lalu muat ulang.');
            }
        } catch {
            setMaterials([]);
            setLoadError('Gagal memuat daftar materi pembelajaran. Silakan coba lagi.');
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        const cachedUser = authStorage.getUser();
        if (cachedUser) {
            setCurrentUser(cachedUser);
        }
        loadData();
        if (typeof window !== 'undefined' && isTeacher) {
            const params = new URLSearchParams(window.location.search);
            const dateParam = params.get('date');
            if (dateParam) {
                setFormError(null);
                setFormDate(dateParam);
                if (userRole === 'internal_mentor') {
                    setFormTeachingType('Internal');
                } else if (userRole === 'industry_mentor') {
                    setFormTeachingType('Industrial');
                } else {
                    const dayNum = parseLocalWeekday(dateParam);
                    if (dayNum === 4) setFormTeachingType('Industrial');
                    else if (dayNum === 3) setFormTeachingType('Internal');
                }
                setFormTitle('');
                setFormDescription('');
                setFormChallenge('');
                setFormAttachments([createEmptyAttachmentDraft('file')]);
                setIsDrawerOpen(true);
            }
        }
    }, [loadData, isTeacher, userRole]);

    const teacherBidang = useMemo(() => {
        if (isAdmin) return null;

        const userBidangId = currentUser?.bidang_id ? String(currentUser.bidang_id) : '';
        const userBidangName = (
            currentUser?.bidang_kompetensi?.nama_bidang ||
            currentUser?.bidang?.nama_bidang ||
            currentUser?.subject ||
            ''
        ).trim();

        const matched = subjects.find(
            (s) =>
                (userBidangId && String(s.id) === userBidangId) ||
                (userBidangName && s.name && s.name.toLowerCase() === userBidangName.toLowerCase()) ||
                (userBidangName && s.name && s.name.toLowerCase().includes(userBidangName.toLowerCase())) ||
                (userBidangName && s.name && userBidangName.toLowerCase().includes(s.name.toLowerCase()))
        );

        if (matched) return matched;

        if (userBidangName || userBidangId) {
            return {
                id: userBidangId || (subjects[0]?.id ? String(subjects[0].id) : '1'),
                name: userBidangName || 'Bidang Keahlian DTP',
                code: 'DTP',
            };
        }

        if (isStudent) return null;
        return subjects[0] || { id: '1', name: 'Bidang Keahlian DTP', code: 'DTP' };
    }, [currentUser, subjects, isAdmin, isStudent]);

    useEffect(() => {
        if (!isAdmin && teacherBidang) {
            setSelectedFilterSubject(String(teacherBidang.id));
            setFormSubjectId(String(teacherBidang.id));
        }
    }, [teacherBidang, isAdmin]);

    useEffect(() => {
        if (userRole === 'internal_mentor') {
            setFormTeachingType('Internal');
        } else if (userRole === 'industry_mentor') {
            setFormTeachingType('Industrial');
        }
    }, [userRole]);

    const sessionDateOptions = useMemo(
        () => buildWedThuDateOptions(selectedYear, selectedMonth, formDate),
        [selectedYear, selectedMonth, formDate]
    );

    const handleDateChange = (dateVal: string) => {
        setFormDate(dateVal);
        if (!dateVal || !isAdmin) return;
        const dayNum = parseLocalWeekday(dateVal);
        if (dayNum === 4) {
            setFormTeachingType('Industrial');
        } else if (dayNum === 3) {
            setFormTeachingType('Internal');
        }
    };

    const handleTeachingTypeChange = (nextType: 'Internal' | 'Industrial') => {
        setFormTeachingType(nextType);
        if (!isAdmin || !formDate) return;
        const parts = formDate.split('-');
        if (parts.length !== 3) return;
        const current = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
        if (Number.isNaN(current.getTime())) return;
        const day = current.getDay();
        if (nextType === 'Industrial' && day === 3) {
            current.setDate(current.getDate() + 1);
            setFormDate(formatSessionDateIso(current));
        } else if (nextType === 'Internal' && day === 4) {
            current.setDate(current.getDate() - 1);
            setFormDate(formatSessionDateIso(current));
        }
    };

    const handleOpenAdd = (presetDate?: string, presetSubjectId?: string) => {
        setFormError(null);
        let targetSubject = presetSubjectId || (selectedFilterSubject !== 'all' ? selectedFilterSubject : (subjects[0]?.id || ''));
        if (!isAdmin && teacherBidang) {
            targetSubject = String(teacherBidang.id);
        }
        setFormSubjectId(targetSubject);

        const todayIso = formatSessionDateIso(new Date());
        const fallbackFromMonth =
            monthlySessionSlots.find((s) => s.date >= todayIso)?.date ||
            monthlySessionSlots[0]?.date ||
            getNearestWedThuIso();
        const presetDay = parseLocalWeekday(presetDate);
        const initialDate =
            presetDate && (presetDay === 3 || presetDay === 4)
                ? presetDate
                : fallbackFromMonth;
        setFormDate(initialDate);
        handleDateChange(initialDate);

        setFormTitle('');
        setFormDescription('');
        setFormChallenge('');
        setFormAttachments([]);
        setIsDrawerOpen(true);
    };

    const handleCloseDrawer = () => {
        if (isSubmitting) return;
        setIsDrawerOpen(false);
        setFormError(null);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setFormError(null);

        const trimmedTitle = formTitle.trim();
        if (!trimmedTitle) {
            const msg = 'Judul materi pembelajaran wajib diisi';
            setFormError(msg);
            showToast(msg, 'error');
            return;
        }
        if (trimmedTitle.length > 150) {
            const msg = 'Judul materi pembelajaran maksimal 150 karakter';
            setFormError(msg);
            showToast(msg, 'error');
            return;
        }

        if (!formDate) {
            const msg = 'Tanggal sesi pembelajaran wajib dipilih';
            setFormError(msg);
            showToast(msg, 'error');
            return;
        }

        if (isAdmin && !formSubjectId) {
            const msg = 'Bidang keahlian wajib dipilih';
            setFormError(msg);
            showToast(msg, 'error');
            return;
        }

        const { error: attachmentError, attachments } = validateAttachmentDrafts(formAttachments, trimmedTitle, false);
        if (attachmentError) {
            setFormError(attachmentError);
            showToast(attachmentError, 'error');
            return;
        }
        if (attachments.length === 0 && !formDescription.trim() && !formChallenge.trim()) {
            const msg = 'Isi konten teks materi atau sertakan minimal 1 lampiran.';
            setFormError(msg);
            showToast(msg, 'error');
            return;
        }

        const dayNum = parseLocalWeekday(formDate);
        if (dayNum !== 3 && dayNum !== 4) {
            const msg = 'Tanggal sesi KBM hanya dapat dipilih pada hari Rabu atau Kamis';
            setFormError(msg);
            showToast(msg, 'error');
            return;
        }
        const dayOfWeek: TeachingDay = dayNum === 4 ? 'Kamis' : 'Rabu';
        const effectiveSubjectId = (!isAdmin && teacherBidang) ? String(teacherBidang.id) : formSubjectId;
        const subjectObj = subjects.find((s) => String(s.id) === effectiveSubjectId);
        const subjectName = subjectObj?.name || (!isAdmin && teacherBidang?.name) || 'Bidang Keahlian';

        const primaryAtt = attachments[0];
        const primaryUrl = primaryAtt?.mode !== 'file' ? primaryAtt?.url || '' : '';

        setIsSubmitting(true);
        try {
            await materialService.create({
                bidang_id: effectiveSubjectId || undefined,
                isAdmin,
                tanggal_sesi: formDate,
                date: formDate,
                judul_materi: trimmedTitle,
                title: trimmedTitle,
                deskripsi: formDescription.trim(),
                description: formDescription.trim(),
                latihan_challenge: formChallenge.trim() || undefined,
                dayOfWeek,
                type: formTeachingType,
                subject: subjectName,
                attachments,
                ...(primaryAtt
                    ? {
                          tipe_lampiran:
                              primaryAtt.mode === 'file'
                                  ? 'file_berkas'
                                  : primaryAtt.mode === 'video'
                                  ? 'tautan_video'
                                  : 'url_eksternal',
                          nama_lampiran: primaryAtt.nama_lampiran || trimmedTitle,
                          file: primaryAtt.mode === 'file' ? primaryAtt.file : null,
                          url: primaryUrl || undefined,
                          contentUrl: primaryUrl,
                      }
                    : {
                          contentType: 'text' as const,
                          contentUrl: '',
                      }),
            });

            showToast('Materi pembelajaran berhasil disimpan', 'success');
            await loadData();
            handleCloseDrawer();
        } catch (err: unknown) {
            setFormError((err instanceof Error ? err.message : '') || 'Gagal menyimpan materi pembelajaran');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleDelete = async () => {
        if (!deleteModal.id) return;
        setIsDeleting(true);
        try {
            await materialService.delete(deleteModal.id);
            setMaterials((prev) => prev.filter((m) => m.id !== deleteModal.id && m.id_materi !== deleteModal.id));
            setDeleteModal({ isOpen: false, id: null, title: '' });
            showToast('Materi pembelajaran berhasil dihapus', 'success');
        } catch (err: unknown) {
            showToast((err instanceof Error ? err.message : '') || 'Gagal menghapus materi', 'error');
        } finally {
            setIsDeleting(false);
        }
    };

    const filteredMaterials = useMemo(() => {
        let list = materials;

        if (!isAdmin && teacherBidang) {
            const targetId = String(teacherBidang.id);
            const targetName = teacherBidang.name.toLowerCase();
            list = list.filter((m) => {
                const mBidangId = m.bidang_id ? String(m.bidang_id) : '';
                const mSubject = String(m.subject || '').toLowerCase();
                return (
                    (targetId && mBidangId === targetId) ||
                    (targetName && mSubject && mSubject === targetName) ||
                    (targetName && mSubject && mSubject.includes(targetName)) ||
                    (targetName && mSubject && targetName.includes(mSubject))
                );
            });
        } else if (isAdmin && selectedFilterSubject !== 'all') {
            list = list.filter(
                (m) =>
                    m.bidang_id === selectedFilterSubject ||
                    m.subject.toLowerCase() === selectedFilterSubject.toLowerCase()
            );
        }

        if (selectedTeachingType !== 'all') {
            list = list.filter((m) => {
                const dayNum = parseLocalWeekday(m.date || m.tanggal_sesi);
                const isInternalMat = m.type === 'Internal' || m.dayOfWeek === 'Rabu' || dayNum === 3;
                const isIndustryMat = m.type === 'Industrial' || m.dayOfWeek === 'Kamis' || dayNum === 4;
                return selectedTeachingType === 'Internal' ? isInternalMat : isIndustryMat;
            });
        }

        if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase().trim();
            list = list.filter(
                (m) =>
                    m.title.toLowerCase().includes(q) ||
                    (m.description && m.description.toLowerCase().includes(q)) ||
                    m.subject.toLowerCase().includes(q) ||
                    m.teacherName.toLowerCase().includes(q)
            );
        }

        return list;
    }, [materials, selectedFilterSubject, selectedTeachingType, searchQuery, isAdmin, teacherBidang]);

    const activeDaysForFilter = useMemo((): number[] => {
        if (selectedTeachingType === 'Internal') {
            return [3];
        }
        if (selectedTeachingType === 'Industrial') {
            return [4];
        }

        if (isAdmin || userRole === 'internal_mentor' || userRole === 'industry_mentor') {
            return [3, 4];
        }

        const targetBidang = !isAdmin && teacherBidang ? String(teacherBidang.id) : selectedFilterSubject;
        const bidangMaterials = materials.filter(
            (m) =>
                m.bidang_id === targetBidang ||
                m.subject.toLowerCase() === targetBidang.toLowerCase()
        );

        if (bidangMaterials.length > 0) {
            const foundDays = new Set<number>();
            bidangMaterials.forEach((m) => {
                const day = parseLocalWeekday(m.date || m.tanggal_sesi);
                if (day === 3 || day === 4) foundDays.add(day);
                if (m.dayOfWeek === 'Rabu' || m.type === 'Internal') {
                    foundDays.add(3);
                } else if (m.dayOfWeek === 'Kamis' || m.type === 'Industrial') {
                    foundDays.add(4);
                }
            });

            if (foundDays.size > 0) {
                return Array.from(foundDays).sort();
            }
        }

        return [3, 4];
    }, [selectedFilterSubject, selectedTeachingType, materials, userRole, isAdmin, teacherBidang]);

    const monthlySessionSlots = useMemo(() => {
        const dates: { dateStr: string; dayName: 'Rabu' | 'Kamis'; dayNum: number }[] = [];
        const d = new Date(selectedYear, selectedMonth, 1);
        while (d.getMonth() === selectedMonth) {
            const dayNum = d.getDay();
            if (activeDaysForFilter.includes(dayNum)) {
                const yyyy = d.getFullYear();
                const mm = String(d.getMonth() + 1).padStart(2, '0');
                const dd = String(d.getDate()).padStart(2, '0');
                dates.push({
                    dateStr: `${yyyy}-${mm}-${dd}`,
                    dayName: dayNum === 3 ? 'Rabu' : 'Kamis',
                    dayNum,
                });
            }
            d.setDate(d.getDate() + 1);
        }

        const slots: SessionSlot[] = [];
        dates.forEach((dt, idx) => {
            const matchedMaterials = filteredMaterials.filter((m) => {
                const mDate = String(m.date || m.tanggal_sesi || '').split('T')[0];
                return mDate === dt.dateStr;
            });
            slots.push({
                num: idx + 1,
                date: dt.dateStr,
                dayName: dt.dayName,
                formattedDate: formatIndonesianDate(dt.dateStr),
                material: matchedMaterials[0] || null,
                materials: matchedMaterials,
            });
        });

        return slots;
    }, [selectedYear, selectedMonth, filteredMaterials, activeDaysForFilter]);

    const handlePrevMonth = () => {
        if (viewMode === 'all') {
            setViewMode('roadmap');
            return;
        }
        if (selectedMonth === 0) {
            setSelectedMonth(11);
            setSelectedYear((prev) => prev - 1);
        } else {
            setSelectedMonth((prev) => prev - 1);
        }
    };

    const handleNextMonth = () => {
        if (viewMode === 'all') {
            setViewMode('roadmap');
            return;
        }
        if (selectedMonth === 11) {
            setSelectedMonth(0);
            setSelectedYear((prev) => prev + 1);
        } else {
            setSelectedMonth((prev) => prev + 1);
        }
    };

    const handleCurrentMonth = () => {
        const now = new Date();
        setSelectedMonth(now.getMonth());
        setSelectedYear(now.getFullYear());
        setViewMode('roadmap');
        setIsMonthDropdownOpen(false);
    };

    const handleSelectMonthCode = (code: string) => {
        if (code === 'all') {
            setViewMode('all');
            setIsMonthDropdownOpen(false);
            return;
        }
        const [yrStr, moStr] = code.split('-');
        const yr = parseInt(yrStr, 10);
        const mo = parseInt(moStr, 10) - 1;
        if (!Number.isNaN(yr) && !Number.isNaN(mo)) {
            setSelectedYear(yr);
            setSelectedMonth(mo);
            setViewMode('roadmap');
        }
        setIsMonthDropdownOpen(false);
    };

    const isCurrentMonthActive =
        viewMode === 'roadmap' &&
        selectedMonth === new Date().getMonth() &&
        selectedYear === new Date().getFullYear();

    const activeMonthCode = `${selectedYear}-${String(selectedMonth + 1).padStart(2, '0')}`;
    const effectiveViewMode: 'roadmap' | 'all' = searchQuery.trim() ? 'all' : viewMode;

    const completedCount = useMemo(
        () => filteredMaterials.filter((m) => m.is_completed_by_me).length,
        [filteredMaterials]
    );

    return (
        <div className="w-full max-w-[1680px] mx-auto space-y-4 pb-28 md:pb-16">
            <Toast
                message={toast?.message ?? null}
                variant={toast?.type}
                onClose={() => setToast(null)}
            />

            {loadError && (
                <FormNotice
                    variant="error"
                    onClose={() => setLoadError(null)}
                    action={
                        <button
                            type="button"
                            onClick={loadData}
                            className="text-xs font-bold text-[#D6001C] hover:underline cursor-pointer"
                        >
                            Muat Ulang
                        </button>
                    }
                >
                    {loadError}
                </FormNotice>
            )}

            <div className={`hidden md:flex items-center justify-between gap-4 pt-1 ${!isStudent ? 'lg:hidden' : (!teacherBidang && filteredMaterials.length === 0 ? 'lg:hidden' : '')}`}>
                <div>
                    <div className="flex items-center gap-2.5 flex-wrap">
                        <h1 className="lg:hidden text-2xl lg:text-3xl font-extrabold text-neutral-900 tracking-tight whitespace-nowrap">
                            {isStudent ? 'Materi Pembelajaran DTP' : 'Kelola Materi Pembelajaran'}
                        </h1>
                        {isStudent && teacherBidang && (
                            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-neutral-100 text-neutral-700 whitespace-nowrap shrink-0">
                                Bidang: {teacherBidang.name}
                            </span>
                        )}
                    </div>
                </div>

                {isStudent && filteredMaterials.length > 0 && (
                    <div className="flex items-center gap-3 shrink-0">
                        <div className="flex items-center gap-1.5 text-xs bg-white border border-neutral-200 rounded-xl px-3 h-9 shadow-2xs whitespace-nowrap shrink-0">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            <span className="text-neutral-500">Selesai:</span>
                            <span className="font-mono font-bold text-neutral-900">
                                {completedCount}/{filteredMaterials.length}
                            </span>
                        </div>
                    </div>
                )}
            </div>

            <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 pb-2.5 border-b border-neutral-200/80">
                <div className="relative flex-1 min-w-0 md:max-w-sm">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-neutral-400 pointer-events-none" />
                    <input
                        type="text"
                        placeholder="Cari materi atau pengajar..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full h-9.5 md:h-9 pl-9 pr-8 text-sm md:text-xs bg-white border border-neutral-200 rounded-xl text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:border-[#D6001C] transition-colors shadow-2xs"
                    />
                    {searchQuery && (
                        <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 p-1.5 rounded-lg cursor-pointer"
                            title="Hapus pencarian"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>
                    )}
                </div>

                <div className="flex flex-wrap items-center justify-between md:justify-end gap-2">
                    {isAdmin && (
                        <select
                            value={selectedFilterSubject}
                            onChange={(e) => setSelectedFilterSubject(e.target.value)}
                            aria-label="Filter bidang materi"
                            className="w-full sm:w-auto h-9.5 md:h-9 pl-3 pr-7 rounded-xl border border-neutral-200 bg-white font-semibold text-xs text-neutral-900 focus:outline-none focus:border-[#D6001C] cursor-pointer sm:max-w-[220px] truncate shadow-2xs"
                        >
                            <option value="all">Semua Bidang ({materials.length})</option>
                            {subjects.map((sub) => {
                                const count = materials.filter(
                                    (m) =>
                                        m.bidang_id === sub.id ||
                                        m.subject.toLowerCase() === sub.name.toLowerCase()
                                ).length;
                                return (
                                    <option key={sub.id} value={sub.id}>
                                        {sub.name} ({count})
                                    </option>
                                );
                            })}
                        </select>
                    )}

                    <div className="flex items-center gap-2 w-full md:w-auto">
                        <div ref={monthPickerRef} className="relative flex-1 md:flex-initial">
                            <div className="flex w-full md:w-auto items-center justify-between bg-white border border-neutral-200 rounded-xl p-0.5 shadow-2xs h-9.5 md:h-9">
                                <button
                                    type="button"
                                    onClick={handlePrevMonth}
                                    className="w-8 h-8 md:w-7 md:h-7 flex items-center justify-center text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer shrink-0"
                                    title="Bulan sebelumnya"
                                >
                                    <ChevronLeft className="w-4 h-4" />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setIsMonthDropdownOpen((prev) => !prev)}
                                    className="flex-1 md:flex-initial inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 md:min-w-[130px] h-8 md:h-7 rounded-lg text-xs font-semibold text-neutral-800 font-mono hover:bg-neutral-50 transition-colors cursor-pointer"
                                    title="Pilih bulan atau lihat semua"
                                >
                                    <span className="truncate">
                                        {effectiveViewMode === 'all'
                                            ? searchQuery.trim()
                                                ? 'Semua Hasil'
                                                : 'Semua Bulan'
                                            : `${MONTH_NAMES_ID[selectedMonth]} ${selectedYear}`}
                                    </span>
                                    <ChevronDown
                                        className={clsx(
                                            'w-3.5 h-3.5 text-neutral-500 transition-transform shrink-0',
                                            isMonthDropdownOpen && 'rotate-180'
                                        )}
                                    />
                                </button>
                                <button
                                    type="button"
                                    onClick={handleNextMonth}
                                    className="w-8 h-8 md:w-7 md:h-7 flex items-center justify-center text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer shrink-0"
                                    title="Bulan berikutnya"
                                >
                                    <ChevronRight className="w-4 h-4" />
                                </button>
                            </div>

                            {isMonthDropdownOpen && (
                                <div className="absolute left-0 sm:left-auto sm:right-0 top-full mt-1.5 w-60 max-h-72 overflow-y-auto bg-white border border-neutral-200 rounded-xl shadow-lg py-1.5 z-40">
                                    <button
                                        type="button"
                                        onClick={() => handleSelectMonthCode('all')}
                                        className={clsx(
                                            'w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer border-b border-neutral-100',
                                            viewMode === 'all'
                                                ? 'bg-neutral-100 text-neutral-900 font-bold'
                                                : 'text-neutral-700 hover:bg-neutral-50 font-medium'
                                        )}
                                    >
                                        <span>Semua Bulan ({materials.length})</span>
                                        {viewMode === 'all' && <Check className="w-3.5 h-3.5 text-[#D6001C]" />}
                                    </button>
                                    {monthOptions.map((m) => {
                                        const isSelected = viewMode === 'roadmap' && m.code === activeMonthCode;
                                        return (
                                            <button
                                                key={m.code}
                                                type="button"
                                                onClick={() => handleSelectMonthCode(m.code)}
                                                className={clsx(
                                                    'w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer',
                                                    isSelected
                                                        ? 'bg-neutral-100 text-neutral-900 font-bold'
                                                        : 'text-neutral-700 hover:bg-neutral-50 font-medium'
                                                )}
                                            >
                                                <span className="truncate">{m.label}</span>
                                                <span className="inline-flex items-center gap-1.5 shrink-0">
                                                    {m.isCurrent && (
                                                        <span className="bg-white text-[#D6001C] border border-red-300 text-[10px] font-semibold px-1.5 py-0.5 rounded-full">
                                                            Bulan Ini
                                                        </span>
                                                    )}
                                                    {isSelected && <Check className="w-3.5 h-3.5 text-[#D6001C]" />}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        {!isCurrentMonthActive && !searchQuery.trim() && (
                            <button
                                type="button"
                                onClick={handleCurrentMonth}
                                className="text-xs font-semibold text-[#D6001C] hover:underline shrink-0 cursor-pointer px-1"
                            >
                                Bulan Ini
                            </button>
                        )}
                    </div>
                </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                    {[
                        { key: 'all' as const, label: 'Semua Sesi' },
                        { key: 'Internal' as const, label: 'Rabu (Internal)' },
                        { key: 'Industrial' as const, label: 'Kamis (Industri)' },
                    ].map((opt) => (
                        <button
                            key={opt.key}
                            type="button"
                            onClick={() => setSelectedTeachingType(opt.key)}
                            className={clsx(
                                'h-8 sm:h-8.5 px-3 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer',
                                selectedTeachingType === opt.key
                                    ? 'bg-neutral-900 text-white'
                                    : 'bg-white border border-neutral-200 text-neutral-600 hover:text-neutral-900 hover:bg-neutral-50'
                            )}
                        >
                            {opt.label}
                        </button>
                    ))}
                </div>
            </div>

            <div className="pt-0.5">
                <MaterialTimelineView
                    isLoading={isLoading}
                    viewMode={effectiveViewMode}
                    monthlySessionSlots={monthlySessionSlots}
                    filteredMaterials={filteredMaterials}
                    searchQuery={searchQuery}
                    isTeacher={isTeacher}
                    isAdmin={isAdmin}
                    isStudent={isStudent}
                    selectedFilterSubject={selectedFilterSubject}
                    formatDate={formatIndonesianDate}
                    onOpenAdd={handleOpenAdd}
                    onOpenDelete={(id, title) =>
                        setDeleteModal({
                            isOpen: true,
                            id,
                            title,
                        })
                    }
                />
            </div>

            <MaterialFormDrawer
                isOpen={isDrawerOpen}
                isAdmin={isAdmin}
                userRole={userRole}
                teacherBidang={teacherBidang || undefined}
                subjects={subjects}
                formSubjectId={formSubjectId}
                setFormSubjectId={setFormSubjectId}
                formDate={formDate}
                onDateChange={handleDateChange}
                sessionDateOptions={sessionDateOptions}
                formTeachingType={formTeachingType}
                onTeachingTypeChange={handleTeachingTypeChange}
                formTitle={formTitle}
                setFormTitle={setFormTitle}
                formDescription={formDescription}
                setFormDescription={setFormDescription}
                formChallenge={formChallenge}
                setFormChallenge={setFormChallenge}
                formAttachments={formAttachments}
                setFormAttachments={setFormAttachments}
                formError={formError}
                setFormError={setFormError}
                isSubmitting={isSubmitting}
                onClose={handleCloseDrawer}
                onSubmit={handleSubmit}
            />

            <MaterialDeleteModal
                isOpen={deleteModal.isOpen}
                title={deleteModal.title}
                isDeleting={isDeleting}
                onClose={() => setDeleteModal({ isOpen: false, id: null, title: '' })}
                onConfirm={handleDelete}
            />
        </div>
    );
}
