'use client';

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
    BookOpen,
    Loader2,
    History,
    GraduationCap,
} from 'lucide-react';
import clsx from 'clsx';
import { Toast, FormNotice } from '@/components/ui/Toast';
import { validateUploadFile, IMAGE_UPLOAD_EXTENSIONS } from '@/utils/fileValidation';
import { sesiBelajarService, SesiKelasStatus, SiswaSesiItem, OpsiMateriItem } from '@/services/sesiBelajarService';
import { materialService } from '@/services/materialService';
import { journalService } from '@/services/journalService';
import { logbookService, type LogbookEntryDTO } from '@/services/logbookService';
import { authStorage } from '@/services/apiClient';
import { useSidebar } from '@/components/SidebarContext';
import { AppUserDTO, JournalEntry, StudentAssessmentSummary } from '@/types';
import { computeStudentAssessmentSummary } from '@/utils/assessmentAccumulation';
import { asRecord, optStr } from '@/utils/apiHelpers';
import { getCurrentSemesterLabel } from '@/utils/dateHelpers';
import { findLatestPartnerJournal } from '@/components/dashboard/mentor/mentorDashboardHelpers';
import { useDemoSchedule } from '@/hooks/useDemoSchedule';
import { CompletedSessionSummary, JurnalTab } from '@/components/features/jurnal/types';
import { JurnalQuickFormTab } from '@/components/features/jurnal/JurnalQuickFormTab';
import { JurnalAsesmenTab } from '@/components/features/jurnal/JurnalAsesmenTab';
import { JurnalEndClassModal } from '@/components/features/jurnal/JurnalEndClassModal';

export default function JurnalPage() {
    const router = useRouter();
    const { userRole } = useSidebar();
    const [activeTab, setActiveTab] = useState<JurnalTab>('quick');
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [isCheckingIn, setIsCheckingIn] = useState(false);
    const [currentUser, setCurrentUser] = useState<(AppUserDTO & {
        bidang_kompetensi?: { nama_bidang?: string };
    }) | null>(null);

    const [sesiStatus, setSesiStatus] = useState<SesiKelasStatus>({
        is_active: false,
        sudah_check_in: false,
    });

    const [justCompletedSession, setJustCompletedSession] = useState<CompletedSessionSummary | null>(null);

    const [students, setStudents] = useState<SiswaSesiItem[]>([]);
    const [materiList, setMateriList] = useState<OpsiMateriItem[]>([]);
    const [allJournals, setAllJournals] = useState<JournalEntry[]>([]);
    const [studentLogbooks, setStudentLogbooks] = useState<LogbookEntryDTO[]>([]);
    const { simulatedDay, effectiveDateIso: demoTodayIso } = useDemoSchedule();
    const demoTodayIsoRef = useRef(demoTodayIso);
    useEffect(() => {
        demoTodayIsoRef.current = demoTodayIso;
    }, [demoTodayIso]);
    const [sessionDate, setSessionDate] = useState<string>(() => new Date().toLocaleDateString('sv-SE'));

    const [selectedMateriId, setSelectedMateriId] = useState<string>('');
    const [ringkasanJurnal, setRingkasanJurnal] = useState('');
    const [rekomendasiBerikutnya, setRekomendasiBerikutnya] = useState('');
    const [theoryActivities, setTheoryActivities] = useState('');
    const [practiceActivities, setPracticeActivities] = useState('');
    const [challenges, setChallenges] = useState('');
    const [fotoFile, setFotoFile] = useState<File | null>(null);
    const [fotoPreview, setFotoPreview] = useState<string | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const [attendance, setAttendance] = useState<Record<string, 'hadir' | 'izin' | 'sakit' | 'alfa'>>({});
    const [attendanceNotes, setAttendanceNotes] = useState<Record<string, string>>({});
    const [lateStatus, setLateStatus] = useState<Record<string, boolean>>({});
    const [lateMinutes, setLateMinutes] = useState<Record<string, number>>({});
    const [, setPresensiSyncStatus] = useState<Record<string, 'idle' | 'saving' | 'saved' | 'error'>>({});

    const [selectedAsesmenSesiId, setSelectedAsesmenSesiId] = useState<string>('');
    const [mappingFilter, setMappingFilter] = useState<'all' | 'fast' | 'middle' | 'slow'>('all');
    const [asesmenSearch, setAsesmenSearch] = useState('');
    const [competency, setCompetency] = useState<Record<string, '' | 'tercapai' | 'proses' | 'pendampingan'>>({});
    const [portfolio, setPortfolio] = useState<Record<string, '' | 'selesai' | 'proses' | 'belum'>>({});
    const [candidates, setCandidates] = useState<Record<string, boolean>>({});
    const [recovery, setRecovery] = useState<Record<string, boolean>>({});
    const [assessmentNotes, setAssessmentNotes] = useState<Record<string, string>>({});
    const [asesmenRowErrors, setAsesmenRowErrors] = useState<Record<string, string>>({});
    const [savedAsesmenHistoryUrl, setSavedAsesmenHistoryUrl] = useState<string | null>(null);
    const [isSavingAsesmen, setIsSavingAsesmen] = useState(false);

    const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
    const statusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [showEndClassConfirm, setShowEndClassConfirm] = useState(false);
    const [submittingTarget, setSubmittingTarget] = useState<'dashboard' | 'asesmen' | null>(null);
    const [validationError, setValidationError] = useState<string | null>(null);
    const [quickFieldErrors, setQuickFieldErrors] = useState<{
        materi?: string;
        ringkasan?: string;
        activities?: string;
        foto?: string;
    }>({});

    const showStatusMessage = useCallback(
        (type: 'success' | 'error', text: string, durationMs = 3500) => {
            if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
            setStatusMessage({ type, text });
            statusTimerRef.current = setTimeout(() => setStatusMessage(null), durationMs);
        },
        []
    );

    useEffect(() => {
        return () => {
            if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
        };
    }, []);

    const _semesterHint = useMemo(() => getCurrentSemesterLabel(), []);
    void _semesterHint;

    useEffect(() => {
        let isMounted = true;
        const user = authStorage.getUser();
        if (user && isMounted) {
            setCurrentUser(user);
        }

        async function initPageData() {
            setLoading(true);
            setLoadError(null);
            try {
                let statusFailed = false;
                const sStatus = await sesiBelajarService.statusHariIni().catch((): SesiKelasStatus => {
                    statusFailed = true;
                    return {
                        is_active: false,
                        sudah_check_in: false,
                    };
                });

                const targetSesiId = sStatus.id_sesi || sStatus.id;
                const [stRes, mRes, allMatsRes, jRes, lbRes] = await Promise.allSettled([
                    sesiBelajarService.getDaftarSiswa(targetSesiId),
                    sesiBelajarService.getOpsiMateri(),
                    materialService.getAll(),
                    journalService.getAll(),
                    logbookService.getAll(),
                ]);

                if (!isMounted) return;

                const listFailed = stRes.status === 'rejected';
                const materiFailed = mRes.status === 'rejected' && allMatsRes.status === 'rejected';

                const stList = stRes.status === 'fulfilled' ? stRes.value : [];
                const mList = mRes.status === 'fulfilled' ? mRes.value : [];
                const allMats = allMatsRes.status === 'fulfilled' ? allMatsRes.value : [];
                const jList = jRes.status === 'fulfilled' ? jRes.value : [];
                const lbList = lbRes.status === 'fulfilled' ? lbRes.value : [];
                setStudentLogbooks(lbList || []);

                if (statusFailed || listFailed || materiFailed) {
                    const failedParts: string[] = [];
                    if (statusFailed) failedParts.push('status sesi');
                    if (listFailed) failedParts.push('daftar siswa');
                    if (materiFailed) failedParts.push('daftar materi');
                    setLoadError(
                        `Gagal memuat ${failedParts.join(', ')} dari server. Periksa koneksi Anda lalu muat ulang.`
                    );
                }
                setAllJournals(jList || []);

                const combinedMaterials: OpsiMateriItem[] = [];
                (allMats || []).forEach((m) => {
                    combinedMaterials.push({
                        id: String(m.id || m.id_materi),
                        id_materi: String(m.id_materi || m.id),
                        judul: m.judul_materi || m.title || 'Materi Pembelajaran',
                        judul_materi: m.judul_materi || m.title || 'Materi Pembelajaran',
                        deskripsi: m.deskripsi || m.description || '',
                        bidang: m.subject || '',
                        bidang_id: m.bidang_id ? String(m.bidang_id) : undefined,
                        tanggal_sesi: m.tanggal_sesi || m.date || '',
                        date: m.date || m.tanggal_sesi || '',
                        dayOfWeek: m.dayOfWeek,
                        type: m.type,
                    });
                });

                (mList || []).forEach((m) => {
                    const mid = String(m.id_materi || m.id);
                    if (!combinedMaterials.some((item) => String(item.id_materi || item.id) === mid)) {
                        combinedMaterials.push(m);
                    }
                });

                setSesiStatus(sStatus);
                setStudents(stList || []);
                setMateriList(combinedMaterials);

                const urlParams =
                    typeof window !== 'undefined'
                        ? new URLSearchParams(window.location.search)
                        : null;
                const urlDateParam = urlParams?.get('date') || null;

                const initialSessionDate =
                    urlDateParam && /^\d{4}-\d{2}-\d{2}$/.test(urlDateParam)
                        ? urlDateParam
                        : sStatus.waktu_mulai
                        ? sStatus.waktu_mulai.split('T')[0]
                        : demoTodayIsoRef.current;
                setSessionDate(initialSessionDate);

                const matchedOnDate = combinedMaterials.find((m) => {
                    const mDate = m.tanggal_sesi || m.date;
                    return mDate === initialSessionDate;
                });

                const initialAtt: Record<string, 'hadir' | 'izin' | 'sakit' | 'alfa'> = {};
                const initialNotes: Record<string, string> = {};
                const initialLate: Record<string, boolean> = {};
                const initialLateMins: Record<string, number> = {};

                (stList || []).forEach((s) => {
                    const sid = String(s.id_user || s.id);
                    const rawAtt = String(s.status_kehadiran || 'hadir');
                    initialAtt[sid] = (rawAtt === 'alpa' ? 'alfa' : rawAtt) as 'hadir' | 'izin' | 'sakit' | 'alfa';
                    if (s.catatan) {
                        initialNotes[sid] = s.catatan;
                    }
                });

                if (sStatus.presensi && Array.isArray(sStatus.presensi)) {
                    sStatus.presensi.forEach((p) => {
                        const siswaObj = asRecord(p.siswa);
                        const sid = String(p.siswa_id || siswaObj.id_user || '');
                        const pStatus = optStr(p.status_kehadiran);
                        if (pStatus) {
                            initialAtt[sid] = (pStatus === 'alpa' ? 'alfa' : pStatus) as 'hadir' | 'izin' | 'sakit' | 'alfa';
                        }
                        const pCatatan = optStr(p.catatan);
                        if (pCatatan) {
                            initialNotes[sid] = pCatatan;
                        }
                        if (p.is_terlambat !== undefined) {
                            initialLate[sid] = Boolean(p.is_terlambat);
                        }
                        if (p.menit_terlambat !== undefined && p.menit_terlambat !== null) {
                            initialLateMins[sid] = Number(p.menit_terlambat) || 0;
                        }
                    });
                }

                setAttendance(initialAtt);
                setAttendanceNotes(initialNotes);
                setLateStatus(initialLate);
                setLateMinutes(initialLateMins);

                if (sStatus.materi_id) {
                    setSelectedMateriId(String(sStatus.materi_id));
                } else if (matchedOnDate) {
                    setSelectedMateriId(String(matchedOnDate.id_materi || matchedOnDate.id));
                } else if (combinedMaterials.length > 0) {
                    setSelectedMateriId(String(combinedMaterials[0].id_materi || combinedMaterials[0].id));
                }

                if (sStatus.theoryActivities) setTheoryActivities(sStatus.theoryActivities);
                if (sStatus.practiceActivities) setPracticeActivities(sStatus.practiceActivities);
                if (sStatus.challenges) setChallenges(sStatus.challenges);

                if (sStatus.ringkasan_jurnal) {
                    setRingkasanJurnal(sStatus.ringkasan_jurnal);
                }
                if (sStatus.rekomendasi_berikutnya) {
                    setRekomendasiBerikutnya(sStatus.rekomendasi_berikutnya);
                }

                const initialSesiAsesmenId =
                    (sStatus.id_sesi || sStatus.id ? String(sStatus.id_sesi || sStatus.id) : '') ||
                    (jList && jList.length > 0 ? String(jList[0].id_sesi || jList[0].id) : '');
                setSelectedAsesmenSesiId(initialSesiAsesmenId);

                const savedAsesmenMap = new Map<string, {
                    capaian: '' | 'tercapai' | 'proses' | 'pendampingan';
                    porto: '' | 'selesai' | 'proses' | 'belum';
                    isCand: boolean;
                    isRec: boolean;
                    note: string;
                }>();

                if (Array.isArray(sStatus.jurnal_asesmen) && sStatus.jurnal_asesmen.length > 0) {
                    sStatus.jurnal_asesmen.forEach((ja) => {
                        const rec = asRecord(ja);
                        const sid = String(rec.siswa_id || asRecord(rec.siswa).id_user || '');
                        if (!sid) return;
                        savedAsesmenMap.set(sid, {
                            capaian: (optStr(rec.capaian_kompetensi) || '') as '' | 'tercapai' | 'proses' | 'pendampingan',
                            porto: (optStr(rec.status_portofolio) || '') as '' | 'selesai' | 'proses' | 'belum',
                            isCand: Boolean(rec.is_kandidat_lomba),
                            isRec: Boolean(rec.is_perlu_recovery),
                            note: optStr(rec.komentar) || '',
                        });
                    });
                } else if (initialSesiAsesmenId && jList && jList.length > 0) {
                    const matchedJournal = jList.find(
                        (j) => String(j.id_sesi || j.id) === String(initialSesiAsesmenId)
                    );
                    if (matchedJournal && (matchedJournal.assessedCount ?? 0) > 0) {
                        (matchedJournal.evaluations || []).forEach((ev) => {
                            const sid = String(ev.studentId || ev.siswa_id || '');
                            if (!sid) return;
                            savedAsesmenMap.set(sid, {
                                capaian: (ev.capaian_kompetensi || '') as '' | 'tercapai' | 'proses' | 'pendampingan',
                                porto: (ev.status_portofolio || '') as '' | 'selesai' | 'proses' | 'belum',
                                isCand: Boolean(ev.is_kandidat_lomba),
                                isRec: Boolean(ev.is_perlu_recovery),
                                note: ev.komentar || ev.note || '',
                            });
                        });
                    }
                }

                const initialComp: Record<string, '' | 'tercapai' | 'proses' | 'pendampingan'> = {};
                const initialPorto: Record<string, '' | 'selesai' | 'proses' | 'belum'> = {};
                const initialCand: Record<string, boolean> = {};
                const initialRec: Record<string, boolean> = {};
                const initialAssessNotes: Record<string, string> = {};

                (stList || []).forEach((s) => {
                    const sid = String(s.id_user || s.id);
                    const saved = savedAsesmenMap.get(sid);
                    initialComp[sid] = saved?.capaian || '';
                    initialPorto[sid] = saved?.porto || '';
                    initialCand[sid] = saved?.isCand ?? false;
                    initialRec[sid] = saved?.isRec ?? false;
                    initialAssessNotes[sid] = saved?.note || '';
                });

                setCompetency(initialComp);
                setPortfolio(initialPorto);
                setCandidates(initialCand);
                setRecovery(initialRec);
                setAssessmentNotes(initialAssessNotes);
                setAsesmenRowErrors({});
                setSavedAsesmenHistoryUrl(
                    savedAsesmenMap.size > 0 && initialSesiAsesmenId
                        ? `/jurnal/history/${initialSesiAsesmenId}?tab=siswa`
                        : null
                );
            } catch (err) {
                console.error('Gagal memuat data halaman jurnal:', err);
                if (isMounted) {
                    setLoadError('Gagal memuat halaman jurnal. Silakan muat ulang halaman.');
                }
            } finally {
                if (isMounted) setLoading(false);
            }
        }

        initPageData();
        return () => {
            isMounted = false;
        };
    }, [userRole]);

    useEffect(() => {
        let isMounted = true;
        sesiBelajarService
            .statusHariIni()
            .then((sStatus) => {
                if (!isMounted || !sStatus) return;
                setSesiStatus(sStatus);
                if (!sStatus.waktu_mulai) {
                    setSessionDate(demoTodayIso);
                }
            })
            .catch(() => {});
        return () => {
            isMounted = false;
        };
    }, [simulatedDay, demoTodayIso]);

    const computeMappingCategory = useCallback((sid: string) => {
        const c = competency[sid];
        const p = portfolio[sid];
        if (!c || !p) {
            return { key: 'unassessed', label: 'Belum Dinilai', dotClass: 'bg-neutral-400' };
        }
        if (c === 'tercapai' && p === 'selesai') {
            return { key: 'fast', label: 'Melampaui Target', dotClass: 'bg-emerald-500' };
        }
        if (c === 'pendampingan' || p === 'belum') {
            return { key: 'slow', label: 'Perlu Pendampingan', dotClass: 'bg-[#D6001C]' };
        }
        return { key: 'middle', label: 'Sesuai Target', dotClass: 'bg-blue-500' };
    }, [competency, portfolio]);

    const filteredAsesmenStudents = useMemo(() => {
        return students.filter((s) => {
            const sid = String(s.id_user || s.id);
            const query = asesmenSearch.toLowerCase().trim();
            const name = (s.name || s.nama_lengkap || '').toLowerCase();
            const nis = (s.identifier || s.username || '').toLowerCase();
            const matchSearch = !query || name.includes(query) || nis.includes(query);

            if (!matchSearch) return false;

            if (mappingFilter === 'all') return true;
            const mapping = computeMappingCategory(sid);
            return mapping.key === mappingFilter;
        });
    }, [students, asesmenSearch, mappingFilter, computeMappingCategory]);

    const attendanceStats = useMemo(() => {
        let hadir = 0;
        let izin = 0;
        let sakit = 0;
        let alfa = 0;
        Object.values(attendance).forEach((status) => {
            if (status === 'hadir') hadir++;
            else if (status === 'izin') izin++;
            else if (status === 'sakit') sakit++;
            else if (status === 'alfa') alfa++;
        });
        return { hadir, izin, sakit, alfa, total: students.length };
    }, [attendance, students]);

    const mappingStats = useMemo(() => {
        let fast = 0;
        let middle = 0;
        let slow = 0;
        let unassessed = 0;
        let candCount = 0;
        let recCount = 0;

        students.forEach((s) => {
            const sid = String(s.id_user || s.id);
            const cat = computeMappingCategory(sid).key;
            if (cat === 'fast') fast++;
            else if (cat === 'slow') slow++;
            else if (cat === 'middle') middle++;
            else unassessed++;

            if (candidates[sid]) candCount++;
            if (recovery[sid]) recCount++;
        });

        return { fast, middle, slow, unassessed, candidates: candCount, recovery: recCount };
    }, [students, computeMappingCategory, candidates, recovery]);

    const scrollToElementId = (elementId: string) => {
        if (typeof document === 'undefined') return;
        const el = document.getElementById(elementId);
        if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        } else if (typeof window !== 'undefined') {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
    };

    const handleMarkAllPresent = async () => {
        const next: Record<string, 'hadir' | 'izin' | 'sakit' | 'alfa'> = {};
        students.forEach((s) => {
            const sid = String(s.id_user || s.id);
            next[sid] = 'hadir';
        });
        setAttendance(next);

        const targetSesiId = sesiStatus.id_sesi || sesiStatus.id;
        if (targetSesiId && sesiStatus.is_active) {
            try {
                await sesiBelajarService.simpanPresensiBatch(
                    targetSesiId,
                    students.map((s) => {
                        const sid = String(s.id_user || s.id);
                        return {
                            siswa_id: sid,
                            status_kehadiran: 'hadir' as const,
                            catatan: attendanceNotes[sid] || undefined,
                        };
                    })
                );
                showStatusMessage('success', 'Semua siswa ditandai Hadir dan tersimpan di database.', 3000);
            } catch {
                showStatusMessage('error', 'Gagal menyinkronkan sebagian presensi ke database.', 3500);
            }
        } else {
            showStatusMessage('success', 'Semua siswa ditandai Hadir.', 3000);
        }
    };

    const handleAttendanceChange = async (sid: string, status: 'hadir' | 'izin' | 'sakit' | 'alfa') => {
        setAttendance((prev) => ({ ...prev, [sid]: status }));
        if (status !== 'hadir') {
            setLateStatus((prev) => ({ ...prev, [sid]: false }));
        }

        const targetSesiId = sesiStatus.id_sesi || sesiStatus.id;
        if (targetSesiId && sesiStatus.is_active) {
            setPresensiSyncStatus((prev) => ({ ...prev, [sid]: 'saving' }));
            try {
                await sesiBelajarService.simpanPresensiItem(targetSesiId, {
                    siswa_id: sid,
                    status_kehadiran: status,
                    catatan: attendanceNotes[sid] || undefined,
                    is_terlambat: status === 'hadir' ? Boolean(lateStatus[sid]) : false,
                    menit_terlambat: status === 'hadir' && lateStatus[sid] ? (lateMinutes[sid] ?? 15) : 0,
                });
                setPresensiSyncStatus((prev) => ({ ...prev, [sid]: 'saved' }));
                setTimeout(() => {
                    setPresensiSyncStatus((prev) => ({ ...prev, [sid]: 'idle' }));
                }, 2000);
            } catch (err) {
                console.error('Error syncing presensi to database:', err);
                setPresensiSyncStatus((prev) => ({ ...prev, [sid]: 'error' }));
                showStatusMessage('error', 'Gagal menyimpan perubahan status kehadiran siswa.', 3500);
            }
        }
    };

    const handleLateToggle = async (sid: string) => {
        const nextLate = !lateStatus[sid];
        const nextMins = nextLate ? (lateMinutes[sid] ?? 15) : 0;
        setLateStatus((prev) => ({ ...prev, [sid]: nextLate }));
        if (nextLate && lateMinutes[sid] === undefined) {
            setLateMinutes((prev) => ({ ...prev, [sid]: 15 }));
        }

        const targetSesiId = sesiStatus.id_sesi || sesiStatus.id;
        if (targetSesiId && sesiStatus.is_active) {
            setPresensiSyncStatus((prev) => ({ ...prev, [sid]: 'saving' }));
            try {
                await sesiBelajarService.simpanPresensiItem(targetSesiId, {
                    siswa_id: sid,
                    status_kehadiran: attendance[sid] || 'hadir',
                    catatan: attendanceNotes[sid] || undefined,
                    is_terlambat: nextLate,
                    menit_terlambat: nextMins,
                });
                setPresensiSyncStatus((prev) => ({ ...prev, [sid]: 'saved' }));
                setTimeout(() => {
                    setPresensiSyncStatus((prev) => ({ ...prev, [sid]: 'idle' }));
                }, 2000);
            } catch {
                setPresensiSyncStatus((prev) => ({ ...prev, [sid]: 'error' }));
                showStatusMessage('error', 'Gagal menyimpan status keterlambatan siswa.', 3500);
            }
        }
    };

    const handleLateMinutesChange = (sid: string, mins: number) => {
        setLateMinutes((prev) => ({ ...prev, [sid]: Math.max(0, Math.min(240, mins || 0)) }));
    };

    const handleNoteChange = (sid: string, text: string) => {
        setAttendanceNotes((prev) => ({ ...prev, [sid]: text }));
    };

    const handleNoteBlur = async (sid: string) => {
        const targetSesiId = sesiStatus.id_sesi || sesiStatus.id;
        if (targetSesiId && sesiStatus.is_active) {
            setPresensiSyncStatus((prev) => ({ ...prev, [sid]: 'saving' }));
            try {
                await sesiBelajarService.simpanPresensiItem(targetSesiId, {
                    siswa_id: sid,
                    status_kehadiran: attendance[sid] || 'hadir',
                    catatan: attendanceNotes[sid] || undefined,
                    is_terlambat: (attendance[sid] || 'hadir') === 'hadir' ? Boolean(lateStatus[sid]) : false,
                    menit_terlambat: (attendance[sid] || 'hadir') === 'hadir' && lateStatus[sid] ? (lateMinutes[sid] ?? 15) : 0,
                });
                setPresensiSyncStatus((prev) => ({ ...prev, [sid]: 'saved' }));
                setTimeout(() => {
                    setPresensiSyncStatus((prev) => ({ ...prev, [sid]: 'idle' }));
                }, 2000);
            } catch {
                setPresensiSyncStatus((prev) => ({ ...prev, [sid]: 'error' }));
                showStatusMessage('error', 'Gagal menyimpan catatan presensi siswa.', 3500);
            }
        }
    };

    const handleDirectCheckIn = async () => {
        setIsCheckingIn(true);
        setValidationError(null);
        try {
            const chosenMateriId =
                selectedMateriId ||
                matchedMaterialToday?.id ||
                matchedMaterialToday?.id_materi ||
                (materiList[0] ? (materiList[0].id_materi || materiList[0].id) : undefined);

            const resRaw = await sesiBelajarService.checkIn({
                materi_id: chosenMateriId,
            });
            const res = asRecord(resRaw);
            const resData = asRecord(res.data);
            const updated = await sesiBelajarService.statusHariIni();

            const targetSesiId = updated.id_sesi || optStr(resData.id_sesi);

            if (updated.id_sesi) {
                setSesiStatus(updated);
            } else if (optStr(resData.id_sesi)) {
                const newId = optStr(resData.id_sesi);
                setSesiStatus({
                    id_sesi: newId,
                    id: newId,
                    is_active: true,
                    sudah_check_in: true,
                    waktu_mulai: new Date().toISOString(),
                    materi_id: chosenMateriId,
                });
            } else {
                setSesiStatus((prev) => ({
                    ...prev,
                    is_active: true,
                    sudah_check_in: true,
                    waktu_mulai: new Date().toISOString(),
                    materi_id: chosenMateriId,
                }));
            }

            if (chosenMateriId) {
                setSelectedMateriId(String(chosenMateriId));
            }
            if (targetSesiId) {
                setSelectedAsesmenSesiId(String(targetSesiId));
            }

            if (targetSesiId) {
                try {
                    const stList = await sesiBelajarService.getDaftarSiswa(targetSesiId);
                    if (stList && stList.length > 0) {
                        setStudents(stList);
                    }
                } catch (refreshErr) {
                    showStatusMessage(
                        'error',
                        refreshErr instanceof Error && refreshErr.message
                            ? refreshErr.message
                            : 'Gagal memuat daftar siswa sesi setelah presensi masuk.',
                        4000
                    );
                }
            }

            showStatusMessage(
                'success',
                'Presensi masuk berhasil. Sesi kelas aktif dan presensi siswa siap diisi.',
                3500
            );
        } catch (err: unknown) {
            showStatusMessage('error', (err instanceof Error ? err.message : '') || 'Gagal memulai sesi kelas.', 3500);
        } finally {
            setIsCheckingIn(false);
        }
    };

    const handleFotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const fileErr = validateUploadFile(file, {
            allowedExtensions: IMAGE_UPLOAD_EXTENSIONS,
            maxSizeMb: 5,
            label: 'Foto dokumentasi',
        });
        if (fileErr) {
            e.target.value = '';
            setQuickFieldErrors((prev) => ({ ...prev, foto: fileErr }));
            showStatusMessage('error', fileErr, 4000);
            return;
        }
        if (fotoPreview) {
            URL.revokeObjectURL(fotoPreview);
        }
        setFotoFile(file);
        const url = URL.createObjectURL(file);
        setFotoPreview(url);
        setQuickFieldErrors((prev) => ({ ...prev, foto: undefined }));
        setValidationError(null);
    };

    const handleRemoveFoto = () => {
        setFotoFile(null);
        if (fotoPreview) {
            URL.revokeObjectURL(fotoPreview);
            setFotoPreview(null);
        }
        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
    };

    const validateQuickJournalBeforeEnd = () => {
        const nextErrors: {
            materi?: string;
            ringkasan?: string;
            activities?: string;
            foto?: string;
        } = {};

        if (!selectedMateriId) {
            nextErrors.materi = 'Pilih modul materi pembelajaran yang diajarkan.';
        }
        if (!ringkasanJurnal.trim()) {
            nextErrors.ringkasan = 'Ringkasan materi & KBM wajib diisi.';
        }
        if (!theoryActivities.trim() && !practiceActivities.trim()) {
            nextErrors.activities = 'Isi minimal Aktivitas Teori atau Aktivitas Praktik.';
        }
        if (!fotoFile && !sesiStatus.foto_dokumentasi) {
            nextErrors.foto = 'Foto bukti dokumentasi KBM wajib dilampirkan.';
        }

        const missingLabels: string[] = [];
        if (nextErrors.materi) missingLabels.push('Modul Pembelajaran');
        if (nextErrors.ringkasan) missingLabels.push('Ringkasan Materi & KBM');
        if (nextErrors.activities) missingLabels.push('Aktivitas Teori / Praktik');
        if (nextErrors.foto) missingLabels.push('Foto Dokumentasi');

        setQuickFieldErrors(nextErrors);
        if (missingLabels.length > 0) {
            const msg = `Lengkapi isian wajib berikut sebelum mengakhiri kelas: ${missingLabels.join(', ')}.`;
            setValidationError(msg);
            showStatusMessage('error', msg, 4000);
            const firstId = nextErrors.materi
                ? 'jurnal-field-materi'
                : nextErrors.ringkasan
                ? 'jurnal-field-ringkasan'
                : nextErrors.activities
                ? 'jurnal-field-activities'
                : 'jurnal-field-foto';
            scrollToElementId(firstId);
            return false;
        }

        setValidationError(null);
        return true;
    };

    const handleSaveDraft = async () => {
        const targetSesiId = sesiStatus.id_sesi || sesiStatus.id;
        if (!targetSesiId) {
            const msg = 'Sesi kelas tidak ditemukan. Silakan mulai kelas terlebih dahulu.';
            setValidationError(msg);
            showStatusMessage('error', msg, 3500);
            return;
        }

        const hasAnyContent =
            Boolean(selectedMateriId) ||
            Boolean(ringkasanJurnal.trim()) ||
            Boolean(theoryActivities.trim()) ||
            Boolean(practiceActivities.trim()) ||
            Boolean(challenges.trim()) ||
            Boolean(rekomendasiBerikutnya.trim()) ||
            Boolean(fotoFile || sesiStatus.foto_dokumentasi);

        if (!hasAnyContent) {
            const msg = 'Isi minimal Modul Pembelajaran atau Ringkasan Materi & KBM sebelum menyimpan draf.';
            setQuickFieldErrors({
                materi: !selectedMateriId ? 'Pilih modul materi atau isi catatan pembelajaran.' : undefined,
                ringkasan: !ringkasanJurnal.trim() ? 'Tuliskan ringkasan/catatan pembelajaran.' : undefined,
            });
            setValidationError(msg);
            showStatusMessage('error', msg, 3500);
            scrollToElementId('jurnal-field-materi');
            return;
        }

        try {
            setSubmitting(true);
            setValidationError(null);
            setQuickFieldErrors({});
            const presensiPayload = students.map((s) => {
                const sid = String(s.id_user || s.id);
                const status = attendance[sid] || 'hadir';
                return {
                    siswa_id: s.id_user || s.id,
                    status_kehadiran: status,
                    catatan: attendanceNotes[sid] || undefined,
                    is_terlambat: status === 'hadir' ? Boolean(lateStatus[sid]) : false,
                    menit_terlambat: status === 'hadir' && lateStatus[sid] ? (lateMinutes[sid] ?? 15) : 0,
                };
            });

            await sesiBelajarService.simpanJournal(targetSesiId, {
                materi_id: selectedMateriId || null,
                ringkasan_jurnal: ringkasanJurnal.trim(),
                rekomendasi_berikutnya: rekomendasiBerikutnya.trim() || undefined,
                theoryActivities: theoryActivities.trim() || undefined,
                practiceActivities: practiceActivities.trim() || undefined,
                challenges: challenges.trim() || undefined,
                foto_dokumentasi: fotoFile,
                presensi: presensiPayload,
                finalisasi: false,
            });

            showStatusMessage('success', 'Draf jurnal kelas berhasil disimpan.', 3500);
        } catch (err: unknown) {
            showStatusMessage('error', (err instanceof Error ? err.message : '') || 'Gagal menyimpan draft.', 3500);
        } finally {
            setSubmitting(false);
        }
    };

    const handleOpenEndClassModal = () => {
        if (!validateQuickJournalBeforeEnd()) {
            return;
        }
        setShowEndClassConfirm(true);
    };

    const handleConfirmEndClass = async (target: 'dashboard' | 'asesmen' = 'dashboard') => {
        const targetSesiId = sesiStatus.id_sesi || sesiStatus.id;
        if (!targetSesiId) {
            showStatusMessage('error', 'Sesi kelas tidak ditemukan.', 3500);
            setShowEndClassConfirm(false);
            return;
        }

        if (!validateQuickJournalBeforeEnd()) {
            setShowEndClassConfirm(false);
            return;
        }

        try {
            setSubmitting(true);
            setSubmittingTarget(target);
            setValidationError(null);

            const presensiPayload = students.map((s) => {
                const sid = String(s.id_user || s.id);
                const status = attendance[sid] || 'hadir';
                return {
                    siswa_id: s.id_user || s.id,
                    status_kehadiran: status,
                    catatan: attendanceNotes[sid] || undefined,
                    is_terlambat: status === 'hadir' ? Boolean(lateStatus[sid]) : false,
                    menit_terlambat: status === 'hadir' && lateStatus[sid] ? (lateMinutes[sid] ?? 15) : 0,
                };
            });

            await sesiBelajarService.simpanJournal(targetSesiId, {
                materi_id: selectedMateriId,
                ringkasan_jurnal: ringkasanJurnal.trim(),
                rekomendasi_berikutnya: rekomendasiBerikutnya.trim() || undefined,
                theoryActivities: theoryActivities.trim() || undefined,
                practiceActivities: practiceActivities.trim() || undefined,
                challenges: challenges.trim() || undefined,
                foto_dokumentasi: fotoFile,
                presensi: presensiPayload,
                finalisasi: true,
            });

            setShowEndClassConfirm(false);
            setSelectedAsesmenSesiId(String(targetSesiId));
            setSesiStatus((prev) => ({
                ...prev,
                is_active: false,
                is_completed_today: true,
                waktu_selesai: new Date().toISOString(),
            }));

            journalService.getAll().then((list) => setAllJournals(list || [])).catch(() => {});

            const selectedModuleObj = materiList.find((m) => String(m.id_materi || m.id) === String(selectedMateriId));
            setJustCompletedSession({
                waktu_mulai: sesiStatus.waktu_mulai || '13:00 WIB',
                waktu_selesai: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WIB',
                modul: selectedModuleObj?.judul_materi || selectedModuleObj?.judul || 'Materi Pembelajaran',
                ringkasan: ringkasanJurnal,
                stats: attendanceStats,
            });

            if (target === 'asesmen') {
                setActiveTab('asesmen');
                showStatusMessage(
                    'success',
                    'Jurnal KBM berhasil disimpan. Silakan lanjutkan pengisian asesmen.',
                    4000
                );
            } else {
                router.push('/jurnal/history');
            }
        } catch (err: unknown) {
            showStatusMessage('error', (err instanceof Error ? err.message : '') || 'Gagal mengakhiri kelas.', 4000);
            setShowEndClassConfirm(false);
        } finally {
            setSubmitting(false);
            setSubmittingTarget(null);
        }
    };

    const handleSelectAsesmenSesi = (sesiId: string) => {
        setSelectedAsesmenSesiId(sesiId);
        setAsesmenRowErrors({});
        setValidationError(null);

        const matchedJournal = allJournals.find((j) => String(j.id_sesi || j.id) === String(sesiId));
        const hasTodaySesiMatch = String(sesiStatus.id_sesi || sesiStatus.id || '') === String(sesiId);

        const nextMap = new Map<string, {
            capaian: '' | 'tercapai' | 'proses' | 'pendampingan';
            porto: '' | 'selesai' | 'proses' | 'belum';
            isCand: boolean;
            isRec: boolean;
            note: string;
        }>();

        if (hasTodaySesiMatch && Array.isArray(sesiStatus.jurnal_asesmen) && sesiStatus.jurnal_asesmen.length > 0) {
            sesiStatus.jurnal_asesmen.forEach((ja) => {
                const rec = asRecord(ja);
                const sid = String(rec.siswa_id || asRecord(rec.siswa).id_user || '');
                if (!sid) return;
                nextMap.set(sid, {
                    capaian: (optStr(rec.capaian_kompetensi) || '') as '' | 'tercapai' | 'proses' | 'pendampingan',
                    porto: (optStr(rec.status_portofolio) || '') as '' | 'selesai' | 'proses' | 'belum',
                    isCand: Boolean(rec.is_kandidat_lomba),
                    isRec: Boolean(rec.is_perlu_recovery),
                    note: optStr(rec.komentar) || '',
                });
            });
        } else if (matchedJournal && (matchedJournal.assessedCount ?? 0) > 0) {
            (matchedJournal.evaluations || []).forEach((ev) => {
                const sid = String(ev.studentId || ev.siswa_id || '');
                if (!sid) return;
                nextMap.set(sid, {
                    capaian: (ev.capaian_kompetensi || '') as '' | 'tercapai' | 'proses' | 'pendampingan',
                    porto: (ev.status_portofolio || '') as '' | 'selesai' | 'proses' | 'belum',
                    isCand: Boolean(ev.is_kandidat_lomba),
                    isRec: Boolean(ev.is_perlu_recovery),
                    note: ev.komentar || ev.note || '',
                });
            });
        }

        const nextComp: Record<string, '' | 'tercapai' | 'proses' | 'pendampingan'> = {};
        const nextPorto: Record<string, '' | 'selesai' | 'proses' | 'belum'> = {};
        const nextCand: Record<string, boolean> = {};
        const nextRec: Record<string, boolean> = {};
        const nextNotes: Record<string, string> = {};

        students.forEach((s) => {
            const sid = String(s.id_user || s.id);
            const saved = nextMap.get(sid);
            nextComp[sid] = saved?.capaian || '';
            nextPorto[sid] = saved?.porto || '';
            nextCand[sid] = saved?.isCand ?? false;
            nextRec[sid] = saved?.isRec ?? false;
            nextNotes[sid] = saved?.note || '';
        });

        setCompetency(nextComp);
        setPortfolio(nextPorto);
        setCandidates(nextCand);
        setRecovery(nextRec);
        setAssessmentNotes(nextNotes);
        setSavedAsesmenHistoryUrl(
            nextMap.size > 0 && sesiId ? `/jurnal/history/${sesiId}?tab=siswa` : null
        );
    };

    const handleSaveAsesmen = async () => {
        const targetSesiId = selectedAsesmenSesiId || (sesiStatus.id_sesi ? String(sesiStatus.id_sesi) : '');
        if (!targetSesiId) {
            const msg = 'Belum ada sesi Jurnal Kelas yang dipilih/tersedia. Mulai dan simpan Jurnal Kelas terlebih dahulu.';
            setValidationError(msg);
            showStatusMessage('error', msg, 4000);
            scrollToElementId('asesmen-field-sesi');
            return;
        }

        if (students.length === 0) {
            const msg = 'Belum ada daftar siswa di bidang ini untuk dinilai.';
            setValidationError(msg);
            showStatusMessage('error', msg, 4000);
            return;
        }

        const rowErrors: Record<string, string> = {};
        let hasAnyComment = false;

        students.forEach((s) => {
            const sid = String(s.id_user || s.id);
            const comp = competency[sid] || '';
            const porto = portfolio[sid] || '';
            const note = (assessmentNotes[sid] || '').trim();
            if (note) hasAnyComment = true;

            if (!comp && !porto) {
                rowErrors[sid] = 'Pilih Capaian Kompetensi & Status Portofolio.';
            } else if (!comp) {
                rowErrors[sid] = 'Pilih Capaian Kompetensi siswa.';
            } else if (!porto) {
                rowErrors[sid] = 'Pilih Status Portofolio siswa.';
            } else if (!note && (comp === 'pendampingan' || recovery[sid] || candidates[sid])) {
                rowErrors[sid] = 'Isi masukan evaluasi untuk siswa yang ditandai.';
            }
        });

        if (Object.keys(rowErrors).length > 0) {
            setAsesmenRowErrors(rowErrors);
            const count = Object.keys(rowErrors).length;
            const msg = `${count} siswa belum lengkap penilaiannya. Lengkapi pilihan Capaian, Portofolio, dan masukan evaluasi yang ditandai merah.`;
            setValidationError(msg);
            showStatusMessage('error', msg, 4500);
            const firstBadSid = Object.keys(rowErrors)[0];
            const isMobileViewport = typeof window !== 'undefined' && window.innerWidth < 768;
            scrollToElementId(`${isMobileViewport ? 'asesmen-row-mobile' : 'asesmen-row-desktop'}-${firstBadSid}`);
            return;
        }

        if (!hasAnyComment) {
            setAsesmenRowErrors({});
            const msg = 'Isi minimal satu masukan evaluasi siswa sebelum menyimpan penilaian.';
            setValidationError(msg);
            showStatusMessage('error', msg, 4500);
            return;
        }

        setAsesmenRowErrors({});
        setValidationError(null);

        try {
            setIsSavingAsesmen(true);
            const assessmentPayload = students.map((s) => {
                const sid = String(s.id_user || s.id);
                return {
                    siswa_id: s.id_user || s.id,
                    capaian_kompetensi: competency[sid] as 'tercapai' | 'proses' | 'pendampingan',
                    status_portofolio: portfolio[sid] as 'selesai' | 'proses' | 'belum',
                    is_kandidat_lomba: Boolean(candidates[sid]),
                    is_perlu_recovery: Boolean(recovery[sid]),
                    komentar: assessmentNotes[sid]?.trim() || undefined,
                };
            });

            await sesiBelajarService.simpanJurnalAsesmenBatch(targetSesiId, {
                siswa: assessmentPayload,
            });

            const historyHref = `/jurnal/history/${targetSesiId}?tab=siswa`;
            setSavedAsesmenHistoryUrl(historyHref);
            journalService.getAll().then((list) => setAllJournals(list || [])).catch(() => {});

            showStatusMessage(
                'success',
                'Penilaian siswa berhasil tersimpan ke Riwayat Jurnal.',
                4000
            );
        } catch (err: unknown) {
            showStatusMessage('error', (err instanceof Error ? err.message : '') || 'Gagal menyimpan penilaian asesmen.', 4000);
        } finally {
            setIsSavingAsesmen(false);
        }
    };

    const mentorBidangName =
        currentUser?.bidang_kompetensi?.nama_bidang ||
        materiList[0]?.bidang ||
        'Bidang Keahlian DTP';

    const formatStartTime = (timeStr?: string) => {
        if (!timeStr) return '13:00 WIB';
        try {
            const date = new Date(timeStr);
            if (isNaN(date.getTime())) return timeStr;
            return date.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WIB';
        } catch {
            return timeStr;
        }
    };

    const formatReadableDate = (dateStr: string) => {
        try {
            const date = new Date(dateStr);
            if (isNaN(date.getTime())) return dateStr;
            return date.toLocaleDateString('id-ID', {
                weekday: 'long',
                day: 'numeric',
                month: 'short',
                year: 'numeric',
            });
        } catch {
            return dateStr;
        }
    };

    const isIndustryMentor = userRole === 'industry_mentor' || (currentUser?.role as string) === 'pengajar_industri';
    const targetDayName = sesiStatus.target_day_name || (isIndustryMentor ? 'Kamis' : 'Rabu');
    const partnerRoleLabel = isIndustryMentor ? 'Guru Internal (Rabu)' : 'Mentor Industri (Kamis)';

    const partnerLatestJournal = useMemo(() => {
        return findLatestPartnerJournal({
            journals: allJournals,
            isIndustryMentor,
            mentorBidangId: currentUser?.bidang_id,
            mentorBidangName,
            currentUserId: currentUser?.id_user || currentUser?.id,
        });
    }, [allJournals, isIndustryMentor, currentUser, mentorBidangName]);

    const studentSummariesById = useMemo(() => {
        const result: Record<string, StudentAssessmentSummary> = {};
        const selectedSesiId = String(selectedAsesmenSesiId || '');
        const ownRole = isIndustryMentor ? 'pengajar_industri' : 'pengajar_internal';

        for (const s of students) {
            const sid = String(s.id_user || s.id);
            const items: Array<{ capaian_kompetensi?: string; status_portofolio?: string; pengajar_role?: string }> = [];

            for (const j of allJournals) {
                if (selectedSesiId && String(j.id) === selectedSesiId) continue;
                const ev = (j.evaluations || []).find((e) => String(e.studentId || e.siswa_id || '') === sid);
                if (!ev) continue;
                items.push({
                    capaian_kompetensi: ev.capaian_kompetensi,
                    status_portofolio: ev.status_portofolio,
                    pengajar_role: j.mentorRole || (j.sessionType === 'review' ? 'pengajar_industri' : 'pengajar_internal'),
                });
            }

            if (competency[sid] && portfolio[sid]) {
                items.push({
                    capaian_kompetensi: competency[sid],
                    status_portofolio: portfolio[sid],
                    pengajar_role: ownRole,
                });
            }

            result[sid] = computeStudentAssessmentSummary(items);
        }

        return result;
    }, [students, allJournals, selectedAsesmenSesiId, isIndustryMentor, competency, portfolio]);

    const matchedMaterialToday = useMemo(() => {
        return (
            materiList.find((m) => {
                const mDate = m.tanggal_sesi || m.date;
                return mDate === sessionDate;
            }) || null
        );
    }, [materiList, sessionDate]);

    const teacherDisplayName =
        currentUser?.nama_lengkap ||
        currentUser?.name ||
        sesiStatus.pengajar_nama ||
        'Pengajar DTP';

    const isNotTeachingDay = sesiStatus.reason_code === 'NOT_TEACHING_DAY' || sesiStatus.is_teaching_day === false;
    const isBeforeHours = sesiStatus.reason_code === 'BEFORE_HOURS' || sesiStatus.is_before_hours === true;
    const isNoMaterials = sesiStatus.reason_code === 'NO_MATERIALS' || sesiStatus.has_materials === false || (materiList.length === 0 && !sesiStatus.has_schedule);

    const asesmenSesiOptions = useMemo(() => {
        const list: Array<{ id: string; label: string }> = [];
        const seen = new Set<string>();

        const activeOrTodayId = sesiStatus.id_sesi || sesiStatus.id;
        if (activeOrTodayId) {
            const idStr = String(activeOrTodayId);
            const activeTopic =
                materiList.find((m) => String(m.id_materi || m.id) === String(selectedMateriId))?.judul_materi ||
                sesiStatus.completed_session?.materi?.judul_materi ||
                sesiStatus.topik ||
                'Sesi Hari Ini';
            list.push({
                id: idStr,
                label: `${formatReadableDate(sessionDate)} — ${activeTopic}${sesiStatus.is_active ? ' (Aktif)' : ''}`,
            });
            seen.add(idStr);
        }

        const myUid = String(currentUser?.id_user || currentUser?.id || '');
        const myBidangId = currentUser?.bidang_id ? String(currentUser.bidang_id) : '';
        allJournals.forEach((j) => {
            const jid = String(j.id_sesi || j.id || '');
            if (!jid || seen.has(jid)) return;
            const sameOwner = myUid && String(j.mentorId || j.pengajar_id || '') === myUid;
            const sameBidang = myBidangId && String(j.subjectId || '') === myBidangId;
            if (myUid && !sameOwner && !sameBidang) return;
            const dateStr = j.date ? formatReadableDate(j.date) : 'Sesi KBM';
            list.push({
                id: jid,
                label: `${dateStr} — ${j.topic || 'Pembelajaran DTP'}`,
            });
            seen.add(jid);
        });

        return list;
    }, [sesiStatus, allJournals, materiList, selectedMateriId, sessionDate, currentUser]);

    if (loading) {
        return (
            <div className="w-full h-96 flex flex-col items-center justify-center gap-2">
                <Loader2 className="w-6 h-6 animate-spin text-[#D6001C]" />
                <p className="text-xs text-neutral-500 font-medium">Memuat status sesi mengajar...</p>
            </div>
        );
    }

    return (
        <div className="w-full max-w-[1680px] mx-auto pb-16">
            <div className="hidden md:flex items-center justify-between gap-2 pt-1 mb-4">
                <div className="min-w-0">
                    <h1 className="text-xl sm:text-2xl font-black text-neutral-900 tracking-tight whitespace-nowrap">
                        Jurnal Mengajar
                    </h1>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                    <Link
                        href="/jurnal/history"
                        className="inline-flex items-center gap-1.5 h-9 px-3.5 bg-white border border-neutral-200/90 hover:border-neutral-900 rounded-xl text-neutral-800 text-xs font-semibold shadow-2xs transition-all cursor-pointer whitespace-nowrap shrink-0"
                    >
                        <History className="w-3.5 h-3.5 text-neutral-500" />
                        <span>Riwayat Sesi</span>
                    </Link>
                </div>
            </div>

            <div className="space-y-4">
            <div className="-mx-3.5 sm:-mx-6 md:mx-0 -mt-3.5 sm:-mt-6 md:mt-0 border-b border-t-0 md:border border-neutral-200 bg-white md:rounded-xl shadow-2xs overflow-hidden">
                <div className="flex items-center justify-between">
                    <div className="flex items-center flex-1 min-w-0">
                        <button
                            type="button"
                            onClick={() => setActiveTab('quick')}
                            className={clsx(
                                'flex-1 sm:flex-none min-h-[44px] py-3 px-3 sm:px-6 text-[13px] sm:text-xs font-semibold flex items-center justify-center gap-1.5 sm:gap-2 border-b-2 transition-all cursor-pointer min-w-0',
                                activeTab === 'quick'
                                    ? 'border-[#D6001C] text-neutral-900 font-bold bg-neutral-50/50'
                                    : 'border-transparent text-neutral-500 hover:text-neutral-900 hover:bg-neutral-50/30'
                            )}
                        >
                            <BookOpen className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-neutral-600 shrink-0" />
                            <span className="truncate">
                                <span className="sm:hidden">Jurnal Kelas</span>
                                <span className="hidden sm:inline">Jurnal Kelas (KBM)</span>
                            </span>
                            {sesiStatus.is_active && (
                                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" title="Sesi Sedang Aktif" />
                            )}
                        </button>

                        <button
                            type="button"
                            onClick={() => setActiveTab('asesmen')}
                            className={clsx(
                                'flex-1 sm:flex-none min-h-[44px] py-3 px-3 sm:px-6 text-[13px] sm:text-xs font-semibold flex items-center justify-center gap-1.5 sm:gap-2 border-b-2 transition-all cursor-pointer min-w-0',
                                activeTab === 'asesmen'
                                    ? 'border-[#D6001C] text-neutral-900 font-bold bg-neutral-50/50'
                                    : 'border-transparent text-neutral-500 hover:text-neutral-900 hover:bg-neutral-50/30'
                            )}
                        >
                            <GraduationCap className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-neutral-600 shrink-0" />
                            <span className="truncate">
                                <span className="sm:hidden">Penilaian</span>
                                <span className="hidden sm:inline">Penilaian Berkala Siswa</span>
                            </span>
                            <span className="hidden sm:inline-block text-[11px] font-mono px-2 py-0.5 rounded-full bg-neutral-100 text-neutral-700 font-bold shrink-0">
                                {students.length} Siswa
                            </span>
                        </button>
                    </div>

                    <Link
                        href="/jurnal/history"
                        className="md:hidden inline-flex items-center gap-1.5 min-h-[44px] px-3.5 text-xs font-semibold text-neutral-700 hover:text-neutral-900 border-l border-neutral-200/80 shrink-0"
                    >
                        <History className="w-3.5 h-3.5 text-neutral-500" />
                        <span>Riwayat</span>
                    </Link>
                </div>
            </div>

            <Toast
                message={statusMessage?.text ?? null}
                variant={statusMessage?.type}
                onClose={() => setStatusMessage(null)}
            />

            {loadError && (
                <FormNotice variant="error" onClose={() => setLoadError(null)}>
                    {loadError}
                </FormNotice>
            )}

            {validationError && (
                <FormNotice variant="warning" onClose={() => setValidationError(null)}>
                    {validationError}
                </FormNotice>
            )}

            {activeTab === 'quick' && (
                <JurnalQuickFormTab
                    sesiStatus={sesiStatus}
                    justCompletedSession={justCompletedSession}
                    mentorBidangName={mentorBidangName}
                    targetDayName={targetDayName}
                    isNotTeachingDay={isNotTeachingDay}
                    isBeforeHours={isBeforeHours}
                    isNoMaterials={isNoMaterials}
                    isCheckingIn={isCheckingIn}
                    submitting={submitting}
                    sessionDate={sessionDate}
                    matchedMaterialToday={matchedMaterialToday}
                    partnerLatestJournal={partnerLatestJournal}
                    partnerRoleLabel={partnerRoleLabel}
                    materiList={materiList}
                    selectedMateriId={selectedMateriId}
                    setSelectedMateriId={(id) => {
                        setSelectedMateriId(id);
                        setQuickFieldErrors((prev) => ({ ...prev, materi: undefined }));
                        setValidationError(null);
                    }}
                    teacherDisplayName={teacherDisplayName}
                    theoryActivities={theoryActivities}
                    setTheoryActivities={(val) => {
                        setTheoryActivities(val);
                        setQuickFieldErrors((prev) => ({ ...prev, activities: undefined }));
                        setValidationError(null);
                    }}
                    practiceActivities={practiceActivities}
                    setPracticeActivities={(val) => {
                        setPracticeActivities(val);
                        setQuickFieldErrors((prev) => ({ ...prev, activities: undefined }));
                        setValidationError(null);
                    }}
                    challenges={challenges}
                    setChallenges={setChallenges}
                    ringkasanJurnal={ringkasanJurnal}
                    setRingkasanJurnal={(val) => {
                        setRingkasanJurnal(val);
                        setQuickFieldErrors((prev) => ({ ...prev, ringkasan: undefined }));
                        setValidationError(null);
                    }}
                    rekomendasiBerikutnya={rekomendasiBerikutnya}
                    setRekomendasiBerikutnya={setRekomendasiBerikutnya}
                    fileInputRef={fileInputRef}
                    fotoFile={fotoFile}
                    fieldErrors={quickFieldErrors}
                    students={students}
                    attendance={attendance}
                    attendanceNotes={attendanceNotes}
                    lateStatus={lateStatus}
                    lateMinutes={lateMinutes}
                    attendanceStats={attendanceStats}
                    formatStartTime={formatStartTime}
                    formatReadableDate={formatReadableDate}
                    onSwitchTab={setActiveTab}
                    onDirectCheckIn={handleDirectCheckIn}
                    onFotoChange={handleFotoChange}
                    onRemoveFoto={handleRemoveFoto}
                    onSaveDraft={handleSaveDraft}
                    onOpenEndClassModal={handleOpenEndClassModal}
                    onMarkAllPresent={handleMarkAllPresent}
                    onAttendanceChange={handleAttendanceChange}
                    onLateToggle={handleLateToggle}
                    onLateMinutesChange={handleLateMinutesChange}
                    onNoteChange={handleNoteChange}
                    onNoteBlur={handleNoteBlur}
                />
            )}

            {activeTab === 'asesmen' && (
                <JurnalAsesmenTab
                    sesiOptions={asesmenSesiOptions}
                    selectedSesiId={selectedAsesmenSesiId}
                    onSelectSesiId={handleSelectAsesmenSesi}
                    mappingStats={mappingStats}
                    mappingFilter={mappingFilter}
                    setMappingFilter={setMappingFilter}
                    asesmenSearch={asesmenSearch}
                    setAsesmenSearch={setAsesmenSearch}
                    students={students}
                    filteredAsesmenStudents={filteredAsesmenStudents}
                    competency={competency}
                    setCompetency={setCompetency}
                    portfolio={portfolio}
                    setPortfolio={setPortfolio}
                    candidates={candidates}
                    setCandidates={setCandidates}
                    recovery={recovery}
                    setRecovery={setRecovery}
                    assessmentNotes={assessmentNotes}
                    setAssessmentNotes={setAssessmentNotes}
                    asesmenRowErrors={asesmenRowErrors}
                    clearRowError={(sid) => {
                        setAsesmenRowErrors((prev) => {
                            if (!prev[sid]) return prev;
                            const next = { ...prev };
                            delete next[sid];
                            return next;
                        });
                    }}
                    savedHistoryUrl={savedAsesmenHistoryUrl}
                    isSavingAsesmen={isSavingAsesmen}
                    studentSummariesById={studentSummariesById}
                    logbooksByStudent={studentLogbooks.reduce<Record<string, LogbookEntryDTO[]>>((acc, entry) => {
                        const sid = String(entry.siswa_id || '');
                        if (!sid) return acc;
                        if (!acc[sid]) acc[sid] = [];
                        acc[sid].push(entry);
                        acc[sid].sort((a, b) => {
                            const da = a.tanggal_kegiatan || a.tanggal || a.created_at || '';
                            const db = b.tanggal_kegiatan || b.tanggal || b.created_at || '';
                            return db.localeCompare(da);
                        });
                        return acc;
                    }, {})}
                    computeMappingCategory={computeMappingCategory}
                    onSaveAsesmen={handleSaveAsesmen}
                />
            )}

            <JurnalEndClassModal
                isOpen={showEndClassConfirm}
                materiList={materiList}
                selectedMateriId={selectedMateriId}
                attendanceStats={attendanceStats}
                submitting={submitting}
                submittingTarget={submittingTarget}
                onClose={() => setShowEndClassConfirm(false)}
                onConfirm={handleConfirmEndClass}
            />
            </div>
        </div>
    );
}
