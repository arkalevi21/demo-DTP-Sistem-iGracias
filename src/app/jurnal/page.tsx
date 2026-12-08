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
import { authStorage } from '@/services/apiClient';
import { useSidebar } from '@/components/SidebarContext';
import { AppUserDTO, JournalEntry, JournalFollowUpStatus } from '@/types';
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

    const [justCompletedSession, setJustCompletedSession] = useState<CompletedSessionSummary | null>(null);

    // Master data dari backend pengajar
    const [students, setStudents] = useState<SiswaSesiItem[]>([]);
    const [materiList, setMateriList] = useState<OpsiMateriItem[]>([]);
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
    const [mappingFilter, setMappingFilter] = useState<'all' | 'fast' | 'middle' | 'slow'>('all');
    const [asesmenSearch, setAsesmenSearch] = useState('');
    const [competency, setCompetency] = useState<Record<string, 'tercapai' | 'proses' | 'pendampingan'>>({});
    const [portfolio, setPortfolio] = useState<Record<string, 'selesai' | 'proses' | 'belum'>>({});
    const [candidates, setCandidates] = useState<Record<string, boolean>>({});
    const [recovery, setRecovery] = useState<Record<string, boolean>>({});
    const [assessmentNotes, setAssessmentNotes] = useState<Record<string, string>>({});
    const [isSavingAsesmen, setIsSavingAsesmen] = useState(false);

    // Dialog & Feedback State
    const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
    const [showEndClassConfirm, setShowEndClassConfirm] = useState(false);
    const [submittingTarget, setSubmittingTarget] = useState<'dashboard' | 'asesmen' | null>(null);
    const [validationError, setValidationError] = useState<string | null>(null);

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
                const [stList, mList, allMats, jList] = await Promise.all([
                    sesiBelajarService.getDaftarSiswa(targetSesiId).catch(() => []),
                    sesiBelajarService.getOpsiMateri().catch(() => []),
                    materialService.getAll().catch(() => []),
                    journalService.getAll().catch(() => [] as JournalEntry[]),
                ]);

                if (!isMounted) return;
                setAllJournals(jList || []);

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
                const urlDateParam =
                    typeof window !== 'undefined'
                        ? new URLSearchParams(window.location.search).get('date')
                        : null;
                const todayIso = new Date().toLocaleDateString('sv-SE');
                const initialSessionDate =
                    urlDateParam && /^\d{4}-\d{2}-\d{2}$/.test(urlDateParam)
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
                if (sStatus.followUpStatus) setFollowUpStatus(sStatus.followUpStatus);

                if (sStatus.ringkasan_jurnal) {
                    setRingkasanJurnal(sStatus.ringkasan_jurnal);
                }
                if (sStatus.rekomendasi_berikutnya) {
                    setRekomendasiBerikutnya(sStatus.rekomendasi_berikutnya);
                }

                // Inisialisasi data asesmen berkala
                const initialComp: Record<string, 'tercapai' | 'proses' | 'pendampingan'> = {};
                const initialPorto: Record<string, 'selesai' | 'proses' | 'belum'> = {};
                const initialCand: Record<string, boolean> = {};
                const initialRec: Record<string, boolean> = {};
                const initialAssessNotes: Record<string, string> = {};

                (stList || []).forEach((s) => {
                    const sid = String(s.id_user || s.id);
                    initialComp[sid] = (s.capaian_kompetensi || 'tercapai') as 'tercapai' | 'proses' | 'pendampingan';
                    initialPorto[sid] = (s.status_portofolio || 'proses') as 'selesai' | 'proses' | 'belum';
                    initialCand[sid] = Boolean(s.is_kandidat_lomba);
                    initialRec[sid] = Boolean(s.is_perlu_recovery);
                    initialAssessNotes[sid] = s.komentar || s.catatan || '';
                });

                setCompetency(initialComp);
                setPortfolio(initialPorto);
                setCandidates(initialCand);
                setRecovery(initialRec);
                setAssessmentNotes(initialAssessNotes);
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
        const c = competency[sid] || 'tercapai';
        const p = portfolio[sid] || 'proses';
        if (c === 'tercapai' && p === 'selesai') {
            return { key: 'fast', label: 'Advanced', dotClass: 'bg-emerald-500' };
        }
        if (c === 'pendampingan' || p === 'belum') {
            return { key: 'slow', label: 'Needs Support', dotClass: 'bg-[#D6001C]' };
        }
        return { key: 'middle', label: 'On Track', dotClass: 'bg-blue-500' };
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
        let candCount = 0;
        let recCount = 0;

        students.forEach((s) => {
            const sid = String(s.id_user || s.id);
            const cat = computeMappingCategory(sid).key;
            if (cat === 'fast') fast++;
            else if (cat === 'slow') slow++;
            else middle++;

            if (candidates[sid]) candCount++;
            if (recovery[sid]) recCount++;
        });

        return { fast, middle, slow, candidates: candCount, recovery: recCount };
    }, [students, computeMappingCategory, candidates, recovery]);

    // Handler: Hadirkan Semua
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

        const targetSesiId = sesiStatus.id_sesi || sesiStatus.id;
        if (targetSesiId && sesiStatus.is_active) {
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

    // Simpan Draft Quick Journal
    const handleSaveDraft = async () => {
        const targetSesiId = sesiStatus.id_sesi || sesiStatus.id;
        if (!targetSesiId) {
            setStatusMessage({ type: 'error', text: 'Sesi kelas tidak ditemukan.' });
            return;
        }

        try {
            setSubmitting(true);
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
        if (!selectedMateriId) {
            setValidationError('Pilih modul materi pembelajaran yang diajarkan hari ini.');
            return;
        }

        if (!ringkasanJurnal.trim()) {
            setValidationError('Tuliskan ringkasan pembelajaran sebelum mengakhiri kelas.');
            return;
        }

        if (!fotoFile && !sesiStatus.foto_dokumentasi) {
            setValidationError('Foto bukti dokumentasi KBM wajib dilampirkan sebelum mengakhiri kelas.');
            return;
        }

        setValidationError(null);
        setShowEndClassConfirm(true);
    };

    // Akhiri Kelas & Simpan Quick Journal Sesi KBM (UC006)
    const handleConfirmEndClass = async (target: 'dashboard' | 'asesmen' = 'dashboard') => {
        const targetSesiId = sesiStatus.id_sesi || sesiStatus.id;
        if (!targetSesiId) {
            setStatusMessage({ type: 'error', text: 'Sesi kelas tidak ditemukan.' });
            setShowEndClassConfirm(false);
            return;
        }

        if (!selectedMateriId) {
            setValidationError('Pilih modul materi pembelajaran yang diajarkan hari ini.');
            setShowEndClassConfirm(false);
            return;
        }

        if (!ringkasanJurnal.trim()) {
            setValidationError('Tuliskan ringkasan pembelajaran sebelum mengakhiri kelas.');
            setShowEndClassConfirm(false);
            return;
        }

        if (!fotoFile && !sesiStatus.foto_dokumentasi) {
            setValidationError('Foto bukti dokumentasi KBM wajib dilampirkan sebelum mengakhiri kelas.');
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
            setSesiStatus((prev) => ({
                ...prev,
                is_active: false,
                is_completed_today: true,
                waktu_selesai: new Date().toISOString(),
            }));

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
                setStatusMessage({ type: 'success', text: 'Jurnal KBM berhasil disimpan. Silakan lanjutkan pengisian asesmen.' });
            } else {
                router.push('/jurnal/history');
            }
        } catch (err: unknown) {
            setStatusMessage({ type: 'error', text: (err instanceof Error ? err.message : '') || 'Gagal mengakhiri kelas.' });
            setShowEndClassConfirm(false);
        } finally {
            setSubmitting(false);
            setSubmittingTarget(null);
        }
    };

    // Simpan Penilaian Asesmen Siswa (UC008)
    const handleSaveAsesmen = async () => {
        const targetSesiId = sesiStatus.id_sesi || sesiStatus.id || 'current';
        try {
            setIsSavingAsesmen(true);
            const assessmentPayload = students.map((s) => {
                const sid = String(s.id_user || s.id);
                return {
                    siswa_id: s.id_user || s.id,
                    capaian_kompetensi: competency[sid] || 'tercapai',
                    status_portofolio: portfolio[sid] || 'proses',
                    is_kandidat_lomba: Boolean(candidates[sid]),
                    is_perlu_recovery: Boolean(recovery[sid]),
                    komentar: assessmentNotes[sid] || undefined,
                };
            });

            await sesiBelajarService.simpanJurnalAsesmen(targetSesiId, {
                siswa: assessmentPayload,
            });

            const periodObj = ASESMEN_PERIODS.find((p) => p.key === selectedPeriod);
            setStatusMessage({
                type: 'success',
                text: `Penilaian asesmen periode ${periodObj?.label || selectedPeriod} berhasil disimpan.`,
            });
        } catch (err: unknown) {
            setStatusMessage({ type: 'error', text: (err instanceof Error ? err.message : '') || 'Gagal menyimpan penilaian asesmen.' });
        } finally {
            setIsSavingAsesmen(false);
            setTimeout(() => setStatusMessage(null), 3500);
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
        sesiStatus.status_validasi || matchedSessionJournal?.status_validasi || 'menunggu';
    const effectiveValidationNote =
        sesiStatus.catatan_validasi || matchedSessionJournal?.catatan_validasi || '';

    const isNotTeachingDay = sesiStatus.reason_code === 'NOT_TEACHING_DAY' || sesiStatus.is_teaching_day === false;
    const isBeforeHours = sesiStatus.reason_code === 'BEFORE_HOURS' || sesiStatus.is_before_hours === true;
    const isNoMaterials = sesiStatus.reason_code === 'NO_MATERIALS' || sesiStatus.has_materials === false || (materiList.length === 0 && !sesiStatus.has_schedule);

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
                    setSelectedMateriId={setSelectedMateriId}
                    teacherDisplayName={teacherDisplayName}
                    validationStatus={effectiveValidationStatus}
                    validationNote={effectiveValidationNote}
                    theoryActivities={theoryActivities}
                    setTheoryActivities={setTheoryActivities}
                    practiceActivities={practiceActivities}
                    setPracticeActivities={setPracticeActivities}
                    challenges={challenges}
                    setChallenges={setChallenges}
                    followUpStatus={followUpStatus}
                    setFollowUpStatus={setFollowUpStatus}
                    ringkasanJurnal={ringkasanJurnal}
                    setRingkasanJurnal={setRingkasanJurnal}
                    rekomendasiBerikutnya={rekomendasiBerikutnya}
                    setRekomendasiBerikutnya={setRekomendasiBerikutnya}
                    fileInputRef={fileInputRef}
                    fotoFile={fotoFile}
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
                onClose={() => setShowEndClassConfirm(false)}
                onConfirm={handleConfirmEndClass}
            />
        </div>
    );
}
