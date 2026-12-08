'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
    AlertCircle,
    BookOpen,
    CheckCircle2,
    ChevronRight,
    ClipboardCheck,
    FileText,
    Loader2,
    MessageSquareText,
    Plus,
    Users,
    Video,
} from 'lucide-react';
import { authService } from '@/services/authService';
import { authStorage } from '@/services/apiClient';
import { materialService } from '@/services/materialService';
import { journalService } from '@/services/journalService';
import { studentService } from '@/services/studentService';
import { subjectService } from '@/services/subjectService';
import { logbookService, LogbookEntryDTO } from '@/services/logbookService';
import { sesiBelajarService, SesiKelasStatus } from '@/services/sesiBelajarService';
import { AppUserDTO, JournalEntry, Material, Student, SubjectDTO } from '@/types';
import { getAcademicYearOptions, matchesAcademicPeriodDate } from '@/utils/dateHelpers';
import {
    MONTH_NAMES_ID,
    buildMentorTodoItems,
    computeClassComprehension,
    computeMentorAttendanceSummary,
    findLatestPartnerJournal,
    formatJournalDateId,
    getJournalWeekday,
    getMonthlyWeekdaySlots,
    matchesMentorBidang,
    prioritizeStudentsForMentor,
} from './mentor/mentorDashboardHelpers';
import { MentorCheckInModal } from './mentor/MentorCheckInModal';
import { MentorDashboardShell } from './mentor/MentorDashboardShellHeader';
import { MentorHeroBanner } from './mentor/MentorHeroBanner';
import { MentorPrioritizedStudentsCard } from './mentor/MentorPrioritizedStudentsCard';

interface InternalDashboardUser extends AppUserDTO {
    bidang?: { nama_bidang?: string };
    bidang_kompetensi?: { nama_bidang?: string };
}

export const InternalMentorDashboard: React.FC = () => {
    const [user, setUser] = useState<InternalDashboardUser | null>(null);
    const [loading, setLoading] = useState(true);

    const [materials, setMaterials] = useState<Material[]>([]);
    const [journals, setJournals] = useState<JournalEntry[]>([]);
    const [students, setStudents] = useState<Student[]>([]);
    const [subjects, setSubjects] = useState<SubjectDTO[]>([]);
    const [logbooks, setLogbooks] = useState<LogbookEntryDTO[]>([]);
    const [sesiStatus, setSesiStatus] = useState<SesiKelasStatus>({
        is_active: false,
        sudah_check_in: false,
    });
    const [isCheckingIn, setIsCheckingIn] = useState(false);
    const [showCheckInModal, setShowCheckInModal] = useState(false);
    const [checkInError, setCheckInError] = useState<string | null>(null);
    const [selectedMaterialId, setSelectedMaterialId] = useState<string>('');
    const [selectedAcademicYear, setSelectedAcademicYear] = useState<string>('all');
    const [selectedSemester, setSelectedSemester] = useState<'all' | 'ganjil' | 'genap'>('all');

    const now = useMemo(() => new Date(), []);
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();
    const isWednesday = now.getDay() === 3;

    const todayIso = useMemo(() => {
        const y = now.getFullYear();
        const m = String(now.getMonth() + 1).padStart(2, '0');
        const d = String(now.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }, [now]);

    useEffect(() => {
        let isMounted = true;

        async function loadDashboardData() {
            setLoading(true);
            try {
                const currentUser =
                    (await authService.getCurrentUser().catch(() => null)) || authStorage.getUser();
                if (currentUser && isMounted) setUser(currentUser as InternalDashboardUser);

                const [mList, jList, sList, subList, lbList, sStatus] = await Promise.all([
                    materialService.getAll().catch(() => []),
                    journalService.getAll().catch(() => []),
                    studentService.getAll().catch(() => []),
                    subjectService.getAll().catch(() => []),
                    logbookService.getAll().catch(() => []),
                    sesiBelajarService.statusHariIni().catch(() => ({
                        is_active: false,
                        sudah_check_in: false,
                    })),
                ]);

                if (!isMounted) return;

                setMaterials(mList || []);
                setJournals(jList || []);
                setStudents(sList || []);
                setSubjects(subList || []);
                setLogbooks(lbList || []);
                setSesiStatus(sStatus || { is_active: false, sudah_check_in: false });
            } finally {
                if (isMounted) setLoading(false);
            }
        }

        loadDashboardData();
        return () => {
            isMounted = false;
        };
    }, []);

    const mentorName = user?.nama_lengkap || user?.name || 'Pengajar Internal';
    const rawUserBidangName =
        user?.bidang?.nama_bidang || user?.bidang_kompetensi?.nama_bidang || user?.subject || '';
    const mentorBidangObj = subjects.find(
        (s) =>
            (user?.bidang_id && String(s.id) === String(user.bidang_id)) ||
            (rawUserBidangName && s.name.toLowerCase() === rawUserBidangName.toLowerCase())
    );
    const mentorBidangId = mentorBidangObj?.id || user?.bidang_id;
    const mentorBidang = mentorBidangObj?.name || rawUserBidangName || 'Bidang Keahlian DTP';

    // Slot Rabu pada bulan aktif khusus bidang mentor ini
    const wednesdaySlots = useMemo(
        () =>
            getMonthlyWeekdaySlots({
                year: currentYear,
                month: currentMonth,
                targetWeekday: 3,
                todayIso,
                materials,
                journals,
                mentorBidangId,
                mentorBidangName: mentorBidang,
            }),
        [currentYear, currentMonth, todayIso, materials, journals, mentorBidangId, mentorBidang]
    );

    const availableAcademicYears = useMemo(
        () =>
            getAcademicYearOptions([
                ...journals.map((j) => j.waktu_mulai || j.date),
                ...materials.map((m) => m.date || m.tanggal_sesi),
            ]),
        [journals, materials]
    );

    const internalJournals = useMemo(
        () =>
            journals.filter((j) => {
                if (!matchesAcademicPeriodDate(j.waktu_mulai || j.date, selectedAcademicYear, selectedSemester)) {
                    return false;
                }
                const sameTrack = matchesMentorBidang(j.subjectId, j.subject, mentorBidangId, mentorBidang);
                const isOwn = user?.id_user && j.mentorId && String(j.mentorId) === String(user.id_user);
                const weekday = getJournalWeekday(j);
                return (sameTrack || isOwn) && (weekday === 3 || weekday === null || Boolean(isOwn));
            }),
        [journals, selectedAcademicYear, selectedSemester, mentorBidangId, mentorBidang, user]
    );

    const latestIndustryJournal = useMemo(() => {
        return findLatestPartnerJournal({
            journals: journals.filter((j) =>
                matchesAcademicPeriodDate(j.waktu_mulai || j.date, selectedAcademicYear, selectedSemester)
            ),
            isIndustryMentor: false,
            mentorBidangId,
            mentorBidangName: mentorBidang,
            currentUserId: user?.id_user ? String(user.id_user) : null,
        });
    }, [journals, selectedAcademicYear, selectedSemester, mentorBidangId, mentorBidang, user]);

    const completedSessionsCount = useMemo(() => {
        const completedFromSlots = wednesdaySlots.filter((s) => s.isCompleted).length;
        const completedFromJournals = internalJournals.filter(
            (j) =>
                (j.status_sesi === 'selesai' || Boolean(j.waktu_selesai)) &&
                (j.date || j.waktu_mulai || '').startsWith(
                    `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}`
                )
        ).length;
        return Math.min(wednesdaySlots.length, Math.max(completedFromSlots, completedFromJournals));
    }, [wednesdaySlots, internalJournals, currentYear, currentMonth]);

    const upcomingWednesdaySlot = useMemo(() => {
        const todaySlot = wednesdaySlots.find((s) => s.isToday);
        if (todaySlot) return todaySlot;
        const futureSlot = wednesdaySlots.find((s) => s.dateIso >= todayIso);
        return futureSlot || wednesdaySlots[0] || null;
    }, [wednesdaySlots, todayIso]);

    // Siswa strictly sesuai bidang pengajar (tanpa fallback mengambil siswa bidang lain)
    const mentorStudents = useMemo(() => {
        const scoped = students.filter((s) =>
            matchesMentorBidang(s.bidang_id, s.subject, mentorBidangId, mentorBidang)
        );
        return scoped;
    }, [students, mentorBidangId, mentorBidang]);

    const mentorStudentIds = useMemo(
        () => new Set(mentorStudents.map((s) => String(s.id_user || s.id))),
        [mentorStudents]
    );

    const prioritizedStudents = useMemo(
        () => prioritizeStudentsForMentor(mentorStudents),
        [mentorStudents]
    );

    const attentionCount = useMemo(
        () => prioritizedStudents.filter((i) => i.priority === 'attention').length,
        [prioritizedStudents]
    );
    const fastCount = useMemo(
        () => prioritizedStudents.filter((i) => i.priority === 'fast').length,
        [prioritizedStudents]
    );
    const middleCount = useMemo(
        () => prioritizedStudents.filter((i) => i.priority === 'middle').length,
        [prioritizedStudents]
    );

    const internalMaterials = useMemo(() => {
        return materials.filter((m) => {
            if (!matchesAcademicPeriodDate(m.date || m.tanggal_sesi, selectedAcademicYear, selectedSemester)) {
                return false;
            }
            const sameBidang = matchesMentorBidang(m.bidang_id, m.subject, mentorBidangId, mentorBidang);
            const isOwn = user?.id_user && m.pembuat_id && String(m.pembuat_id) === String(user.id_user);
            const isInternal = m.type === 'Internal' || m.dayOfWeek === 'Rabu' || !m.type;
            return (sameBidang || isOwn) && isInternal;
        });
    }, [materials, selectedAcademicYear, selectedSemester, user, mentorBidangId, mentorBidang]);

    const sessionProgressPercent = useMemo(() => {
        if (!wednesdaySlots.length) return 0;
        return Math.min(100, Math.round((completedSessionsCount / wednesdaySlots.length) * 100));
    }, [completedSessionsCount, wednesdaySlots]);

    const daysUntilUpcoming = useMemo(() => {
        if (!upcomingWednesdaySlot) return null;
        if (upcomingWednesdaySlot.isToday) return 0;
        const target = new Date(upcomingWednesdaySlot.dateIso);
        const current = new Date(todayIso);
        const diffMs = target.getTime() - current.getTime();
        const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
        return diffDays > 0 ? diffDays : null;
    }, [upcomingWednesdaySlot, todayIso]);

    const comprehension = useMemo(
        () =>
            computeClassComprehension(
                internalJournals,
                mentorStudents,
                mentorBidangId,
                mentorBidang,
                user?.id_user || user?.id
            ),
        [internalJournals, mentorStudents, mentorBidangId, mentorBidang, user]
    );

    const attentionLogbookStudents = useMemo(() => {
        const mapByStudent = new Map<string, { student: Student; note: string }>();

        // Sumber 1: logbook mentah dari service bila tersedia untuk role mentor
        logbooks.forEach((lb) => {
            const sid = String(lb.siswa_id || '');
            if (!sid || !mentorStudentIds.has(sid)) return;
            const status = (lb.status_capaian || '').toLowerCase();
            if (status.includes('merah') || status.includes('kendala') || status === 'red') {
                const st = mentorStudents.find((s) => String(s.id_user || s.id) === sid);
                if (st && !mapByStudent.has(sid)) {
                    mapByStudent.set(sid, {
                        student: st,
                        note: lb.ringkasan_aktivitas || lb.kegiatan || 'Membutuhkan arahan praktik',
                    });
                }
            }
        });

        // Sumber 2: metrik logbook.red pada DTO siswa
        mentorStudents.forEach((st) => {
            const sid = String(st.id_user || st.id);
            if ((st.logbook?.red || 0) > 0 && !mapByStudent.has(sid)) {
                mapByStudent.set(sid, {
                    student: st,
                    note: `${st.logbook?.red} catatan logbook bertanda Butuh Arahan`,
                });
            }
        });

        return Array.from(mapByStudent.values()).slice(0, 3);
    }, [logbooks, mentorStudentIds, mentorStudents]);

    const handleCheckInNow = async () => {
        const chosenMaterialId =
            selectedMaterialId || internalMaterials[0]?.id || upcomingWednesdaySlot?.material?.id;
        const chosenMaterial =
            materials.find((m) => String(m.id || m.id_materi) === String(chosenMaterialId)) ||
            upcomingWednesdaySlot?.material;

        setCheckInError(null);
        try {
            setIsCheckingIn(true);
            await sesiBelajarService.checkIn({
                bidang_id: mentorBidangId ?? undefined,
                materi_id: chosenMaterialId,
                force: true,
            });
            const updated = await sesiBelajarService.statusHariIni();
            setSesiStatus({
                ...updated,
                is_active: true,
                sudah_check_in: true,
                materi_id: chosenMaterialId,
                materi: chosenMaterial ? { judul_materi: chosenMaterial.title } : undefined,
                waktu_mulai: updated.waktu_mulai || '13:00 WIB',
            });
            setShowCheckInModal(false);
        } catch (err: unknown) {
            setCheckInError(
                (err instanceof Error ? err.message : '') ||
                    'Gagal memulai sesi kelas. Periksa koneksi atau coba beberapa saat lagi.'
            );
        } finally {
            setIsCheckingIn(false);
        }
    };

    const activeSessionMateriTitle = useMemo(() => {
        if (sesiStatus.materi?.judul_materi) return sesiStatus.materi.judul_materi;
        if (sesiStatus.data?.materi?.judul_materi) return sesiStatus.data.materi.judul_materi;
        if (sesiStatus.materi_id) {
            const found = materials.find(
                (m) => String(m.id || m.id_materi) === String(sesiStatus.materi_id)
            );
            if (found) return found.title;
        }
        return (
            upcomingWednesdaySlot?.material?.title ||
            internalMaterials[0]?.title ||
            `Pembelajaran Internal • ${mentorBidang}`
        );
    }, [sesiStatus, materials, upcomingWednesdaySlot, internalMaterials, mentorBidang]);

    const attendanceSummary = useMemo(
        () => computeMentorAttendanceSummary(mentorStudents),
        [mentorStudents]
    );

    const mentorTodoItems = useMemo(
        () =>
            buildMentorTodoItems({
                slots: wednesdaySlots,
                todayIso,
                isTeachingDay: isWednesday,
                isSessionCompletedToday: Boolean(sesiStatus.is_completed_today),
                lowAttendanceCount: attendanceSummary.lowCount,
                attentionCount,
            }),
        [wednesdaySlots, todayIso, isWednesday, sesiStatus.is_completed_today, attendanceSummary.lowCount, attentionCount]
    );

    const lastCompletedJournal = useMemo(() => {
        const completed = internalJournals
            .filter((j) => j.status_sesi === 'selesai' || Boolean(j.waktu_selesai))
            .sort(
                (a, b) =>
                    new Date(b.waktu_mulai || b.date || 0).getTime() -
                    new Date(a.waktu_mulai || a.date || 0).getTime()
            );
        if (completed.length > 0) return completed[0];
        const completedSlot = [...wednesdaySlots].reverse().find((s) => s.isCompleted);
        return completedSlot?.journal || null;
    }, [internalJournals, wednesdaySlots]);

    if (loading) {
        return (
            <div className="w-full max-w-[1680px] mx-auto py-24 flex flex-col items-center justify-center gap-3">
                <Loader2 className="w-7 h-7 text-[#D6001C] animate-spin" />
                <p className="text-sm text-neutral-600 font-medium">Memuat dashboard...</p>
            </div>
        );
    }

    return (
        <MentorDashboardShell
            variant="internal"
            mentorName={mentorName}
            mentorAvatar={user?.foto_profil}
            mentorBidang={mentorBidang}
            dayLabel="Rabu"
            isTeachingDay={isWednesday}
            sesiStatus={sesiStatus}
            periodFilter={{
                selectedAcademicYear,
                onAcademicYearChange: setSelectedAcademicYear,
                academicYearOptions: availableAcademicYears,
                selectedSemester,
                onSemesterChange: setSelectedSemester,
            }}
            commandTitle={
                sesiStatus.is_active || sesiStatus.sudah_check_in
                    ? activeSessionMateriTitle
                    : upcomingWednesdaySlot?.material?.title || 'Persiapan Sesi Rabu'
            }
            contextNote={
                attentionCount > 0
                    ? `${attentionCount} siswa butuh pendampingan khusus`
                    : upcomingWednesdaySlot?.material
                    ? 'Materi sesi Rabu sudah siap'
                    : 'Materi Rabu belum diunggah'
            }
            hasUpcomingMaterial={Boolean(upcomingWednesdaySlot?.material)}
            hasAlertDot={attentionCount > 0}
            quickStats={[
                { label: 'Bimbingan', value: attentionCount },
                { label: 'Sesi Rabu', value: `${completedSessionsCount}/${wednesdaySlots.length}` },
                { label: 'Siswa', value: mentorStudents.length },
            ]}
            onOpenCheckIn={() => {
                setCheckInError(null);
                setShowCheckInModal(true);
            }}
        >
            <MentorCheckInModal
                isOpen={showCheckInModal}
                roleLabel="Pengajar Internal"
                mentorName={mentorName}
                mentorBidang={mentorBidang}
                scheduleText="Setiap Rabu • 13:00 - 15:30 WIB"
                materials={internalMaterials}
                selectedMaterialId={selectedMaterialId}
                onSelectMaterialId={setSelectedMaterialId}
                isCheckingIn={isCheckingIn}
                errorMessage={checkInError}
                onClose={() => {
                    setCheckInError(null);
                    setShowCheckInModal(false);
                }}
                onConfirm={handleCheckInNow}
            />

            {/* 2. AGENDA MENGAJAR UTAMA DESKTOP (disembunyikan di mobile karena sudah ada di Floating Command Card) */}
            <div className="hidden md:block">
                <MentorHeroBanner
                    dayUpperLabel="RABU"
                    dayNameLabel="Rabu"
                    isTeachingDay={isWednesday}
                    sesiStatus={sesiStatus}
                    activeSessionTitle={activeSessionMateriTitle}
                    upcomingSlot={upcomingWednesdaySlot}
                    mentorBidang={mentorBidang}
                    daysUntilUpcoming={daysUntilUpcoming}
                    todayIso={todayIso}
                    hasMaterials={internalMaterials.length > 0}
                    attentionCount={attentionCount}
                    statusHighlightText={
                        attentionCount > 0 ? `${attentionCount} Perlu Bimbingan` : undefined
                    }
                    onOpenCheckIn={() => setShowCheckInModal(true)}
                />
            </div>

            {/* 3. RINGKASAN KELAS DESKTOP (pada mobile 3 angka kunci sudah tampil di kartu atas agar ringkas) */}
            <div className="hidden md:grid md:grid-cols-3 gap-4">
                <div className="bg-white rounded-2xl border border-neutral-200 p-4 sm:p-5 shadow-2xs flex flex-col justify-between space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-xs sm:text-sm font-semibold text-neutral-600">
                            Pertemuan {MONTH_NAMES_ID[currentMonth]}
                        </span>
                        <BookOpen className="w-5 h-5 text-[#D6001C] shrink-0" />
                    </div>
                    <div>
                        <div className="text-2xl sm:text-3xl font-bold font-mono text-neutral-900">
                            {completedSessionsCount}{' '}
                            <span className="text-sm sm:text-base font-normal text-neutral-500 font-sans">
                                dari {wednesdaySlots.length} sesi
                            </span>
                        </div>
                        <div className="w-full bg-neutral-100 h-2 rounded-full overflow-hidden mt-2.5">
                            <div
                                className="bg-[#D6001C] h-full rounded-full transition-all duration-500"
                                style={{ width: `${sessionProgressPercent}%` }}
                            />
                        </div>
                        <p className="text-xs text-neutral-600 mt-1.5">
                            {Math.max(0, wednesdaySlots.length - completedSessionsCount) === 0
                                ? 'Semua sesi bulan ini selesai'
                                : `Sisa ${Math.max(0, wednesdaySlots.length - completedSessionsCount)} sesi`}
                        </p>
                    </div>
                </div>

                <Link
                    href="/materials"
                    className="bg-white rounded-2xl border border-neutral-200 hover:border-neutral-300 p-4 sm:p-5 shadow-2xs flex flex-col justify-between space-y-2.5 transition-colors group"
                >
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-xs sm:text-sm font-semibold text-neutral-600">
                            Materi Ajar
                        </span>
                        <FileText className="w-5 h-5 text-blue-600 shrink-0" />
                    </div>
                    <div>
                        <div className="text-2xl sm:text-3xl font-bold font-mono text-neutral-900">
                            {internalMaterials.length}{' '}
                            <span className="text-sm sm:text-base font-normal text-neutral-500 font-sans">
                                modul
                            </span>
                        </div>
                        <p className="text-xs text-neutral-600 mt-2">
                            {upcomingWednesdaySlot?.material
                                ? `Sesi berikutnya: ${upcomingWednesdaySlot.material.title}`
                                : 'Materi sesi berikutnya belum diunggah'}
                        </p>
                    </div>
                </Link>

                <Link
                    href="/jurnal"
                    className="bg-white rounded-2xl border border-neutral-200 hover:border-neutral-300 p-4 sm:p-5 shadow-2xs flex flex-col justify-between space-y-2.5 transition-colors group"
                >
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-xs sm:text-sm font-semibold text-neutral-600">
                            Ketuntasan Kelas
                        </span>
                        <ClipboardCheck className="w-5 h-5 text-emerald-600 shrink-0" />
                    </div>
                    <div>
                        {comprehension.hasRealData ? (
                            <>
                                <div className="text-2xl sm:text-3xl font-bold font-mono text-neutral-900">
                                    {comprehension.tuntasCount}{' '}
                                    <span className="text-sm sm:text-base font-normal text-neutral-500 font-sans">
                                        / {comprehension.totalEvaluated} tuntas
                                    </span>
                                </div>
                                <p className="text-xs text-neutral-600 mt-2">
                                    {comprehension.needHelpCount > 0
                                        ? `${comprehension.needHelpCount} perlu bimbingan`
                                        : 'Semua yang dinilai tuntas'}
                                </p>
                            </>
                        ) : (
                            <>
                                <div className="text-lg sm:text-xl font-bold text-neutral-800">
                                    Belum Dinilai
                                </div>
                                <p className="text-xs text-[#D6001C] font-semibold mt-2 group-hover:underline">
                                    Isi di Jurnal Mengajar
                                </p>
                            </>
                        )}
                    </div>
                </Link>
            </div>

            {/* 4. DUA KOLOM TUGAS PEMBINAAN HARIAN */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
                {/* KOLOM KIRI: KONTEKS PERTEMUAN & MATERI */}
                <div className="lg:col-span-7 space-y-4">
                    {/* Catatan Sesi Terakhir + Jembatan Praktisi Industri */}
                    <div className="bg-white rounded-2xl border border-neutral-200 p-4 sm:p-5 shadow-2xs space-y-3.5">
                        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-neutral-100">
                            <h3 className="text-sm font-bold text-neutral-900">
                                Catatan Pertemuan Terakhir
                            </h3>
                            {lastCompletedJournal && (
                                <Link
                                    href={
                                        lastCompletedJournal.id
                                            ? `/jurnal/history/${lastCompletedJournal.id}`
                                            : '/jurnal/history'
                                    }
                                    className="text-xs font-semibold text-[#D6001C] hover:text-[#B50018] inline-flex items-center gap-0.5 shrink-0"
                                >
                                    <span>Detail Jurnal</span>
                                    <ChevronRight className="w-3.5 h-3.5" />
                                </Link>
                            )}
                        </div>

                        {lastCompletedJournal ? (
                            <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200/80 space-y-1.5">
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                        Sesi Rabu • {formatJournalDateId(lastCompletedJournal)}
                                    </span>
                                    {lastCompletedJournal.attendanceStats && (
                                        <span className="text-xs font-mono font-semibold text-neutral-700">
                                            {lastCompletedJournal.attendanceStats.hadir}/
                                            {lastCompletedJournal.attendanceStats.total} Hadir
                                        </span>
                                    )}
                                </div>
                                <p className="text-sm font-bold text-neutral-900">
                                    {lastCompletedJournal.topic || `Pertemuan ${mentorBidang}`}
                                </p>
                                {(lastCompletedJournal.ringkasan_jurnal || lastCompletedJournal.notes) && (
                                    <p className="text-xs text-neutral-700 leading-relaxed bg-white p-2.5 rounded-lg border border-neutral-200/70">
                                        {lastCompletedJournal.ringkasan_jurnal || lastCompletedJournal.notes}
                                    </p>
                                )}
                            </div>
                        ) : (
                            <p className="text-xs text-neutral-600 py-2">
                                Belum ada catatan sesi Rabu bulan ini.
                            </p>
                        )}

                        {latestIndustryJournal && (
                            <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200 space-y-1">
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-neutral-900">
                                        <MessageSquareText className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                                        Catatan Industri ({formatJournalDateId(latestIndustryJournal)})
                                    </span>
                                    <span className="text-xs text-neutral-600 font-medium">
                                        {latestIndustryJournal.mentorName}
                                    </span>
                                </div>
                                <p className="text-xs font-semibold text-neutral-900">
                                    {latestIndustryJournal.topic}
                                </p>
                                {(latestIndustryJournal.ringkasan_jurnal || latestIndustryJournal.notes) && (
                                    <p className="text-xs text-neutral-700 leading-relaxed">
                                        {latestIndustryJournal.ringkasan_jurnal || latestIndustryJournal.notes}
                                    </p>
                                )}
                                {latestIndustryJournal.rekomendasi_berikutnya && (
                                    <p className="text-xs text-neutral-800 bg-white px-2.5 py-1.5 rounded-lg border border-neutral-200 mt-1">
                                        <span className="font-semibold">Rekomendasi:</span> {latestIndustryJournal.rekomendasi_berikutnya}
                                    </p>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Daftar Materi Pembelajaran */}
                    <div className="bg-white rounded-2xl border border-neutral-200 p-4 sm:p-5 shadow-2xs space-y-3">
                        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-neutral-100">
                            <h3 className="text-sm font-bold text-neutral-900">
                                Materi Ajar ({internalMaterials.length})
                            </h3>
                            <Link
                                href="/materials"
                                className="text-xs font-semibold text-[#D6001C] hover:text-[#B50018] inline-flex items-center gap-0.5 shrink-0"
                            >
                                <span>Kelola Materi</span>
                                <ChevronRight className="w-3.5 h-3.5" />
                            </Link>
                        </div>

                        {internalMaterials.length === 0 ? (
                            <div className="py-6 text-center space-y-2">
                                <p className="text-xs text-neutral-600">
                                    Belum ada materi {mentorBidang}.
                                </p>
                                <Link
                                    href="/materials"
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-neutral-900 hover:bg-black text-white text-xs font-semibold"
                                >
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>Unggah Materi</span>
                                </Link>
                            </div>
                        ) : (
                            <div className="space-y-2">
                                {internalMaterials.slice(0, 3).map((mat) => {
                                    const isVideo =
                                        mat.contentType === 'video' ||
                                        mat.contentType === 'tautan_video' ||
                                        (Boolean(mat.contentUrl) && mat.contentUrl.includes('youtu'));
                                    return (
                                        <Link
                                            key={mat.id}
                                            href={`/materials/${mat.id}`}
                                            className="p-3 rounded-xl border border-neutral-200 hover:border-neutral-400 hover:bg-neutral-50 transition-all flex items-center justify-between gap-3 group"
                                        >
                                            <div className="flex items-center gap-3 min-w-0">
                                                {isVideo ? (
                                                    <Video className="w-4 h-4 text-blue-600 shrink-0" />
                                                ) : (
                                                    <FileText className="w-4 h-4 text-[#D6001C] shrink-0" />
                                                )}
                                                <div className="min-w-0">
                                                    <p className="text-xs sm:text-sm font-bold text-neutral-900 group-hover:text-[#D6001C] transition-colors truncate">
                                                        {mat.title}
                                                    </p>
                                                    <p className="text-xs text-neutral-600 mt-0.5">
                                                        Sesi: {mat.date || '-'}
                                                    </p>
                                                </div>
                                            </div>
                                            <ChevronRight className="w-4 h-4 text-neutral-400 group-hover:text-neutral-900 shrink-0" />
                                        </Link>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>

                {/* KOLOM KANAN (prioritas di mobile ketika ada siswa butuh pembinaan): SISWA PRIORITAS & LOGBOOK */}
                <div className="lg:col-span-5 space-y-4 order-first lg:order-none">
                    <MentorPrioritizedStudentsCard
                        title="Prioritas Pendampingan"
                        subtitle={`${mentorStudents.length} siswa`}
                        items={prioritizedStudents}
                        summaryBar={{ fastCount, middleCount, attentionCount }}
                    />

                    {/* Ringkasan Presensi Kelas & To Do List Pengajar */}
                    <div className="bg-white rounded-2xl border border-neutral-200 p-4 sm:p-5 shadow-2xs space-y-3.5">
                        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-neutral-100">
                            <div>
                                <h3 className="text-sm font-bold text-neutral-900">
                                    Agenda &amp; Kehadiran Kelas
                                </h3>
                                <p className="text-xs text-neutral-500 mt-0.5">
                                    {attendanceSummary.avgPercent !== null
                                        ? `Rata hadir kelas: ${attendanceSummary.avgPercent}% (${attendanceSummary.measuredCount} siswa terukur)`
                                        : 'Belum ada data kehadiran siswa'}
                                </p>
                            </div>
                            <Link
                                href="/attendance"
                                className="text-xs font-semibold text-[#D6001C] hover:text-[#B50018] inline-flex items-center gap-0.5 shrink-0"
                            >
                                <span>Presensi</span>
                                <ChevronRight className="w-3.5 h-3.5" />
                            </Link>
                        </div>

                        {mentorTodoItems.length === 0 ? (
                            <p className="text-xs text-neutral-600 py-1">
                                Semua jurnal, materi, dan presensi kelas aman.
                            </p>
                        ) : (
                            <div className="divide-y divide-neutral-100 border-y border-neutral-100">
                                {mentorTodoItems.map((todo) => (
                                    <Link
                                        key={todo.id}
                                        href={todo.href}
                                        className="py-2.5 flex items-center justify-between gap-2.5 hover:bg-neutral-50/70 transition-colors"
                                    >
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <span
                                                className={`w-2 h-2 rounded-full shrink-0 ${
                                                    todo.severity === 'urgent'
                                                        ? 'bg-[#D6001C]'
                                                        : todo.severity === 'warning'
                                                        ? 'bg-amber-500'
                                                        : 'bg-neutral-500'
                                                }`}
                                            />
                                            <div className="min-w-0">
                                                <p className="text-[13px] sm:text-xs font-bold text-neutral-900 truncate">
                                                    {todo.label}
                                                </p>
                                                <p className="text-xs text-neutral-500 truncate">{todo.detail}</p>
                                            </div>
                                        </div>
                                        <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
                                    </Link>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Logbook Siswa yang Membutuhkan Arahan */}
                    <div className="bg-white rounded-2xl border border-neutral-200 p-4 sm:p-5 shadow-2xs space-y-3">
                        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-neutral-100">
                            <h3 className="text-sm font-bold text-neutral-900">
                                Kendala Belajar Siswa
                            </h3>
                            <Users className="w-4 h-4 text-neutral-500 shrink-0" />
                        </div>

                        {attentionLogbookStudents.length === 0 ? (
                            <p className="text-xs text-neutral-600 py-2">
                                Belum ada laporan kendala dari logbook siswa.
                            </p>
                        ) : (
                            <div className="space-y-2">
                                {attentionLogbookStudents.map(({ student, note }) => (
                                    <Link
                                        key={student.id}
                                        href={`/students/${student.id}`}
                                        className="p-3 rounded-xl bg-white border border-neutral-200 hover:border-red-300 transition-colors flex items-start gap-2.5"
                                    >
                                        <AlertCircle className="w-4 h-4 text-[#D6001C] shrink-0 mt-0.5" />
                                        <div className="min-w-0">
                                            <p className="text-xs font-bold text-neutral-900">
                                                {student.name} ({student.class || 'XI DTP'})
                                            </p>
                                            <p className="text-xs text-neutral-700 line-clamp-2 mt-0.5">{note}</p>
                                        </div>
                                    </Link>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </MentorDashboardShell>
    );
};
