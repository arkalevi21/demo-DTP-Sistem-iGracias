'use client';

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
    AlertCircle,
    CheckCircle2,
    BookOpen,
    Loader2,
    History,
    X,
    GraduationCap,
    AlertTriangle,
} from 'lucide-react';
import clsx from 'clsx';
import { sesiBelajarService, SesiKelasStatus, SiswaSesiItem, OpsiMateriItem } from '@/services/sesiBelajarService';
import { materialService } from '@/services/materialService';
import { journalService, markJournalSlotFilledReminder } from '@/services/journalService';
import { subjectService } from '@/services/subjectService';
import { authStorage } from '@/services/apiClient';
import { useSidebar } from '@/components/SidebarContext';
import { AppUserDTO, JournalEntry, JournalFollowUpStatus, SubjectDTO } from '@/types';
import { asRecord, optStr } from '@/utils/apiHelpers';
import { getCurrentSemesterLabel } from '@/utils/dateHelpers';
import { findLatestPartnerJournal } from '@/components/dashboard/mentor/mentorDashboardHelpers';
import { ASESMEN_PERIODS, CompletedSessionSummary, JurnalTab } from '@/components/features/jurnal/types';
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

    // Sesi Status (UC005 & UC006)
    const [sesiStatus, setSesiStatus] = useState<SesiKelasStatus>({
        is_active: false,
        sudah_check_in: false,
    });
    const [revisionEntry, setRevisionEntry] = useState<JournalEntry | null>(null);

    const [justCompletedSession, setJustCompletedSession] = useState<CompletedSessionSummary | null>(null);

    // Master data dari backend pengajar
    const [students, setStudents] = useState<SiswaSesiItem[]>([]);
    const [materiList, setMateriList] = useState<OpsiMateriItem[]>([]);
    const [subjects, setSubjects] = useState<SubjectDTO[]>([]);
    const [allJournals, setAllJournals] = useState<JournalEntry[]>([]);
    const [sessionDate, setSessionDate] = useState<string>(() => new Date().toLocaleDateString('sv-SE'));

    // Form Modul & Catatan KBM (Tab 1: Quick Journal)
    const [selectedMateriId, setSelectedMateriId] = useState<string>('');
    const [ringkasanJurnal, setRingkasanJurnal] = useState('');
    const [rekomendasiBerikutnya, setRekomendasiBerikutnya] = useState('');
    const [theoryActivities, setTheoryActivities] = useState('');
    const [practiceActivities, setPracticeActivities] = useState('');
    const [challenges, setChallenges] = useState('');
    const [followUpStatus, setFollowUpStatus] = useState<JournalFollowUpStatus>('belum_ditindaklanjuti');
    const [fotoFile, setFotoFile] = useState<File | null>(null);
    const [fotoPreview, setFotoPreview] = useState<string | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Presensi Kehadiran Siswa (Tab 1: Quick Journal)
    const [attendance, setAttendance] = useState<Record<string, 'hadir' | 'izin' | 'sakit' | 'alfa'>>({});
    const [attendanceNotes, setAttendanceNotes] = useState<Record<string, string>>({});
    const [lateStatus, setLateStatus] = useState<Record<string, boolean>>({});
    const [lateMinutes, setLateMinutes] = useState<Record<string, number>>({});
    const [, setPresensiSyncStatus] = useState<Record<string, 'idle' | 'saving' | 'saved' | 'error'>>({});

    // Jurnal Asesmen Siswa (Tab 2: Evaluasi Berkala / UC008)
    const [selectedPeriod, setSelectedPeriod] = useState<string>(() => ASESMEN_PERIODS[0]?.key || new Date().toISOString().slice(0, 7));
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

    // Dialog & Feedback State
    const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
    const [showEndClassConfirm, setShowEndClassConfirm] = useState(false);
    const [submittingTarget, setSubmittingTarget] = useState<'dashboard' | 'asesmen' | null>(null);
    const [validationError, setValidationError] = useState<string | null>(null);
    const [quickFieldErrors, setQuickFieldErrors] = useState<{
        materi?: string;
        ringkasan?: string;
        activities?: string;
        foto?: string;
    }>({});

    const _semesterHint = useMemo(() => getCurrentSemesterLabel(), []);
    void _semesterHint;

    // Load Data Awal
    useEffect(() => {
        let isMounted = true;
        const user = authStorage.getUser();
        if (user && isMounted) {
            setCurrentUser(user);
        }

        async function initPageData() {
            setLoading(true);
            try {
                const sStatus = await sesiBelajarService.statusHariIni().catch((): SesiKelasStatus => ({
                    is_active: false,
                    sudah_check_in: false,
                }));

                const targetSesiId = sStatus.id_sesi || sStatus.id;
                const [stList, mList, allMats, jList, subList] = await Promise.all([
                    sesiBelajarService.getDaftarSiswa(targetSesiId).catch(() => []),
                    sesiBelajarService.getOpsiMateri().catch(() => []),
                    materialService.getAll().catch(() => []),
                    journalService.getAll().catch(() => [] as JournalEntry[]),
                    subjectService.getAll().catch(() => [] as SubjectDTO[]),
                ]);

                if (!isMounted) return;
                setAllJournals(jList || []);
                setSubjects(subList || []);

                // Gabungkan materi dari materialService (berisi tanggal_sesi dari Kelola Materi) dan getOpsiMateri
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

                // Tentukan tanggal sesi aktif dari parameter URL (?date=YYYY-MM-DD), waktu_mulai, atau hari ini
                const urlParams =
                    typeof window !== 'undefined'
                        ? new URLSearchParams(window.location.search)
                        : null;
                const urlDateParam = urlParams?.get('date') || null;
                const urlRevisiParam = urlParams?.get('revisi') || null;

                let revEntry: JournalEntry | null = null;
                if (urlRevisiParam) {
                    const fromList = (jList || []).find(
                        (j) => String(j.id_sesi || j.id) === String(urlRevisiParam)
                    );
                    const fetched = await journalService.getById(urlRevisiParam).catch(() => null);
                    revEntry = fetched || fromList || null;
                }

                const todayIso = new Date().toLocaleDateString('sv-SE');
                const initialSessionDate =
                    revEntry?.date
                        ? revEntry.date
                        : urlDateParam && /^\d{4}-\d{2}-\d{2}$/.test(urlDateParam)
                        ? urlDateParam
                        : sStatus.waktu_mulai
                        ? sStatus.waktu_mulai.split('T')[0]
                        : todayIso;
                setSessionDate(initialSessionDate);

                // Cari materi yang terjadwal pada tanggal sesi tersebut
                const matchedOnDate = combinedMaterials.find((m) => {
                    const mDate = m.tanggal_sesi || m.date;
                    return mDate === initialSessionDate;
                });

                // Inisialisasi presensi harian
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

                if (revEntry?.presensi && Array.isArray(revEntry.presensi)) {
                    revEntry.presensi.forEach((p) => {
                        const sid = String(p.siswa_id || '');
                        if (!sid) return;
                        initialAtt[sid] = p.status_kehadiran;
                        if (p.catatan) {
                            initialNotes[sid] = p.catatan;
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

                if (revEntry) {
                    setRevisionEntry(revEntry);
                    if (revEntry.materi_id) {
                        setSelectedMateriId(String(revEntry.materi_id));
                    } else if (matchedOnDate) {
                        setSelectedMateriId(String(matchedOnDate.id_materi || matchedOnDate.id));
                    } else if (combinedMaterials.length > 0) {
                        setSelectedMateriId(String(combinedMaterials[0].id_materi || combinedMaterials[0].id));
                    }
                    setRingkasanJurnal(revEntry.ringkasan_jurnal || revEntry.notes || '');
                    setRekomendasiBerikutnya(revEntry.rekomendasi_berikutnya || '');
                    setTheoryActivities(revEntry.theoryActivities || '');
                    setPracticeActivities(revEntry.practiceActivities || '');
                    setChallenges(revEntry.challenges || '');
                    if (revEntry.followUpStatus) {
                        setFollowUpStatus(revEntry.followUpStatus);
                    }
                } else {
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
                    if (sStatus.followUpStatus) setFollowUpStatus(sStatus.followUpStatus);

                    if (sStatus.ringkasan_jurnal) {
                        setRingkasanJurnal(sStatus.ringkasan_jurnal);
                    }
                    if (sStatus.rekomendasi_berikutnya) {
                        setRekomendasiBerikutnya(sStatus.rekomendasi_berikutnya);
                    }
                }

                // Inisialisasi data asesmen berkala hanya dari data tersimpan (tidak di-default-kan bila belum dinilai)
                const initialSesiAsesmenId =
                    (revEntry ? String(revEntry.id_sesi || revEntry.id) : '') ||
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
            } finally {
                if (isMounted) setLoading(false);
            }
        }

        initPageData();
        return () => {
            isMounted = false;
        };
    }, [userRole]);

    // Live Student Mapping Formula (SRS UC008)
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

    // Filter siswa di Tab Jurnal Asesmen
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

    // Rekapitulasi Presensi Tab 1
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

    // Rekapitulasi Pemetaan Tab 2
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

    const effectiveSesiStatus = useMemo<SesiKelasStatus>(() => {
        if (!revisionEntry) return sesiStatus;
        const revId = String(revisionEntry.id_sesi || revisionEntry.id);
        return {
            ...sesiStatus,
            id_sesi: revId,
            id: revId,
            is_active: true,
            is_completed_today: false,
            waktu_mulai: revisionEntry.waktu_mulai || sesiStatus.waktu_mulai,
            materi_id: revisionEntry.materi_id || sesiStatus.materi_id,
            foto_dokumentasi: revisionEntry.foto_dokumentasi || sesiStatus.foto_dokumentasi,
            status_validasi: revisionEntry.status_validasi || 'perlu_revisi',
            catatan_validasi: revisionEntry.catatan_validasi,
        };
    }, [sesiStatus, revisionEntry]);

    // Handler: Hadirkan Semua
    const handleMarkAllPresent = async () => {
        const next: Record<string, 'hadir' | 'izin' | 'sakit' | 'alfa'> = {};
        students.forEach((s) => {
            const sid = String(s.id_user || s.id);
            next[sid] = 'hadir';
        });
        setAttendance(next);

        const targetSesiId = effectiveSesiStatus.id_sesi || effectiveSesiStatus.id;
        if (targetSesiId && effectiveSesiStatus.is_active) {
            try {
                await Promise.all(
                    students.map((s) => {
                        const sid = String(s.id_user || s.id);
                        return sesiBelajarService.simpanPresensiItem(targetSesiId, {
                            siswa_id: sid,
                            status_kehadiran: 'hadir',
                            catatan: attendanceNotes[sid] || undefined,
                        });
                    })
                );
                setStatusMessage({ type: 'success', text: 'Semua siswa ditandai Hadir dan tersimpan di database.' });
            } catch {
                setStatusMessage({ type: 'error', text: 'Gagal menyinkronkan sebagian presensi ke database.' });
            }
        } else {
            setStatusMessage({ type: 'success', text: 'Semua siswa ditandai Hadir.' });
        }
        setTimeout(() => setStatusMessage(null), 3000);
    };

    // Handler Presensi Harian
    const handleAttendanceChange = async (sid: string, status: 'hadir' | 'izin' | 'sakit' | 'alfa') => {
        setAttendance((prev) => ({ ...prev, [sid]: status }));
        if (status !== 'hadir') {
            setLateStatus((prev) => ({ ...prev, [sid]: false }));
        }

        const targetSesiId = effectiveSesiStatus.id_sesi || effectiveSesiStatus.id;
        if (targetSesiId && effectiveSesiStatus.is_active) {
            setPresensiSyncStatus((prev) => ({ ...prev, [sid]: 'saving' }));
            try {
                await sesiBelajarService.simpanPresensiItem(targetSesiId, {
                    siswa_id: sid,
                    status_kehadiran: status,
                    catatan: attendanceNotes[sid] || undefined,
                    is_terlambat: status === 'hadir' ? Boolean(lateStatus[sid]) : false,
                    menit_terlambat: status === 'hadir' && lateStatus[sid] ? (lateMinutes[sid] || 15) : 0,
                });
                setPresensiSyncStatus((prev) => ({ ...prev, [sid]: 'saved' }));
                setTimeout(() => {
                    setPresensiSyncStatus((prev) => ({ ...prev, [sid]: 'idle' }));
                }, 2000);
            } catch (err) {
                console.error('Error syncing presensi to database:', err);
                setPresensiSyncStatus((prev) => ({ ...prev, [sid]: 'error' }));
            }
        }
    };

    const handleLateToggle = async (sid: string) => {
        const nextLate = !lateStatus[sid];
        const nextMins = nextLate ? (lateMinutes[sid] || 15) : 0;
        setLateStatus((prev) => ({ ...prev, [sid]: nextLate }));
        if (nextLate && !lateMinutes[sid]) {
            setLateMinutes((prev) => ({ ...prev, [sid]: 15 }));
        }

        const targetSesiId = effectiveSesiStatus.id_sesi || effectiveSesiStatus.id;
        if (targetSesiId && effectiveSesiStatus.is_active) {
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
        const targetSesiId = effectiveSesiStatus.id_sesi || effectiveSesiStatus.id;
        if (targetSesiId && effectiveSesiStatus.is_active) {
            setPresensiSyncStatus((prev) => ({ ...prev, [sid]: 'saving' }));
            try {
                await sesiBelajarService.simpanPresensiItem(targetSesiId, {
                    siswa_id: sid,
                    status_kehadiran: attendance[sid] || 'hadir',
                    catatan: attendanceNotes[sid] || undefined,
                    is_terlambat: (attendance[sid] || 'hadir') === 'hadir' ? Boolean(lateStatus[sid]) : false,
                    menit_terlambat: (attendance[sid] || 'hadir') === 'hadir' && lateStatus[sid] ? (lateMinutes[sid] || 15) : 0,
                });
                setPresensiSyncStatus((prev) => ({ ...prev, [sid]: 'saved' }));
                setTimeout(() => {
                    setPresensiSyncStatus((prev) => ({ ...prev, [sid]: 'idle' }));
                }, 2000);
            } catch {
                setPresensiSyncStatus((prev) => ({ ...prev, [sid]: 'error' }));
            }
        }
    };

    // Check-In Kelas (Mulai Sesi KBM)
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
                const stList = await sesiBelajarService.getDaftarSiswa(targetSesiId).catch(() => []);
                if (stList && stList.length > 0) {
                    setStudents(stList);
                }
            }

            setStatusMessage({
                type: 'success',
                text: 'Presensi masuk berhasil. Sesi kelas aktif dan presensi siswa siap diisi.',
            });
        } catch (err: unknown) {
            setStatusMessage({ type: 'error', text: (err instanceof Error ? err.message : '') || 'Gagal memulai sesi kelas.' });
        } finally {
            setIsCheckingIn(false);
            setTimeout(() => setStatusMessage(null), 3500);
        }
    };

    const handleFotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            setFotoFile(file);
            const url = URL.createObjectURL(file);
            setFotoPreview(url);
            setQuickFieldErrors((prev) => ({ ...prev, foto: undefined }));
            setValidationError(null);
        }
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
        if (!fotoFile && !effectiveSesiStatus.foto_dokumentasi) {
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
            setStatusMessage({ type: 'error', text: msg });
            setTimeout(() => setStatusMessage(null), 4000);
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

    // Simpan Draft Quick Journal
    const handleSaveDraft = async () => {
        const targetSesiId = effectiveSesiStatus.id_sesi || effectiveSesiStatus.id;
        if (!targetSesiId) {
            const msg = 'Sesi kelas tidak ditemukan. Silakan mulai kelas terlebih dahulu.';
            setValidationError(msg);
            setStatusMessage({ type: 'error', text: msg });
            setTimeout(() => setStatusMessage(null), 3500);
            return;
        }

        const hasAnyContent =
            Boolean(selectedMateriId) ||
            Boolean(ringkasanJurnal.trim()) ||
            Boolean(theoryActivities.trim()) ||
            Boolean(practiceActivities.trim()) ||
            Boolean(challenges.trim()) ||
            Boolean(rekomendasiBerikutnya.trim()) ||
            Boolean(fotoFile || effectiveSesiStatus.foto_dokumentasi);

        if (!hasAnyContent) {
            const msg = 'Isi minimal Modul Pembelajaran atau Ringkasan Materi & KBM sebelum menyimpan draf.';
            setQuickFieldErrors({
                materi: !selectedMateriId ? 'Pilih modul materi atau isi catatan pembelajaran.' : undefined,
                ringkasan: !ringkasanJurnal.trim() ? 'Tuliskan ringkasan/catatan pembelajaran.' : undefined,
            });
            setValidationError(msg);
            setStatusMessage({ type: 'error', text: msg });
            setTimeout(() => setStatusMessage(null), 3500);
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
                    menit_terlambat: status === 'hadir' && lateStatus[sid] ? (lateMinutes[sid] || 15) : 0,
                };
            });

            await sesiBelajarService.simpanJournal(targetSesiId, {
                materi_id: selectedMateriId || null,
                ringkasan_jurnal: ringkasanJurnal,
                rekomendasi_berikutnya: rekomendasiBerikutnya.trim() || undefined,
                theoryActivities: theoryActivities.trim() || undefined,
                practiceActivities: practiceActivities.trim() || undefined,
                challenges: challenges.trim() || undefined,
                followUpStatus,
                foto_dokumentasi: fotoFile,
                presensi: presensiPayload,
                finalisasi: false,
            });

            setStatusMessage({ type: 'success', text: 'Draf jurnal kelas berhasil disimpan.' });
        } catch (err: unknown) {
            setStatusMessage({ type: 'error', text: (err instanceof Error ? err.message : '') || 'Gagal menyimpan draft.' });
        } finally {
            setSubmitting(false);
            setTimeout(() => setStatusMessage(null), 3500);
        }
    };

    // Validasi & Buka Modal Konfirmasi Akhiri Kelas
    const handleOpenEndClassModal = () => {
        if (!validateQuickJournalBeforeEnd()) {
            return;
        }
        setShowEndClassConfirm(true);
    };

    // Akhiri Kelas & Simpan Quick Journal Sesi KBM (UC006)
    const handleConfirmEndClass = async (target: 'dashboard' | 'asesmen' = 'dashboard') => {
        const wasRevisionMode = Boolean(revisionEntry);
        const targetSesiId = effectiveSesiStatus.id_sesi || effectiveSesiStatus.id;
        if (!targetSesiId) {
            setStatusMessage({ type: 'error', text: 'Sesi kelas tidak ditemukan.' });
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
                    menit_terlambat: status === 'hadir' && lateStatus[sid] ? (lateMinutes[sid] || 15) : 0,
                };
            });

            await sesiBelajarService.simpanJournal(targetSesiId, {
                materi_id: selectedMateriId,
                ringkasan_jurnal: ringkasanJurnal,
                rekomendasi_berikutnya: rekomendasiBerikutnya.trim() || undefined,
                theoryActivities: theoryActivities.trim() || undefined,
                practiceActivities: practiceActivities.trim() || undefined,
                challenges: challenges.trim() || undefined,
                followUpStatus,
                foto_dokumentasi: fotoFile,
                presensi: presensiPayload,
                finalisasi: true,
            });
            markJournalSlotFilledReminder(mentorBidangName, sessionDate);

            setShowEndClassConfirm(false);
            setRevisionEntry(null);
            setSelectedAsesmenSesiId(String(targetSesiId));
            setSesiStatus((prev) => ({
                ...prev,
                is_active: false,
                is_completed_today: true,
                waktu_selesai: new Date().toISOString(),
                status_validasi: wasRevisionMode ? 'menunggu' : prev.status_validasi,
                catatan_validasi: wasRevisionMode ? undefined : prev.catatan_validasi,
            }));

            journalService.getAll().then((list) => setAllJournals(list || [])).catch(() => {});

            const selectedModuleObj = materiList.find((m) => String(m.id_materi || m.id) === String(selectedMateriId));
            setJustCompletedSession({
                waktu_mulai: effectiveSesiStatus.waktu_mulai || '13:00 WIB',
                waktu_selesai: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WIB',
                modul: selectedModuleObj?.judul_materi || selectedModuleObj?.judul || 'Materi Pembelajaran',
                ringkasan: ringkasanJurnal,
                stats: attendanceStats,
            });

            if (target === 'asesmen') {
                setActiveTab('asesmen');
                setStatusMessage({
                    type: 'success',
                    text: wasRevisionMode
                        ? 'Revisi jurnal berhasil dikirim. Silakan lanjutkan pengisian asesmen.'
                        : 'Jurnal KBM berhasil disimpan. Silakan lanjutkan pengisian asesmen.',
                });
            } else {
                router.push(wasRevisionMode ? `/jurnal/history/${targetSesiId}` : '/jurnal/history');
            }
        } catch (err: unknown) {
            setStatusMessage({ type: 'error', text: (err instanceof Error ? err.message : '') || 'Gagal mengakhiri kelas.' });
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

    // Simpan Penilaian Asesmen Siswa (UC008)
    const handleSaveAsesmen = async () => {
        const targetSesiId = selectedAsesmenSesiId || (sesiStatus.id_sesi ? String(sesiStatus.id_sesi) : '');
        if (!targetSesiId) {
            const msg = 'Belum ada sesi Jurnal Kelas yang dipilih/tersedia. Mulai dan simpan Jurnal Kelas terlebih dahulu.';
            setValidationError(msg);
            setStatusMessage({ type: 'error', text: msg });
            setTimeout(() => setStatusMessage(null), 4000);
            scrollToElementId('asesmen-field-sesi');
            return;
        }

        if (students.length === 0) {
            const msg = 'Belum ada daftar siswa di bidang ini untuk dinilai.';
            setValidationError(msg);
            setStatusMessage({ type: 'error', text: msg });
            setTimeout(() => setStatusMessage(null), 4000);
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

        if (Object.keys(rowErrors).length === 0 && !hasAnyComment) {
            students.forEach((s) => {
                const sid = String(s.id_user || s.id);
                rowErrors[sid] = 'Isi minimal masukan evaluasi / catatan penilaian siswa.';
            });
        }

        if (Object.keys(rowErrors).length > 0) {
            setAsesmenRowErrors(rowErrors);
            const count = Object.keys(rowErrors).length;
            const msg = !hasAnyComment
                ? 'Isi Capaian, Status Portofolio, dan minimal satu masukan evaluasi siswa sebelum menyimpan penilaian.'
                : `${count} siswa belum lengkap penilaiannya. Lengkapi pilihan Capaian, Portofolio, dan masukan evaluasi yang ditandai merah.`;
            setValidationError(msg);
            setStatusMessage({ type: 'error', text: msg });
            setTimeout(() => setStatusMessage(null), 4500);
            const firstBadSid = Object.keys(rowErrors)[0];
            scrollToElementId(`asesmen-row-desktop-${firstBadSid}`);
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

            await sesiBelajarService.simpanJurnalAsesmen(targetSesiId, {
                siswa: assessmentPayload,
            });

            const historyHref = `/jurnal/history/${targetSesiId}?tab=siswa`;
            setSavedAsesmenHistoryUrl(historyHref);
            journalService.getAll().then((list) => setAllJournals(list || [])).catch(() => {});

            const periodObj = ASESMEN_PERIODS.find((p) => p.key === selectedPeriod);
            setStatusMessage({
                type: 'success',
                text: `Penilaian periode ${periodObj?.label || selectedPeriod} tersimpan ke Riwayat Jurnal.`,
            });
        } catch (err: unknown) {
            setStatusMessage({ type: 'error', text: (err instanceof Error ? err.message : '') || 'Gagal menyimpan penilaian asesmen.' });
        } finally {
            setIsSavingAsesmen(false);
            setTimeout(() => setStatusMessage(null), 4000);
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

    const hasPartnerInBidang = useMemo(() => {
        if (partnerLatestJournal) return true;
        const myBidangId = currentUser?.bidang_id ? String(currentUser.bidang_id) : '';
        const matchedSubject = subjects.find(
            (s) =>
                (myBidangId && String(s.id) === myBidangId) ||
                (mentorBidangName && s.name.trim().toLowerCase() === mentorBidangName.trim().toLowerCase())
        );
        if (!matchedSubject) return false;
        return (matchedSubject.pengajar || []).some((p) => {
            const r = String(p.role || '').toLowerCase();
            return isIndustryMentor
                ? r === 'pengajar_internal' || r === 'internal_mentor'
                : r === 'pengajar_industri' || r === 'industry_mentor';
        });
    }, [partnerLatestJournal, subjects, currentUser, mentorBidangName, isIndustryMentor]);

    // Modul yang terjadwal pada tanggal sesi yang aktif
    const matchedMaterialToday = useMemo(() => {
        return (
            materiList.find((m) => {
                const mDate = m.tanggal_sesi || m.date;
                return mDate === sessionDate;
            }) || null
        );
    }, [materiList, sessionDate]);

    const handleDateChange = (newDate: string) => {
        setSessionDate(newDate);
        const matched = materiList.find((m) => {
            const mDate = m.tanggal_sesi || m.date;
            return mDate === newDate;
        });
        if (matched) {
            setSelectedMateriId(String(matched.id_materi || matched.id));
        }
    };

    const teacherDisplayName =
        currentUser?.nama_lengkap ||
        currentUser?.name ||
        sesiStatus.pengajar_nama ||
        'Pengajar DTP';

    const matchedSessionJournal = useMemo(() => {
        const sid = sesiStatus.id_sesi || sesiStatus.id;
        return (
            allJournals.find(
                (j) =>
                    (sid && String(j.id_sesi || j.id) === String(sid)) ||
                    (j.date && j.date === sessionDate)
            ) || null
        );
    }, [allJournals, sesiStatus.id_sesi, sesiStatus.id, sessionDate]);

    const effectiveValidationStatus =
        effectiveSesiStatus.status_validasi || matchedSessionJournal?.status_validasi || 'menunggu';
    const effectiveValidationNote =
        effectiveSesiStatus.catatan_validasi || matchedSessionJournal?.catatan_validasi || '';

    const handleStartRevision = useCallback(async () => {
        const targetId = String(
            sesiStatus.id_sesi ||
            sesiStatus.id ||
            matchedSessionJournal?.id_sesi ||
            matchedSessionJournal?.id ||
            ''
        );
        if (!targetId) return;

        const entry =
            (await journalService.getById(targetId).catch(() => null)) ||
            matchedSessionJournal;
        if (!entry) return;

        setRevisionEntry(entry);
        setJustCompletedSession(null);
        setValidationError(null);
        setQuickFieldErrors({});
        if (entry.date) setSessionDate(entry.date);
        if (entry.materi_id) setSelectedMateriId(String(entry.materi_id));
        setRingkasanJurnal(entry.ringkasan_jurnal || entry.notes || '');
        setRekomendasiBerikutnya(entry.rekomendasi_berikutnya || '');
        setTheoryActivities(entry.theoryActivities || '');
        setPracticeActivities(entry.practiceActivities || '');
        setChallenges(entry.challenges || '');
        if (entry.followUpStatus) setFollowUpStatus(entry.followUpStatus);
        if (entry.presensi && entry.presensi.length > 0) {
            const nextAtt: Record<string, 'hadir' | 'izin' | 'sakit' | 'alfa'> = {};
            const nextNotes: Record<string, string> = {};
            const nextLate: Record<string, boolean> = {};
            const nextLateMins: Record<string, number> = {};
            entry.presensi.forEach((p) => {
                const sid = String(p.siswa_id || '');
                if (!sid) return;
                nextAtt[sid] = p.status_kehadiran;
                if (p.catatan) nextNotes[sid] = p.catatan;
                nextLate[sid] = Boolean(p.is_terlambat);
                nextLateMins[sid] = p.menit_terlambat ?? 0;
            });
            setAttendance((prev) => ({ ...prev, ...nextAtt }));
            setAttendanceNotes((prev) => ({ ...prev, ...nextNotes }));
            setLateStatus((prev) => ({ ...prev, ...nextLate }));
            setLateMinutes((prev) => ({ ...prev, ...nextLateMins }));
        }
    }, [sesiStatus.id_sesi, sesiStatus.id, matchedSessionJournal]);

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
        <div className="w-full max-w-[1680px] mx-auto space-y-4 pb-16">
            {/* Header Halaman Desktop (di mobile judul tampil di TopHeader app bar, Riwayat menyatu di tab bar) */}
            <div className="hidden md:flex items-center justify-between gap-2 pt-1">
                <div>
                    <h1 className="text-xl sm:text-2xl font-black text-neutral-900 tracking-tight">
                        Jurnal Mengajar
                    </h1>
                </div>

                <div className="flex items-center gap-2">
                    <Link
                        href="/jurnal/history"
                        className="inline-flex items-center gap-1.5 h-9 px-3.5 bg-white border border-neutral-200/90 hover:border-neutral-900 rounded-xl text-neutral-800 text-xs font-semibold shadow-2xs transition-all cursor-pointer"
                    >
                        <History className="w-3.5 h-3.5 text-neutral-500" />
                        <span>Riwayat Sesi</span>
                    </Link>
                </div>
            </div>

            {/* Navigasi Tab Sesuai SRS (Flush di mobile agar hemat ruang) */}
            <div className="-mx-3.5 sm:mx-0 -mt-3.5 md:mt-0 border-b border-neutral-200 bg-white sm:rounded-xl shadow-2xs overflow-hidden">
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

            {/* Toast Notifikasi */}
            {statusMessage && (
                <div
                    className={clsx(
                        'fixed bottom-22 left-4 right-4 sm:left-auto sm:right-6 md:bottom-6 z-50 flex items-center gap-2.5 px-4 py-2.5 rounded-xl shadow-xl text-xs font-semibold border animate-in fade-in',
                        statusMessage.type === 'error'
                            ? 'bg-neutral-900 text-red-400 border-red-900/50'
                            : 'bg-neutral-900 text-white border-neutral-800'
                    )}
                >
                    {statusMessage.type === 'error' ? (
                        <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                    ) : (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    )}
                    <span>{statusMessage.text}</span>
                </div>
            )}

            {validationError && (
                <div className="p-3.5 rounded-xl text-xs font-medium flex items-center justify-between gap-2 border border-neutral-200 bg-neutral-900 text-white shadow-lg animate-in fade-in">
                    <div className="flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                        <span>{validationError}</span>
                    </div>
                    <button
                        type="button"
                        onClick={() => setValidationError(null)}
                        className="text-neutral-400 hover:text-white p-2 -mr-1 rounded-lg cursor-pointer shrink-0"
                        aria-label="Tutup peringatan"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>
            )}

            {/* TAB 1: QUICK JOURNAL (SESI KBM HARIAN) */}
            {activeTab === 'quick' && (
                <JurnalQuickFormTab
                    sesiStatus={effectiveSesiStatus}
                    justCompletedSession={revisionEntry ? null : justCompletedSession}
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
                    hasPartnerInBidang={hasPartnerInBidang}
                    materiList={materiList}
                    selectedMateriId={selectedMateriId}
                    setSelectedMateriId={(id) => {
                        setSelectedMateriId(id);
                        setQuickFieldErrors((prev) => ({ ...prev, materi: undefined }));
                        setValidationError(null);
                    }}
                    teacherDisplayName={teacherDisplayName}
                    validationStatus={effectiveValidationStatus}
                    validationNote={effectiveValidationNote}
                    isRevisionMode={Boolean(revisionEntry)}
                    onStartRevision={
                        !revisionEntry && effectiveValidationStatus === 'perlu_revisi' && (sesiStatus.id_sesi || sesiStatus.id || matchedSessionJournal?.id)
                            ? handleStartRevision
                            : undefined
                    }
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
                    followUpStatus={followUpStatus}
                    setFollowUpStatus={setFollowUpStatus}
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
                    onDateChange={handleDateChange}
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

            {/* TAB 2: JURNAL ASESMEN (EVALUASI BERKALA & PEMETAAN TALENTA) */}
            {activeTab === 'asesmen' && (
                <JurnalAsesmenTab
                    selectedPeriod={selectedPeriod}
                    setSelectedPeriod={setSelectedPeriod}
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
                    computeMappingCategory={computeMappingCategory}
                    onSaveAsesmen={handleSaveAsesmen}
                />
            )}

            {/* MODAL: KONFIRMASI AKHIRI KELAS & TRANSISI ASESMEN */}
            <JurnalEndClassModal
                isOpen={showEndClassConfirm}
                materiList={materiList}
                selectedMateriId={selectedMateriId}
                attendanceStats={attendanceStats}
                submitting={submitting}
                submittingTarget={submittingTarget}
                isRevisionMode={Boolean(revisionEntry)}
                onClose={() => setShowEndClassConfirm(false)}
                onConfirm={handleConfirmEndClass}
            />
        </div>
    );
}
