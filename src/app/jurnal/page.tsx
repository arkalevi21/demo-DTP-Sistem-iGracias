'use client';

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
    Save,
    AlertCircle,
    CheckCircle2,
    Calendar,
    BookOpen,
    Loader2,
    Play,
    Check,
    History,
    Search,
    Camera,
    X,
    Trophy,
    GraduationCap,
    Clock,
    CheckCheck,
    AlertTriangle,
} from 'lucide-react';
import clsx from 'clsx';
import { sesiBelajarService, SesiKelasStatus, SiswaSesiItem, OpsiMateriItem } from '@/services/sesiBelajarService';
import { materialService } from '@/services/materialService';
import { authStorage } from '@/services/apiClient';
import { useSidebar } from '@/components/SidebarContext';
import { getSafeAvatarUrl } from '@/utils/imageHelper';
import { AppUserDTO } from '@/types';
import { asRecord, optStr } from '@/utils/apiHelpers';
import { generateMonthOptions, getCurrentSemesterLabel } from '@/utils/dateHelpers';

type JurnalTab = 'quick' | 'asesmen';

const ASESMEN_PERIODS = (() => {
    const months = generateMonthOptions(3, 0).reverse().map((m, idx) => ({
        key: m.code,
        label: idx === 0 ? `Bulan Ini (${m.label})` : m.label,
    }));
    const nowYear = new Date().getFullYear();
    return [
        ...months,
        { key: 'sem-ganjil', label: `Semester Ganjil ${nowYear}/${nowYear + 1}` },
        { key: 'sem-genap', label: `Semester Genap ${nowYear - 1}/${nowYear}` },
    ];
})();

interface CompletedSessionSummary {
    modul?: string;
    waktu_mulai?: string;
    waktu_selesai?: string;
    total_siswa?: number;
    hadir_count?: number;
    materi?: { judul_materi?: string };
    ringkasan_jurnal?: string;
    catatan?: string;
    [key: string]: unknown;
}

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
    const [sessionDate, setSessionDate] = useState<string>(() => new Date().toLocaleDateString('sv-SE'));

    // Form Modul & Catatan KBM (Tab 1: Quick Journal)
    const [selectedMateriId, setSelectedMateriId] = useState<string>('');
    const [ringkasanJurnal, setRingkasanJurnal] = useState('');
    const [fotoFile, setFotoFile] = useState<File | null>(null);
    const [fotoPreview, setFotoPreview] = useState<string | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Presensi Kehadiran Siswa (Tab 1: Quick Journal)
    const [attendance, setAttendance] = useState<Record<string, 'hadir' | 'izin' | 'sakit' | 'alfa'>>({});
    const [attendanceNotes, setAttendanceNotes] = useState<Record<string, string>>({});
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
                const [stList, mList, allMats] = await Promise.all([
                    sesiBelajarService.getDaftarSiswa(targetSesiId).catch(() => []),
                    sesiBelajarService.getOpsiMateri().catch(() => []),
                    materialService.getAll().catch(() => []),
                ]);

                if (!isMounted) return;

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

                // Tentukan tanggal sesi aktif
                const isIndustry = (user?.role as string) === 'pengajar_industri' || userRole === 'industry_mentor';
                const targetDayNum = isIndustry ? 4 : 3;
                const simD = new Date();
                simD.setDate(simD.getDate() + (targetDayNum - simD.getDay()));
                const simIso = `${simD.getFullYear()}-${String(simD.getMonth() + 1).padStart(2, '0')}-${String(simD.getDate()).padStart(2, '0')}`;
                const initialSessionDate = sStatus.waktu_mulai ? sStatus.waktu_mulai.split('T')[0] : simIso;
                setSessionDate(initialSessionDate);

                // Cari materi yang terjadwal pada tanggal sesi tersebut
                const matchedOnDate = combinedMaterials.find((m) => {
                    const mDate = m.tanggal_sesi || m.date;
                    return mDate === initialSessionDate;
                });

                // Inisialisasi presensi harian
                const initialAtt: Record<string, 'hadir' | 'izin' | 'sakit' | 'alfa'> = {};
                const initialNotes: Record<string, string> = {};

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
                    });
                }

                setAttendance(initialAtt);
                setAttendanceNotes(initialNotes);

                if (sStatus.materi_id) {
                    setSelectedMateriId(String(sStatus.materi_id));
                } else if (matchedOnDate) {
                    setSelectedMateriId(String(matchedOnDate.id_materi || matchedOnDate.id));
                } else if (combinedMaterials.length > 0) {
                    setSelectedMateriId(String(combinedMaterials[0].id_materi || combinedMaterials[0].id));
                }

                if (sStatus.ringkasan_jurnal) {
                    setRingkasanJurnal(sStatus.ringkasan_jurnal);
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
            return { key: 'fast', label: 'Fast (Ready)', dotClass: 'bg-emerald-500' };
        }
        if (c === 'pendampingan' || p === 'belum') {
            return { key: 'slow', label: 'Slow', dotClass: 'bg-[#D6001C]' };
        }
        return { key: 'middle', label: 'Middle', dotClass: 'bg-blue-500' };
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

        const targetSesiId = sesiStatus.id_sesi || sesiStatus.id;
        if (targetSesiId && sesiStatus.is_active) {
            setPresensiSyncStatus((prev) => ({ ...prev, [sid]: 'saving' }));
            try {
                await sesiBelajarService.simpanPresensiItem(targetSesiId, {
                    siswa_id: sid,
                    status_kehadiran: status,
                    catatan: attendanceNotes[sid] || undefined,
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
                text: 'Check-In berhasil. Sesi kelas aktif dan presensi siswa siap diisi.',
            });
        } catch (err: unknown) {
            setStatusMessage({ type: 'error', text: (err instanceof Error ? err.message : '') || 'Gagal melakukan check-in.' });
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
                return {
                    siswa_id: s.id_user || s.id,
                    status_kehadiran: attendance[sid] || 'hadir',
                    catatan: attendanceNotes[sid] || undefined,
                };
            });

            await sesiBelajarService.simpanJournal(targetSesiId, {
                materi_id: selectedMateriId || null,
                ringkasan_jurnal: ringkasanJurnal,
                foto_dokumentasi: fotoFile,
                presensi: presensiPayload,
                finalisasi: false,
            });

            setStatusMessage({ type: 'success', text: 'Draft Quick Journal berhasil disimpan.' });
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
                return {
                    siswa_id: s.id_user || s.id,
                    status_kehadiran: attendance[sid] || 'hadir',
                    catatan: attendanceNotes[sid] || undefined,
                };
            });

            await sesiBelajarService.simpanJournal(targetSesiId, {
                materi_id: selectedMateriId,
                ringkasan_jurnal: ringkasanJurnal,
                foto_dokumentasi: fotoFile,
                presensi: presensiPayload,
                finalisasi: true,
            });

            setShowEndClassConfirm(false);
            setSesiStatus((prev) => ({
                ...prev,
                is_active: false,
                is_completed_today: true,
                waktu_selesai: new Date().toISOString(),
            }));

            const selectedModuleObj = materiList.find((m) => String(m.id_materi || m.id) === String(selectedMateriId));
            setJustCompletedSession({
                waktu_mulai: sesiStatus.waktu_mulai || '07:30 WIB',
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
        'Jaringan Akses';

    const formatStartTime = (timeStr?: string) => {
        if (!timeStr) return '07:30 WIB';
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

    const currentDayName = sesiStatus.current_day_name || new Date().toLocaleDateString('id-ID', { weekday: 'long' });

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
            {/* Header Halaman */}
            <div className="flex items-center justify-between gap-2 pt-1">
                <div>
                    <h1 className="text-lg sm:text-2xl font-black text-neutral-900 tracking-tight">
                        Jurnal Mengajar
                    </h1>
                </div>

                <div className="flex items-center gap-2">
                    <Link
                        href="/jurnal/history"
                        className="inline-flex items-center gap-1.5 h-8 sm:h-9 px-2.5 sm:px-3.5 bg-white border border-neutral-200/90 hover:border-neutral-900 rounded-xl text-neutral-800 text-xs font-semibold shadow-2xs transition-all cursor-pointer"
                    >
                        <History className="w-3.5 h-3.5 text-neutral-500" />
                        <span className="hidden sm:inline">Riwayat Sesi</span>
                        <span className="sm:hidden">Riwayat</span>
                    </Link>
                </div>
            </div>

            {/* Navigasi Tab Sesuai SRS (Quick Journal vs Jurnal Asesmen) */}
            <div className="border-b border-neutral-200 bg-white rounded-xl shadow-2xs overflow-hidden">
                <div className="flex items-center">
                    <button
                        type="button"
                        onClick={() => setActiveTab('quick')}
                        className={clsx(
                            'flex-1 sm:flex-none py-2.5 sm:py-3 px-3 sm:px-6 text-xs font-semibold flex items-center justify-center gap-1.5 sm:gap-2 border-b-2 transition-all cursor-pointer min-w-0',
                            activeTab === 'quick'
                                ? 'border-[#D6001C] text-neutral-900 font-bold bg-neutral-50/50'
                                : 'border-transparent text-neutral-500 hover:text-neutral-900 hover:bg-neutral-50/30'
                        )}
                    >
                        <BookOpen className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-neutral-600 shrink-0" />
                        <span className="truncate">
                            <span className="sm:hidden">Quick Journal</span>
                            <span className="hidden sm:inline">Quick Journal (Sesi KBM)</span>
                        </span>
                        {sesiStatus.is_active && (
                            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" title="Sesi Sedang Aktif" />
                        )}
                    </button>

                    <button
                        type="button"
                        onClick={() => setActiveTab('asesmen')}
                        className={clsx(
                            'flex-1 sm:flex-none py-2.5 sm:py-3 px-3 sm:px-6 text-xs font-semibold flex items-center justify-center gap-1.5 sm:gap-2 border-b-2 transition-all cursor-pointer min-w-0',
                            activeTab === 'asesmen'
                                ? 'border-[#D6001C] text-neutral-900 font-bold bg-neutral-50/50'
                                : 'border-transparent text-neutral-500 hover:text-neutral-900 hover:bg-neutral-50/30'
                        )}
                    >
                        <GraduationCap className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-neutral-600 shrink-0" />
                        <span className="truncate">
                            <span className="sm:hidden">Asesmen Siswa</span>
                            <span className="hidden sm:inline">Jurnal Asesmen Berkala</span>
                        </span>
                        <span className="hidden sm:inline-block text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-neutral-200/80 text-neutral-700 font-bold shrink-0">
                            {students.length} Siswa
                        </span>
                    </button>
                </div>
            </div>

            {/* Toast Notifikasi */}
            {statusMessage && (
                <div
                    className={clsx(
                        'fixed bottom-5 right-5 sm:bottom-6 sm:right-6 z-50 flex items-center gap-2.5 px-4 py-2.5 rounded-xl shadow-xl text-xs font-semibold border animate-in fade-in',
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
                        className="text-neutral-400 hover:text-white p-1 cursor-pointer"
                    >
                        <X className="w-3.5 h-3.5" />
                    </button>
                </div>
            )}

            {/* ═══════════════════════════════════════════════════════════════
                TAB 1: QUICK JOURNAL (SESI KBM HARIAN)
            ═══════════════════════════════════════════════════════════════ */}
            {activeTab === 'quick' && (
                <div className="space-y-4">
                    {/* KONDISI 1: SESI HARI INI TELAH SELESAI & TERKUNCI */}
                    {(sesiStatus.is_completed_today || justCompletedSession) && (
                        <div className="bg-white rounded-2xl border border-neutral-200/90 shadow-2xs p-5 sm:p-8 text-center max-w-xl mx-auto space-y-4">
                            <div className="w-12 h-12 rounded-2xl bg-neutral-100 mx-auto flex items-center justify-center text-neutral-800 border border-neutral-200">
                                <CheckCheck className="w-6 h-6 text-emerald-600" />
                            </div>

                            <div className="space-y-1.5">
                                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold text-neutral-800 border border-neutral-200 bg-neutral-50">
                                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                                    <span>Sesi KBM Selesai</span>
                                </span>
                                <h2 className="text-base sm:text-xl font-bold text-neutral-900 tracking-tight">
                                    Quick Journal Berhasil Disimpan
                                </h2>
                                <p className="text-xs text-neutral-500 max-w-md mx-auto leading-relaxed">
                                    Presensi dan materi pembelajaran hari ini telah terkunci di sistem. Pertemuan KBM selanjutnya dijadwalkan pada <strong>hari {targetDayName} depan</strong>.
                                </p>
                            </div>

                            <div className="p-3 sm:p-4 text-xs text-left max-w-md mx-auto space-y-2 rounded-xl bg-neutral-50 border border-neutral-200/80 font-mono">
                                <div className="flex justify-between">
                                    <span className="text-neutral-500 font-sans">Bidang Keahlian:</span>
                                    <span className="font-bold text-neutral-900 font-sans">{mentorBidangName}</span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-neutral-500 font-sans">Materi:</span>
                                    <span className="font-bold text-neutral-900 truncate max-w-[200px] font-sans">
                                        {justCompletedSession?.modul || sesiStatus.completed_session?.materi?.judul_materi || sesiStatus.topik || 'Materi Pembelajaran'}
                                    </span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-neutral-500 font-sans">Waktu:</span>
                                    <span className="text-neutral-800">
                                        {formatStartTime(justCompletedSession?.waktu_mulai || sesiStatus.completed_session?.waktu_mulai || sesiStatus.waktu_mulai)} - {formatStartTime(justCompletedSession?.waktu_selesai || sesiStatus.completed_session?.waktu_selesai || sesiStatus.waktu_selesai)}
                                    </span>
                                </div>
                            </div>

                            <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2 sm:gap-3">
                                <button
                                    type="button"
                                    onClick={() => setActiveTab('asesmen')}
                                    className="w-full sm:w-auto px-5 h-10 bg-neutral-900 hover:bg-black text-white text-xs font-semibold rounded-xl shadow-2xs transition-all inline-flex items-center justify-center gap-2 cursor-pointer"
                                >
                                    <GraduationCap className="w-4 h-4 text-white" />
                                    <span>Buka Jurnal Asesmen Siswa</span>
                                </button>

                                <Link
                                    href="/jurnal/history"
                                    className="w-full sm:w-auto px-4 h-10 bg-white hover:bg-neutral-50 text-neutral-700 text-xs font-semibold rounded-xl border border-neutral-200 transition-colors inline-flex items-center justify-center"
                                >
                                    Riwayat Sesi
                                </Link>
                            </div>
                        </div>
                    )}

                    {/* KONDISI 2: SEBELUM CHECK-IN (Bukan Hari Mengajar / Belum Jam / Siap Mulai) */}
                    {!sesiStatus.is_active && !sesiStatus.is_completed_today && !justCompletedSession && (
                        <div className="bg-white rounded-2xl border border-neutral-200/90 shadow-2xs p-5 sm:p-8 text-center max-w-xl mx-auto space-y-4">
                            {isNotTeachingDay ? (
                                <>
                                    <div className="w-12 h-12 rounded-2xl bg-neutral-100 mx-auto flex items-center justify-center text-neutral-700 border border-neutral-200">
                                        <Calendar className="w-6 h-6" />
                                    </div>
                                    <div className="space-y-1">
                                        <h2 className="text-base sm:text-lg font-bold text-neutral-900">
                                            Bukan Jadwal Mengajar Hari Ini
                                        </h2>
                                        <p className="text-xs text-neutral-500 max-w-md mx-auto">
                                            Hari ini ({currentDayName}) bukan jadwal KBM Anda. Sesi pembelajaran untuk {mentorBidangName} dijadwalkan setiap <strong>hari {targetDayName}</strong> pukul 07:30 - 15:30 WIB.
                                        </p>
                                    </div>
                                    <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                                        <button
                                            type="button"
                                            onClick={handleDirectCheckIn}
                                            className="px-4 py-2 bg-[#D6001C] hover:bg-[#B50017] text-white text-xs font-semibold rounded-xl transition-all shadow-2xs inline-flex items-center gap-1.5 cursor-pointer"
                                        >
                                            <Play className="w-3.5 h-3.5 fill-current" />
                                            <span>Mulai Sesi (Mode Simulasi)</span>
                                        </button>
                                        <Link
                                            href="/materials"
                                            className="px-4 py-2 bg-white border border-neutral-200 text-neutral-700 hover:text-neutral-900 text-xs font-semibold rounded-xl transition-all cursor-pointer"
                                        >
                                            Kelola Rencana Materi
                                        </Link>
                                    </div>
                                </>
                            ) : isBeforeHours ? (
                                <>
                                    <div className="w-12 h-12 rounded-2xl bg-neutral-100 mx-auto flex items-center justify-center text-neutral-700 border border-neutral-200">
                                        <Clock className="w-6 h-6" />
                                    </div>
                                    <div className="space-y-1">
                                        <h2 className="text-base sm:text-lg font-bold text-neutral-900">
                                            Menunggu Jam KBM
                                        </h2>
                                        <p className="text-xs text-neutral-500 max-w-md mx-auto">
                                            Sesi mengajar hari {targetDayName} resmi dibuka pada pukul <strong>07:30 WIB</strong>.
                                        </p>
                                    </div>
                                    <div className="pt-2">
                                        <button
                                            type="button"
                                            onClick={handleDirectCheckIn}
                                            className="px-5 py-2.5 bg-[#D6001C] hover:bg-[#B50017] text-white text-xs font-semibold rounded-xl shadow-2xs cursor-pointer inline-flex items-center gap-2"
                                        >
                                            <Play className="w-3.5 h-3.5 fill-current" />
                                            <span>Mulai Kelas Sekarang (Check-In)</span>
                                        </button>
                                    </div>
                                </>
                            ) : isNoMaterials ? (
                                <>
                                    <div className="w-12 h-12 rounded-2xl bg-neutral-100 mx-auto flex items-center justify-center text-neutral-700 border border-neutral-200">
                                        <BookOpen className="w-6 h-6" />
                                    </div>
                                    <div className="space-y-1">
                                        <h2 className="text-base sm:text-lg font-bold text-neutral-900">
                                            Modul Materi Belum Ada
                                        </h2>
                                        <p className="text-xs text-neutral-500 max-w-md mx-auto">
                                            Belum ditemukan modul materi pembelajaran untuk bidang <strong>{mentorBidangName}</strong>. Harap siapkan rencana materi sebelum memulai.
                                        </p>
                                    </div>
                                    <div className="pt-2">
                                        <Link
                                            href="/materials"
                                            className="px-5 py-2.5 bg-[#D6001C] hover:bg-[#B50017] text-white text-xs font-semibold rounded-xl shadow-2xs inline-flex items-center gap-2 cursor-pointer"
                                        >
                                            <BookOpen className="w-4 h-4" />
                                            <span>Buat Rencana Materi</span>
                                        </Link>
                                    </div>
                                </>
                            ) : (
                                <>
                                    <div className="w-12 h-12 rounded-2xl bg-red-50 mx-auto flex items-center justify-center text-[#D6001C]">
                                        <Play className="w-6 h-6 fill-current" />
                                    </div>
                                    <div className="space-y-1">
                                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold text-neutral-800 border border-neutral-200 bg-neutral-50">
                                            <span className="w-2 h-2 rounded-full bg-emerald-500" />
                                            <span>Sesi Siap Dimulai</span>
                                        </span>
                                        <h2 className="text-base sm:text-lg font-bold text-neutral-900">
                                            Mulai Sesi Mengajar Hari Ini
                                        </h2>
                                        <p className="text-xs text-neutral-500 max-w-md mx-auto">
                                            Lakukan Check-In untuk merekam waktu kehadiran mengajar Anda. Presensi dan materi diisi selama jam kelas berlangsung.
                                        </p>
                                    </div>

                                    {/* Ringkasan Modul Terjadwal dari Kelola Materi */}
                                    <div className="max-w-md mx-auto p-3.5 bg-neutral-50 rounded-xl border border-neutral-200/90 text-left space-y-2">
                                        <div className="flex items-center justify-between text-xs">
                                            <span className="text-neutral-500">Tanggal Sesi:</span>
                                            <span className="font-semibold text-neutral-800">{formatReadableDate(sessionDate)}</span>
                                        </div>
                                        <div className="flex items-start justify-between gap-2 text-xs">
                                            <span className="text-neutral-500 shrink-0">Modul Terjadwal:</span>
                                            {matchedMaterialToday ? (
                                                <span className="font-bold text-neutral-900 text-right">
                                                    {matchedMaterialToday.judul_materi || matchedMaterialToday.judul}
                                                </span>
                                            ) : (
                                                <span className="text-neutral-500 font-medium italic text-right">
                                                    Belum ada modul terjadwal di Kelola Materi
                                                </span>
                                            )}
                                        </div>
                                        {matchedMaterialToday?.deskripsi && (
                                            <p className="text-[11px] text-neutral-600 border-t border-neutral-200/80 pt-1.5 line-clamp-2">
                                                {matchedMaterialToday.deskripsi}
                                            </p>
                                        )}
                                    </div>

                                    <div className="pt-2">
                                        <button
                                            type="button"
                                            onClick={handleDirectCheckIn}
                                            disabled={isCheckingIn}
                                            className="px-6 h-10 bg-[#D6001C] hover:bg-[#B50017] text-white text-xs font-bold rounded-xl shadow-xs inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                                        >
                                            {isCheckingIn ? (
                                                <Loader2 className="w-4 h-4 animate-spin text-white" />
                                            ) : (
                                                <Play className="w-4 h-4 fill-current text-white" />
                                            )}
                                            <span>Mulai Kelas (Check-In)</span>
                                        </button>
                                    </div>
                                </>
                            )}
                        </div>
                    )}

                    {/* KONDISI 3: SESI KBM AKTIF (FORM QUICK JOURNAL) */}
                    {sesiStatus.is_active && (
                        <div className="space-y-3.5">
                            {/* Bar Informasi Sesi Aktif */}
                            <div className="p-2.5 sm:p-3 bg-neutral-900 text-white rounded-xl flex items-center justify-between gap-2 shadow-2xs">
                                <div className="flex items-center gap-2 min-w-0">
                                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                                    <div className="flex items-baseline gap-1.5 min-w-0">
                                        <span className="text-[11px] sm:text-xs font-bold truncate">
                                            Sesi KBM
                                        </span>
                                        <span className="text-neutral-500 hidden sm:inline">•</span>
                                        <span className="text-[10px] sm:text-xs text-neutral-400 font-mono shrink-0">
                                            Mulai {formatStartTime(sesiStatus.waktu_mulai || sesiStatus.waktu_check_in)}
                                        </span>
                                    </div>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                        type="button"
                                        onClick={handleSaveDraft}
                                        disabled={submitting}
                                        className="h-7 sm:h-7.5 px-2.5 sm:px-3 text-[11px] sm:text-xs font-semibold text-neutral-200 bg-neutral-800 hover:bg-neutral-700 rounded-lg transition-colors inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                    >
                                        <Save className="w-3 h-3 text-neutral-400" />
                                        <span className="hidden sm:inline">Simpan Draft</span>
                                        <span className="sm:hidden">Draft</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleOpenEndClassModal}
                                        disabled={submitting}
                                        className="h-7 sm:h-7.5 px-2.5 sm:px-3.5 text-[11px] sm:text-xs font-bold text-white bg-[#D6001C] hover:bg-[#B50017] rounded-lg transition-colors inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                    >
                                        <CheckCheck className="w-3 h-3" />
                                        <span>Akhiri</span>
                                    </button>
                                </div>
                            </div>

                            {/* Modul Materi & Ringkasan KBM */}
                            <div className="bg-white rounded-xl border border-neutral-200/90 shadow-2xs p-4 sm:p-5 space-y-3.5">
                                <div className="flex items-center justify-between gap-2 border-b border-neutral-150 pb-2.5">
                                    <h3 className="text-xs font-bold text-neutral-900 uppercase tracking-wider truncate">
                                        Modul &amp; Catatan
                                    </h3>
                                    <div className="flex items-center gap-1.5 text-xs text-neutral-600 shrink-0">
                                        <span className="text-[11px] font-medium text-neutral-400 hidden xs:inline sm:inline">Sesi:</span>
                                        <input
                                            type="date"
                                            value={sessionDate}
                                            onChange={(e) => handleDateChange(e.target.value)}
                                            className="h-7 px-1.5 sm:px-2 bg-neutral-50 border border-neutral-200 rounded-lg text-[11px] sm:text-xs font-semibold text-neutral-900 focus:outline-none focus:border-neutral-900"
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                    <div className="space-y-1">
                                        <label className="block text-xs font-semibold text-neutral-700">
                                            Modul Pembelajaran <span className="text-[#D6001C]">*</span>
                                        </label>
                                        <select
                                            value={selectedMateriId}
                                            onChange={(e) => setSelectedMateriId(e.target.value)}
                                            className="w-full h-9 px-2.5 rounded-lg border border-neutral-200 text-xs text-neutral-900 focus:outline-none focus:border-neutral-900 bg-white"
                                        >
                                            <option value="">Pilih Modul Pembelajaran</option>
                                            {matchedMaterialToday && (
                                                <option value={String(matchedMaterialToday.id_materi || matchedMaterialToday.id)}>
                                                    {matchedMaterialToday.judul_materi || matchedMaterialToday.judul} (Terjadwal Hari Ini)
                                                </option>
                                            )}
                                            {materiList
                                                .filter((m) => String(m.id_materi || m.id) !== String(matchedMaterialToday?.id_materi || matchedMaterialToday?.id))
                                                .map((m) => (
                                                    <option key={String(m.id_materi || m.id)} value={String(m.id_materi || m.id)}>
                                                        {m.judul_materi || m.judul}
                                                    </option>
                                                ))}
                                        </select>
                                        {!matchedMaterialToday ? (
                                            <p className="text-[11px] text-neutral-500 mt-1 flex items-center justify-between">
                                                <span>Materi belum dijadwalkan.</span>
                                                <Link
                                                    href={`/materials?date=${sessionDate}`}
                                                    className="text-neutral-900 hover:text-[#D6001C] underline font-semibold"
                                                >
                                                    Kelola Materi
                                                </Link>
                                            </p>
                                        ) : (
                                            <p className="text-[11px] text-neutral-500 mt-1">
                                                Modul otomatis terpilih sesuai rencana sesi.
                                            </p>
                                        )}
                                    </div>

                                    <div className="space-y-1 md:col-span-2">
                                        <label className="block text-xs font-semibold text-neutral-700">
                                            Ringkasan Pembelajaran &amp; Kendala Kelas <span className="text-[#D6001C]">*</span>
                                        </label>
                                        <input
                                            type="text"
                                            value={ringkasanJurnal}
                                            onChange={(e) => setRingkasanJurnal(e.target.value)}
                                            placeholder="Contoh: Praktikum penyambungan kabel fiber optik, kalibrasi alat ukur..."
                                            className="w-full h-9 px-3 rounded-lg border border-neutral-200 text-xs text-neutral-900 focus:outline-none focus:border-neutral-900 placeholder:text-neutral-400"
                                        />
                                    </div>
                                </div>

                                {/* Foto Dokumentasi Lampiran */}
                                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                                    <input
                                        ref={fileInputRef}
                                        type="file"
                                        accept="image/png,image/jpeg,image/jpg"
                                        onChange={handleFotoChange}
                                        className="hidden"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => fileInputRef.current?.click()}
                                        className={clsx(
                                            "h-8 px-3 border text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer transition-colors shadow-2xs",
                                            fotoFile || sesiStatus.foto_dokumentasi
                                                ? "bg-neutral-100 text-neutral-900 border-neutral-300"
                                                : "bg-white text-neutral-700 border-neutral-200 hover:bg-neutral-50"
                                        )}
                                    >
                                        <Camera className="w-3.5 h-3.5 text-neutral-600" />
                                        <span>
                                            {fotoFile
                                                ? 'Ganti Foto Bukti'
                                                : sesiStatus.foto_dokumentasi
                                                ? 'Foto Tersimpan'
                                                : 'Lampirkan Foto KBM'}
                                        </span>
                                        {!fotoFile && !sesiStatus.foto_dokumentasi && (
                                            <span className="text-[#D6001C] font-bold text-[10px] ml-0.5">*Wajib</span>
                                        )}
                                    </button>

                                    {fotoFile ? (
                                        <div className="flex items-center gap-1.5 px-2.5 py-1 bg-neutral-50 rounded-lg border border-neutral-200 text-xs">
                                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                            <span className="text-[11px] text-neutral-700 font-mono truncate max-w-[200px]">
                                                {fotoFile.name}
                                            </span>
                                            <button
                                                type="button"
                                                onClick={handleRemoveFoto}
                                                className="p-0.5 text-neutral-400 hover:text-red-600 cursor-pointer"
                                                title="Hapus foto"
                                            >
                                                <X className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                    ) : sesiStatus.foto_dokumentasi ? (
                                        <div className="flex items-center gap-1.5 px-2.5 py-1 bg-neutral-50 rounded-lg border border-neutral-200 text-xs">
                                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                            <span className="text-[11px] text-neutral-700 font-mono">
                                                Foto Tersimpan
                                            </span>
                                        </div>
                                    ) : null}
                                </div>
                            </div>

                            {/* Checklist Presensi Siswa Harian */}
                            <div className="bg-white rounded-xl border border-neutral-200/90 shadow-2xs p-4 sm:p-5 space-y-3.5">
                                <div className="flex items-center justify-between gap-3 border-b border-neutral-100 pb-2.5">
                                    <h3 className="text-xs font-bold text-neutral-900 uppercase tracking-wider">
                                        Presensi Siswa ({students.length})
                                    </h3>

                                    <button
                                        type="button"
                                        onClick={handleMarkAllPresent}
                                        className="h-7.5 px-3 bg-neutral-100 hover:bg-neutral-200 text-neutral-800 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
                                    >
                                        <Check className="w-3.5 h-3.5 text-neutral-700" />
                                        <span>Hadirkan Semua</span>
                                    </button>
                                </div>

                                {/* Strip Indikator Presensi */}
                                <div className="flex items-center gap-1.5 font-mono text-[11px] font-semibold text-neutral-700 flex-wrap">
                                    <span className="px-2 py-0.5 rounded bg-neutral-100 text-neutral-800">
                                        {attendanceStats.hadir} Hadir
                                    </span>
                                    <span className="px-2 py-0.5 rounded bg-neutral-100 text-neutral-800">
                                        {attendanceStats.izin} Izin
                                    </span>
                                    <span className="px-2 py-0.5 rounded bg-neutral-100 text-neutral-800">
                                        {attendanceStats.sakit} Sakit
                                    </span>
                                    <span className="px-2 py-0.5 rounded bg-neutral-100 text-neutral-800">
                                        {attendanceStats.alfa} Alfa
                                    </span>
                                </div>

                                {/* Tabel Presensi Siswa Reguler (Desktop) */}
                                <div className="hidden md:block overflow-x-auto border border-neutral-200/80 rounded-xl bg-white">
                                    <table className="w-full text-left border-collapse text-xs">
                                        <thead>
                                            <tr className="border-b border-neutral-200 bg-neutral-50/75 text-[11px] uppercase font-bold text-neutral-500 tracking-wider">
                                                <th className="py-2.5 px-3 min-w-[240px]">Siswa</th>
                                                <th className="py-2.5 px-3 text-center w-56">Status Kehadiran</th>
                                                <th className="py-2.5 px-3">Keterangan / Catatan Presensi</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-neutral-200/70">
                                            {students.length === 0 ? (
                                                <tr>
                                                    <td colSpan={3} className="py-8 text-center text-neutral-400">
                                                        Tidak ada data siswa ditemukan.
                                                    </td>
                                                </tr>
                                            ) : (
                                                students.map((s) => {
                                                    const sid = String(s.id_user || s.id);
                                                    const currentStatus = attendance[sid] || 'hadir';

                                                    return (
                                                        <tr key={sid} className="hover:bg-neutral-50/60 transition-colors">
                                                            <td className="py-2 px-3 align-middle">
                                                                <div className="flex items-center gap-2.5">
                                                                    <div className="w-7 h-7 rounded-full bg-neutral-100 border border-neutral-200 overflow-hidden shrink-0">
                                                                        <Image
                                                                            src={getSafeAvatarUrl(undefined, s.name || s.nama_lengkap)}
                                                                            alt={s.name}
                                                                            width={28}
                                                                            height={28}
                                                                            unoptimized
                                                                            className="w-full h-full object-cover"
                                                                        />
                                                                    </div>
                                                                    <div className="min-w-0">
                                                                        <p className="font-bold text-neutral-900 truncate">
                                                                            {s.name || s.nama_lengkap}
                                                                        </p>
                                                                        <p className="text-[10px] text-neutral-400 font-mono truncate">
                                                                            {s.identifier || s.username || '-'} • {s.class || s.kelas || 'XI DTP'}
                                                                        </p>
                                                                    </div>
                                                                </div>
                                                            </td>

                                                            <td className="py-2 px-3 align-middle text-center">
                                                                <div className="inline-flex items-center bg-neutral-100 p-0.5 rounded-lg border border-neutral-200 gap-0.5">
                                                                    {[
                                                                        { key: 'hadir' as const, label: 'H', title: 'Hadir' },
                                                                        { key: 'izin' as const, label: 'I', title: 'Izin' },
                                                                        { key: 'sakit' as const, label: 'S', title: 'Sakit' },
                                                                        { key: 'alfa' as const, label: 'A', title: 'Alfa' },
                                                                    ].map((opt) => {
                                                                        const isSelected = currentStatus === opt.key;
                                                                        return (
                                                                            <button
                                                                                key={opt.key}
                                                                                type="button"
                                                                                title={opt.title}
                                                                                onClick={() => handleAttendanceChange(sid, opt.key)}
                                                                                className={clsx(
                                                                                    'w-7 h-6.5 rounded-md text-[11px] font-semibold transition-all cursor-pointer flex items-center justify-center',
                                                                                    isSelected
                                                                                        ? 'bg-neutral-900 text-white font-bold shadow-2xs'
                                                                                        : 'text-neutral-600 hover:text-neutral-900 hover:bg-neutral-200/60'
                                                                                )}
                                                                            >
                                                                                {opt.label}
                                                                            </button>
                                                                        );
                                                                    })}
                                                                </div>
                                                            </td>

                                                            <td className="py-2 px-3 align-middle">
                                                                {currentStatus !== 'hadir' || Boolean(attendanceNotes[sid]) ? (
                                                                    <input
                                                                        type="text"
                                                                        placeholder={`Alasan ${currentStatus}...`}
                                                                        value={attendanceNotes[sid] || ''}
                                                                        onChange={(e) => handleNoteChange(sid, e.target.value)}
                                                                        onBlur={() => handleNoteBlur(sid)}
                                                                        className="w-full h-7 px-2.5 text-xs bg-white border border-neutral-200 rounded-lg focus:outline-none focus:border-neutral-900 transition-colors placeholder:text-neutral-400"
                                                                    />
                                                                ) : (
                                                                    <span className="text-[11px] text-neutral-400 font-mono">-</span>
                                                                )}
                                                            </td>
                                                        </tr>
                                                    );
                                                })
                                            )}
                                        </tbody>
                                    </table>
                                </div>

                                {/* List Presensi Siswa Reguler (Mobile) */}
                                <div className="block md:hidden divide-y divide-neutral-100 border border-neutral-200/80 rounded-xl overflow-hidden bg-white">
                                    {students.length === 0 ? (
                                        <div className="py-6 text-center text-xs text-neutral-400">
                                            Tidak ada data siswa ditemukan.
                                        </div>
                                    ) : (
                                        students.map((s) => {
                                            const sid = String(s.id_user || s.id);
                                            const currentStatus = attendance[sid] || 'hadir';
                                            const hasNote = Boolean(attendanceNotes[sid]);
                                            const shouldShowNote = currentStatus !== 'hadir' || hasNote;

                                            return (
                                                <div key={sid} className="p-2.5 space-y-1.5">
                                                    <div className="flex items-center justify-between gap-2">
                                                        <div className="flex items-center gap-2 min-w-0">
                                                            <div className="w-6 h-6 rounded-full bg-neutral-100 border border-neutral-200 overflow-hidden shrink-0">
                                                                <Image
                                                                    src={getSafeAvatarUrl(undefined, s.name || s.nama_lengkap)}
                                                                    alt={s.name}
                                                                    width={24}
                                                                    height={24}
                                                                    unoptimized
                                                                    className="w-full h-full object-cover"
                                                                />
                                                            </div>
                                                            <div className="min-w-0">
                                                                <p className="font-bold text-xs text-neutral-900 truncate">
                                                                    {s.name || s.nama_lengkap}
                                                                </p>
                                                                <p className="text-[10px] text-neutral-400 font-mono">
                                                                    {s.identifier || s.username || '-'}
                                                                </p>
                                                            </div>
                                                        </div>

                                                        <div className="grid grid-cols-4 gap-1 bg-neutral-100 p-0.5 rounded-lg border border-neutral-200/80 shrink-0">
                                                            {[
                                                                { key: 'hadir' as const, label: 'H' },
                                                                { key: 'izin' as const, label: 'I' },
                                                                { key: 'sakit' as const, label: 'S' },
                                                                { key: 'alfa' as const, label: 'A' },
                                                            ].map((opt) => {
                                                                const isSelected = currentStatus === opt.key;
                                                                return (
                                                                    <button
                                                                        key={opt.key}
                                                                        type="button"
                                                                        onClick={() => handleAttendanceChange(sid, opt.key)}
                                                                        className={clsx(
                                                                            'w-6.5 h-6 rounded text-[11px] font-bold transition-all text-center cursor-pointer',
                                                                            isSelected
                                                                                ? 'bg-neutral-900 text-white shadow-2xs'
                                                                                : 'text-neutral-500 hover:text-neutral-900'
                                                                        )}
                                                                    >
                                                                        {opt.label}
                                                                    </button>
                                                                );
                                                            })}
                                                        </div>
                                                    </div>

                                                    {/* Catatan kehadiran hanya muncul jika siswa tidak hadir atau sudah memiliki catatan */}
                                                    {shouldShowNote && (
                                                        <input
                                                            type="text"
                                                            placeholder={`Alasan ${currentStatus}...`}
                                                            value={attendanceNotes[sid] || ''}
                                                            onChange={(e) => handleNoteChange(sid, e.target.value)}
                                                            onBlur={() => handleNoteBlur(sid)}
                                                            className="w-full h-6.5 px-2 text-[11px] bg-neutral-50 border border-neutral-200 rounded-md focus:outline-none focus:border-neutral-900 placeholder:text-neutral-400"
                                                        />
                                                    )}
                                                </div>
                                            );
                                        })
                                    )}
                                </div>
                            </div>

                            {/* Bar Bawah: Konfirmasi Akhiri Kelas */}
                            <div className="sticky bottom-4 z-20 bg-white/95 backdrop-blur-md rounded-2xl border border-neutral-200/90 p-2.5 sm:p-3 flex items-center justify-between gap-3 shadow-lg">
                                <div className="text-xs text-neutral-600 font-mono">
                                    <span className="font-bold text-neutral-900">{attendanceStats.hadir}</span>/{students.length} Hadir
                                </div>

                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={handleSaveDraft}
                                        disabled={submitting}
                                        className="h-8 sm:h-9 px-3 bg-white hover:bg-neutral-100 text-neutral-800 text-xs font-semibold rounded-xl border border-neutral-200 transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                                    >
                                        <Save className="w-3.5 h-3.5 text-neutral-500" />
                                        <span className="hidden sm:inline">Simpan Draft</span>
                                        <span className="sm:hidden">Draft</span>
                                    </button>

                                    <button
                                        type="button"
                                        onClick={handleOpenEndClassModal}
                                        disabled={submitting}
                                        className="h-8 sm:h-9 px-3.5 sm:px-4 bg-[#D6001C] hover:bg-[#B50017] text-white text-xs font-bold rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                                    >
                                        <CheckCheck className="w-3.5 h-3.5" />
                                        <span>Akhiri Kelas</span>
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* ═══════════════════════════════════════════════════════════════
                TAB 2: JURNAL ASESMEN (EVALUASI BERKALA & PEMETAAN TALENTA)
                Sesuai UC008: Dilakukan berkala (rentang waktu/bulan/semester).
            ═══════════════════════════════════════════════════════════════ */}
            {activeTab === 'asesmen' && (
                <div className="space-y-4">
                    {/* Header Kontrol Asesmen: Pemilih Periode & Ringkasan Pemetaan */}
                    <div className="bg-white rounded-xl border border-neutral-200/90 shadow-2xs p-4 sm:p-5 space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-100 pb-3">
                            <div>
                                <h2 className="text-sm font-bold text-neutral-900">
                                    Evaluasi Asesmen &amp; Student Mapping
                                </h2>
                                <p className="text-xs text-neutral-500 mt-0.5">
                                    Penilaian capaian kompetensi, portofolio, dan pemetaan talenta berkala (bulanan / semester).
                                </p>
                            </div>

                            <div className="flex items-center gap-2">
                                <span className="text-xs font-semibold text-neutral-600 shrink-0">Periode:</span>
                                <select
                                    value={selectedPeriod}
                                    onChange={(e) => setSelectedPeriod(e.target.value)}
                                    className="h-8.5 px-3 rounded-lg border border-neutral-300 text-xs font-semibold text-neutral-900 bg-white focus:outline-none focus:border-neutral-900 cursor-pointer"
                                >
                                    {ASESMEN_PERIODS.map((p) => (
                                        <option key={p.key} value={p.key}>
                                            {p.label}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        {/* Strip Ringkasan Pemetaan (Real-Time Stats) */}
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                            <div className="p-2.5 rounded-lg border border-neutral-200 bg-neutral-50/70">
                                <span className="text-[10px] font-semibold text-neutral-500 uppercase tracking-wider block">
                                    Fast (Ready)
                                </span>
                                <span className="font-mono font-black text-sm text-neutral-900">
                                    {mappingStats.fast} <span className="text-[10px] font-normal text-neutral-400">Siswa</span>
                                </span>
                            </div>
                            <div className="p-2.5 rounded-lg border border-neutral-200 bg-neutral-50/70">
                                <span className="text-[10px] font-semibold text-neutral-500 uppercase tracking-wider block">
                                    Middle Learner
                                </span>
                                <span className="font-mono font-black text-sm text-neutral-900">
                                    {mappingStats.middle} <span className="text-[10px] font-normal text-neutral-400">Siswa</span>
                                </span>
                            </div>
                            <div className="p-2.5 rounded-lg border border-neutral-200 bg-neutral-50/70">
                                <span className="text-[10px] font-semibold text-neutral-500 uppercase tracking-wider block">
                                    Slow Learner
                                </span>
                                <span className="font-mono font-black text-sm text-neutral-900">
                                    {mappingStats.slow} <span className="text-[10px] font-normal text-neutral-400">Siswa</span>
                                </span>
                            </div>
                            <div className="p-2.5 rounded-lg border border-neutral-200 bg-neutral-50/70">
                                <span className="text-[10px] font-semibold text-neutral-500 uppercase tracking-wider block">
                                    Kandidat Lomba
                                </span>
                                <span className="font-mono font-black text-sm text-neutral-900">
                                    {mappingStats.candidates} <span className="text-[10px] font-normal text-neutral-400">Siswa</span>
                                </span>
                            </div>
                            <div className="p-2.5 rounded-lg border border-neutral-200 bg-neutral-50/70 col-span-2 sm:col-span-1">
                                <span className="text-[10px] font-semibold text-neutral-500 uppercase tracking-wider block">
                                    Perlu Recovery
                                </span>
                                <span className="font-mono font-black text-sm text-neutral-900">
                                    {mappingStats.recovery} <span className="text-[10px] font-normal text-neutral-400">Siswa</span>
                                </span>
                            </div>
                        </div>

                        {/* Search & Filter Kategori */}
                        <div className="flex flex-col sm:flex-row items-center justify-between gap-2.5 pt-1">
                            <div className="flex items-center gap-1 overflow-x-auto w-full sm:w-auto">
                                {[
                                    { key: 'all' as const, label: 'Semua Siswa' },
                                    { key: 'fast' as const, label: 'Fast' },
                                    { key: 'middle' as const, label: 'Middle' },
                                    { key: 'slow' as const, label: 'Slow' },
                                ].map((tab) => (
                                    <button
                                        key={tab.key}
                                        type="button"
                                        onClick={() => setMappingFilter(tab.key)}
                                        className={clsx(
                                            'px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer',
                                            mappingFilter === tab.key
                                                ? 'bg-neutral-900 text-white'
                                                : 'text-neutral-600 hover:bg-neutral-100'
                                        )}
                                    >
                                        {tab.label}
                                    </button>
                                ))}
                            </div>

                            <div className="relative w-full sm:w-64">
                                <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                <input
                                    type="text"
                                    placeholder="Cari nama atau NIS siswa..."
                                    value={asesmenSearch}
                                    onChange={(e) => setAsesmenSearch(e.target.value)}
                                    className="w-full h-8 pl-8 pr-2.5 text-xs bg-white border border-neutral-200 rounded-lg focus:outline-none focus:border-neutral-900"
                                />
                            </div>
                        </div>
                    </div>

                    {/* Tabel Master Asesmen Siswa (Desktop) */}
                    <div className="hidden md:block overflow-x-auto border border-neutral-200/90 rounded-xl bg-white shadow-2xs">
                        <table className="w-full text-left border-collapse text-xs whitespace-nowrap">
                            <thead>
                                <tr className="border-b border-neutral-200 bg-neutral-50/75 text-[11px] uppercase font-bold text-neutral-500 tracking-wider">
                                    <th className="py-2.5 px-3 min-w-[200px]">Siswa</th>
                                    <th className="py-2.5 px-2 text-center w-52">Capaian Kompetensi</th>
                                    <th className="py-2.5 px-2 text-center w-48">Status Portofolio</th>
                                    <th className="py-2.5 px-2 text-center w-32">Student Mapping</th>
                                    <th className="py-2.5 px-2 text-center w-24">Rekomendasi</th>
                                    <th className="py-2.5 px-3 min-w-[240px]">Komentar / Masukan Evaluasi</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-neutral-200/70">
                                {filteredAsesmenStudents.length === 0 ? (
                                    <tr>
                                        <td colSpan={6} className="py-10 text-center text-neutral-400">
                                            Tidak ada data siswa ditemukan.
                                        </td>
                                    </tr>
                                ) : (
                                    filteredAsesmenStudents.map((s) => {
                                        const sid = String(s.id_user || s.id);
                                        const currentComp = competency[sid] || 'tercapai';
                                        const currentPorto = portfolio[sid] || 'proses';
                                        const isCand = Boolean(candidates[sid]);
                                        const isRec = Boolean(recovery[sid]);
                                        const mapping = computeMappingCategory(sid);

                                        return (
                                            <tr key={sid} className="hover:bg-neutral-50/60 transition-colors">
                                                <td className="py-2.5 px-3 align-middle">
                                                    <div className="flex items-center gap-2.5">
                                                        <div className="w-7 h-7 rounded-full bg-neutral-100 border border-neutral-200 overflow-hidden shrink-0">
                                                            <Image
                                                                src={getSafeAvatarUrl(undefined, s.name || s.nama_lengkap)}
                                                                alt={s.name}
                                                                width={28}
                                                                height={28}
                                                                unoptimized
                                                                className="w-full h-full object-cover"
                                                            />
                                                        </div>
                                                        <div className="min-w-0">
                                                            <p className="font-bold text-neutral-900 truncate">
                                                                {s.name || s.nama_lengkap}
                                                            </p>
                                                            <p className="text-[10px] text-neutral-400 font-mono truncate">
                                                                {s.identifier || s.username || '-'} • {s.class || s.kelas || 'XI DTP'}
                                                            </p>
                                                        </div>
                                                    </div>
                                                </td>

                                                {/* Capaian Kompetensi */}
                                                <td className="py-2.5 px-2 align-middle text-center">
                                                    <div className="inline-flex items-center bg-neutral-100 p-0.5 rounded-lg border border-neutral-200 gap-0.5">
                                                        {[
                                                            { key: 'tercapai' as const, label: 'Tercapai' },
                                                            { key: 'proses' as const, label: 'Proses' },
                                                            { key: 'pendampingan' as const, label: 'Pendampingan' },
                                                        ].map((opt) => (
                                                            <button
                                                                key={opt.key}
                                                                type="button"
                                                                onClick={() => setCompetency((prev) => ({ ...prev, [sid]: opt.key }))}
                                                                className={clsx(
                                                                    'px-2 py-1 rounded text-[11px] font-medium transition-all cursor-pointer',
                                                                    currentComp === opt.key
                                                                        ? 'bg-neutral-900 text-white font-bold shadow-2xs'
                                                                        : 'text-neutral-600 hover:text-neutral-900 hover:bg-neutral-200/60'
                                                                )}
                                                            >
                                                                {opt.label}
                                                            </button>
                                                        ))}
                                                    </div>
                                                </td>

                                                {/* Status Portofolio */}
                                                <td className="py-2.5 px-2 align-middle text-center">
                                                    <div className="inline-flex items-center bg-neutral-100 p-0.5 rounded-lg border border-neutral-200 gap-0.5">
                                                        {[
                                                            { key: 'selesai' as const, label: 'Selesai' },
                                                            { key: 'proses' as const, label: 'Proses' },
                                                            { key: 'belum' as const, label: 'Belum' },
                                                        ].map((opt) => (
                                                            <button
                                                                key={opt.key}
                                                                type="button"
                                                                onClick={() => setPortfolio((prev) => ({ ...prev, [sid]: opt.key }))}
                                                                className={clsx(
                                                                    'px-2 py-1 rounded text-[11px] font-medium transition-all cursor-pointer',
                                                                    currentPorto === opt.key
                                                                        ? 'bg-neutral-900 text-white font-bold shadow-2xs'
                                                                        : 'text-neutral-600 hover:text-neutral-900 hover:bg-neutral-200/60'
                                                                )}
                                                            >
                                                                {opt.label}
                                                            </button>
                                                        ))}
                                                    </div>
                                                </td>

                                                {/* Student Mapping Badge */}
                                                <td className="py-2.5 px-2 align-middle text-center font-mono">
                                                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded border border-neutral-200 bg-neutral-50 text-[11px] font-bold text-neutral-800">
                                                        <span className={clsx('w-1.5 h-1.5 rounded-full shrink-0', mapping.dotClass)} />
                                                        <span>{mapping.label}</span>
                                                    </span>
                                                </td>

                                                {/* Flags: Lomba / Recovery */}
                                                <td className="py-2.5 px-2 align-middle text-center">
                                                    <div className="flex items-center justify-center gap-1">
                                                        <button
                                                            type="button"
                                                            onClick={() => setCandidates((prev) => ({ ...prev, [sid]: !prev[sid] }))}
                                                            className={clsx(
                                                                'p-1.5 rounded border transition-all cursor-pointer',
                                                                isCand
                                                                    ? 'bg-neutral-900 text-amber-400 border-neutral-900 font-bold'
                                                                    : 'bg-white text-neutral-400 border-neutral-200 hover:text-neutral-800'
                                                            )}
                                                            title="Kandidat Lomba"
                                                        >
                                                            <Trophy className="w-3 h-3" />
                                                        </button>

                                                        <button
                                                            type="button"
                                                            onClick={() => setRecovery((prev) => ({ ...prev, [sid]: !prev[sid] }))}
                                                            className={clsx(
                                                                'p-1.5 rounded border transition-all cursor-pointer',
                                                                isRec
                                                                    ? 'bg-neutral-900 text-red-400 border-neutral-900 font-bold'
                                                                    : 'bg-white text-neutral-400 border-neutral-200 hover:text-[#D6001C]'
                                                            )}
                                                            title="Perlu Recovery"
                                                        >
                                                            <AlertCircle className="w-3 h-3" />
                                                        </button>
                                                    </div>
                                                </td>

                                                {/* Catatan / Masukan Guru */}
                                                <td className="py-2.5 px-3 align-middle">
                                                    <input
                                                        type="text"
                                                        placeholder="Tulis masukan kompetensi siswa..."
                                                        value={assessmentNotes[sid] || ''}
                                                        onChange={(e) => setAssessmentNotes((prev) => ({ ...prev, [sid]: e.target.value }))}
                                                        className="w-full h-7 px-2.5 text-xs bg-white border border-neutral-200 rounded-lg focus:outline-none focus:border-neutral-900 transition-colors placeholder:text-neutral-400"
                                                    />
                                                </td>
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>

                    {/* List Master Asesmen Siswa (Mobile) */}
                    <div className="block md:hidden divide-y divide-neutral-200/80 border border-neutral-200/90 rounded-xl overflow-hidden bg-white shadow-2xs">
                        {filteredAsesmenStudents.length === 0 ? (
                            <div className="py-8 text-center text-xs text-neutral-400">
                                Tidak ada data siswa ditemukan.
                            </div>
                        ) : (
                            filteredAsesmenStudents.map((s) => {
                                const sid = String(s.id_user || s.id);
                                const currentComp = competency[sid] || 'tercapai';
                                const currentPorto = portfolio[sid] || 'proses';
                                const isCand = Boolean(candidates[sid]);
                                const isRec = Boolean(recovery[sid]);
                                const mapping = computeMappingCategory(sid);

                                return (
                                    <div key={sid} className="p-3 space-y-2.5">
                                        <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-2 min-w-0">
                                                <div className="w-6 h-6 rounded-full bg-neutral-100 border border-neutral-200 overflow-hidden shrink-0">
                                                    <Image
                                                        src={getSafeAvatarUrl(undefined, s.name || s.nama_lengkap)}
                                                        alt={s.name}
                                                        width={24}
                                                        height={24}
                                                        unoptimized
                                                        className="w-full h-full object-cover"
                                                    />
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="font-bold text-xs text-neutral-900 truncate">
                                                        {s.name || s.nama_lengkap}
                                                    </p>
                                                    <p className="text-[10px] text-neutral-400 font-mono">
                                                        {s.identifier || s.username || '-'}
                                                    </p>
                                                </div>
                                            </div>

                                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded border border-neutral-200 bg-neutral-50 text-[10px] font-mono font-bold text-neutral-800 shrink-0">
                                                <span className={clsx('w-1.5 h-1.5 rounded-full shrink-0', mapping.dotClass)} />
                                                <span>{mapping.label}</span>
                                            </span>
                                        </div>

                                        <div className="grid grid-cols-2 gap-2 text-xs pt-1">
                                            <div className="space-y-1">
                                                <span className="text-[10px] font-bold text-neutral-500 uppercase">Capaian</span>
                                                <select
                                                    value={currentComp}
                                                    onChange={(e) => setCompetency((prev) => ({ ...prev, [sid]: e.target.value as 'tercapai' | 'proses' | 'pendampingan' }))}
                                                    className="w-full h-7 px-2 text-[11px] bg-neutral-50 border border-neutral-200 rounded font-medium"
                                                >
                                                    <option value="tercapai">Tercapai</option>
                                                    <option value="proses">Proses</option>
                                                    <option value="pendampingan">Pendampingan</option>
                                                </select>
                                            </div>

                                            <div className="space-y-1">
                                                <span className="text-[10px] font-bold text-neutral-500 uppercase">Portofolio</span>
                                                <select
                                                    value={currentPorto}
                                                    onChange={(e) => setPortfolio((prev) => ({ ...prev, [sid]: e.target.value as 'selesai' | 'proses' | 'belum' }))}
                                                    className="w-full h-7 px-2 text-[11px] bg-neutral-50 border border-neutral-200 rounded font-medium"
                                                >
                                                    <option value="selesai">Selesai</option>
                                                    <option value="proses">Proses</option>
                                                    <option value="belum">Belum</option>
                                                </select>
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-2 pt-1">
                                            <button
                                                type="button"
                                                onClick={() => setCandidates((prev) => ({ ...prev, [sid]: !prev[sid] }))}
                                                className={clsx(
                                                    'flex-1 h-7 rounded text-[11px] font-semibold border flex items-center justify-center gap-1',
                                                    isCand ? 'bg-neutral-900 text-amber-400 border-neutral-900' : 'bg-white text-neutral-600 border-neutral-200'
                                                )}
                                            >
                                                <Trophy className="w-3 h-3" />
                                                <span>Lomba</span>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setRecovery((prev) => ({ ...prev, [sid]: !prev[sid] }))}
                                                className={clsx(
                                                    'flex-1 h-7 rounded text-[11px] font-semibold border flex items-center justify-center gap-1',
                                                    isRec ? 'bg-neutral-900 text-red-400 border-neutral-900' : 'bg-white text-neutral-600 border-neutral-200'
                                                )}
                                            >
                                                <AlertCircle className="w-3 h-3" />
                                                <span>Recovery</span>
                                            </button>
                                        </div>

                                        <input
                                            type="text"
                                            placeholder="Catatan evaluasi..."
                                            value={assessmentNotes[sid] || ''}
                                            onChange={(e) => setAssessmentNotes((prev) => ({ ...prev, [sid]: e.target.value }))}
                                            className="w-full h-7 px-2 text-[11px] bg-neutral-50 border border-neutral-200 rounded focus:outline-none focus:border-neutral-900"
                                        />
                                    </div>
                                );
                            })
                        )}
                    </div>

                    {/* Bar Bawah Simpan Asesmen */}
                    <div className="sticky bottom-4 z-20 bg-white/95 backdrop-blur-md rounded-xl border border-neutral-200 p-3 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-lg">
                        <div className="text-xs text-neutral-600 font-mono">
                            <span className="font-bold text-neutral-900">Total {students.length} Siswa:</span>{' '}
                            {mappingStats.fast} Fast • {mappingStats.middle} Middle • {mappingStats.slow} Slow
                        </div>

                        <button
                            type="button"
                            onClick={handleSaveAsesmen}
                            disabled={isSavingAsesmen}
                            className="w-full sm:w-auto h-9 px-5 bg-neutral-900 hover:bg-black text-white text-xs font-bold rounded-lg shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                            {isSavingAsesmen ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                            <span>Simpan Penilaian Asesmen</span>
                        </button>
                    </div>
                </div>
            )}

            {/* ═══════════════════════════════════════════════════════════════
                MODAL: KONFIRMASI AKHIRI KELAS & TRANSISI ASESMEN (UC006 - UC008)
            ═══════════════════════════════════════════════════════════════ */}
            {showEndClassConfirm && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-200">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-[420px] p-4 sm:p-5 border border-neutral-200 space-y-3">
                        <div className="flex items-start justify-between gap-2.5">
                            <div className="min-w-0 space-y-0.5">
                                <h3 className="text-sm font-bold text-neutral-900 leading-tight">
                                    Akhiri Kelas &amp; Simpan Jurnal
                                </h3>
                                <p className="text-[11px] sm:text-xs text-neutral-600 leading-snug">
                                    Jurnal reguler akan disimpan. Lanjut isi Jurnal Asesmen untuk pertemuan ini?
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowEndClassConfirm(false)}
                                className="text-neutral-400 hover:text-neutral-700 p-1 rounded-lg hover:bg-neutral-100 transition-colors shrink-0 cursor-pointer"
                                aria-label="Tutup"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <div className="p-2.5 bg-neutral-50 rounded-xl border border-neutral-200/80 text-xs space-y-1 font-mono">
                            <div className="flex justify-between items-center text-[11px] sm:text-xs">
                                <span className="text-neutral-500 font-sans">Materi:</span>
                                <span className="font-bold text-neutral-900 font-sans truncate max-w-[210px]">
                                    {materiList.find((m) => String(m.id_materi || m.id) === String(selectedMateriId))?.judul_materi || 'Materi Pembelajaran'}
                                </span>
                            </div>
                            <div className="flex justify-between items-center text-[11px] sm:text-xs">
                                <span className="text-neutral-500 font-sans">Jam Selesai:</span>
                                <span className="font-bold text-neutral-900 font-sans">
                                    {new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB
                                </span>
                            </div>
                            <div className="flex justify-between items-center text-[11px] sm:text-xs">
                                <span className="text-neutral-500 font-sans">Presensi:</span>
                                <span className="font-bold text-neutral-900 font-sans">
                                    {attendanceStats.hadir} Hadir, {attendanceStats.izin} Izin, {attendanceStats.sakit} Sakit, {attendanceStats.alfa} Alfa
                                </span>
                            </div>
                        </div>

                        <div className="space-y-2 pt-2 border-t border-neutral-100">
                            <div className="grid grid-cols-2 gap-2">
                                <button
                                    type="button"
                                    onClick={() => handleConfirmEndClass('dashboard')}
                                    disabled={submitting}
                                    className="h-9 px-2 sm:px-3 text-xs font-semibold text-neutral-800 bg-neutral-100 hover:bg-neutral-200 rounded-xl cursor-pointer transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-60"
                                >
                                    {submitting && submittingTarget === 'dashboard' ? (
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                        <Check className="w-3.5 h-3.5 text-neutral-600" />
                                    )}
                                    <span>Simpan &amp; Selesai</span>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => handleConfirmEndClass('asesmen')}
                                    disabled={submitting}
                                    className="h-9 px-2 sm:px-3 text-xs font-bold text-white bg-[#D6001C] hover:bg-[#B50017] rounded-xl cursor-pointer transition-all flex items-center justify-center gap-1.5 shadow-2xs whitespace-nowrap disabled:opacity-60"
                                >
                                    {submitting && submittingTarget === 'asesmen' ? (
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                        <GraduationCap className="w-3.5 h-3.5" />
                                    )}
                                    <span>Simpan &amp; <span className="hidden sm:inline">Lanjut </span>Asesmen</span>
                                </button>
                            </div>

                            <button
                                type="button"
                                onClick={() => setShowEndClassConfirm(false)}
                                disabled={submitting}
                                className="w-full text-center py-1 text-xs text-neutral-500 hover:text-neutral-800 transition-colors cursor-pointer"
                            >
                                Periksa Kembali
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
