'use client';

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import {
    ArrowLeft, TrendingUp, AlertTriangle, Clock,
    Briefcase, BookOpen, Award, Loader2,
    ExternalLink, Github,
    Check, Trophy, HelpCircle,
    ChevronRight, Heart, MessageSquare
} from 'lucide-react';
import clsx from 'clsx';
import { studentService } from '@/services/studentService';
import { userService } from '@/services/userService';
import { competitionService, KlaimPrestasiDTO } from '@/services/competitionService';
import { galleryService } from '@/services/galleryService';
import { journalService } from '@/services/journalService';
import { attendanceService } from '@/services/attendanceService';
import { logbookService } from '@/services/logbookService';
import { useSidebar } from '@/components/SidebarContext';
import { analyzeStudent } from '@/utils/studentLogic';
import { Student, Project, JournalEntry } from '@/types';
import { getSafeAvatarUrl, getSafeImageUrl } from '@/utils/imageHelper';
import { getSafeExternalUrl } from '@/utils/urlHelper';
import { asRecord, extractArray, optStr, str } from '@/utils/apiHelpers';
import { getArtifactMeta, parseStructuredReflection } from '@/components/features/logbook/types';
import { FormNotice } from '@/components/ui/Toast';

interface StudentJournalLog {
    journalId: string;
    date: string;
    subject: string;
    topic: string;
    mentorName: string;
    mentorTrack?: 'Rabu • Guru Internal' | 'Kamis • Mentor Industri' | 'Sesi KBM';
    sessionType?: string;
    attendance?: string;
    understanding?: 'green' | 'yellow' | 'red';
    capaian?: string;
    note?: string;
    isCandidate?: boolean;
    needsRecovery?: boolean;
}

interface StudentLogbookLog {
    id_logbook: string;
    date: string;
    activity: string;
    status: 'hijau' | 'kuning' | 'merah' | string;
    link?: string;
}

interface MonthlyAttendance {
    monthKey?: string;
    month: string;
    value: number;
    label: string;
    total: number;
    hadir: number;
}

interface PerkembanganRiwayatItem {
    id: string;
    mentorName: string;
    kategoriMapping?: string;
    catatanPerkembangan?: string;
    kekuatanKompetensi?: string;
    areaPenguatan?: string;
    rekomendasiPengembangan?: string;
    tindakLanjutPendampingan?: string;
    createdAt?: string;
}

function mapPerkembanganRiwayat(rows: unknown[]): PerkembanganRiwayatItem[] {
    return rows.map((raw, idx) => {
        const r = asRecord(raw);
        return {
            id: str(r.id_riwayat_perkembangan ?? r.id ?? `riwayat-${idx}`),
            mentorName: optStr(r.mentor_name) || 'Pengajar DTP',
            kategoriMapping: optStr(r.kategori_mapping),
            catatanPerkembangan: optStr(r.catatan_perkembangan),
            kekuatanKompetensi: optStr(r.kekuatan_kompetensi),
            areaPenguatan: optStr(r.area_penguatan),
            rekomendasiPengembangan: optStr(r.rekomendasi_pengembangan),
            tindakLanjutPendampingan: optStr(r.tindak_lanjut_pendampingan),
            createdAt: optStr(r.created_at),
        };
    });
}

export default function StudentDetailPage() {
    const params = useParams();
    const { userRole } = useSidebar();
    const studentId = params.id as string;
    const canEditCatatan = userRole === 'admin' || userRole === 'internal_mentor' || userRole === 'industry_mentor';

    const [student, setStudent] = useState<Student | null>(null);
    const [studentProjects, setStudentProjects] = useState<Project[]>([]);
    const [studentPrestasi, setStudentPrestasi] = useState<KlaimPrestasiDTO[]>([]);
    const [studentJournals, setStudentJournals] = useState<StudentJournalLog[]>([]);
    const [studentLogbooks, setStudentLogbooks] = useState<StudentLogbookLog[]>([]);
    const [monthlyTrend, setMonthlyTrend] = useState<MonthlyAttendance[]>([]);
    const [isLoading, setIsLoading] = useState<boolean>(Boolean(studentId));
    const [loadError, setLoadError] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState<'overview' | 'logbook' | 'journal' | 'portfolio' | 'competitions'>('overview');

    const [catatanPerkembangan, setCatatanPerkembangan] = useState('');
    const [kekuatanKompetensi, setKekuatanKompetensi] = useState('');
    const [areaPenguatan, setAreaPenguatan] = useState('');
    const [rekomendasiPengembangan, setRekomendasiPengembangan] = useState('');
    const [tindakLanjutPendampingan, setTindakLanjutPendampingan] = useState('');
    const [perkembanganHistory, setPerkembanganHistory] = useState<PerkembanganRiwayatItem[]>([]);
    const [showAllRiwayat, setShowAllRiwayat] = useState(false);
    const [isSavingCatatan, setIsSavingCatatan] = useState(false);
    const [catatanMsg, setCatatanMsg] = useState<string | null>(null);

    useEffect(() => {
        if (!studentId) return;
        let isMounted = true;
        Promise.all([
                studentService.getById(studentId),
                galleryService.getAll().catch(() => [] as Project[]),
                competitionService.getPrestasiList().catch(() => [] as KlaimPrestasiDTO[]),
                journalService.getAll().catch(() => [] as JournalEntry[]),
                attendanceService.getRekapPresensi().catch(() => null),
                logbookService.getAll().catch(() => []),
                canEditCatatan ? userService.getPerkembanganRiwayat(studentId).catch(() => []) : Promise.resolve([]),
            ]).then(([sData, allProjects, allPrestasi, allJournals, rekapData, logbookData, riwayatRaw]) => {
                if (isMounted) {
                    // Presensi riil dari database presensi_siswa (Quick Journal)
                    const rekapList = extractArray(rekapData);
                    const pRec = rekapList.find((p) => str(p.id) === String(studentId)) || null;

                    let resolvedAttendance = sData?.attendance ?? null;
                    if (pRec && Number(pRec.total_sesi ?? 0) > 0 && pRec.percent !== null && pRec.percent !== undefined) {
                        resolvedAttendance = Number(pRec.percent);
                    }

                    // Hitung tren kehadiran bulanan riil dari log sesi presensi
                    const monthGroups: Record<string, { total: number; hadir: number; name: string }> = {};
                    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

                    if (pRec && Array.isArray(pRec.sessions)) {
                        pRec.sessions.forEach((rawSes) => {
                            const ses = asRecord(rawSes);
                            if (ses.status) {
                                const dateStr = str(ses.tanggal);
                                const d = new Date(dateStr);
                                if (!isNaN(d.getTime())) {
                                    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
                                    if (!monthGroups[key]) {
                                        monthGroups[key] = {
                                            total: 0,
                                            hadir: 0,
                                            name: monthNames[d.getMonth()]
                                        };
                                    }
                                    monthGroups[key].total += 1;
                                    if (ses.status === 'hadir') {
                                        monthGroups[key].hadir += 1;
                                    }
                                }
                            }
                        });
                    }

                    const sortedKeys = Object.keys(monthGroups).sort();
                    const trend: MonthlyAttendance[] = sortedKeys.map(k => {
                        const mg = monthGroups[k];
                        const pct = mg.total > 0 ? Math.round((mg.hadir / mg.total) * 100) : 0;
                        return {
                            monthKey: k,
                            month: mg.name,
                            value: pct,
                            label: `${pct}%`,
                            total: mg.total,
                            hadir: mg.hadir,
                        };
                    });
                    setMonthlyTrend(trend);

                    const userProjects = (allProjects || []).filter(p => String(p.studentId) === String(studentId));
                    setStudentProjects(userProjects);
                    const userPrestasi = (allPrestasi || []).filter(pr => String(pr.siswa_id) === String(studentId));
                    setStudentPrestasi(userPrestasi);

                    // Ekstrak sesi & asesmen KBM spesifik untuk siswa ini
                    const matchingJournals: StudentJournalLog[] = [];
                    const sId = String(studentId);
                    (allJournals || []).forEach(j => {
                        const ev = j.evaluations?.find(
                            (e) => String(e.studentId || e.siswa_id) === sId ||
                                (sData && e.studentName?.toLowerCase() === sData.name.toLowerCase())
                        );
                        const presensiEntry = j.presensi?.find(
                            (p) => String(p.siswa_id) === sId ||
                                (sData && p.studentName?.toLowerCase() === sData.name.toLowerCase())
                        );

                        if (ev || presensiEntry) {
                            const evExt = ev as (typeof ev & { status_kehadiran?: string; attendance?: string }) | undefined;
                            const rawStatus = String(presensiEntry?.status_kehadiran || evExt?.status_kehadiran || evExt?.attendance || 'hadir').toLowerCase();
                            const attCode = (rawStatus === 'izin' || rawStatus === 'i') ? 'I' :
                                            (rawStatus === 'sakit' || rawStatus === 's') ? 'S' :
                                            (rawStatus === 'alfa' || rawStatus === 'alpa' || rawStatus === 'a') ? 'A' : 'H';

                            let flagColor: 'green' | 'yellow' | 'red' = 'yellow';
                            if (ev?.flag) {
                                flagColor = ev.flag;
                            } else if (ev?.capaian_kompetensi === 'pendampingan' || ev?.is_perlu_recovery || attCode === 'A') {
                                flagColor = 'red';
                            } else if (ev?.capaian_kompetensi === 'tercapai' || ev?.is_kandidat_lomba) {
                                flagColor = 'green';
                            } else {
                                flagColor = 'yellow';
                            }

                            const noteText = ev?.note || ev?.komentar || presensiEntry?.catatan || j.notes || '';
                            const jExt = j as JournalEntry & {
                                pengajar?: { nama_lengkap?: string; role?: string };
                                nama_pengajar?: string;
                                waktu_mulai?: string;
                            };
                            const rawRole = String(jExt.pengajar?.role || '').toLowerCase();
                            const rawDate = jExt.waktu_mulai || j.date || '';
                            const parsedDay = rawDate ? new Date(rawDate).getDay() : -1;
                            const mentorTrack: StudentJournalLog['mentorTrack'] =
                                rawRole.includes('industri') || parsedDay === 4
                                    ? 'Kamis • Mentor Industri'
                                    : rawRole.includes('internal') || parsedDay === 3
                                    ? 'Rabu • Guru Internal'
                                    : 'Sesi KBM';

                            matchingJournals.push({
                                journalId: j.id,
                                date: j.date,
                                subject: j.subject,
                                topic: j.topic,
                                mentorName: j.mentorName || jExt.pengajar?.nama_lengkap || jExt.nama_pengajar || 'Pengajar',
                                mentorTrack,
                                sessionType: j.sessionType,
                                attendance: attCode,
                                understanding: flagColor,
                                capaian: ev?.capaian_kompetensi || (attCode === 'H' ? 'tercapai' : 'pendampingan'),
                                note: noteText,
                                isCandidate: Boolean(ev?.is_kandidat_lomba),
                                needsRecovery: Boolean(ev?.is_perlu_recovery),
                            });
                        }
                    });

                    // Ekstrak data logbook mandiri siswa (H / K / M) tanpa tertukar dengan asesmen pengajar
                    const logbooksRaw = extractArray(logbookData);
                    const matchingLogbooks: StudentLogbookLog[] = logbooksRaw
                        .filter((lb) => str(lb.siswa_id ?? lb.student_id ?? lb.user_id) === sId)
                        .map((lb) => ({
                            id_logbook: str(lb.id_logbook ?? lb.id),
                            date: optStr(lb.tanggal_kegiatan) || optStr(lb.tanggal) || '',
                            activity: optStr(lb.ringkasan_aktivitas) || optStr(lb.kegiatan) || optStr(lb.activity) || '',
                            status: str(lb.status_capaian ?? lb.status ?? 'hijau').toLowerCase(),
                            link: optStr(lb.link_bukti_karya) || optStr(lb.link) || '',
                        }));
                    setStudentLogbooks(matchingLogbooks);

                    const resolvedLogbookCounts = matchingLogbooks.length > 0
                        ? matchingLogbooks.reduce(
                            (acc, lb) => {
                                if (lb.status === 'hijau' || lb.status === 'green') acc.green += 1;
                                else if (lb.status === 'merah' || lb.status === 'red') acc.red += 1;
                                else acc.yellow += 1;
                                return acc;
                            },
                            { green: 0, yellow: 0, red: 0 }
                        )
                        : (sData?.logbook || { green: 0, yellow: 0, red: 0 });

                    setStudent(
                        sData
                            ? {
                                  ...sData,
                                  attendance: resolvedAttendance,
                                  logbook: resolvedLogbookCounts,
                                  projectCount: userProjects.length,
                              }
                            : null
                    );
                    setCatatanPerkembangan(sData?.catatan_perkembangan || '');
                    setRekomendasiPengembangan(sData?.rekomendasi_pengembangan || '');
                    setTindakLanjutPendampingan(sData?.tindak_lanjut_pendampingan || '');
                    const mappedRiwayat = mapPerkembanganRiwayat(Array.isArray(riwayatRaw) ? riwayatRaw : []);
                    setPerkembanganHistory(mappedRiwayat);
                    setKekuatanKompetensi(mappedRiwayat[0]?.kekuatanKompetensi || '');
                    setAreaPenguatan(mappedRiwayat[0]?.areaPenguatan || '');
                    setStudentJournals(matchingJournals);
                    setIsLoading(false);
                }
            }).catch(() => {
                if (isMounted) {
                    setStudent(null);
                    setLoadError('Gagal memuat data detail siswa dari server. Periksa koneksi lalu muat ulang.');
                    setIsLoading(false);
                }
            });
        return () => { isMounted = false; };
    }, [studentId, canEditCatatan]);

    if (isLoading) {
        return (
            <div className="w-full max-w-[1680px] mx-auto py-24 flex flex-col items-center justify-center gap-3">
                <Loader2 className="w-8 h-8 text-[#D6001C] animate-spin" />
                <p className="text-xs text-neutral-500 font-semibold">Memuat profil dan analitik talenta siswa...</p>
            </div>
        );
    }

    if (!student) {
        return (
            <div className="w-full max-w-[1680px] mx-auto py-20 text-center">
                <div className="h-14 w-14 rounded-full bg-white text-[#D6001C] flex items-center justify-center mx-auto mb-3 border border-neutral-200 border-t-2 border-t-[#D6001C]">
                    <AlertTriangle className="h-6 w-6" />
                </div>
                <h2 className="text-lg font-bold text-neutral-900 mb-1">
                    {loadError ? 'Gagal Memuat Data Siswa' : 'Siswa Tidak Ditemukan'}
                </h2>
                <p className="text-xs text-neutral-500 mb-5">
                    {loadError || `ID siswa "${studentId}" tidak terdaftar atau belum dapat diakses oleh akun Anda.`}
                </p>
                <Link
                    href="/students"
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-neutral-900 hover:bg-black text-white text-xs font-semibold rounded-xl transition-all shadow-2xs"
                >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Kembali ke Pemetaan Siswa</span>
                </Link>
            </div>
        );
    }

    const analysis = analyzeStudent(student);
    const assessmentStats = student.assessment || { tercapai: 0, proses: 0, pendampingan: 0 };
    const totalAssessment = assessmentStats.tercapai + assessmentStats.proses + assessmentStats.pendampingan;
    const assessmentPassPct = totalAssessment > 0 ? Math.round((assessmentStats.tercapai / totalAssessment) * 100) : 0;

    const logbookStats = student.logbook || { green: 0, yellow: 0, red: 0 };
    const totalLogbook = logbookStats.green + logbookStats.yellow + logbookStats.red;
    const logbookGreenPct = totalLogbook > 0 ? Math.round((logbookStats.green / totalLogbook) * 100) : 0;

    const attendancePct = student.attendance ?? null;

    const handleSaveCatatanPerkembangan = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!student) return;
        const c1 = catatanPerkembangan.trim();
        const cStrength = kekuatanKompetensi.trim();
        const cImprove = areaPenguatan.trim();
        const c2 = rekomendasiPengembangan.trim();
        const c3 = tindakLanjutPendampingan.trim();
        if (!c1 && !cStrength && !cImprove && !c2 && !c3) {
            setCatatanMsg('Isi minimal satu kolom catatan, kekuatan, area penguatan, rekomendasi, atau tindak lanjut sebelum menyimpan.');
            return;
        }
        setIsSavingCatatan(true);
        setCatatanMsg(null);
        try {
            const updated = await userService.updateCatatanPerkembangan(student.id, {
                catatan_perkembangan: c1,
                kekuatan_kompetensi: cStrength,
                area_penguatan: cImprove,
                rekomendasi_pengembangan: c2,
                tindak_lanjut_pendampingan: c3,
            });
            setStudent((prev) =>
                prev
                    ? {
                          ...prev,
                          catatan_perkembangan: updated?.catatan_perkembangan ?? c1,
                          rekomendasi_pengembangan: updated?.rekomendasi_pengembangan ?? c2,
                          tindak_lanjut_pendampingan: updated?.tindak_lanjut_pendampingan ?? c3,
                          updated_by_mentor: updated?.updated_by_mentor ?? prev.updated_by_mentor,
                      }
                    : null
            );
            const freshHistory = await userService.getPerkembanganRiwayat(student.id).catch(() => []);
            const mappedFresh = mapPerkembanganRiwayat(freshHistory);
            if (mappedFresh.length > 0) {
                setPerkembanganHistory(mappedFresh);
            } else {
                setPerkembanganHistory((prev) => [
                    {
                        id: `riwayat-${Date.now()}`,
                        mentorName: updated?.updated_by_mentor || student.updated_by_mentor || 'Pengajar DTP',
                        catatanPerkembangan: c1,
                        kekuatanKompetensi: cStrength,
                        areaPenguatan: cImprove,
                        rekomendasiPengembangan: c2,
                        tindakLanjutPendampingan: c3,
                        createdAt: new Date().toISOString(),
                    },
                    ...prev,
                ]);
            }
            setCatatanMsg('Catatan & riwayat perkembangan berhasil disimpan.');
        } catch {
            setCatatanMsg('Gagal menyimpan catatan perkembangan siswa.');
        } finally {
            setIsSavingCatatan(false);
        }
    };

    const catStyles: Record<string, { bg: string; text: string; border: string; icon: typeof TrendingUp; iconColor: string; label: string }> = {
        Fast: { bg: 'bg-white', text: 'text-neutral-900', border: 'border-neutral-200/90', icon: TrendingUp, iconColor: 'text-emerald-600', label: 'Melampaui Target' },
        fast: { bg: 'bg-white', text: 'text-neutral-900', border: 'border-neutral-200/90', icon: TrendingUp, iconColor: 'text-emerald-600', label: 'Melampaui Target' },
        Middle: { bg: 'bg-white', text: 'text-neutral-900', border: 'border-neutral-200/90', icon: Clock, iconColor: 'text-amber-600', label: 'Sesuai Target' },
        middle: { bg: 'bg-white', text: 'text-neutral-900', border: 'border-neutral-200/90', icon: Clock, iconColor: 'text-amber-600', label: 'Sesuai Target' },
        Slow: { bg: 'bg-white', text: 'text-neutral-900', border: 'border-neutral-200/90', icon: AlertTriangle, iconColor: 'text-red-600', label: 'Perlu Pendampingan' },
        slow: { bg: 'bg-white', text: 'text-neutral-900', border: 'border-neutral-200/90', icon: AlertTriangle, iconColor: 'text-red-600', label: 'Perlu Pendampingan' },
        belum_dipetakan: { bg: 'bg-neutral-100', text: 'text-neutral-600', border: 'border-neutral-200', icon: HelpCircle, iconColor: 'text-neutral-500', label: 'Belum Dinilai' },
    };
    const style = catStyles[analysis.category] || catStyles.Middle;
    const CatIcon = style.icon;

    const criteriaList = [
        {
            title: 'Kehadiran Sesi Belajar',
            threshold: '≥ 90%',
            current: attendancePct !== null ? `${attendancePct}%` : '—',
            met: attendancePct !== null && attendancePct >= 90,
        },
        {
            title: 'Capaian Asesmen KBM',
            threshold: '≥ 80% Tercapai',
            current: totalAssessment > 0 ? `${assessmentPassPct}% (${assessmentStats.tercapai}/${totalAssessment})` : '—',
            met: totalAssessment > 0 && assessmentPassPct >= 80,
        },
        {
            title: 'Konsistensi Logbook Mandiri',
            threshold: '≥ 75% Hijau',
            current: totalLogbook > 0 ? `${logbookGreenPct}% (${logbookStats.green}/${totalLogbook})` : '—',
            met: totalLogbook > 0 && logbookGreenPct >= 75,
        },
        {
            title: 'Portofolio Karya',
            threshold: '≥ 2 Karya',
            current: `${studentProjects.length} Karya`,
            met: studentProjects.length >= 2,
        },
    ];
    const metCriteriaCount = criteriaList.filter((c) => c.met).length;

    const tabs = [
        { key: 'overview' as const, label: 'Kualifikasi & Profil', count: null },
        { key: 'logbook' as const, label: 'Logbook Siswa (H/K/M)', count: studentLogbooks.length },
        { key: 'journal' as const, label: 'Asesmen KBM (T/P/P)', count: studentJournals.length },
        { key: 'portfolio' as const, label: 'Karya Portofolio', count: studentProjects.length },
        { key: 'competitions' as const, label: 'Prestasi & Lomba', count: studentPrestasi.length },
    ];

    return (
        <div className="w-full max-w-[1680px] mx-auto space-y-3 sm:space-y-5 pb-16">
            {/* ── BREADCRUMB & BACK ACTION (disembunyikan di mobile karena sudah ada di header) ── */}
            <div className="hidden md:flex items-center justify-between gap-2 pt-0.5 sm:pt-1">
                <Link
                    href="/students"
                    className="inline-flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs font-semibold text-neutral-600 hover:text-neutral-900 transition-colors"
                >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Kembali ke Pemetaan Siswa DTP</span>
                </Link>
                <div className="hidden sm:flex items-center gap-1.5 sm:gap-2">
                    <span className="text-[10px] sm:text-[11px] font-mono font-medium text-neutral-500 bg-neutral-100 px-2 py-0.5 rounded border border-neutral-200/80">
                        NISN: {student.nomor_induk || student.identifier || '-'}
                    </span>
                    <span className="text-neutral-300">•</span>
                    <span className="text-[11px] text-neutral-500 font-medium">SMK Telkom Sidoarjo</span>
                </div>
            </div>

            {/* ── PROFILE HEADER: Compact & Unified on Mobile ── */}
            <div className="pt-0.5 sm:pt-1 pb-2 sm:pb-3">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4">
                    {/* Left: Avatar + Identity */}
                    <div className="flex items-start sm:items-center gap-3 sm:gap-4 min-w-0">
                        <div className="relative h-13 w-13 sm:h-16 sm:w-16 rounded-xl sm:rounded-2xl overflow-hidden bg-neutral-100 shrink-0 border border-neutral-200/90 shadow-2xs">
                            <Image
                                src={getSafeAvatarUrl(student.foto_profil || student.avatar, student.name)}
                                alt={student.name}
                                fill
                                unoptimized
                                className="object-cover"
                            />
                        </div>

                        <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 mb-0.5 sm:mb-1">
                                <h1 className="text-base sm:text-xl md:text-2xl font-extrabold text-neutral-900 tracking-tight truncate">
                                    {student.name}
                                </h1>
                                <span className={clsx('inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] sm:text-xs font-semibold border', style.bg, style.text, style.border)}>
                                    <CatIcon className={clsx("h-3 w-3", style.iconColor)} />
                                    <span>{style.label}</span>
                                </span>
                                {analysis.isReadyToHire && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] sm:text-xs font-semibold bg-neutral-900 text-white shadow-2xs">
                                        <Check className="h-2.5 w-2.5 stroke-[3]" />
                                        <span>Siap Kerja</span>
                                    </span>
                                )}
                            </div>

                            {/* Metadata */}
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] sm:text-xs text-neutral-500 font-medium">
                                <span className="font-semibold text-neutral-800">{student.class || 'XI DTP'}</span>
                                <span className="text-neutral-300">•</span>
                                <span className="text-neutral-700">{student.subject || 'Bidang Keahlian DTP'}</span>
                                <span className="text-neutral-300">•</span>
                                <span className="font-mono text-neutral-500">@{student.username || 'siswa'}</span>
                            </div>
                        </div>
                    </div>

                    {/* Right: Pemetaan & Asesmen Pengajar (Desktop View) */}
                    <div className="hidden lg:flex items-center gap-6 shrink-0">
                        <div className="text-right">
                            <span className="text-[10px] uppercase font-bold text-neutral-400 tracking-wider block">
                                Pemetaan Mentor
                            </span>
                            <span className="inline-flex items-center gap-1.5 mt-1 text-sm font-bold text-neutral-900">
                                <span className={clsx("w-2 h-2 rounded-full shrink-0", analysis.isReadyToHire ? "bg-emerald-500" : analysis.category === 'Slow' ? "bg-[#D6001C]" : "bg-amber-500")} />
                                <span>{analysis.isReadyToHire ? 'Siap Kerja' : analysis.category === 'belum_dipetakan' ? 'Belum Dipetakan' : 'Dalam Pembinaan'}</span>
                            </span>
                            <span className="text-[11px] text-neutral-500 block mt-0.5">
                                {analysis.reason}
                            </span>
                        </div>

                        <div className="h-10 w-px bg-neutral-200/80" />

                        <div className="text-left">
                            <span className="text-[10px] uppercase font-bold text-neutral-400 tracking-wider block">
                                Asesmen KBM
                            </span>
                            <div className="flex items-baseline gap-1 mt-0.5 font-mono">
                                <span className="text-2xl font-black text-neutral-900">
                                    {totalAssessment > 0 ? `${assessmentPassPct}%` : '—'}
                                </span>
                                {totalAssessment > 0 && <span className="text-xs text-neutral-400">Tercapai</span>}
                            </div>
                            <span className="text-[11px] font-semibold text-neutral-600 block mt-0.5">
                                {totalAssessment > 0 ? `${assessmentStats.tercapai} dari ${totalAssessment} Asesmen` : 'Belum Ada Asesmen'}
                            </span>
                        </div>
                    </div>
                </div>

                {/* Callout Analisis Evaluasi (Compact on Mobile & Desktop) */}
                <div className="mt-2.5 px-3 py-2 rounded-lg bg-neutral-50 border border-neutral-200/70 text-[11px] sm:text-xs text-neutral-600 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-start gap-2 min-w-0">
                        <span className="font-bold text-neutral-900 shrink-0">Status Pemetaan:</span>
                        <span className="leading-relaxed line-clamp-2 sm:line-clamp-none">{analysis.reason}</span>
                    </div>
                    <span className="font-mono text-[11px] font-semibold text-neutral-700 shrink-0">
                        {metCriteriaCount}/{criteriaList.length} indikator siap industri
                    </span>
                </div>
            </div>

            {/* ── 4 KPI METRICS: Compact Flush Edge-to-Edge Strip ── */}
            <div className="-mx-3.5 sm:-mx-6 lg:-mx-7 2xl:-mx-9 px-3.5 sm:px-6 lg:px-7 2xl:px-9 border-t border-b border-neutral-200/80 bg-white py-2 sm:py-3 mt-2 sm:mt-3">
                <div className="grid grid-cols-4 divide-x divide-neutral-200/80 text-center">
                    {/* 1. Presensi */}
                    <div className="px-1 sm:px-3 first:pl-0 min-w-0">
                        <span className="text-[10px] sm:text-[11px] font-bold text-neutral-500 uppercase tracking-wider block truncate">
                            Presensi
                        </span>
                        <div className="mt-0.5 flex items-baseline justify-center gap-0.5">
                            <span className="text-sm sm:text-2xl font-black font-mono text-neutral-900 tracking-tight">
                                {attendancePct !== null ? `${attendancePct}%` : '—'}
                            </span>
                        </div>
                        <p className="hidden sm:block text-[11px] text-neutral-500 truncate mt-0.5">
                            {attendancePct !== null
                                ? (attendancePct >= 90 ? 'Target ≥90%' : 'Bimbingan')
                                : 'Belum Ada'}
                        </p>
                    </div>

                    {/* 2. Asesmen KBM (T / P / P) */}
                    <div className="px-1 sm:px-3 min-w-0">
                        <span className="text-[10px] sm:text-[11px] font-bold text-neutral-500 uppercase tracking-wider block truncate">
                            Asesmen
                        </span>
                        <div className="mt-0.5 flex items-baseline justify-center gap-1 font-mono">
                            <span className="text-xs sm:text-lg font-black text-emerald-700">
                                {assessmentStats.tercapai}
                            </span>
                            <span className="text-neutral-300 text-xs">/</span>
                            <span className="text-xs sm:text-lg font-black text-neutral-600">
                                {assessmentStats.proses}
                            </span>
                            <span className="text-neutral-300 text-xs">/</span>
                            <span className="text-xs sm:text-lg font-black text-[#D6001C]">
                                {assessmentStats.pendampingan}
                            </span>
                        </div>
                        <p className="hidden sm:block text-[11px] text-neutral-500 truncate mt-0.5">
                            Evaluasi Pengajar
                        </p>
                    </div>

                    {/* 3. Logbook Siswa (H / K / M) */}
                    <div className="px-1 sm:px-3 min-w-0">
                        <span className="text-[10px] sm:text-[11px] font-bold text-neutral-500 uppercase tracking-wider block truncate">
                            Logbook
                        </span>
                        <div className="mt-0.5 flex items-baseline justify-center gap-1 font-mono">
                            <span className="text-xs sm:text-lg font-black text-emerald-700">
                                {logbookStats.green}
                            </span>
                            <span className="text-neutral-300 text-xs">/</span>
                            <span className="text-xs sm:text-lg font-black text-amber-600">
                                {logbookStats.yellow}
                            </span>
                            <span className="text-neutral-300 text-xs">/</span>
                            <span className="text-xs sm:text-lg font-black text-[#D6001C]">
                                {logbookStats.red}
                            </span>
                        </div>
                        <p className="hidden sm:block text-[11px] text-neutral-500 truncate mt-0.5">
                            Refleksi Mandiri
                        </p>
                    </div>

                    {/* 4. Portofolio & Prestasi */}
                    <div className="px-1 sm:px-3 last:pr-0 min-w-0">
                        <span className="text-[10px] sm:text-[11px] font-bold text-neutral-500 uppercase tracking-wider block truncate">
                            Portofolio
                        </span>
                        <div className="mt-0.5 flex items-baseline justify-center gap-1 font-mono">
                            <span className="text-sm sm:text-2xl font-black text-neutral-900 tracking-tight">
                                {studentProjects.length}
                            </span>
                            <span className="hidden sm:inline text-xs font-semibold text-neutral-400">Karya</span>
                        </div>
                        <p className="hidden sm:block text-[11px] text-neutral-500 truncate mt-0.5">
                            {studentPrestasi.length > 0 ? `${studentPrestasi.length} Prestasi` : 'Target ≥2 Karya'}
                        </p>
                    </div>
                </div>
            </div>

            {/* ── TABS NAVIGATION: Flush Edge-to-Edge with Numeric Counter Chips ── */}
            <div className="-mx-3.5 sm:-mx-6 lg:-mx-7 2xl:-mx-9 px-0 border-b border-neutral-200/80 bg-white overflow-x-auto no-scrollbar flex items-center !mt-0">
                {tabs.map(tab => (
                    <button
                        key={tab.key}
                        onClick={() => setActiveTab(tab.key)}
                        className={clsx(
                            "pb-2.5 pt-2 px-3.5 sm:px-4 text-xs font-semibold whitespace-nowrap transition-all cursor-pointer relative shrink-0 flex items-center gap-1.5",
                            activeTab === tab.key
                                ? "text-neutral-900 after:absolute after:bottom-0 after:left-0 after:right-0 after:h-0.5 after:bg-[#D6001C]"
                                : "text-neutral-500 hover:text-neutral-900"
                        )}
                    >
                        <span>{tab.label}</span>
                        {tab.count !== null && (
                            <span className={clsx(
                                "text-[10px] font-mono px-1.5 py-0.2 rounded-full font-bold",
                                activeTab === tab.key ? "bg-neutral-900 text-white" : "bg-neutral-100 text-neutral-600"
                            )}>
                                {tab.count}
                            </span>
                        )}
                    </button>
                ))}
            </div>

            {/* ── TAB CONTENT ── */}
            {activeTab === 'overview' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-1">
                    {/* Left: Industrial Readiness Table & Academic Info (lg:col-span-7) */}
                    <div className="lg:col-span-7 space-y-5">
                        {/* 1. Matriks Kesiapan Industri */}
                        <div className="space-y-2.5">
                            <div className="flex items-center justify-between">
                                <h3 className="font-bold text-xs sm:text-sm text-neutral-900">
                                    Matriks Indikator Kesiapan Industri
                                </h3>
                                <span className={clsx(
                                    "inline-flex items-center gap-1.5 text-[10px] sm:text-[11px] font-semibold px-2 py-0.5 rounded",
                                    metCriteriaCount === criteriaList.length
                                        ? "bg-emerald-600 text-white"
                                        : "bg-white border border-neutral-200 text-neutral-700"
                                )}>
                                    <span className={clsx("w-1.5 h-1.5 rounded-full", metCriteriaCount === criteriaList.length ? "bg-white/90" : "bg-neutral-400")} />
                                    {metCriteriaCount}/{criteriaList.length} Terpenuhi
                                </span>
                            </div>

                            {/* Clean Divided Rows (Non-Table) */}
                            <div className="divide-y divide-neutral-200/70 border-t border-neutral-200/70">
                                {criteriaList.map((crit, idx) => (
                                    <div key={idx} className="py-2.5 sm:py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-3">
                                        <div className="min-w-0 flex-1">
                                            <h4 className="text-xs sm:text-[13px] font-bold text-neutral-900 truncate">
                                                {crit.title}
                                            </h4>
                                            <p className="text-[10px] sm:text-[11px] text-neutral-400 mt-0.5">
                                                Target: <span className="font-semibold text-neutral-600">{crit.threshold}</span>
                                            </p>
                                        </div>
                                        <div className="flex items-center gap-3 shrink-0">
                                            <span className="font-mono text-xs sm:text-sm font-bold text-neutral-900">
                                                {crit.current}
                                            </span>
                                            <span className={clsx(
                                                "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-semibold shadow-2xs",
                                                crit.met ? "bg-emerald-600 text-white" : "bg-white border border-neutral-300 text-neutral-600"
                                            )}>
                                                <span className={clsx("w-1.5 h-1.5 rounded-full", crit.met ? "bg-white/90" : "bg-neutral-400")} />
                                                {crit.met ? 'Lolos' : 'Belum Memenuhi'}
                                            </span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* 2. Data Akademik Siswa (Compact Card, No Floating Double Borders) */}
                        <div className="space-y-2 pt-1">
                            <h3 className="font-bold text-xs sm:text-sm text-neutral-900">
                                Data Akademik
                            </h3>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-neutral-50/70 rounded-xl p-3 sm:p-3.5 border border-neutral-200/80">
                                <div>
                                    <span className="text-[10px] text-neutral-400 block font-medium">NISN</span>
                                    <span className="font-mono font-semibold text-neutral-900">{student.nomor_induk || student.identifier || '-'}</span>
                                </div>
                                <div>
                                    <span className="text-[10px] text-neutral-400 block font-medium">Akun Siswa</span>
                                    <span className="font-mono font-semibold text-neutral-900">@{student.username || 'siswa'}</span>
                                </div>
                                <div>
                                    <span className="text-[10px] text-neutral-400 block font-medium">Kelas</span>
                                    <span className="font-semibold text-neutral-900">{student.class}</span>
                                </div>
                                <div>
                                    <span className="text-[10px] text-neutral-400 block font-medium">Bidang</span>
                                    <span className="font-semibold text-neutral-900 truncate block">{student.subject || '-'}</span>
                                </div>
                            </div>
                        </div>

                        {/* 3. Catatan Perkembangan, Rekomendasi & Tindak Lanjut Pendampingan */}
                        <div className="space-y-2.5 pt-2">
                            <div className="flex items-center justify-between gap-2">
                                <div>
                                    <h3 className="font-bold text-xs sm:text-sm text-neutral-900">
                                        Catatan Perkembangan &amp; Tindak Lanjut Pendampingan
                                    </h3>
                                    <p className="text-[10px] text-neutral-400">
                                        {student.updated_by_mentor
                                            ? `Terakhir diperbarui oleh ${student.updated_by_mentor}`
                                            : 'Catatan kolaboratif guru internal & mentor industri'}
                                    </p>
                                </div>
                            </div>

                            {canEditCatatan ? (
                                <form onSubmit={handleSaveCatatanPerkembangan} noValidate className="space-y-3 bg-white rounded-xl border border-neutral-200/90 p-3.5 sm:p-4">
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        <div>
                                            <label className="block text-[11px] font-semibold text-emerald-800 mb-1">
                                                Kekuatan Kompetensi (Strength)
                                            </label>
                                            <textarea
                                                rows={2}
                                                maxLength={1000}
                                                value={kekuatanKompetensi}
                                                onChange={(e) => setKekuatanKompetensi(e.target.value)}
                                                placeholder="Kelebihan atau kompetensi yang sudah menonjol..."
                                                className="w-full p-2.5 rounded-lg border border-neutral-200 text-base sm:text-xs text-neutral-800 focus:outline-none focus:border-neutral-900 resize-none"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-[11px] font-semibold text-amber-800 mb-1">
                                                Kompetensi Perlu Diperkuat
                                            </label>
                                            <textarea
                                                rows={2}
                                                maxLength={1000}
                                                value={areaPenguatan}
                                                onChange={(e) => setAreaPenguatan(e.target.value)}
                                                placeholder="Materi atau keterampilan yang perlu diperkuat..."
                                                className="w-full p-2.5 rounded-lg border border-neutral-200 text-base sm:text-xs text-neutral-800 focus:outline-none focus:border-neutral-900 resize-none"
                                            />
                                        </div>
                                    </div>
                                    <div>
                                        <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
                                            Catatan Perkembangan Kompetensi
                                        </label>
                                        <textarea
                                            rows={2}
                                            maxLength={1000}
                                            value={catatanPerkembangan}
                                            onChange={(e) => setCatatanPerkembangan(e.target.value)}
                                            placeholder="Ringkasan perkembangan siswa..."
                                            className="w-full p-2.5 rounded-lg border border-neutral-200 text-base sm:text-xs text-neutral-800 focus:outline-none focus:border-neutral-900 resize-none"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
                                            Rekomendasi Pengembangan &amp; Peminatan
                                        </label>
                                        <textarea
                                            rows={2}
                                            maxLength={1000}
                                            value={rekomendasiPengembangan}
                                            onChange={(e) => setRekomendasiPengembangan(e.target.value)}
                                            placeholder="Rekomendasi lomba atau fokus keahlian..."
                                            className="w-full p-2.5 rounded-lg border border-neutral-200 text-base sm:text-xs text-neutral-800 focus:outline-none focus:border-neutral-900 resize-none"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
                                            Rencana Tindak Lanjut Pendampingan
                                        </label>
                                        <textarea
                                            rows={2}
                                            maxLength={1000}
                                            value={tindakLanjutPendampingan}
                                            onChange={(e) => setTindakLanjutPendampingan(e.target.value)}
                                            placeholder="Langkah pendampingan sesi berikutnya..."
                                            className="w-full p-2.5 rounded-lg border border-neutral-200 text-base sm:text-xs text-neutral-800 focus:outline-none focus:border-neutral-900 resize-none"
                                        />
                                    </div>
                                    {catatanMsg && (
                                        <FormNotice
                                            variant={catatanMsg.includes('Isi minimal') || catatanMsg.includes('Gagal') ? 'error' : 'success'}
                                            onClose={() => setCatatanMsg(null)}
                                        >
                                            {catatanMsg}
                                        </FormNotice>
                                    )}
                                    <div className="flex items-center justify-between gap-2 pt-1">
                                        <span className="text-[10px] text-neutral-400">Tersimpan langsung ke profil &amp; riwayat siswa</span>
                                        <button
                                            type="submit"
                                            disabled={isSavingCatatan}
                                            className="h-8 px-3.5 rounded-lg bg-neutral-900 hover:bg-black text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                                        >
                                            {isSavingCatatan ? 'Menyimpan...' : 'Simpan Catatan'}
                                        </button>
                                    </div>
                                </form>
                            ) : (
                                <div className="space-y-2 bg-neutral-50/70 rounded-xl border border-neutral-200/80 p-3.5 text-xs">
                                    {(kekuatanKompetensi || areaPenguatan) && (
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pb-2 border-b border-neutral-200/70">
                                            <div>
                                                <span className="text-[10px] font-bold uppercase text-emerald-700 block">Kekuatan Kompetensi</span>
                                                <p className="text-neutral-800 mt-0.5">{kekuatanKompetensi || 'Belum diisi.'}</p>
                                            </div>
                                            <div>
                                                <span className="text-[10px] font-bold uppercase text-amber-700 block">Perlu Diperkuat</span>
                                                <p className="text-neutral-800 mt-0.5">{areaPenguatan || 'Belum diisi.'}</p>
                                            </div>
                                        </div>
                                    )}
                                    <div>
                                        <span className="text-[10px] font-bold uppercase text-neutral-400 block">Catatan Perkembangan</span>
                                        <p className="text-neutral-800 mt-0.5">{student.catatan_perkembangan || 'Belum ada catatan perkembangan.'}</p>
                                    </div>
                                    <div>
                                        <span className="text-[10px] font-bold uppercase text-neutral-400 block">Rekomendasi Pengembangan</span>
                                        <p className="text-neutral-800 mt-0.5">{student.rekomendasi_pengembangan || 'Belum ada rekomendasi.'}</p>
                                    </div>
                                    <div>
                                        <span className="text-[10px] font-bold uppercase text-neutral-400 block">Tindak Lanjut Pendampingan</span>
                                        <p className="text-neutral-800 mt-0.5">{student.tindak_lanjut_pendampingan || 'Belum ada rencana tindak lanjut.'}</p>
                                    </div>
                                </div>
                            )}

                            {perkembanganHistory.length > 0 && (
                                <div className="space-y-2 pt-2">
                                    <div className="flex items-center justify-between">
                                        <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                                            Riwayat Catatan Perkembangan ({perkembanganHistory.length})
                                        </span>
                                        {perkembanganHistory.length > 2 && (
                                            <button
                                                type="button"
                                                onClick={() => setShowAllRiwayat((prev) => !prev)}
                                                className="text-[11px] font-semibold text-[#D6001C] hover:underline cursor-pointer"
                                            >
                                                {showAllRiwayat ? 'Ringkas' : `Lihat Semua (${perkembanganHistory.length})`}
                                            </button>
                                        )}
                                    </div>
                                    <div className="divide-y divide-neutral-100 border border-neutral-200/80 rounded-xl bg-white overflow-hidden">
                                        {(showAllRiwayat ? perkembanganHistory : perkembanganHistory.slice(0, 2)).map((item) => (
                                            <div key={item.id} className="p-3 space-y-1.5 text-xs">
                                                <div className="flex items-center justify-between gap-2 text-[11px] text-neutral-500">
                                                    <span className="font-semibold text-neutral-800">{item.mentorName}</span>
                                                    <span className="font-mono text-[10px]">
                                                        {item.createdAt
                                                            ? new Date(item.createdAt).toLocaleDateString('id-ID', {
                                                                  day: '2-digit',
                                                                  month: 'short',
                                                                  year: 'numeric',
                                                              })
                                                            : 'Tercatat'}
                                                    </span>
                                                </div>
                                                {item.kekuatanKompetensi && (
                                                    <p className="text-[11px] text-neutral-700">
                                                        <span className="font-semibold text-emerald-700">Kekuatan:</span> {item.kekuatanKompetensi}
                                                    </p>
                                                )}
                                                {item.areaPenguatan && (
                                                    <p className="text-[11px] text-neutral-700">
                                                        <span className="font-semibold text-amber-700">Perlu Diperkuat:</span> {item.areaPenguatan}
                                                    </p>
                                                )}
                                                {item.catatanPerkembangan && (
                                                    <p className="text-[11px] text-neutral-700">
                                                        <span className="font-semibold text-neutral-800">Catatan:</span> {item.catatanPerkembangan}
                                                    </p>
                                                )}
                                                {item.rekomendasiPengembangan && (
                                                    <p className="text-[11px] text-neutral-600">
                                                        <span className="font-semibold text-neutral-700">Rekomendasi:</span> {item.rekomendasiPengembangan}
                                                    </p>
                                                )}
                                                {item.tindakLanjutPendampingan && (
                                                    <p className="text-[11px] text-neutral-600">
                                                        <span className="font-semibold text-neutral-700">Tindak Lanjut:</span> {item.tindakLanjutPendampingan}
                                                    </p>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Right: Charts & Breakdown (lg:col-span-5) */}
                    <div className="lg:col-span-5 space-y-5">
                        {/* 3. Asesmen KBM Pengajar (T / P / P) */}
                        <div className="space-y-2.5">
                            <div className="flex items-center justify-between pb-0.5">
                                <div>
                                    <h3 className="font-bold text-xs sm:text-sm text-neutral-900">
                                        Asesmen KBM Pengajar (T / P / P)
                                    </h3>
                                    <p className="text-[10px] text-neutral-400">Penilaian capaian kompetensi oleh guru saat KBM</p>
                                </div>
                                <span className="text-[10px] font-mono font-bold text-neutral-700 bg-neutral-100 px-2 py-0.5 rounded">
                                    {totalAssessment} Sesi
                                </span>
                            </div>

                            {/* Legend Details */}
                            <div className="divide-y divide-neutral-100 border-t border-neutral-100 text-[11px] sm:text-xs">
                                <div className="flex items-center justify-between py-1.5">
                                    <div className="flex items-center gap-2">
                                        <span className="h-2 w-2 rounded-full bg-emerald-500 shrink-0" />
                                        <span className="text-neutral-800 font-medium">Tercapai (Kompeten Mandiri)</span>
                                    </div>
                                    <span className="font-mono font-bold text-neutral-900 shrink-0">
                                        {assessmentStats.tercapai} Sesi
                                    </span>
                                </div>

                                <div className="flex items-center justify-between py-1.5">
                                    <div className="flex items-center gap-2">
                                        <span className="h-2 w-2 rounded-full bg-neutral-500 shrink-0" />
                                        <span className="text-neutral-800 font-medium">Dalam Proses</span>
                                    </div>
                                    <span className="font-mono font-bold text-neutral-900 shrink-0">
                                        {assessmentStats.proses} Sesi
                                    </span>
                                </div>

                                <div className="flex items-center justify-between py-1.5">
                                    <div className="flex items-center gap-2">
                                        <span className="h-2 w-2 rounded-full bg-[#D6001C] shrink-0" />
                                        <span className="text-neutral-800 font-medium">Perlu Pendampingan</span>
                                    </div>
                                    <span className="font-mono font-bold text-[#D6001C] shrink-0">
                                        {assessmentStats.pendampingan} Sesi
                                    </span>
                                </div>
                            </div>
                        </div>

                        {/* 4. Logbook Mandiri Siswa (H / K / M) */}
                        <div className="space-y-2.5 pt-4 border-t border-neutral-200/80">
                            <div className="flex items-center justify-between pb-0.5">
                                <div>
                                    <h3 className="font-bold text-xs sm:text-sm text-neutral-900">
                                        Logbook Mandiri Siswa (H / K / M)
                                    </h3>
                                    <p className="text-[10px] text-neutral-400">Refleksi capaian belajar yang diinput siswa secara mandiri</p>
                                </div>
                                <span className="text-[10px] font-mono font-bold text-neutral-700 bg-neutral-100 px-2 py-0.5 rounded">
                                    {totalLogbook} Entri
                                </span>
                            </div>

                            {/* Legend Details */}
                            <div className="divide-y divide-neutral-100 border-t border-neutral-100 text-[11px] sm:text-xs">
                                <div className="flex items-center justify-between py-1.5">
                                    <div className="flex items-center gap-2">
                                        <span className="h-2 w-2 rounded-full bg-emerald-500 shrink-0" />
                                        <span className="text-neutral-800 font-medium">Hijau (Tuntas &amp; Paham Mandiri)</span>
                                    </div>
                                    <span className="font-mono font-bold text-neutral-900 shrink-0">
                                        {logbookStats.green} Logbook
                                    </span>
                                </div>

                                <div className="flex items-center justify-between py-1.5">
                                    <div className="flex items-center gap-2">
                                        <span className="h-2 w-2 rounded-full bg-amber-400 shrink-0" />
                                        <span className="text-neutral-800 font-medium">Kuning (Butuh Bimbingan/Tinjau Ulang)</span>
                                    </div>
                                    <span className="font-mono font-bold text-neutral-900 shrink-0">
                                        {logbookStats.yellow} Logbook
                                    </span>
                                </div>

                                <div className="flex items-center justify-between py-1.5">
                                    <div className="flex items-center gap-2">
                                        <span className="h-2 w-2 rounded-full bg-[#D6001C] shrink-0" />
                                        <span className="text-neutral-800 font-medium">Merah (Kendala Berat)</span>
                                    </div>
                                    <span className="font-mono font-bold text-[#D6001C] shrink-0">
                                        {logbookStats.red} Logbook
                                    </span>
                                </div>
                            </div>
                        </div>

                        {/* 4. Tren Kehadiran Bulanan */}
                        <div className="space-y-2.5 pt-4 border-t border-neutral-200/80">
                            <div className="flex items-center justify-between">
                                <h3 className="font-bold text-xs sm:text-sm text-neutral-900">
                                    Tren Kehadiran Bulanan
                                </h3>
                                {monthlyTrend.length > 0 && (
                                    <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-neutral-700 bg-white border border-neutral-200 px-2 py-0.5 rounded">
                                        <span className={clsx(
                                            "w-1.5 h-1.5 rounded-full",
                                            (attendancePct ?? 0) >= 90 ? "bg-emerald-500" : "bg-amber-500"
                                        )} />
                                        {(attendancePct ?? 0) >= 90 ? 'Konsisten (≥90%)' : 'Perlu Pendampingan'}
                                    </span>
                                )}
                            </div>

                            {/* Bar Chart Bars */}
                            {monthlyTrend.length > 0 ? (
                                <div className="flex items-end justify-between gap-2 sm:gap-3 pt-2 pb-1 h-28 sm:h-32 px-1 border-b border-neutral-100">
                                    {monthlyTrend.map((m, idx) => {
                                        const isTargetMet = m.value >= 90;
                                        return (
                                            <div key={idx} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                                                <span className="text-[10px] sm:text-[11px] font-bold font-mono text-neutral-700">
                                                    {m.label}
                                                </span>
                                                <div className="w-full max-w-[28px] sm:max-w-[32px] bg-neutral-100 rounded-t-md relative overflow-hidden h-16 sm:h-20 flex items-end">
                                                    <div
                                                        style={{ height: `${Math.max(m.value, 4)}%` }}
                                                        className={clsx(
                                                            "w-full rounded-t-md transition-all duration-300",
                                                            isTargetMet ? "bg-neutral-900" : "bg-amber-500"
                                                        )}
                                                    />
                                                </div>
                                                <span className="text-[10px] sm:text-xs font-semibold text-neutral-500">
                                                    {m.month}
                                                </span>
                                            </div>
                                        );
                                    })}
                                </div>
                            ) : (
                                <div className="py-5 text-center bg-neutral-50 rounded-lg border border-neutral-200/70 p-3">
                                    <p className="text-xs text-neutral-500">Belum ada riwayat sesi presensi bulanan</p>
                                </div>
                            )}

                            <div className="flex items-center justify-between text-[11px] text-neutral-500 pt-0.5">
                                <span>Rata-rata Kehadiran</span>
                                <span className="font-mono font-bold text-neutral-900">
                                    {attendancePct !== null ? `${attendancePct}%` : '—'}
                                </span>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* ── TAB LOGBOOK MANDIRI SISWA (H / K / M) ── */}
            {activeTab === 'logbook' && (
                <div className="space-y-3 sm:space-y-4">
                    <div className="flex items-center justify-between pb-1">
                        <div>
                            <h3 className="text-xs sm:text-sm font-bold text-neutral-900">
                                Logbook Mandiri Siswa ({studentLogbooks.length})
                            </h3>
                            <p className="text-[10px] sm:text-xs text-neutral-500 mt-0.5">
                                Riwayat refleksi mandiri, solusi, dan bukti praktik siswa.
                            </p>
                        </div>
                    </div>

                    {studentLogbooks.length > 0 ? (
                        <div className="-mx-3.5 sm:mx-0 bg-white border-y sm:border border-neutral-200/90 sm:rounded-2xl divide-y divide-neutral-100">
                            {studentLogbooks.map((lb) => {
                                const isGreen = lb.status === 'hijau' || lb.status === 'green';
                                const isRed = lb.status === 'merah' || lb.status === 'red';
                                const parsed = parseStructuredReflection(lb.activity);
                                const artifact = getArtifactMeta(lb.link);
                                return (
                                    <div key={lb.id_logbook} className="px-4 py-3.5 sm:px-5 sm:py-4 space-y-2">
                                        <div className="flex items-center justify-between gap-2 flex-wrap">
                                            <span className="font-mono text-xs font-bold text-neutral-700">{lb.date || '-'}</span>
                                            <span className={clsx(
                                                "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold font-mono uppercase tracking-wider bg-white border",
                                                isGreen ? "text-emerald-700 border-emerald-300" :
                                                isRed ? "text-[#D6001C] border-red-300" :
                                                "text-amber-700 border-amber-300"
                                            )}>
                                                <span className={clsx(
                                                    "w-1.5 h-1.5 rounded-full",
                                                    isGreen ? "bg-emerald-600" : isRed ? "bg-[#D6001C]" : "bg-amber-600"
                                                )} />
                                                {isGreen ? 'Hijau (Tuntas Mandiri)' : isRed ? 'Merah (Kendala Berat)' : 'Kuning (Butuh Bimbingan)'}
                                            </span>
                                        </div>
                                        <p className="text-xs sm:text-sm text-neutral-800 leading-relaxed font-normal whitespace-pre-line">
                                            {parsed.capaian || lb.activity || '-'}
                                        </p>
                                        {(parsed.kendala || parsed.solusi || parsed.refleksi) && (
                                            <div className="pl-3 border-l-2 border-neutral-200 space-y-1.5 text-[11px] sm:text-xs">
                                                {parsed.kendala && (
                                                    <div>
                                                        <span className="font-bold text-neutral-800">Kendala: </span>
                                                        <span className="text-neutral-700 whitespace-pre-line">{parsed.kendala}</span>
                                                    </div>
                                                )}
                                                {parsed.solusi && (
                                                    <div>
                                                        <span className="font-bold text-neutral-800">Solusi: </span>
                                                        <span className="text-neutral-700 whitespace-pre-line">{parsed.solusi}</span>
                                                    </div>
                                                )}
                                                {parsed.refleksi && (
                                                    <div>
                                                        <span className="font-bold text-neutral-800">Refleksi: </span>
                                                        <span className="text-neutral-700 whitespace-pre-line">{parsed.refleksi}</span>
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                        {lb.link && (
                                            <div className="pt-1 flex flex-wrap items-center gap-2">
                                                {artifact && (
                                                    <span className={clsx(
                                                        "inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold border",
                                                        artifact.color
                                                    )}>
                                                        {artifact.label}
                                                    </span>
                                                )}
                                                {artifact?.isFile ? (
                                                    <a
                                                        href={lb.link?.startsWith('data:') ? lb.link : (getSafeExternalUrl(lb.link) ?? undefined)}
                                                        download={artifact.fileName}
                                                        className="inline-flex items-center gap-1 text-xs text-[#D6001C] hover:underline font-semibold"
                                                    >
                                                        <span>Unduh {artifact.fileName}</span>
                                                    </a>
                                                ) : getSafeExternalUrl(lb.link) ? (
                                                    <a
                                                        href={getSafeExternalUrl(lb.link)!}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="inline-flex items-start gap-1.5 text-xs text-[#D6001C] hover:underline font-mono font-medium break-all"
                                                    >
                                                        <ExternalLink className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                                        <span>{lb.link}</span>
                                                    </a>
                                                ) : null}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    ) : (
                        <div className="py-12 text-center bg-white rounded-xl border border-neutral-200/90 p-6 shadow-2xs">
                            <BookOpen className="h-8 w-8 text-neutral-300 mx-auto mb-2" />
                            <h4 className="text-xs sm:text-sm font-bold text-neutral-800">Belum Ada Entri Logbook</h4>
                            <p className="text-xs text-neutral-500 mt-1 max-w-md mx-auto">
                                Siswa belum mencatatkan logbook pada periode ini.
                            </p>
                        </div>
                    )}
                </div>
            )}

            {/* ── TAB JURNAL ASESMEN KBM (T / P / P) ── */}
            {activeTab === 'journal' && (
                <div className="space-y-3 sm:space-y-4">
                    <div className="flex items-center justify-between pb-1">
                        <div>
                            <h3 className="text-xs sm:text-sm font-bold text-neutral-900">
                                Asesmen KBM Pengajar ({studentJournals.length})
                            </h3>
                            <p className="text-[10px] sm:text-xs text-neutral-500 mt-0.5">
                                Daftar evaluasi objektif dan penilaian capaian kompetensi oleh pengajar pada setiap sesi KBM.
                            </p>
                        </div>
                    </div>

                    {studentJournals.length > 0 ? (
                        <>
                            {/* Mobile & Tablet Feed View (block lg:hidden, Edge-to-Edge Clean List) */}
                            <div className="block lg:hidden -mx-3.5 sm:-mx-6 lg:-mx-7 2xl:-mx-9 px-3.5 sm:px-6 lg:px-7 2xl:px-9 divide-y divide-neutral-100 border-t border-b border-neutral-200/80 bg-white">
                                {studentJournals.map((log, index) => (
                                    <div key={index} className="py-3 space-y-1.5">
                                        <div className="flex items-center justify-between text-[11px]">
                                            <span className="font-mono text-neutral-500 text-[10px]">{log.date}</span>
                                            <div className="flex items-center gap-1.5">
                                                <span className={clsx(
                                                    "px-1.5 py-0.5 rounded text-[11px] font-bold font-mono text-white shadow-2xs",
                                                    log.attendance === 'H' ? "bg-emerald-600" :
                                                    log.attendance === 'I' ? "bg-blue-600" :
                                                    log.attendance === 'S' ? "bg-amber-600" : "bg-[#D6001C]"
                                                )}>
                                                    {log.attendance || 'H'}
                                                </span>
                                                <span className={clsx(
                                                    "inline-flex items-center gap-1.5 text-[10px] font-semibold",
                                                    log.understanding === 'green' ? "text-emerald-700" :
                                                    log.understanding === 'yellow' ? "text-amber-700" : "text-[#D6001C]"
                                                )}>
                                                    <span className={clsx(
                                                        "w-1.5 h-1.5 rounded-full",
                                                        log.understanding === 'green' ? "bg-emerald-500" :
                                                        log.understanding === 'yellow' ? "bg-amber-500" : "bg-[#D6001C]"
                                                    )} />
                                                    {log.understanding === 'green' ? 'Paham' : log.understanding === 'yellow' ? 'Tinjau' : 'Kritis'}
                                                </span>
                                            </div>
                                        </div>
                                        <div>
                                            <h4 className="text-xs font-bold text-neutral-900">{log.topic}</h4>
                                            <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                                                <span className="text-[10px] text-neutral-500 font-medium">{log.subject} • {log.mentorName}</span>
                                                {log.mentorTrack && (
                                                    <span className={clsx(
                                                        "text-[10px] font-semibold",
                                                        log.mentorTrack.startsWith('Kamis')
                                                            ? 'text-[#A30015]'
                                                            : log.mentorTrack.startsWith('Rabu')
                                                            ? 'text-blue-700'
                                                            : 'text-neutral-600'
                                                    )}>
                                                        {log.mentorTrack}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                        {log.note && (
                                            <p className="text-[11px] text-neutral-600 leading-relaxed pt-0.5">
                                                {log.note}
                                            </p>
                                        )}
                                        {(log.isCandidate || log.needsRecovery) && (
                                            <div className="flex items-center gap-1.5 pt-0.5">
                                                {log.isCandidate && (
                                                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-neutral-800 bg-white px-2 py-0.5 rounded border border-neutral-200 shadow-2xs">
                                                        <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                                                        Kandidat Lomba
                                                    </span>
                                                )}
                                                {log.needsRecovery && (
                                                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-neutral-800 bg-white px-2 py-0.5 rounded border border-neutral-200 shadow-2xs">
                                                        <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
                                                        Perlu Pendampingan
                                                    </span>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>

                            {/* Desktop Table View (Edge-to-Edge, Flush Without Box Margins) */}
                            <div className="hidden lg:block -mx-3.5 sm:-mx-6 lg:-mx-7 2xl:-mx-9 overflow-x-auto border-b border-neutral-200/80 bg-white !mt-2">
                                <table className="w-full text-left border-collapse text-xs">
                                    <thead className="bg-neutral-50/60 border-y border-neutral-200/80">
                                        <tr className="text-neutral-500 text-[11px] uppercase tracking-wider font-semibold">
                                            <th className="py-3 pl-4 sm:pl-6 lg:pl-7 2xl:pl-9 pr-3 font-semibold text-neutral-600 whitespace-nowrap min-w-[110px]">Tanggal</th>
                                            <th className="py-3 px-3 font-semibold text-neutral-600 min-w-[200px]">Topik Sesi</th>
                                            <th className="py-3 px-3 font-semibold text-neutral-600 min-w-[140px]">Pengajar</th>
                                            <th className="py-3 px-3 text-center font-semibold text-neutral-600 min-w-[90px]">Kehadiran</th>
                                            <th className="py-3 px-3 text-center font-semibold text-neutral-600 min-w-[140px]">Pemahaman</th>
                                            <th className="py-3 pr-4 sm:pr-6 lg:pr-7 2xl:pr-9 pl-3 font-semibold text-neutral-600 min-w-[240px]">Catatan Pengajar</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-neutral-100 bg-white">
                                        {studentJournals.map((log, index) => (
                                            <tr key={index} className="hover:bg-neutral-50/70 transition-colors">
                                                <td className="py-3 pl-4 sm:pl-6 lg:pl-7 2xl:pl-9 pr-3 font-mono text-neutral-700 whitespace-nowrap">
                                                    {log.date}
                                                </td>
                                                <td className="py-3 px-3">
                                                    <p className="font-bold text-neutral-900">{log.topic}</p>
                                                    <p className="text-[11px] text-neutral-400 font-medium">{log.subject}</p>
                                                </td>
                                                <td className="py-3 px-3 font-medium text-neutral-700 whitespace-nowrap">
                                                    <div>{log.mentorName}</div>
                                                    {log.mentorTrack && (
                                                        <span className={clsx(
                                                            "inline-block mt-0.5 text-[10px] font-semibold",
                                                            log.mentorTrack.startsWith('Kamis')
                                                                ? 'text-[#A30015]'
                                                                : log.mentorTrack.startsWith('Rabu')
                                                                ? 'text-blue-700'
                                                                : 'text-neutral-600'
                                                        )}>
                                                            {log.mentorTrack}
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="py-3 px-3 text-center whitespace-nowrap">
                                                    <span className={clsx(
                                                        "inline-flex items-center justify-center min-w-[26px] px-2 py-0.5 rounded-md font-bold font-mono text-[11px] text-white shadow-2xs whitespace-nowrap",
                                                        log.attendance === 'H' ? "bg-emerald-600" :
                                                        log.attendance === 'I' ? "bg-blue-600" :
                                                        log.attendance === 'S' ? "bg-amber-600" : "bg-[#D6001C]"
                                                    )}>
                                                        {log.attendance || 'H'}
                                                    </span>
                                                </td>
                                                <td className="py-3 px-3 text-center whitespace-nowrap">
                                                    <span className={clsx(
                                                        "inline-flex items-center gap-1.5 text-xs font-semibold",
                                                        log.understanding === 'green' ? "text-emerald-700" :
                                                        log.understanding === 'yellow' ? "text-amber-700" : "text-[#D6001C]"
                                                    )}>
                                                        <span className={clsx(
                                                            "w-1.5 h-1.5 rounded-full",
                                                            log.understanding === 'green' ? "bg-emerald-500" :
                                                            log.understanding === 'yellow' ? "bg-amber-500" : "bg-[#D6001C]"
                                                        )} />
                                                        {log.understanding === 'green' ? 'Paham' :
                                                         log.understanding === 'yellow' ? 'Tinjau' : 'Kritis'}
                                                    </span>
                                                </td>
                                                <td className="py-3 pr-4 sm:pr-6 lg:pr-7 2xl:pr-9 pl-3 text-neutral-600 max-w-sm">
                                                    <p className="truncate">{log.note || 'Tuntas mengikuti materi.'}</p>
                                                    {(log.isCandidate || log.needsRecovery) && (
                                                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                                            {log.isCandidate && (
                                                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-neutral-800 bg-white px-2 py-0.5 rounded border border-neutral-200 shadow-2xs whitespace-nowrap">
                                                                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                                                                    Kandidat Lomba
                                                                </span>
                                                            )}
                                                            {log.needsRecovery && (
                                                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-neutral-800 bg-white px-2 py-0.5 rounded border border-neutral-200 shadow-2xs whitespace-nowrap">
                                                                    <span className="w-1.5 h-1.5 rounded-full bg-red-500 shrink-0" />
                                                                    Perlu Pendampingan
                                                                </span>
                                                            )}
                                                        </div>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </>
                    ) : (
                        <div className="py-12 text-center bg-white rounded-xl sm:rounded-2xl border border-neutral-200/90 p-6 sm:p-8 shadow-2xs">
                            <BookOpen className="h-8 w-8 sm:h-10 sm:w-10 text-neutral-300 mx-auto mb-2 sm:mb-3" />
                            <h4 className="text-xs sm:text-sm font-bold text-neutral-800">Belum Ada Riwayat Asesmen KBM</h4>
                            <p className="text-[11px] sm:text-xs text-neutral-500 mt-1 max-w-md mx-auto leading-relaxed">
                                Pengajar belum mengisi presensi maupun penilaian capaian kompetensi untuk siswa ini pada sesi kelas.
                            </p>
                        </div>
                    )}
                </div>
            )}

            {/* ── TAB PORTOFOLIO ── */}
            {activeTab === 'portfolio' && (
                <div className="space-y-3 sm:space-y-4">
                    <div className="flex items-center justify-between pb-1">
                        <div>
                            <h3 className="text-xs sm:text-sm font-bold text-neutral-900">
                                Portofolio &amp; Karya Siswa ({studentProjects.length})
                            </h3>
                            <p className="text-[10px] sm:text-xs text-neutral-500 mt-0.5">
                                Dokumentasi hasil proyek riil, aplikasi, atau perangkat yang telah dibuat oleh siswa.
                            </p>
                        </div>
                    </div>

                    {studentProjects.length > 0 ? (
                        <>
                            {/* Mobile Feed View */}
                            <div className="block md:hidden -mx-3.5 sm:-mx-6 lg:-mx-7 2xl:-mx-9 px-3.5 sm:px-6 lg:px-7 2xl:px-9 divide-y divide-neutral-100 border-t border-b border-neutral-200/80 bg-white">
                                {studentProjects.map((project) => (
                                    <div key={project.id} className="py-3 space-y-2">
                                        <div className="flex items-start gap-3">
                                            {getSafeImageUrl(project.image) ? (
                                                <Image
                                                    src={getSafeImageUrl(project.image)}
                                                    alt={project.title}
                                                    width={48}
                                                    height={48}
                                                    unoptimized
                                                    className="w-12 h-12 rounded-lg object-cover border border-neutral-200 shrink-0"
                                                />
                                            ) : (
                                                <div className="w-12 h-12 rounded-lg bg-white border border-neutral-200 flex items-center justify-center text-neutral-400 shrink-0">
                                                    <Briefcase className="w-5 h-5" />
                                                </div>
                                            )}
                                            <div className="min-w-0 flex-1">
                                                <h4 className="text-xs font-bold text-neutral-900 truncate">
                                                    {project.title}
                                                </h4>
                                                <p className="text-[11px] text-neutral-500 line-clamp-1 mt-0.5">
                                                    {project.description}
                                                </p>
                                                {project.tags && project.tags.length > 0 && (
                                                    <div className="flex flex-wrap gap-1 mt-1.5">
                                                        {project.tags.slice(0, 3).map((tag, tIdx) => (
                                                            <span
                                                                key={tIdx}
                                                                className="px-1.5 py-0.5 rounded text-[11px] font-mono bg-white border border-neutral-200 text-neutral-700"
                                                            >
                                                                {tag}
                                                            </span>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                        <div className="flex items-center justify-between text-xs pt-1">
                                            <div className="flex items-center gap-2">
                                                {getSafeExternalUrl(project.links?.demo) && (
                                                    <a
                                                        href={getSafeExternalUrl(project.links?.demo)!}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="inline-flex items-center gap-1 text-[11px] text-[#D6001C] font-semibold bg-white px-2 py-0.5 rounded border border-neutral-200 shadow-2xs"
                                                    >
                                                        <span>Demo</span>
                                                        <ExternalLink className="w-3 h-3" />
                                                    </a>
                                                )}
                                                {getSafeExternalUrl(project.links?.github) && (
                                                    <a
                                                        href={getSafeExternalUrl(project.links?.github)!}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="inline-flex items-center gap-1 text-[11px] text-neutral-700 font-semibold bg-white px-2 py-0.5 rounded border border-neutral-200 shadow-2xs"
                                                    >
                                                        <Github className="w-3 h-3" />
                                                        <span>Repo</span>
                                                    </a>
                                                )}
                                            </div>
                                            <Link
                                                href={`/gallery?project=${project.id}`}
                                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-neutral-800"
                                            >
                                                <span>Galeri</span>
                                                <ChevronRight className="w-3.5 h-3.5 text-neutral-400" />
                                            </Link>
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {/* Desktop Table View (Edge-to-Edge) */}
                            <div className="hidden md:block -mx-4 sm:-mx-6 lg:-mx-7 2xl:-mx-9 overflow-x-auto border-b border-neutral-200/80 bg-white !mt-2">
                                <table className="w-full text-left border-collapse text-xs">
                                    <thead className="bg-neutral-50/60 border-y border-neutral-200/80">
                                        <tr className="text-neutral-500 text-[11px] uppercase tracking-wider font-semibold">
                                            <th className="py-3 pl-4 sm:pl-6 lg:pl-7 2xl:pl-9 pr-3 font-semibold text-neutral-600 min-w-[260px]">Karya &amp; Proyek Siswa</th>
                                            <th className="py-3 px-3 font-semibold text-neutral-600 min-w-[180px]">Kategori &amp; Teknologi</th>
                                            <th className="py-3 px-3 font-semibold text-neutral-600 min-w-[150px]">Tautan &amp; Repositori</th>
                                            <th className="py-3 px-3 text-center font-semibold text-neutral-600 min-w-[130px]">Apresiasi</th>
                                            <th className="py-3 pr-4 sm:pr-6 lg:pr-7 2xl:pr-9 pl-3 text-right font-semibold text-neutral-600 min-w-[90px]">Aksi</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-neutral-100 bg-white">
                                        {studentProjects.map((project) => (
                                            <tr key={project.id} className="hover:bg-neutral-50/70 transition-colors">
                                                <td className="py-3 pl-4 sm:pl-6 lg:pl-7 2xl:pl-9 pr-3">
                                                    <div className="flex items-center gap-3">
                                                        {getSafeImageUrl(project.image) ? (
                                                            <Image
                                                                src={getSafeImageUrl(project.image)}
                                                                alt={project.title}
                                                                width={40}
                                                                height={40}
                                                                unoptimized
                                                                className="w-10 h-10 rounded-lg object-cover border border-neutral-200 shrink-0"
                                                            />
                                                        ) : (
                                                            <div className="w-10 h-10 rounded-lg bg-white border border-neutral-200 flex items-center justify-center text-neutral-400 shrink-0">
                                                                <Briefcase className="w-4 h-4" />
                                                            </div>
                                                        )}
                                                        <div className="min-w-0 max-w-sm">
                                                            <p className="font-bold text-neutral-900 truncate">{project.title}</p>
                                                            <p className="text-[11px] text-neutral-500 line-clamp-1 mt-0.5">{project.description}</p>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="py-3 px-3">
                                                    <div className="flex flex-wrap gap-1">
                                                        {project.tags && project.tags.length > 0 ? (
                                                            project.tags.map((tag, tIdx) => (
                                                                <span
                                                                    key={tIdx}
                                                                    className="px-2 py-0.5 rounded-md bg-white border border-neutral-200 text-neutral-700 text-[10px] font-mono font-medium"
                                                                >
                                                                    {tag}
                                                                </span>
                                                            ))
                                                        ) : (
                                                            <span className="text-neutral-400 font-mono text-[11px]">—</span>
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="py-3 px-3 whitespace-nowrap">
                                                    <div className="flex items-center gap-2">
                                                        {getSafeExternalUrl(project.links?.demo) ? (
                                                            <a
                                                                href={getSafeExternalUrl(project.links?.demo)!}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="inline-flex items-center gap-1 text-[11px] text-[#D6001C] hover:underline font-semibold bg-white px-2 py-0.5 rounded-md border border-neutral-200 shadow-2xs"
                                                            >
                                                                <span>Live Demo</span>
                                                                <ExternalLink className="w-3 h-3" />
                                                            </a>
                                                        ) : null}
                                                        {getSafeExternalUrl(project.links?.github) ? (
                                                            <a
                                                                href={getSafeExternalUrl(project.links?.github)!}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="inline-flex items-center gap-1 text-[11px] text-neutral-700 hover:text-black font-semibold bg-white px-2 py-0.5 rounded-md border border-neutral-200 shadow-2xs"
                                                            >
                                                                <Github className="w-3 h-3" />
                                                                <span>Repo</span>
                                                            </a>
                                                        ) : null}
                                                        {!project.links?.demo && !project.links?.github && (
                                                            <span className="text-neutral-400 font-mono text-[11px]">—</span>
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="py-3 px-3 text-center whitespace-nowrap">
                                                    <div className="inline-flex items-center gap-3 text-[11px] font-mono text-neutral-700">
                                                        <span className="inline-flex items-center gap-1">
                                                            <Heart className="w-3.5 h-3.5 text-[#D6001C]" />
                                                            <span>{project.likes ?? 0}</span>
                                                        </span>
                                                        <span className="inline-flex items-center gap-1">
                                                            <MessageSquare className="w-3.5 h-3.5 text-neutral-500" />
                                                            <span>{project.comments?.length ?? 0}</span>
                                                        </span>
                                                    </div>
                                                </td>
                                                <td className="py-3 pr-4 sm:pr-6 lg:pr-7 2xl:pr-9 pl-3 text-right whitespace-nowrap">
                                                    <Link
                                                        href={`/gallery?project=${project.id}`}
                                                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-neutral-700 hover:text-[#D6001C] transition-colors"
                                                    >
                                                        <span>Galeri</span>
                                                        <ChevronRight className="w-3.5 h-3.5 text-neutral-400" />
                                                    </Link>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </>
                    ) : (
                        <div className="py-12 text-center bg-white rounded-xl sm:rounded-2xl border border-neutral-200/90 p-6 sm:p-8 shadow-2xs">
                            <Briefcase className="h-8 w-8 sm:h-10 sm:w-10 text-neutral-300 mx-auto mb-2 sm:mb-3" />
                            <h4 className="text-xs sm:text-sm font-bold text-neutral-800">Belum Ada Karya yang Diunggah</h4>
                            <p className="text-[11px] sm:text-xs text-neutral-500 mt-1 max-w-sm mx-auto">
                                Siswa belum mengunggah karya proyek mandiri ke modul Portofolio DTP.
                            </p>
                        </div>
                    )}
                </div>
            )}

            {/* ── TAB PRESTASI & LOMBA ── */}
            {activeTab === 'competitions' && (
                <div className="space-y-3 sm:space-y-4">
                    <div className="flex items-center justify-between pb-1">
                        <div>
                            <h3 className="text-xs sm:text-sm font-bold text-neutral-900">
                                Rekam Jejak Prestasi &amp; Kompetisi ({studentPrestasi.length})
                            </h3>
                            <p className="text-[10px] sm:text-xs text-neutral-500 mt-0.5">
                                Riwayat kejuaraan LKS, Hackathon, dan sertifikasi keahlian yang telah ditambahkan.
                            </p>
                        </div>
                    </div>

                    {studentPrestasi.length > 0 ? (
                        <>
                            {/* Mobile Feed View */}
                            <div className="block md:hidden -mx-3.5 sm:-mx-6 lg:-mx-7 2xl:-mx-9 px-3.5 sm:px-6 lg:px-7 2xl:px-9 divide-y divide-neutral-100 border-t border-b border-neutral-200/80 bg-white">
                                {studentPrestasi.map((comp) => (
                                    <div key={comp.id_riwayat || comp.id} className="py-3 space-y-1.5">
                                        <div className="flex items-center justify-between gap-2">
                                            <h4 className="text-xs font-bold text-neutral-900 truncate">
                                                {comp.nama_lomba || comp.nama_lomba_kustom}
                                            </h4>
                                            <span className="px-2 py-0.5 rounded-md font-bold font-mono text-[10px] bg-white border border-neutral-300 text-neutral-900 shadow-2xs shrink-0">
                                                {comp.capaian_prestasi || comp.capaian || 'Juara'}
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-2 text-[11px] text-neutral-500">
                                            <span>Tingkat: <strong className="text-neutral-700">{comp.tingkat_lomba || comp.tingkat || 'Nasional'}</strong></span>
                                            <span>—</span>
                                            <span className="font-medium text-neutral-700">
                                                {comp.lomba_id ? 'Info Lomba DTP' : 'Tambah Mandiri'}
                                            </span>
                                        </div>
                                        {getSafeExternalUrl(comp.file_sertifikat || comp.bukti_sertifikat) && (
                                            <div className="pt-1">
                                                <a
                                                    href={getSafeExternalUrl(comp.file_sertifikat || comp.bukti_sertifikat)!}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="inline-flex items-center gap-1.5 text-[11px] text-[#D6001C] hover:underline font-semibold bg-white px-2.5 py-1 rounded-md border border-neutral-200 shadow-2xs"
                                                >
                                                    <Award className="w-3.5 h-3.5 text-neutral-500" />
                                                    <span>Lihat Berkas Sertifikat</span>
                                                    <ExternalLink className="w-3 h-3 text-neutral-400" />
                                                </a>
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>

                            {/* Desktop Table View (Edge-to-Edge) */}
                            <div className="hidden md:block -mx-4 sm:-mx-6 lg:-mx-7 2xl:-mx-9 overflow-x-auto border-b border-neutral-200/80 bg-white !mt-2">
                                <table className="w-full text-left border-collapse text-xs">
                                    <thead className="bg-neutral-50/60 border-y border-neutral-200/80">
                                        <tr className="text-neutral-500 text-[11px] uppercase tracking-wider font-semibold">
                                            <th className="py-3 pl-4 sm:pl-6 lg:pl-7 2xl:pl-9 pr-3 font-semibold text-neutral-600 min-w-[240px]">Kejuaraan &amp; Kompetisi</th>
                                            <th className="py-3 px-3 font-semibold text-neutral-600 min-w-[130px]">Tingkat Lomba</th>
                                            <th className="py-3 px-3 text-center font-semibold text-neutral-600 min-w-[140px]">Capaian Prestasi</th>
                                            <th className="py-3 px-3 text-center font-semibold text-neutral-600 min-w-[130px]">Sumber Prestasi</th>
                                            <th className="py-3 pr-4 sm:pr-6 lg:pr-7 2xl:pr-9 pl-3 text-right font-semibold text-neutral-600 min-w-[140px]">Berkas Sertifikat</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-neutral-100 bg-white">
                                        {studentPrestasi.map((comp) => (
                                            <tr key={comp.id_riwayat || comp.id} className="hover:bg-neutral-50/70 transition-colors">
                                                <td className="py-3 pl-4 sm:pl-6 lg:pl-7 2xl:pl-9 pr-3">
                                                    <div className="flex items-center gap-3">
                                                        <div className="h-8 w-8 rounded-lg bg-white text-neutral-700 flex items-center justify-center shrink-0 border border-neutral-200 shadow-2xs">
                                                            <Trophy className="h-4 w-4" />
                                                        </div>
                                                        <div className="min-w-0">
                                                            <p className="font-bold text-neutral-900 truncate">
                                                                {comp.nama_lomba || comp.nama_lomba_kustom}
                                                            </p>
                                                            <p className="text-[11px] text-neutral-400 font-medium">
                                                                Kompetensi Talenta Siswa DTP
                                                            </p>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="py-3 px-3 whitespace-nowrap">
                                                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-white border border-neutral-200 text-neutral-800 shadow-2xs">
                                                        {comp.tingkat_lomba || comp.tingkat || 'Nasional'}
                                                    </span>
                                                </td>
                                                <td className="py-3 px-3 text-center whitespace-nowrap">
                                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md font-bold font-mono text-[11px] bg-white border border-neutral-300 text-neutral-900 shadow-2xs">
                                                        {comp.capaian_prestasi || comp.capaian || 'Juara'}
                                                    </span>
                                                </td>
                                                <td className="py-3 px-3 text-center whitespace-nowrap">
                                                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-neutral-100 text-neutral-700">
                                                        {comp.lomba_id ? 'Info Lomba DTP' : 'Tambah Mandiri'}
                                                    </span>
                                                </td>
                                                <td className="py-3 pr-4 sm:pr-6 lg:pr-7 2xl:pr-9 pl-3 text-right whitespace-nowrap">
                                                    {getSafeExternalUrl(comp.file_sertifikat || comp.bukti_sertifikat) ? (
                                                        <a
                                                            href={getSafeExternalUrl(comp.file_sertifikat || comp.bukti_sertifikat)!}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="inline-flex items-center gap-1.5 text-[11px] text-neutral-800 hover:text-[#D6001C] font-semibold bg-white px-2.5 py-1 rounded-lg border border-neutral-200 shadow-2xs transition-colors"
                                                        >
                                                            <Award className="w-3.5 h-3.5 text-neutral-500" />
                                                            <span>Lihat Sertifikat</span>
                                                            <ExternalLink className="w-3 h-3 text-neutral-400" />
                                                        </a>
                                                    ) : (
                                                        <span className="text-neutral-400 font-mono text-[11px]">—</span>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </>
                    ) : (
                        <div className="py-12 text-center bg-white rounded-xl sm:rounded-2xl border border-neutral-200/90 p-6 sm:p-8 shadow-2xs">
                            <Trophy className="h-8 w-8 sm:h-10 sm:w-10 text-neutral-300 mx-auto mb-2 sm:mb-3" />
                            <h4 className="text-xs sm:text-sm font-bold text-neutral-800">Belum Ada Riwayat Prestasi</h4>
                            <p className="text-[11px] sm:text-xs text-neutral-500 mt-1 max-w-sm mx-auto">
                                Siswa belum menambahkan piagam atau kejuaraan kompetensi pada sistem.
                            </p>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
