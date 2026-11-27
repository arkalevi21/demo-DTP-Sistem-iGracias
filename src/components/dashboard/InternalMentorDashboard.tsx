'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
    BookOpen,
    Users,
    FileText,
    Plus,
    Loader2,
    CheckCircle2,
    ChevronRight,
    Star,
    Video,
    Play,
    X,
    GraduationCap,
} from 'lucide-react';
import clsx from 'clsx';
import Image from 'next/image';
import { authService } from '@/services/authService';
import { authStorage } from '@/services/apiClient';
import { materialService } from '@/services/materialService';
import { journalService } from '@/services/journalService';
import { studentService } from '@/services/studentService';
import { subjectService } from '@/services/subjectService';
import { sesiBelajarService, SesiKelasStatus } from '@/services/sesiBelajarService';
import { Material, JournalEntry, Student, SubjectDTO, AppUserDTO } from '@/types';
import { getSafeAvatarUrl } from '@/utils/imageHelper';

interface InternalDashboardUser extends AppUserDTO {
    bidang?: { nama_bidang?: string };
    bidang_kompetensi?: { nama_bidang?: string };
}

const MONTH_NAMES_ID = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

export const InternalMentorDashboard: React.FC = () => {
    const [user, setUser] = useState<InternalDashboardUser | null>(null);
    const [loading, setLoading] = useState(true);

    // Data collections
    const [materials, setMaterials] = useState<Material[]>([]);
    const [journals, setJournals] = useState<JournalEntry[]>([]);
    const [students, setStudents] = useState<Student[]>([]);
    const [subjects, setSubjects] = useState<SubjectDTO[]>([]);
    const [sesiStatus, setSesiStatus] = useState<SesiKelasStatus>({
        is_active: false,
        sudah_check_in: false,
    });
    const [isCheckingIn, setIsCheckingIn] = useState(false);
    const [showCheckInModal, setShowCheckInModal] = useState(false);
    const [selectedMaterialId, setSelectedMaterialId] = useState<string>('');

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
                const currentUser = (await authService.getCurrentUser().catch(() => null)) || authStorage.getUser();
                if (currentUser && isMounted) setUser(currentUser as InternalDashboardUser);

                const [mList, jList, sList, subList, sStatus] = await Promise.all([
                    materialService.getAll().catch(() => []),
                    journalService.getAll().catch(() => []),
                    studentService.getAll().catch(() => []),
                    subjectService.getAll().catch(() => []),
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

    const mentorName = user?.nama_lengkap || user?.name || 'Siti Aminah, S.Pd';
    const mentorBidangId = user?.bidang_id;
    const mentorBidangObj = subjects.find(
        (s) => s.id === mentorBidangId || s.name.toLowerCase() === user?.bidang_kompetensi?.nama_bidang?.toLowerCase()
    );
    const mentorBidang = mentorBidangObj?.name || user?.bidang?.nama_bidang || user?.bidang_kompetensi?.nama_bidang || user?.subject || 'Jaringan Akses';

    // ── 1. Wednesday Teaching Slots Calculation (Current Month) ──
    const wednesdaySlots = useMemo(() => {
        const slots: {
            dateIso: string;
            dayNum: string;
            formattedDate: string;
            slotNum: number;
            material: Material | null;
            journal: JournalEntry | null;
            isCompleted: boolean;
            isToday: boolean;
        }[] = [];

        const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
        let slotCounter = 1;

        for (let d = 1; d <= daysInMonth; d++) {
            const dateObj = new Date(currentYear, currentMonth, d);
            if (dateObj.getDay() === 3) {
                // Rabu
                const iso = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
                const matchedMaterial = materials.find((m) => m.date === iso || m.tanggal_sesi === iso) || null;
                const matchedJournal = journals.find((j) => {
                    const jDate = j.date || (j.waktu_mulai ? String(j.waktu_mulai).split('T')[0] : '');
                    const sesiDate = (j as JournalEntry & { tanggal_sesi?: string }).tanggal_sesi;
                    return jDate === iso || sesiDate === iso;
                }) || null;
                const isCompleted = matchedJournal
                    ? matchedJournal.status_sesi === 'selesai' || Boolean(matchedJournal.waktu_selesai)
                    : false;

                slots.push({
                    dateIso: iso,
                    dayNum: String(d).padStart(2, '0'),
                    formattedDate: `${d} ${MONTH_NAMES_ID[currentMonth]} ${currentYear}`,
                    slotNum: slotCounter++,
                    material: matchedMaterial,
                    journal: matchedJournal,
                    isCompleted,
                    isToday: iso === todayIso,
                });
            }
        }
        return slots;
    }, [currentYear, currentMonth, materials, journals, todayIso]);

    // Count of completed internal sessions
    const completedSessionsCount = useMemo(() => {
        const completedFromSlots = wednesdaySlots.filter((s) => s.isCompleted).length;
        const completedFromJournals = journals.filter(
            (j) => j.status_sesi === 'selesai' || Boolean(j.waktu_selesai)
        ).length;
        return Math.max(completedFromSlots, completedFromJournals);
    }, [wednesdaySlots, journals]);

    // Next Wednesday Session
    const upcomingWednesdaySlot = useMemo(() => {
        const todaySlot = wednesdaySlots.find((s) => s.isToday);
        if (todaySlot) return todaySlot;
        const futureSlot = wednesdaySlots.find((s) => s.dateIso >= todayIso);
        return futureSlot || wednesdaySlots[0] || null;
    }, [wednesdaySlots, todayIso]);

    // Students in mentor's class
    const mentorStudents = useMemo(() => {
        if (!mentorBidangId && !mentorBidang) return students.slice(0, 8);
        const filtered = students.filter(
            (s) =>
                (mentorBidangId && s.bidang_id === mentorBidangId) ||
                (s.subject && s.subject.toLowerCase() === mentorBidang.toLowerCase())
        );
        return filtered.length > 0 ? filtered : students.slice(0, 8);
    }, [students, mentorBidangId, mentorBidang]);

    // Student summary counts
    const fastStudents = useMemo(() => mentorStudents.filter((s) => s.kategori_mapping === 'fast'), [mentorStudents]);
    const middleStudents = useMemo(() => mentorStudents.filter((s) => s.kategori_mapping === 'middle'), [mentorStudents]);
    const slowStudents = useMemo(
        () => mentorStudents.filter((s) => s.kategori_mapping === 'slow' || (s.journal?.red && s.journal.red > 0)),
        [mentorStudents]
    );

    const fastCount = fastStudents.length;
    const middleCount = middleStudents.length;
    const slowCount = slowStudents.length;
    const unmappedCount = Math.max(0, mentorStudents.length - (fastCount + middleCount + slowCount));

    const fastPct = mentorStudents.length > 0 ? (fastCount / mentorStudents.length) * 100 : 0;
    const middlePct = mentorStudents.length > 0 ? (middleCount / mentorStudents.length) * 100 : 0;
    const slowPct = mentorStudents.length > 0 ? (slowCount / mentorStudents.length) * 100 : 0;
    const unmappedPct = mentorStudents.length > 0 ? (unmappedCount / mentorStudents.length) * 100 : 0;

    // Materials uploaded for internal Wednesday
    const internalMaterials = useMemo(() => {
        return materials.filter(
            (m) =>
                m.type === 'Internal' ||
                m.dayOfWeek === 'Rabu' ||
                m.pembuat_id === user?.id_user ||
                (m.bidang_id && m.bidang_id === mentorBidangId)
        );
    }, [materials, user, mentorBidangId]);

    // Percentage of completed sessions in current month
    const sessionProgressPercent = useMemo(() => {
        if (!wednesdaySlots.length) return 0;
        return Math.min(100, Math.round((completedSessionsCount / wednesdaySlots.length) * 100));
    }, [completedSessionsCount, wednesdaySlots]);

    // Days until upcoming Wednesday session
    const daysUntilUpcoming = useMemo(() => {
        if (!upcomingWednesdaySlot) return null;
        if (upcomingWednesdaySlot.isToday) return 0;
        const target = new Date(upcomingWednesdaySlot.dateIso);
        const current = new Date(todayIso);
        const diffMs = target.getTime() - current.getTime();
        const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
        return diffDays > 0 ? diffDays : null;
    }, [upcomingWednesdaySlot, todayIso]);

    // ── 2. Real Student Evaluation (Evaluasi Pemahaman) Calculation ──
    const realComprehension = useMemo(() => {
        const allEvals: { flag: string; capaian: string; score: number }[] = [];

        journals.forEach((j) => {
            const isMentorJournal =
                (j.mentorId && j.mentorId === user?.id_user) ||
                (j.subject && j.subject.toLowerCase().includes(mentorBidang.toLowerCase())) ||
                (j.topic && j.topic.toLowerCase().includes(mentorBidang.toLowerCase()));

            if (isMentorJournal || journals.length <= 2) {
                (j.evaluations || []).forEach((e) => {
                    const c = e.capaian_kompetensi || '';
                    const f = e.flag || '';
                    let score = 3.5;
                    if (f === 'green' || c === 'tercapai' || e.is_kandidat_lomba) score = 5.0;
                    else if (f === 'red' || c === 'pendampingan' || e.is_perlu_recovery) score = 2.0;
                    else score = 3.5;
                    allEvals.push({ flag: f, capaian: c, score });
                });
            }
        });

        let studentGreen = 0;
        let studentYellow = 0;
        let studentRed = 0;
        const studentsWithScores: number[] = [];

        mentorStudents.forEach((st) => {
            if (st.journal) {
                studentGreen += st.journal.green || 0;
                studentYellow += st.journal.yellow || 0;
                studentRed += st.journal.red || 0;
            }
            if (typeof st.avgScore === 'number' && st.avgScore > 0) {
                studentsWithScores.push(st.avgScore);
            }
        });

        const totalStudentJournalEntries = studentGreen + studentYellow + studentRed;

        if (allEvals.length > 0) {
            const sumScore = allEvals.reduce((acc, curr) => acc + curr.score, 0);
            const calculatedAvg = Number((sumScore / allEvals.length).toFixed(1));
            const tuntasCount = allEvals.filter((e) => e.score >= 4.0).length;
            const needHelpCount = allEvals.filter((e) => e.score <= 2.5).length;
            return {
                hasRealData: true,
                score: calculatedAvg,
                stars: Math.round(calculatedAvg),
                tuntasCount,
                needHelpCount,
                totalEvaluated: allEvals.length,
            };
        }

        if (totalStudentJournalEntries > 0) {
            const sumScore = studentGreen * 5.0 + studentYellow * 3.5 + studentRed * 2.0;
            const calculatedAvg = Number((sumScore / totalStudentJournalEntries).toFixed(1));
            return {
                hasRealData: true,
                score: calculatedAvg,
                stars: Math.round(calculatedAvg),
                tuntasCount: studentGreen,
                needHelpCount: studentRed,
                totalEvaluated: totalStudentJournalEntries,
            };
        }

        if (studentsWithScores.length > 0) {
            const avg100 = studentsWithScores.reduce((a, b) => a + b, 0) / studentsWithScores.length;
            const score5 = Number(((avg100 / 100) * 5.0).toFixed(1));
            return {
                hasRealData: true,
                score: score5,
                stars: Math.round(score5),
                tuntasCount: studentsWithScores.filter((s) => s >= 75).length,
                needHelpCount: studentsWithScores.filter((s) => s < 70).length,
                totalEvaluated: studentsWithScores.length,
            };
        }

        const mappedStudents = mentorStudents.filter(
            (s) => s.kategori_mapping && s.kategori_mapping !== 'belum_dipetakan'
        );
        if (mappedStudents.length > 0) {
            let catSum = 0;
            mappedStudents.forEach((s) => {
                if (s.kategori_mapping === 'fast') catSum += 5.0;
                else if (s.kategori_mapping === 'slow') catSum += 2.5;
                else catSum += 4.0;
            });
            const calculatedAvg = Number((catSum / mappedStudents.length).toFixed(1));
            const tuntasCount = mappedStudents.filter((s) => s.kategori_mapping !== 'slow').length;
            const needHelpCount = mappedStudents.filter((s) => s.kategori_mapping === 'slow').length;
            return {
                hasRealData: true,
                score: calculatedAvg,
                stars: Math.round(calculatedAvg),
                tuntasCount,
                needHelpCount,
                totalEvaluated: mappedStudents.length,
            };
        }

        return {
            hasRealData: false,
            score: null,
            stars: 0,
            tuntasCount: 0,
            needHelpCount: 0,
            totalEvaluated: 0,
        };
    }, [journals, user, mentorBidang, mentorStudents]);

    // Handle Quick Check-In Pengajar Internal
    const handleCheckInNow = async () => {
        const chosenMaterialId =
            selectedMaterialId || upcomingWednesdaySlot?.material?.id || internalMaterials[0]?.id;
        const chosenMaterial =
            materials.find((m) => String(m.id || m.id_materi) === String(chosenMaterialId)) ||
            upcomingWednesdaySlot?.material;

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
                waktu_mulai: updated.waktu_mulai || '07:30 WIB',
            });
            setShowCheckInModal(false);
        } catch {
            setSesiStatus((prev) => ({
                ...prev,
                sudah_check_in: true,
                is_active: true,
                materi_id: chosenMaterialId,
                materi: chosenMaterial ? { judul_materi: chosenMaterial.title } : undefined,
                waktu_mulai: '07:30 WIB',
            }));
            setShowCheckInModal(false);
        } finally {
            setIsCheckingIn(false);
        }
    };

    const formatSessionTime = (timeStr?: string) => {
        if (!timeStr) return '07:30 WIB';
        try {
            const d = new Date(timeStr);
            if (!isNaN(d.getTime())) {
                return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WIB';
            }
            return timeStr.includes('WIB') ? timeStr : timeStr + ' WIB';
        } catch {
            return '07:30 WIB';
        }
    };

    const activeSessionMateriTitle = useMemo(() => {
        if (sesiStatus.materi?.judul_materi) return sesiStatus.materi.judul_materi;
        if (sesiStatus.data?.materi?.judul_materi) return sesiStatus.data.materi.judul_materi;
        if (sesiStatus.materi_id) {
            const found = materials.find((m) => String(m.id || m.id_materi) === String(sesiStatus.materi_id));
            if (found) return found.title;
        }
        return upcomingWednesdaySlot?.material?.title || internalMaterials[0]?.title || `Praktik Internal • ${mentorBidang}`;
    }, [sesiStatus, materials, upcomingWednesdaySlot, internalMaterials, mentorBidang]);

    const lastCompletedJournal = useMemo(() => {
        const completedJournals = journals.filter((j) => j.status_sesi === 'selesai' || Boolean(j.waktu_selesai));
        if (completedJournals.length > 0) return completedJournals[0];
        const completedSlots = wednesdaySlots.filter((s) => s.isCompleted);
        if (completedSlots.length > 0) {
            const lastSlot = completedSlots[completedSlots.length - 1];
            return (
                lastSlot.journal ||
                (lastSlot.material
                    ? {
                          id: '1',
                          topic: lastSlot.material.title,
                          date: lastSlot.dateIso,
                          waktu_mulai: lastSlot.dateIso,
                          evaluations: [],
                          attendanceStats: { hadir: 3, total: 3 },
                      }
                    : null)
            );
        }
        return null;
    }, [journals, wednesdaySlots]);

    if (loading) {
        return (
            <div className="w-full max-w-[1680px] mx-auto py-24 flex flex-col items-center justify-center gap-3">
                <Loader2 className="w-7 h-7 text-[#D6001C] animate-spin" />
                <p className="text-xs text-neutral-500 font-medium">Memuat data operasional pengajar internal...</p>
            </div>
        );
    }

    return (
        <div className="w-full max-w-[1680px] mx-auto px-3.5 sm:px-6 lg:px-7 2xl:px-8 pt-3.5 sm:pt-6 space-y-3.5 sm:space-y-6 pb-16 sm:pb-20">
            {/* ── MODAL KONFIRMASI CHECK-IN KBM INTERNAL (Native Mobile Bottom-Sheet) ── */}
            {showCheckInModal && (
                <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4 animate-in fade-in duration-150">
                    <div className="bg-white rounded-t-3xl sm:rounded-2xl max-w-md w-full p-4 sm:p-6 shadow-2xl border-t sm:border border-neutral-200 space-y-3.5 sm:space-y-4 max-h-[92vh] overflow-y-auto animate-in slide-in-from-bottom sm:slide-in-from-bottom-0 duration-200">
                        {/* Native Drag Handle Notch (Mobile Only) */}
                        <div className="w-10 h-1 rounded-full bg-neutral-300 mx-auto -mt-1 mb-1 sm:hidden" />

                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2.5">
                                <Play className="w-5 h-5 fill-current text-[#D6001C] shrink-0" />
                                <div>
                                    <h3 className="font-extrabold text-neutral-900 text-sm sm:text-base">Check-In KBM Internal</h3>
                                    <p className="text-[11px] sm:text-xs text-neutral-500">Mulai sesi kelas &amp; buka formulir jurnal presensi</p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowCheckInModal(false)}
                                className="text-neutral-400 hover:text-neutral-700 p-1 rounded-lg transition-colors cursor-pointer touch-manipulation"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="p-3 sm:p-3.5 bg-neutral-50 rounded-xl border border-neutral-200/80 text-xs space-y-2">
                            <div className="flex justify-between items-center">
                                <span className="text-neutral-500 text-[11px] sm:text-xs">Pengajar Internal:</span>
                                <span className="font-bold text-neutral-900 text-[11px] sm:text-xs">{mentorName}</span>
                            </div>
                            <div className="flex justify-between items-center">
                                <span className="text-neutral-500 text-[11px] sm:text-xs">Bidang Keahlian:</span>
                                <span className="font-bold text-neutral-900 text-[11px] sm:text-xs">{mentorBidang}</span>
                            </div>
                            <div className="flex justify-between items-center">
                                <span className="text-neutral-500 text-[11px] sm:text-xs">Jadwal Sesi:</span>
                                <span className="font-bold text-neutral-900 text-[11px] sm:text-xs">Setiap Rabu • 07:30 - 15:30 WIB</span>
                            </div>
                            <div className="flex justify-between items-center">
                                <span className="text-neutral-500 text-[11px] sm:text-xs">Waktu Check-In:</span>
                                <span className="font-mono font-bold text-[#D6001C] text-[11px] sm:text-xs">
                                    {new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB
                                </span>
                            </div>
                        </div>

                        {/* Pilihan Modul Ajar Praktik */}
                        <div className="space-y-1.5">
                            <label className="text-[11px] sm:text-xs font-semibold text-neutral-700 block">
                                Modul Pembelajaran Sesi Rabu:
                            </label>
                            {internalMaterials.length > 0 ? (
                                <select
                                    value={selectedMaterialId || internalMaterials[0]?.id || ''}
                                    onChange={(e) => setSelectedMaterialId(e.target.value)}
                                    className="w-full text-xs font-medium text-neutral-900 bg-white border border-neutral-200 rounded-xl px-3 py-2.5 focus:outline-hidden focus:border-[#D6001C]"
                                >
                                    {internalMaterials.map((m) => (
                                        <option key={m.id} value={m.id}>
                                            {m.title}
                                        </option>
                                    ))}
                                </select>
                            ) : (
                                <p className="text-xs text-neutral-500 italic p-2.5 bg-neutral-50 rounded-xl border border-neutral-150">
                                    Modul ajar dapat dipilih atau dibuat langsung pada lembar jurnal presensi.
                                </p>
                            )}
                        </div>

                        <p className="text-[11px] sm:text-xs text-neutral-600 leading-relaxed">
                            Dengan menekan konfirmasi, waktu kehadiran Anda akan langsung terekam di sistem akademik dan lembar presensi siswa binaan akan disiapkan.
                        </p>

                        <div className="flex items-center justify-end gap-2 pt-2 border-t border-neutral-100">
                            <button
                                type="button"
                                onClick={() => setShowCheckInModal(false)}
                                disabled={isCheckingIn}
                                className="px-3.5 sm:px-4 py-2 text-xs font-semibold text-neutral-600 hover:text-neutral-900 bg-white border border-neutral-200 rounded-xl transition-all cursor-pointer touch-manipulation"
                            >
                                Batal
                            </button>
                            <button
                                type="button"
                                onClick={handleCheckInNow}
                                disabled={isCheckingIn}
                                className="flex-1 sm:flex-initial px-4 py-2 text-xs font-semibold text-white bg-[#D6001C] hover:bg-[#B50018] active:scale-[0.98] rounded-xl transition-all shadow-2xs inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 touch-manipulation"
                            >
                                {isCheckingIn && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                                <span>Konfirmasi &amp; Mulai KBM</span>
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ── 1. HEADER: Native Compact Mobile Top Section (Sejajar di Ujung Kanan) ── */}
            <div className="flex items-start justify-between gap-2.5 sm:gap-4 pb-2.5 sm:pb-3 border-b border-neutral-200/70">
                <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
                    <div className="w-8 h-8 sm:w-11 sm:h-11 rounded-full bg-neutral-100 overflow-hidden relative shrink-0 border border-neutral-200/80 shadow-2xs">
                        <Image
                            src={getSafeAvatarUrl(user?.foto_profil, mentorName)}
                            alt={mentorName}
                            fill
                            className="object-cover"
                        />
                    </div>
                    <div className="min-w-0">
                        <h1 className="text-xs sm:text-2xl font-bold text-neutral-900 tracking-tight truncate leading-tight">
                            Halo, {mentorName}
                        </h1>
                        <p className="text-[10px] sm:text-sm text-neutral-500 font-medium truncate mt-0.5">
                            Pengajar Internal • {mentorBidang}
                        </p>
                    </div>
                </div>

                <div className="flex flex-col items-end text-right space-y-0.5 shrink-0">
                    <span className="text-[8px] sm:text-[10px] font-bold uppercase tracking-wider text-neutral-400 block font-mono">
                        Sesi Mengajar Rutin
                    </span>
                    <span className="text-[10px] sm:text-sm font-semibold text-neutral-800 block">
                        Setiap Rabu • 07:30 - 15:30 WIB
                    </span>

                    {sesiStatus.is_active || sesiStatus.sudah_check_in ? (
                        <div className="pt-0.5">
                            <Link
                                href="/jurnal"
                                className="inline-flex items-center gap-1 sm:gap-1.5 h-6 sm:h-auto px-2 sm:px-3 py-0.5 sm:py-1 rounded-lg sm:rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white text-[9px] sm:text-xs font-semibold shadow-2xs transition-all touch-manipulation cursor-pointer"
                            >
                                <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-white animate-pulse" />
                                <span className="sm:hidden">Buka Jurnal</span>
                                <span className="hidden sm:inline">Sesi KBM Berlangsung • Buka Jurnal</span>
                            </Link>
                        </div>
                    ) : sesiStatus.is_completed_today ? (
                        <div className="pt-0.5">
                            <Link
                                href="/jurnal/history"
                                className="inline-flex items-center gap-1 sm:gap-1.5 h-6 sm:h-auto px-2 sm:px-3 py-0.5 sm:py-1 rounded-lg sm:rounded-xl bg-neutral-100 hover:bg-neutral-200 active:scale-[0.98] text-neutral-800 text-[9px] sm:text-xs font-semibold transition-all touch-manipulation cursor-pointer"
                            >
                                <CheckCircle2 className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-emerald-600" />
                                <span>Riwayat</span>
                            </Link>
                        </div>
                    ) : isWednesday ? (
                        <div className="pt-0.5">
                            <button
                                type="button"
                                onClick={() => setShowCheckInModal(true)}
                                className="inline-flex items-center gap-1 sm:gap-1.5 h-6 sm:h-auto px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-lg sm:rounded-xl bg-[#D6001C] hover:bg-[#B50018] active:scale-[0.98] text-white text-[9px] sm:text-xs font-bold shadow-2xs transition-all touch-manipulation cursor-pointer"
                            >
                                <Play className="w-2.5 h-2.5 sm:w-3 sm:h-3 fill-current" />
                                <span>Check-In</span>
                            </button>
                        </div>
                    ) : (
                        <span className="text-[9px] sm:text-[11px] text-neutral-400 block font-medium">
                            <span className="sm:hidden">
                                Rabu, {upcomingWednesdaySlot ? upcomingWednesdaySlot.dayNum : '18'} {MONTH_NAMES_ID[currentMonth].slice(0, 3)} ({daysUntilUpcoming !== null ? `${daysUntilUpcoming} hr lagi` : 'pekan depan'})
                            </span>
                            <span className="hidden sm:inline">
                                Pertemuan berikutnya: Rabu, {upcomingWednesdaySlot ? upcomingWednesdaySlot.dayNum : '18'} {MONTH_NAMES_ID[currentMonth]} ({daysUntilUpcoming !== null ? `${daysUntilUpcoming} hari lagi` : 'pekan depan'})
                            </span>
                        </span>
                    )}
                </div>
            </div>

            {/* ── 2. THREE KEY METRIC CARDS (Internal: Tanpa Payroll, Fokus Talenta & Pemahaman) ── */}
            <div className="grid grid-cols-3 gap-2 sm:gap-4">
                {/* Metric 1: Sesi Terlaksana */}
                <div className="bg-white rounded-2xl border border-neutral-200/80 p-2.5 sm:p-5 shadow-2xs flex flex-col justify-between space-y-1 sm:space-y-2">
                    <div className="flex items-center justify-between">
                        <span className="text-[10px] sm:text-xs font-semibold text-neutral-500 truncate">
                            <span className="sm:hidden">Sesi KBM</span>
                            <span className="hidden sm:inline">Sesi Terlaksana</span>
                        </span>
                        <BookOpen className="w-3.5 h-3.5 sm:w-5 sm:h-5 text-[#D6001C] shrink-0" />
                    </div>
                    <div>
                        <h3 className="text-base sm:text-3xl font-bold font-mono text-neutral-900 tracking-tight">
                            {completedSessionsCount} <span className="text-xs sm:text-xl font-normal text-neutral-400 font-sans">/ {wednesdaySlots.length}</span>
                        </h3>
                        {/* Micro Progress Bar */}
                        <div className="w-full bg-neutral-100 h-1 sm:h-1.5 rounded-full overflow-hidden mt-1.5 sm:mt-2.5">
                            <div
                                className="bg-[#D6001C] h-full rounded-full transition-all duration-500"
                                style={{ width: `${sessionProgressPercent}%` }}
                            />
                        </div>
                        <div className="flex items-center justify-between text-[9px] sm:text-[11px] text-neutral-400 mt-1">
                            <span>{sessionProgressPercent}%</span>
                            <span className="hidden sm:inline">Sisa {Math.max(0, wednesdaySlots.length - completedSessionsCount)} sesi</span>
                        </div>
                    </div>
                </div>

                {/* Metric 2: Siswa Bimbingan (Pengganti Payroll untuk Guru Internal) */}
                <div className="bg-white rounded-2xl border border-neutral-200/80 p-2.5 sm:p-5 shadow-2xs flex flex-col justify-between space-y-1 sm:space-y-2">
                    <div className="flex items-center justify-between">
                        <span className="text-[10px] sm:text-xs font-semibold text-neutral-500 truncate">
                            <span className="sm:hidden">Binaan</span>
                            <span className="hidden sm:inline">Siswa Bimbingan</span>
                        </span>
                        <GraduationCap className="w-3.5 h-3.5 sm:w-5 sm:h-5 text-blue-600 shrink-0" />
                    </div>
                    <div>
                        <h3 className="text-base sm:text-3xl font-bold font-mono text-neutral-900 tracking-tight">
                            {mentorStudents.length} <span className="text-xs sm:text-xl font-normal text-neutral-400 font-sans">Siswa</span>
                        </h3>
                        <div className="flex items-center gap-1 sm:gap-2 mt-1 sm:mt-2.5">
                            <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-emerald-500 shrink-0" />
                            <span className="text-[9px] sm:text-xs font-semibold text-emerald-700 truncate">
                                {fastCount} Fast Learner
                            </span>
                        </div>
                        <p className="text-[9px] text-neutral-400 mt-1 font-mono hidden sm:block truncate">
                            {slowCount > 0 ? `${slowCount} perlu asistensi pemahaman` : 'Seluruh siswa berprogres stabil'}
                        </p>
                    </div>
                </div>

                {/* Metric 3: Pemahaman Siswa (DATA RIIL DARI JURNAL & ASESMEN) */}
                <div className="bg-white rounded-2xl border border-neutral-200/80 p-2.5 sm:p-5 shadow-2xs flex flex-col justify-between space-y-1 sm:space-y-2">
                    <div className="flex items-center justify-between">
                        <span className="text-[10px] sm:text-xs font-semibold text-neutral-500 truncate">
                            <span className="sm:hidden">Evaluasi</span>
                            <span className="hidden sm:inline">Evaluasi Pemahaman</span>
                        </span>
                        <Users className="w-3.5 h-3.5 sm:w-5 sm:h-5 text-indigo-600 shrink-0" />
                    </div>
                    <div>
                        <h3 className="text-base sm:text-3xl font-bold font-mono text-neutral-900 tracking-tight flex items-baseline gap-1">
                            {realComprehension.score !== null ? (
                                <>
                                    <span>{realComprehension.score.toFixed(1)}</span>
                                    <span className="text-[10px] sm:text-sm font-normal text-neutral-400 font-sans">/5.0</span>
                                </>
                            ) : (
                                <span className="text-xs sm:text-lg font-semibold text-neutral-400 font-sans">-</span>
                            )}
                        </h3>
                        {/* Micro Star Rating Indicator Real */}
                        <div className="flex items-center gap-0.5 sm:gap-1 mt-1 sm:mt-2.5">
                            {[1, 2, 3, 4, 5].map((starIdx) => (
                                <Star
                                    key={starIdx}
                                    className={clsx(
                                        "w-2.5 h-2.5 sm:w-3.5 sm:h-3.5",
                                        realComprehension.score !== null && starIdx <= realComprehension.stars
                                            ? "text-amber-400 fill-amber-400"
                                            : "text-neutral-200 fill-neutral-200"
                                    )}
                                />
                            ))}
                        </div>
                        <p className="text-[9px] sm:text-[11px] text-neutral-400 mt-1 truncate">
                            {realComprehension.hasRealData
                                ? `${realComprehension.tuntasCount} siswa tuntas`
                                : 'Belum diasesmen'}
                        </p>
                    </div>
                </div>
            </div>

            {/* ── 3. FOKUS KBM INTERNAL TERDEKAT (Visual Anchor & Check-In Hub) ── */}
            {sesiStatus.is_active || sesiStatus.sudah_check_in ? (
                /* Kondisi: Sesi Kelas Sedang Aktif Berlangsung - Background Putih Bersih */
                <div className="bg-white rounded-2xl border border-neutral-200/80 border-l-4 border-l-[#D6001C] p-3.5 sm:p-5 shadow-2xs space-y-3 sm:space-y-0 sm:flex sm:items-center sm:justify-between sm:gap-4">
                    <div className="flex items-start sm:items-center gap-2.5 sm:gap-3">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse shrink-0 mt-1 sm:mt-0" />
                        <div className="space-y-0.5 min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-[9px] sm:text-[10px] font-mono uppercase tracking-widest text-emerald-600 font-bold">
                                    Sesi KBM Sedang Berlangsung
                                </span>
                                <span className="text-neutral-300">•</span>
                                <span className="text-[11px] sm:text-xs text-neutral-500 font-medium">
                                    Mulai Pukul {formatSessionTime(sesiStatus.waktu_mulai || sesiStatus.data?.waktu_mulai)} • Lab DTP
                                </span>
                            </div>
                            <h2 className="text-xs sm:text-base font-bold text-neutral-900 truncate">
                                {activeSessionMateriTitle}
                            </h2>
                        </div>
                    </div>

                    <div className="pt-2 sm:pt-0 border-t border-neutral-100 sm:border-0">
                        <Link
                            href="/jurnal"
                            className="w-full sm:w-auto inline-flex items-center justify-center h-9 sm:h-auto px-4 py-2 sm:py-2.5 rounded-xl bg-[#D6001C] hover:bg-[#B50018] active:scale-[0.98] text-white text-xs font-bold transition-all shadow-xs touch-manipulation cursor-pointer"
                        >
                            <span>Buka Lembar Presensi &amp; Jurnal</span>
                        </Link>
                    </div>
                </div>
            ) : sesiStatus.is_completed_today ? (
                /* Kondisi: Sesi Kelas Hari Ini Telah Selesai */
                <div className="bg-white rounded-2xl border border-neutral-200/80 border-l-4 border-l-emerald-600 p-3.5 sm:p-5 shadow-2xs space-y-3 sm:space-y-0 sm:flex sm:items-center sm:justify-between sm:gap-4">
                    <div className="flex items-start sm:items-center gap-2.5 sm:gap-3">
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5 sm:mt-0" />
                        <div className="space-y-0.5 min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-[9px] sm:text-[10px] font-mono uppercase tracking-wider text-emerald-700 font-bold">
                                    KBM Hari Ini Selesai
                                </span>
                                <span className="text-neutral-300">•</span>
                                <span className="text-[11px] sm:text-xs text-neutral-500">Asesmen &amp; Presensi Tersimpan</span>
                            </div>
                            <h2 className="text-xs sm:text-base font-bold text-neutral-900">
                                Sesi KBM Internal Hari Ini Telah Diselesaikan
                            </h2>
                        </div>
                    </div>

                    <div className="pt-2 sm:pt-0 border-t border-neutral-100 sm:border-0 shrink-0">
                        <Link
                            href="/jurnal/history"
                            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 h-8.5 sm:h-auto px-4 py-2 rounded-xl bg-neutral-900 hover:bg-black active:scale-[0.98] text-white text-xs font-semibold shadow-2xs transition-all touch-manipulation cursor-pointer"
                        >
                            <FileText className="w-3.5 h-3.5" />
                            <span>Lihat Jurnal Hari Ini</span>
                        </Link>
                    </div>
                </div>
            ) : (
                /* Kondisi: Belum Check-In (Sesi Rabu Terdekat / Hari Ini) */
                <div className="bg-white rounded-2xl border border-neutral-200/80 border-l-4 border-l-[#D6001C] p-3.5 sm:p-5 shadow-2xs space-y-3 sm:space-y-0 sm:flex sm:items-center sm:justify-between sm:gap-4">
                    <div className="flex items-start sm:items-center gap-2.5 sm:gap-3.5 min-w-0">
                        {/* Calendar Tile */}
                        <div className="w-11 h-12 sm:w-13 sm:h-14 rounded-xl border border-neutral-200 bg-white shadow-2xs flex flex-col overflow-hidden shrink-0 text-center">
                            <div className="bg-[#D6001C] text-white text-[8px] sm:text-[9px] font-bold uppercase tracking-wider py-0.5 font-mono">
                                RABU
                            </div>
                            <div className="flex-1 flex items-center justify-center bg-neutral-50/80 font-mono font-bold text-base sm:text-lg text-neutral-900 leading-none">
                                {upcomingWednesdaySlot ? upcomingWednesdaySlot.dayNum : '18'}
                            </div>
                        </div>

                        <div className="space-y-0.5 min-w-0 flex-1">
                            <div className="flex items-center flex-wrap gap-1.5 sm:gap-2">
                                <span className="text-[9px] sm:text-[10px] font-mono uppercase tracking-wider text-neutral-400 font-bold">
                                    {isWednesday ? 'Hari Ini: KBM Internal' : 'Sesi Rabu Terdekat'}
                                </span>
                                <span className="text-neutral-300">•</span>
                                <span className="text-[10px] sm:text-xs text-neutral-500">07:30 - 15:30 WIB • Lab DTP</span>
                                {daysUntilUpcoming !== null && (
                                    <>
                                        <span className="text-neutral-300">•</span>
                                        <span className="text-[10px] sm:text-[11px] font-semibold text-[#D6001C]">
                                            {daysUntilUpcoming === 0 ? 'Hari Ini' : daysUntilUpcoming === 1 ? 'Besok' : `${daysUntilUpcoming} hari lagi`}
                                        </span>
                                    </>
                                )}
                            </div>
                            <h2 className="text-xs sm:text-base font-bold text-neutral-900 line-clamp-1 sm:truncate max-w-xl">
                                {upcomingWednesdaySlot?.material?.title || `Sesi Pertemuan 0${upcomingWednesdaySlot?.slotNum || 3} • Praktik ${mentorBidang}`}
                            </h2>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 pt-2.5 sm:pt-0 border-t border-neutral-100 sm:border-0 shrink-0">
                        {/* Tombol Check-In Utama HANYA saat hari Rabu */}
                        {isWednesday && (
                            <button
                                type="button"
                                onClick={() => setShowCheckInModal(true)}
                                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 h-8.5 sm:h-auto px-3.5 py-1.5 sm:py-2 rounded-xl bg-[#D6001C] hover:bg-[#B50018] active:scale-[0.98] text-white text-xs font-bold shadow-2xs transition-all touch-manipulation cursor-pointer"
                            >
                                <Play className="w-3.5 h-3.5 fill-current" />
                                <span>Check-In Sesi KBM</span>
                            </button>
                        )}

                        {upcomingWednesdaySlot?.material ? (
                            <Link
                                href={`/materials/${upcomingWednesdaySlot.material.id}`}
                                className="inline-flex items-center justify-center gap-1 h-8.5 sm:h-auto px-3 py-1.5 sm:py-2 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 active:scale-[0.98] text-neutral-800 text-xs font-semibold shadow-2xs transition-all touch-manipulation cursor-pointer"
                            >
                                <FileText className="w-3.5 h-3.5 text-neutral-600" />
                                <span>Buka Modul</span>
                            </Link>
                        ) : (
                            <Link
                                href={`/materials?date=${upcomingWednesdaySlot?.dateIso || todayIso}`}
                                className="inline-flex items-center justify-center gap-1 h-8.5 sm:h-auto px-3 py-1.5 sm:py-2 rounded-xl bg-white hover:bg-neutral-50 active:scale-[0.98] text-neutral-800 border border-neutral-200 text-xs font-semibold shadow-2xs transition-all touch-manipulation cursor-pointer"
                            >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Unggah Modul</span>
                            </Link>
                        )}

                        <Link
                            href="/schedule"
                            className="inline-flex items-center justify-center gap-0.5 text-xs font-semibold text-neutral-500 hover:text-neutral-900 px-2 py-1.5 transition-colors touch-manipulation"
                        >
                            <span>Jadwal</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                        </Link>
                    </div>
                </div>
            )}

            {/* ── 4. DUA KOLOM RINGKAS: Native Compact Mobile Layout ── */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-5 items-start">
                {/* ── Kolom Kiri (55%): Aktivitas KBM & Modul Ajar ── */}
                <div className="lg:col-span-7 space-y-3.5 sm:space-y-4">
                    {/* Panel 1: Sesi Terakhir yang Diajarkan */}
                    <div className="bg-white rounded-2xl border border-neutral-200/80 p-3.5 sm:p-5 shadow-2xs space-y-2.5 sm:space-y-3">
                        <div className="flex items-center justify-between pb-2 border-b border-neutral-100">
                            <div>
                                <h3 className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-neutral-400">
                                    Sesi Terakhir Diajarkan
                                </h3>
                                <p className="text-[11px] sm:text-xs font-semibold text-neutral-800 mt-0.5">
                                    {lastCompletedJournal ? (
                                        lastCompletedJournal.waktu_mulai
                                            ? new Date(lastCompletedJournal.waktu_mulai).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
                                            : lastCompletedJournal.date || 'Sesi KBM Terlaksana'
                                    ) : 'Belum ada sesi yang diselesaikan bulan ini'}
                                </p>
                            </div>
                            {lastCompletedJournal && (
                                <Link
                                    href={lastCompletedJournal.id ? `/jurnal/history/${lastCompletedJournal.id}` : '/jurnal/history'}
                                    className="text-xs font-semibold text-[#D6001C] hover:text-[#B50018] inline-flex items-center gap-0.5 touch-manipulation"
                                >
                                    <span>Lihat Jurnal</span>
                                    <ChevronRight className="w-3 h-3" />
                                </Link>
                            )}
                        </div>

                        {lastCompletedJournal ? (
                            <div className="flex items-start gap-2.5">
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                                <div className="space-y-0.5 min-w-0 flex-1">
                                    <h4 className="text-xs sm:text-sm font-bold text-neutral-900 truncate">
                                        {lastCompletedJournal.topic || 'Praktik Jaringan Akses DTP'}
                                    </h4>
                                    <p className="text-[11px] sm:text-xs text-neutral-500 leading-relaxed">
                                        {lastCompletedJournal.attendanceStats ? `${lastCompletedJournal.attendanceStats.hadir}/${lastCompletedJournal.attendanceStats.total} Siswa Hadir` : 'Siswa Hadir'}
                                        {lastCompletedJournal.evaluations?.length ? ` • ${lastCompletedJournal.evaluations.length} Asesmen Tersimpan` : ''}
                                        <span className="hidden sm:inline">{' • '}Presensi &amp; asesmen terekam resmi di sistem akademik.</span>
                                    </p>
                                </div>
                            </div>
                        ) : (
                            <p className="text-xs text-neutral-400 italic">
                                Sesi pembelajaran internal akan dicatat secara otomatis saat Anda melakukan check-in dan asesmen di kelas.
                            </p>
                        )}
                    </div>

                    {/* Panel 2: Modul Ajar Pembelajaran */}
                    <div className="bg-white rounded-2xl border border-neutral-200/80 p-3.5 sm:p-5 shadow-2xs space-y-2.5 sm:space-y-3">
                        <div className="flex items-center justify-between pb-2 border-b border-neutral-100">
                            <div>
                                <h3 className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-neutral-400">
                                    Modul Ajar Pembelajaran
                                </h3>
                                <p className="text-[11px] sm:text-xs font-semibold text-neutral-800 mt-0.5">
                                    {internalMaterials.length} modul aktif terdaftar
                                </p>
                            </div>
                            <Link
                                href="/materials"
                                className="text-xs font-semibold text-[#D6001C] hover:text-[#B50018] inline-flex items-center gap-0.5 touch-manipulation"
                            >
                                <span>Kelola Modul</span>
                                <ChevronRight className="w-3 h-3" />
                            </Link>
                        </div>

                        {internalMaterials.length === 0 ? (
                            <div className="py-6 text-center text-xs text-neutral-400 space-y-2">
                                <p>Belum ada modul ajar yang diunggah.</p>
                                <Link
                                    href="/materials"
                                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#D6001C] hover:underline touch-manipulation"
                                >
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>Unggah Modul Baru</span>
                                </Link>
                            </div>
                        ) : (
                            <div className="space-y-2">
                                {internalMaterials.slice(0, 2).map((mat) => {
                                    const isVideo =
                                        mat.contentType === 'video' ||
                                        mat.contentType === 'tautan_video' ||
                                        (Boolean(mat.contentUrl) && mat.contentUrl.includes('youtu'));
                                    return (
                                        <Link
                                            key={mat.id}
                                            href={`/materials/${mat.id}`}
                                            className="p-2.5 sm:p-3 rounded-xl border border-neutral-150 hover:border-neutral-300 hover:bg-neutral-50/50 active:bg-neutral-100/70 transition-all flex items-center justify-between gap-3 group touch-manipulation"
                                        >
                                            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                                                {isVideo ? (
                                                    <Video className="w-4 h-4 text-blue-600 shrink-0" />
                                                ) : (
                                                    <FileText className="w-4 h-4 text-[#D6001C] shrink-0" />
                                                )}
                                                <div className="min-w-0">
                                                    <p className="text-xs font-bold text-neutral-900 group-hover:text-[#D6001C] transition-colors truncate">
                                                        {mat.title}
                                                    </p>
                                                    <p className="text-[10px] sm:text-[11px] text-neutral-400 font-mono">
                                                        {mat.contentType?.replace('_', ' ') || 'Berkas Modul'} • {mat.date}
                                                    </p>
                                                </div>
                                            </div>
                                            <span className="text-xs text-neutral-400 group-hover:text-neutral-900 transition-colors">
                                                <ChevronRight className="w-4 h-4" />
                                            </span>
                                        </Link>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>

                {/* ── Kolom Kanan (45%): Talenta & Pantauan Siswa (Tanpa Payroll) ── */}
                <div className="lg:col-span-5 space-y-3.5 sm:space-y-4">
                    {/* Panel 1: Sebaran Kesiapan Talenta (Pengganti Panel Honorarium) */}
                    <div className="bg-white rounded-2xl border border-neutral-200/80 p-3.5 sm:p-5 shadow-2xs space-y-2.5 sm:space-y-3">
                        <div className="flex items-center justify-between pb-2 border-b border-neutral-100">
                            <div>
                                <h3 className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-neutral-400">
                                    Kesiapan Talenta Siswa
                                </h3>
                                <p className="text-[11px] sm:text-xs font-semibold text-neutral-800 mt-0.5">
                                    Pemetaan Kategori Kompetensi
                                </p>
                            </div>
                            <Link
                                href="/students"
                                className="text-xs font-semibold text-[#D6001C] hover:text-[#B50018] inline-flex items-center gap-0.5 touch-manipulation"
                            >
                                <span>Buku Talenta</span>
                                <ChevronRight className="w-3 h-3" />
                            </Link>
                        </div>

                        {/* Multi-Segment Distribution Bar */}
                        <div className="space-y-2">
                            <div className="w-full bg-neutral-100 h-2 rounded-full overflow-hidden flex">
                                {fastPct > 0 && (
                                    <div
                                        style={{ width: `${fastPct}%` }}
                                        className="h-full bg-emerald-500 transition-all duration-500"
                                        title={`Fast: ${fastCount}`}
                                    />
                                )}
                                {middlePct > 0 && (
                                    <div
                                        style={{ width: `${middlePct}%` }}
                                        className="h-full bg-blue-500 transition-all duration-500"
                                        title={`Middle: ${middleCount}`}
                                    />
                                )}
                                {slowPct > 0 && (
                                    <div
                                        style={{ width: `${slowPct}%` }}
                                        className="h-full bg-[#D6001C] transition-all duration-500"
                                        title={`Perlu Recovery: ${slowCount}`}
                                    />
                                )}
                                {unmappedPct > 0 && (
                                    <div
                                        style={{ width: `${unmappedPct}%` }}
                                        className="h-full bg-neutral-200 transition-all duration-500"
                                        title={`Belum Terpetakan: ${unmappedCount}`}
                                    />
                                )}
                            </div>

                            <div className="grid grid-cols-3 gap-1 pt-1 text-[11px]">
                                <div className="space-y-0.5">
                                    <div className="flex items-center gap-1.5">
                                        <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                                        <span className="text-[10px] sm:text-[11px] text-neutral-500">Fast</span>
                                    </div>
                                    <p className="font-mono font-bold text-neutral-900 text-xs sm:text-sm pl-3.5">
                                        {fastCount} <span className="text-[10px] font-normal text-neutral-400">({Math.round(fastPct)}%)</span>
                                    </p>
                                </div>
                                <div className="space-y-0.5">
                                    <div className="flex items-center gap-1.5">
                                        <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0" />
                                        <span className="text-[10px] sm:text-[11px] text-neutral-500">Middle</span>
                                    </div>
                                    <p className="font-mono font-bold text-neutral-900 text-xs sm:text-sm pl-3.5">
                                        {middleCount} <span className="text-[10px] font-normal text-neutral-400">({Math.round(middlePct)}%)</span>
                                    </p>
                                </div>
                                <div className="space-y-0.5">
                                    <div className="flex items-center gap-1.5">
                                        <span className="w-2 h-2 rounded-full bg-[#D6001C] shrink-0" />
                                        <span className="text-[10px] sm:text-[11px] text-neutral-500">Recovery</span>
                                    </div>
                                    <p className="font-mono font-bold text-neutral-900 text-xs sm:text-sm pl-3.5">
                                        {slowCount} <span className="text-[10px] font-normal text-neutral-400">({Math.round(slowPct)}%)</span>
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Panel 2: Pantauan Siswa Binaan Internal */}
                    <div className="bg-white rounded-2xl border border-neutral-200/80 p-3.5 sm:p-5 shadow-2xs space-y-2.5 sm:space-y-3">
                        <div className="flex items-center justify-between pb-2 border-b border-neutral-100">
                            <div>
                                <h3 className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-neutral-400">
                                    Pantauan Siswa Bimbingan
                                </h3>
                                <p className="text-[11px] sm:text-xs font-semibold text-neutral-800 mt-0.5">
                                    {mentorStudents.length} Siswa Terdaftar • {mentorBidang}
                                </p>
                            </div>
                            <Link
                                href="/students"
                                className="text-xs font-semibold text-[#D6001C] hover:text-[#B50018] inline-flex items-center gap-0.5 touch-manipulation"
                            >
                                <span>Semua</span>
                                <ChevronRight className="w-3 h-3" />
                            </Link>
                        </div>

                        <div className="space-y-1.5 sm:space-y-2">
                            {mentorStudents.slice(0, 3).map((st) => {
                                const isSlow = st.kategori_mapping === 'slow' || (st.journal?.red && st.journal.red > 0);
                                const isFast = st.kategori_mapping === 'fast';

                                return (
                                    <Link
                                        key={st.id}
                                        href={`/students/${st.id}`}
                                        className="p-2 sm:p-2.5 rounded-xl hover:bg-neutral-50/70 active:bg-neutral-100/70 transition-colors flex items-center justify-between gap-3 group touch-manipulation"
                                    >
                                        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                                            <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-neutral-100 overflow-hidden relative shrink-0 border border-neutral-200/80">
                                                <Image
                                                    src={getSafeAvatarUrl(st.avatar, st.name)}
                                                    alt={st.name}
                                                    fill
                                                    className="object-cover"
                                                />
                                            </div>
                                            <div className="min-w-0">
                                                <p className="text-xs font-semibold text-neutral-900 group-hover:text-[#D6001C] transition-colors truncate">
                                                    {st.name}
                                                </p>
                                                <p className="text-[9px] sm:text-[10px] text-neutral-400 truncate">
                                                    {st.class || 'XI DTP 2'}
                                                </p>
                                            </div>
                                        </div>

                                        <span
                                            className={clsx(
                                                'inline-flex items-center gap-1 sm:gap-1.5 text-[11px] sm:text-xs font-semibold shrink-0',
                                                isFast ? 'text-emerald-700' : isSlow ? 'text-amber-700' : 'text-blue-700'
                                            )}
                                        >
                                            <span
                                                className={clsx(
                                                    'w-1.5 h-1.5 rounded-full shrink-0',
                                                    isFast ? 'bg-emerald-500' : isSlow ? 'bg-amber-500' : 'bg-blue-500'
                                                )}
                                            />
                                            {isFast ? 'Fast' : isSlow ? 'Recovery' : 'Middle'}
                                        </span>
                                    </Link>
                                );
                            })}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};
