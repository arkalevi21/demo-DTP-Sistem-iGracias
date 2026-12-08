'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import clsx from 'clsx';
import {
    Banknote,
    BookOpen,
    CheckCircle2,
    ChevronRight,
    ClipboardCheck,
    ExternalLink,
    FileText,
    FolderKanban,
    Loader2,
    MessageSquareText,
    Plus,
    Video,
} from 'lucide-react';
import { authService } from '@/services/authService';
import { authStorage } from '@/services/apiClient';
import { payrollService } from '@/services/payrollService';
import { materialService } from '@/services/materialService';
import { journalService } from '@/services/journalService';
import { studentService } from '@/services/studentService';
import { subjectService } from '@/services/subjectService';
import { galleryService } from '@/services/galleryService';
import { sesiBelajarService, SesiKelasStatus } from '@/services/sesiBelajarService';
import { AppUserDTO, JournalEntry, Material, PayrollItem, Project, Student, SubjectDTO } from '@/types';
import { getSafeImageUrl } from '@/utils/imageHelper';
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

interface MentorDashboardUser extends AppUserDTO {
    bidang?: { nama_bidang?: string };
    bidang_kompetensi?: { nama_bidang?: string };
}

export const IndustryMentorDashboard: React.FC = () => {
    const [user, setUser] = useState<MentorDashboardUser | null>(null);
    const [loading, setLoading] = useState(true);

    const [payrolls, setPayrolls] = useState<PayrollItem[]>([]);
    const [materials, setMaterials] = useState<Material[]>([]);
    const [journals, setJournals] = useState<JournalEntry[]>([]);
    const [students, setStudents] = useState<Student[]>([]);
    const [subjects, setSubjects] = useState<SubjectDTO[]>([]);
    const [projects, setProjects] = useState<Project[]>([]);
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
    const isThursday = now.getDay() === 4;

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
                if (currentUser && isMounted) setUser(currentUser as MentorDashboardUser);

                const [pList, mList, jList, sList, subList, projList, sStatus] = await Promise.all([
                    payrollService.getPayrollList().catch(() => []),
                    materialService.getAll().catch(() => []),
                    journalService.getAll().catch(() => []),
                    studentService.getAll().catch(() => []),
                    subjectService.getAll().catch(() => []),
                    galleryService.getAll().catch(() => []),
                    sesiBelajarService.statusHariIni().catch(() => ({
                        is_active: false,
                        sudah_check_in: false,
                    })),
                ]);

                if (!isMounted) return;

                setPayrolls(pList || []);
                setMaterials(mList || []);
                setJournals(jList || []);
                setStudents(sList || []);
                setSubjects(subList || []);
                setProjects(projList || []);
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

    const mentorName = user?.nama_lengkap || user?.name || 'Praktisi Industri';
    const rawUserBidangName =
        user?.bidang?.nama_bidang || user?.bidang_kompetensi?.nama_bidang || user?.subject || '';
    const mentorBidangObj = subjects.find(
        (s) =>
            (user?.bidang_id && String(s.id) === String(user.bidang_id)) ||
            (rawUserBidangName && s.name.toLowerCase() === rawUserBidangName.toLowerCase())
    );
    const mentorBidangId = mentorBidangObj?.id || user?.bidang_id;
    const mentorBidang = mentorBidangObj?.name || rawUserBidangName || 'Bidang Keahlian DTP';

    // Payroll Summary
    const latestPayroll = payrolls[0] || null;
    const tarifDasar = Number(latestPayroll?.nominal_tarif_dasar ?? user?.tarif_per_sesi ?? 0);
    const rawHonor = Number(latestPayroll?.total_honor || latestPayroll?.honor || 0);
    const payrollStatus = (latestPayroll?.status || 'pending').toLowerCase();

    // Slot Kamis khusus bidang praktisi ini
    const thursdaySlots = useMemo(
        () =>
            getMonthlyWeekdaySlots({
                year: currentYear,
                month: currentMonth,
                targetWeekday: 4,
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

    const industryJournals = useMemo(
        () =>
            journals.filter((j) => {
                if (!matchesAcademicPeriodDate(j.waktu_mulai || j.date, selectedAcademicYear, selectedSemester)) {
                    return false;
                }
                const sameTrack = matchesMentorBidang(j.subjectId, j.subject, mentorBidangId, mentorBidang);
                const isOwn = user?.id_user && j.mentorId && String(j.mentorId) === String(user.id_user);
                const weekday = getJournalWeekday(j);
                return (sameTrack || isOwn) && (weekday === 4 || weekday === null || Boolean(isOwn));
            }),
        [journals, selectedAcademicYear, selectedSemester, mentorBidangId, mentorBidang, user]
    );

    const latestInternalJournal = useMemo(() => {
        return findLatestPartnerJournal({
            journals: journals.filter((j) =>
                matchesAcademicPeriodDate(j.waktu_mulai || j.date, selectedAcademicYear, selectedSemester)
            ),
            isIndustryMentor: true,
            mentorBidangId,
            mentorBidangName: mentorBidang,
            currentUserId: user?.id_user ? String(user.id_user) : null,
        });
    }, [journals, selectedAcademicYear, selectedSemester, mentorBidangId, mentorBidang, user]);

    const completedSessionsCount = useMemo(() => {
        const fromSlots = thursdaySlots.filter((s) => s.isCompleted).length;
        const fromJournals = industryJournals.filter(
            (j) =>
                (j.status_sesi === 'selesai' || Boolean(j.waktu_selesai)) &&
                (j.date || j.waktu_mulai || '').startsWith(
                    `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}`
                )
        ).length;
        return Math.min(thursdaySlots.length, Math.max(fromSlots, fromJournals));
    }, [thursdaySlots, industryJournals, currentYear, currentMonth]);

    const totalHonor = useMemo(() => {
        return Math.max(rawHonor, completedSessionsCount * tarifDasar);
    }, [rawHonor, completedSessionsCount, tarifDasar]);

    const upcomingThursdaySlot = useMemo(() => {
        const todaySlot = thursdaySlots.find((s) => s.isToday);
        if (todaySlot) return todaySlot;
        const futureSlot = thursdaySlots.find((s) => s.dateIso >= todayIso);
        return futureSlot || thursdaySlots[0] || null;
    }, [thursdaySlots, todayIso]);

    // Siswa strictly sesuai bidang praktisi
    const mentorStudents = useMemo(
        () =>
            students.filter((s) =>
                matchesMentorBidang(s.bidang_id, s.subject, mentorBidangId, mentorBidang)
            ),
        [students, mentorBidangId, mentorBidang]
    );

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

    const industryMaterials = useMemo(() => {
        return materials.filter((m) => {
            if (!matchesAcademicPeriodDate(m.date || m.tanggal_sesi, selectedAcademicYear, selectedSemester)) {
                return false;
            }
            const sameBidang = matchesMentorBidang(m.bidang_id, m.subject, mentorBidangId, mentorBidang);
            const isOwn = user?.id_user && m.pembuat_id && String(m.pembuat_id) === String(user.id_user);
            const isIndustrial = m.type === 'Industrial' || m.dayOfWeek === 'Kamis' || !m.type;
            return (sameBidang || isOwn) && isIndustrial;
        });
    }, [materials, selectedAcademicYear, selectedSemester, user, mentorBidangId, mentorBidang]);

    const sessionProgressPercent = useMemo(() => {
        if (!thursdaySlots.length) return 0;
        return Math.min(100, Math.round((completedSessionsCount / thursdaySlots.length) * 100));
    }, [completedSessionsCount, thursdaySlots]);

    const daysUntilUpcoming = useMemo(() => {
        if (!upcomingThursdaySlot) return null;
        if (upcomingThursdaySlot.isToday) return 0;
        const target = new Date(upcomingThursdaySlot.dateIso);
        const current = new Date(todayIso);
        const diffMs = target.getTime() - current.getTime();
        const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
        return diffDays > 0 ? diffDays : null;
    }, [upcomingThursdaySlot, todayIso]);

    const comprehension = useMemo(
        () =>
            computeClassComprehension(
                industryJournals,
                mentorStudents,
                mentorBidangId,
                mentorBidang,
                user?.id_user || user?.id
            ),
        [industryJournals, mentorStudents, mentorBidangId, mentorBidang, user]
    );

    const scopedProjects = useMemo(() => {
        return projects
            .filter(
                (p) =>
                    matchesMentorBidang(undefined, p.subject, mentorBidangId, mentorBidang) ||
                    (p.studentId && mentorStudentIds.has(String(p.studentId)))
            )
            .slice(0, 3);
    }, [projects, mentorBidangId, mentorBidang, mentorStudentIds]);

    const handleCheckInNow = async () => {
        const chosenMaterialId =
            selectedMaterialId || industryMaterials[0]?.id || upcomingThursdaySlot?.material?.id;
        const chosenMaterial =
            materials.find((m) => String(m.id || m.id_materi) === String(chosenMaterialId)) ||
            upcomingThursdaySlot?.material;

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
            upcomingThursdaySlot?.material?.title ||
            industryMaterials[0]?.title ||
            `Praktik Industri • ${mentorBidang}`
        );
    }, [sesiStatus, materials, upcomingThursdaySlot, industryMaterials, mentorBidang]);

    const attendanceSummary = useMemo(
        () => computeMentorAttendanceSummary(mentorStudents),
        [mentorStudents]
    );

    const mentorTodoItems = useMemo(
        () =>
            buildMentorTodoItems({
                slots: thursdaySlots,
                todayIso,
                isTeachingDay: isThursday,
                isSessionCompletedToday: Boolean(sesiStatus.is_completed_today),
                lowAttendanceCount: attendanceSummary.lowCount,
                attentionCount: prioritizedStudents.filter((p) => p.priority === 'attention').length,
            }),
        [thursdaySlots, todayIso, isThursday, sesiStatus.is_completed_today, attendanceSummary.lowCount, prioritizedStudents]
    );

    const lastCompletedJournal = useMemo(() => {
        const completed = industryJournals
            .filter((j) => j.status_sesi === 'selesai' || Boolean(j.waktu_selesai))
            .sort(
                (a, b) =>
                    new Date(b.waktu_mulai || b.date || 0).getTime() -
                    new Date(a.waktu_mulai || a.date || 0).getTime()
            );
        if (completed.length > 0) return completed[0];
        const completedSlot = [...thursdaySlots].reverse().find((s) => s.isCompleted);
        return completedSlot?.journal || null;
    }, [industryJournals, thursdaySlots]);

    if (loading) {
        return (
            <div className="w-full max-w-[1680px] mx-auto py-24 flex flex-col items-center justify-center gap-3">
                <Loader2 className="w-7 h-7 text-[#D6001C] animate-spin" />
                <p className="text-sm text-neutral-600 font-medium">Memuat dashboard...</p>
            </div>
        );
    }

    const honorBadgeLabel =
        payrollStatus === 'paid' || payrollStatus === 'dibayar'
            ? 'Sudah Dibayar'
            : payrollStatus === 'approved' || payrollStatus === 'diverifikasi' || payrollStatus === 'validated'
            ? 'Disetujui Admin'
            : 'Menunggu Verifikasi';

    return (
        <MentorDashboardShell
            variant="industry"
            mentorName={mentorName}
            mentorAvatar={user?.foto_profil}
            mentorBidang={mentorBidang}
            dayLabel="Kamis"
            isTeachingDay={isThursday}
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
                    : upcomingThursdaySlot?.material?.title || 'Persiapan Praktik Kamis'
            }
            contextNote={
                upcomingThursdaySlot?.material
                    ? `Honor: ${honorBadgeLabel}`
                    : 'Modul Kamis belum diunggah'
            }
            hasUpcomingMaterial={Boolean(upcomingThursdaySlot?.material)}
            hasAlertDot={attentionCount > 0}
            quickStats={[
                { label: 'Praktik', value: `${completedSessionsCount}/${thursdaySlots.length}` },
                {
                    label: 'Honor Bln',
                    value: totalHonor >= 1000000
                        ? `Rp ${(totalHonor / 1000000).toFixed(1).replace('.0', '')}jt`
                        : totalHonor > 0
                        ? `Rp ${Math.round(totalHonor / 1000)}rb`
                        : 'Rp 0',
                },
                { label: 'Karya', value: scopedProjects.length },
            ]}
            onOpenCheckIn={() => {
                setCheckInError(null);
                setShowCheckInModal(true);
            }}
        >
            <MentorCheckInModal
                isOpen={showCheckInModal}
                roleLabel="Praktisi Industri"
                mentorName={mentorName}
                mentorBidang={mentorBidang}
                scheduleText="Setiap Kamis • 13:00 - 15:30 WIB"
                materials={industryMaterials}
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

            {/* 2. AGENDA MENGAJAR UTAMA DESKTOP (di mobile menyatu dengan Floating Command Card agar tidak ganda) */}
            <div className="hidden md:block">
                <MentorHeroBanner
                    dayUpperLabel="KAMIS"
                    dayNameLabel="Kamis"
                    isTeachingDay={isThursday}
                    sesiStatus={sesiStatus}
                    activeSessionTitle={activeSessionMateriTitle}
                    upcomingSlot={upcomingThursdaySlot}
                    mentorBidang={mentorBidang}
                    daysUntilUpcoming={daysUntilUpcoming}
                    todayIso={todayIso}
                    hasMaterials={industryMaterials.length > 0}
                    attentionCount={attentionCount}
                    statusHighlightText={`Honor: ${honorBadgeLabel}`}
                    onOpenCheckIn={() => setShowCheckInModal(true)}
                />
            </div>

            {/* 3. RINGKASAN PRAKTIK & HONOR DESKTOP (pada mobile sudah terwakilkan di kartu atas agar ringkas) */}
            <div className="hidden md:grid md:grid-cols-3 gap-4">
                <div className="bg-white rounded-2xl border border-neutral-200 p-4 sm:p-5 shadow-2xs flex flex-col justify-between space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-xs sm:text-sm font-semibold text-neutral-600">
                            Praktik {MONTH_NAMES_ID[currentMonth]}
                        </span>
                        <BookOpen className="w-5 h-5 text-[#D6001C] shrink-0" />
                    </div>
                    <div>
                        <div className="text-2xl sm:text-3xl font-bold font-mono text-neutral-900">
                            {completedSessionsCount}{' '}
                            <span className="text-sm sm:text-base font-normal text-neutral-500 font-sans">
                                dari {thursdaySlots.length} sesi
                            </span>
                        </div>
                        <div className="w-full bg-neutral-100 h-2 rounded-full overflow-hidden mt-2.5">
                            <div
                                className="bg-[#D6001C] h-full rounded-full transition-all duration-500"
                                style={{ width: `${sessionProgressPercent}%` }}
                            />
                        </div>
                        <p className="text-xs text-neutral-600 mt-1.5">
                            {Math.max(0, thursdaySlots.length - completedSessionsCount) === 0
                                ? 'Semua sesi bulan ini selesai'
                                : `Sisa ${Math.max(0, thursdaySlots.length - completedSessionsCount)} sesi`}
                        </p>
                    </div>
                </div>

                <Link
                    href="/payroll"
                    className="bg-white rounded-2xl border border-neutral-200 hover:border-neutral-300 p-4 sm:p-5 shadow-2xs flex flex-col justify-between space-y-2.5 transition-colors group"
                >
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-xs sm:text-sm font-semibold text-neutral-600">
                            Honor Bulan Ini
                        </span>
                        <Banknote className="w-5 h-5 text-emerald-600 shrink-0" />
                    </div>
                    <div>
                        <div className="text-2xl sm:text-3xl font-bold font-mono text-neutral-900 truncate">
                            Rp {totalHonor.toLocaleString('id-ID')}
                        </div>
                        <div className="flex items-center gap-2 mt-2 flex-wrap">
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-semibold bg-neutral-100 text-neutral-800">
                                <span
                                    className={clsx(
                                        'w-1.5 h-1.5 rounded-full shrink-0',
                                        payrollStatus === 'paid' || payrollStatus === 'dibayar'
                                            ? 'bg-emerald-600'
                                            : payrollStatus === 'approved' || payrollStatus === 'diverifikasi' || payrollStatus === 'validated'
                                            ? 'bg-blue-600'
                                            : 'bg-amber-500'
                                    )}
                                />
                                {honorBadgeLabel}
                            </span>
                            <span className="text-xs text-neutral-600">
                                Rp {tarifDasar.toLocaleString('id-ID')}/sesi
                            </span>
                        </div>
                    </div>
                </Link>

                <Link
                    href="/jurnal"
                    className="bg-white rounded-2xl border border-neutral-200 hover:border-neutral-300 p-4 sm:p-5 shadow-2xs flex flex-col justify-between space-y-2.5 transition-colors group"
                >
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-xs sm:text-sm font-semibold text-neutral-600">
                            Ketuntasan Praktik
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
                                        ? `${comprehension.needHelpCount} perlu arahan`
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

            {/* 4. DUA KOLOM KONTEKS CEPAT PRAKTISI INDUSTRI */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
                {/* KOLOM KIRI: PENGINGAT SESI TERAKHIR & MODUL PRAKTIK */}
                <div className="lg:col-span-7 space-y-4">
                    <div className="bg-white rounded-2xl border border-neutral-200 p-4 sm:p-5 shadow-2xs space-y-3.5">
                        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-neutral-100">
                            <h3 className="text-sm font-bold text-neutral-900">
                                Catatan Sesi Terakhir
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
                            <div className="border-l-2 border-emerald-500 pl-3.5 py-0.5 space-y-1.5">
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                        Sesi Kamis • {formatJournalDateId(lastCompletedJournal)}
                                    </span>
                                    {lastCompletedJournal.attendanceStats && (
                                        <span className="text-xs font-mono font-semibold text-neutral-700">
                                            {lastCompletedJournal.attendanceStats.hadir}/
                                            {lastCompletedJournal.attendanceStats.total} Hadir
                                        </span>
                                    )}
                                </div>
                                <p className="text-sm font-bold text-neutral-900">
                                    {lastCompletedJournal.topic || `Praktik ${mentorBidang}`}
                                </p>
                                {(lastCompletedJournal.ringkasan_jurnal || lastCompletedJournal.notes) ? (
                                    <p className="text-[13px] sm:text-xs text-neutral-700 leading-relaxed">
                                        {lastCompletedJournal.ringkasan_jurnal || lastCompletedJournal.notes}
                                    </p>
                                ) : (
                                    <p className="text-xs text-neutral-600">
                                        Presensi &amp; dokumentasi tersimpan.
                                    </p>
                                )}
                            </div>
                        ) : (
                            <p className="text-xs text-neutral-600 py-2">
                                Belum ada catatan sesi Kamis bulan ini.
                            </p>
                        )}

                        {latestInternalJournal && (
                            <div className="border-t border-neutral-100 pt-3">
                                <div className="border-l-2 border-blue-500 pl-3.5 py-0.5 space-y-1.5">
                                    <div className="flex items-center justify-between gap-2 flex-wrap">
                                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-neutral-900">
                                            <MessageSquareText className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                                            Materi Internal ({formatJournalDateId(latestInternalJournal)})
                                        </span>
                                        <span className="text-xs text-neutral-600 font-medium">
                                            {latestInternalJournal.mentorName}
                                        </span>
                                    </div>
                                    <p className="text-sm font-semibold text-neutral-900">
                                        {latestInternalJournal.topic}
                                    </p>
                                    {(latestInternalJournal.ringkasan_jurnal || latestInternalJournal.notes) && (
                                        <p className="text-[13px] sm:text-xs text-neutral-700 leading-relaxed">
                                            {latestInternalJournal.ringkasan_jurnal || latestInternalJournal.notes}
                                        </p>
                                    )}
                                    {latestInternalJournal.rekomendasi_berikutnya && (
                                        <p className="text-xs text-neutral-800 bg-neutral-50 px-3 py-2 rounded-lg mt-1">
                                            <span className="font-semibold">Rekomendasi:</span> {latestInternalJournal.rekomendasi_berikutnya}
                                        </p>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Modul Praktik Industri */}
                    <div className="bg-white rounded-2xl border border-neutral-200 p-4 sm:p-5 shadow-2xs space-y-3">
                        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-neutral-100">
                            <h3 className="text-sm font-bold text-neutral-900">
                                Modul Praktik ({industryMaterials.length})
                            </h3>
                            <Link
                                href="/materials"
                                className="text-xs font-semibold text-[#D6001C] hover:text-[#B50018] inline-flex items-center gap-0.5 shrink-0"
                            >
                                <span>Kelola Materi</span>
                                <ChevronRight className="w-3.5 h-3.5" />
                            </Link>
                        </div>

                        {industryMaterials.length === 0 ? (
                            <div className="py-6 text-center space-y-2">
                                <p className="text-xs text-neutral-600">
                                    Belum ada modul {mentorBidang}.
                                </p>
                                <Link
                                    href="/materials"
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-neutral-900 hover:bg-black text-white text-xs font-semibold"
                                >
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>Unggah Modul</span>
                                </Link>
                            </div>
                        ) : (
                            <div className="space-y-2">
                                {industryMaterials.slice(0, 3).map((mat) => {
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

                {/* KOLOM KANAN (di mobile muncul duluan untuk Review Karya & Siswa Prioritas) */}
                <div className="lg:col-span-5 space-y-4 order-first lg:order-none">
                    <MentorPrioritizedStudentsCard
                        title="Prioritas Pendampingan"
                        subtitle={`${mentorStudents.length} siswa`}
                        items={prioritizedStudents}
                    />

                    {/* Ringkasan Presensi Kelas & To Do List Mentor */}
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

                    {/* Karya Terbaru Siswa untuk Masukan Industri */}
                    <div className="bg-white rounded-2xl border border-neutral-200 p-4 sm:p-5 shadow-2xs space-y-3">
                        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-neutral-100">
                            <h3 className="text-sm font-bold text-neutral-900">
                                Karya Siswa
                            </h3>
                            <Link
                                href="/gallery"
                                className="text-xs font-semibold text-[#D6001C] hover:text-[#B50018] inline-flex items-center gap-0.5 shrink-0"
                            >
                                <span>Galeri</span>
                                <ChevronRight className="w-3.5 h-3.5" />
                            </Link>
                        </div>

                        {scopedProjects.length === 0 ? (
                            <div className="py-6 text-center space-y-1.5">
                                <FolderKanban className="w-6 h-6 text-neutral-300 mx-auto" />
                                <p className="text-xs text-neutral-600">
                                    Belum ada karya siswa {mentorBidang}.
                                </p>
                            </div>
                        ) : (
                            <div className="space-y-2.5">
                                {scopedProjects.map((project) => {
                                    const thumb = getSafeImageUrl(project.image);
                                    return (
                                        <Link
                                            key={project.id}
                                            href={`/gallery?project=${project.id}`}
                                            className="p-2.5 rounded-xl border border-neutral-200 hover:border-neutral-400 hover:bg-neutral-50 transition-all flex items-center justify-between gap-3 group"
                                        >
                                            <div className="flex items-center gap-3 min-w-0">
                                                <div className="w-12 h-12 rounded-lg bg-neutral-100 overflow-hidden relative shrink-0 border border-neutral-200">
                                                    {thumb ? (
                                                        <Image
                                                            src={thumb}
                                                            alt={project.title}
                                                            fill
                                                            unoptimized
                                                            className="object-cover"
                                                        />
                                                    ) : (
                                                        <div className="w-full h-full flex items-center justify-center text-neutral-400">
                                                            <FolderKanban className="w-4 h-4" />
                                                        </div>
                                                    )}
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="text-xs sm:text-sm font-bold text-neutral-900 group-hover:text-[#D6001C] truncate">
                                                        {project.title}
                                                    </p>
                                                    <p className="text-xs text-neutral-600 truncate mt-0.5">
                                                        {project.student} • {project.class}
                                                    </p>
                                                </div>
                                            </div>
                                            <ExternalLink className="w-4 h-4 text-neutral-400 group-hover:text-neutral-900 shrink-0" />
                                        </Link>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </MentorDashboardShell>
    );
};
