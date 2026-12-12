'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
    BookOpen,
    ArrowRight,
    ImageIcon,
    Calendar,
    Trophy,
    ChevronRight,
    MessageSquare,
    Heart,
    UserCheck,
    Award,
    Bell,
    LayoutGrid
} from 'lucide-react';
import { authService } from '@/services/authService';
import { authStorage } from '@/services/apiClient';
import { galleryService } from '@/services/galleryService';
import { materialService } from '@/services/materialService';
import { competitionService, KlaimPrestasiDTO } from '@/services/competitionService';
import { studentService } from '@/services/studentService';
import { logbookService } from '@/services/logbookService';
import { subjectService } from '@/services/subjectService';
import { fetchRoleNotifications, NOTIFICATIONS_UPDATED_EVENT } from '@/services/notificationService';
import { Project, Competition, AppUserDTO, Material, SubjectDTO } from '@/types';
import { getSafeImageUrl, getSafeAvatarUrl } from '@/utils/imageHelper';
import { prioritizeCompetitionsByBidang } from '@/utils/competitionHelpers';
import { Modal } from '@/components/ui/Modal';

interface StudentTeacherInfo {
    id_user?: string;
    id?: string;
    nama_lengkap: string;
    role: string;
    foto_profil?: string | null;
}

interface StudentAssessmentNote {
    id_asesmen?: string;
    capaian_kompetensi?: string;
    status_portofolio?: string;
    is_kandidat_lomba?: boolean;
    is_perlu_recovery?: boolean;
    komentar?: string;
    created_at?: string;
    updated_at?: string;
    pengajar?: StudentTeacherInfo;
    sesi?: {
        tanggal_sesi?: string;
        topik?: string;
        materi?: { judul_materi?: string };
    };
}

interface StudentDashboardUser extends AppUserDTO {
    bidang_kompetensi?: {
        id_bidang?: string;
        kode_bidang?: string;
        nama_bidang?: string;
        target_kompetensi?: string;
        pengajar?: StudentTeacherInfo[];
    };
    rekomendasi_pengembangan?: string;
    asesmen_siswa?: StudentAssessmentNote[];
    asesmenSiswa?: StudentAssessmentNote[];
}

function formatEvaluationOrigin(role?: string, rawDate?: string): {
    label: string;
    pillClass: string;
    isIndustry: boolean;
} {
    const r = String(role || '').toLowerCase();
    const parsedDay = rawDate ? new Date(rawDate).getDay() : -1;
    const isIndustry = r.includes('industri') || parsedDay === 4;
    if (isIndustry) {
        return {
            label: 'Mentor Industri (Kamis)',
            pillClass: 'bg-neutral-100 text-neutral-800',
            isIndustry: true,
        };
    }
    return {
        label: 'Guru Internal (Rabu)',
        pillClass: 'bg-neutral-100 text-neutral-800',
        isIndustry: false,
    };
}

export const StudentDashboard: React.FC = () => {
    const [user, setUser] = useState<StudentDashboardUser | null>(null);
    const [showAllAssessmentsModal, setShowAllAssessmentsModal] = useState(false);
    const [bidang, setBidang] = useState<Partial<SubjectDTO> | null>(null);
    const [assignedTeachers, setAssignedTeachers] = useState<StudentTeacherInfo[]>([]);
    const [myProjects, setMyProjects] = useState<Project[]>([]);
    const [myPrestasi, setMyPrestasi] = useState<KlaimPrestasiDTO[]>([]);
    const [fieldMaterials, setFieldMaterials] = useState<Material[]>([]);
    const [wednesdayMaterial, setWednesdayMaterial] = useState<Material | null>(null);
    const [thursdayMaterial, setThursdayMaterial] = useState<Material | null>(null);
    const [competitions, setCompetitions] = useState<Array<Competition & { isRelevantBidang?: boolean }>>([]);
    const [unreadNotificationsCount, setUnreadNotificationsCount] = useState<number>(0);
    const [isTodayLogbookFilled, setIsTodayLogbookFilled] = useState<boolean>(false);

    const today = useMemo(() => new Date(), []);
    const dayOfWeek = today.getDay();
    const isWednesday = dayOfWeek === 3;
    const isThursday = dayOfWeek === 4;

    const formattedDate = useMemo(() => {
        return today.toLocaleDateString('id-ID', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            year: 'numeric',
        });
    }, [today]);

    useEffect(() => {
        let isMounted = true;
        async function loadData() {
            try {
                const rawUser = (await authService.getCurrentUser().catch(() => null)) || authStorage.getUser();
                const currentUser = rawUser as StudentDashboardUser | null;
                if (currentUser && isMounted) setUser(currentUser);

                const currentUserId = currentUser?.id || currentUser?.id_user;
                const currentUserName = currentUser?.nama_lengkap || currentUser?.name;
                const studentBidangId = currentUser?.bidang_id || currentUser?.bidang_kompetensi?.id_bidang;
                const studentBidangName = currentUser?.bidang_kompetensi?.nama_bidang || currentUser?.subject;

                // 1. Ambil data bidang & pengajar yang bertugas di bidang ini
                let resolvedBidang: Partial<SubjectDTO> | null = currentUser?.bidang_kompetensi || null;
                let teachersList: StudentTeacherInfo[] = currentUser?.bidang_kompetensi?.pengajar || [];

                if (studentBidangId && (teachersList.length === 0 || !resolvedBidang?.target_kompetensi)) {
                    try {
                        const fetchedBidang = await subjectService.getById(studentBidangId);
                        if (fetchedBidang) {
                            resolvedBidang = fetchedBidang;
                            teachersList = fetchedBidang.pengajar || [];
                        }
                    } catch {
                        // ignore fallback
                    }
                }

                if (isMounted) {
                    setBidang(resolvedBidang);
                    setAssignedTeachers(teachersList);
                }

                // 2. Muat paralel data portofolio, prestasi, modul, kompetisi, presensi, dan logbook
                const [galleryList, prestasiList, materials, compList, allStudents, logbooks, notifList] = await Promise.all([
                    galleryService.getAll().catch(() => []),
                    competitionService.getPrestasiList().catch(() => [] as KlaimPrestasiDTO[]),
                    materialService.getAll().catch(() => []),
                    competitionService.getAll().catch(() => []),
                    studentService.getAll().catch(() => []),
                    logbookService.getAll().catch(() => []),
                    fetchRoleNotifications('student').catch(() => []),
                ]);

                if (!isMounted) return;
                setUnreadNotificationsCount(notifList.filter((n) => !n.read).length);

                // 3. Portofolio karya & prestasi siswa
                const studentProjects = galleryList.filter((p) => {
                    const ext = p as Project & { author_id?: string; siswa_id?: string };
                    return (
                        String(p.studentId) === String(currentUserId) ||
                        String(ext.author_id) === String(currentUserId) ||
                        String(ext.siswa_id) === String(currentUserId) ||
                        (currentUserName && p.studentName === currentUserName)
                    );
                });
                setMyProjects(studentProjects);

                const studentPrestasi = (prestasiList || []).filter((pr) => {
                    const ext = pr as KlaimPrestasiDTO & { user_id?: string };
                    const prName = pr.siswa_name || (typeof pr.siswa?.nama_lengkap === 'string' ? pr.siswa.nama_lengkap : '');
                    return (
                        (currentUserId &&
                            (String(pr.siswa_id || '') === String(currentUserId) ||
                                String(ext.user_id || '') === String(currentUserId))) ||
                        Boolean(currentUserName && prName && prName.toLowerCase() === currentUserName.toLowerCase())
                    );
                });
                setMyPrestasi(studentPrestasi);

                // 4. Modul pembelajaran KHUSUS bidang siswa
                const matchedMaterials = materials.filter((m) => {
                    if (studentBidangId && m.bidang_id) {
                        return String(m.bidang_id) === String(studentBidangId);
                    }
                    if (studentBidangName && m.subject) {
                        return m.subject.toLowerCase() === studentBidangName.toLowerCase();
                    }
                    return false;
                });
                setFieldMaterials(matchedMaterials);

                // Pengajar internal & mentor industri bidang siswa
                const internalTeacher = teachersList.find(
                    (t) => t.role === 'pengajar_internal' || t.role === 'internal_mentor'
                );
                const industryMentor = teachersList.find(
                    (t) => t.role === 'pengajar_industri' || t.role === 'industry_mentor'
                );

                // Hubungkan modul sesi Rabu (Internal) & Kamis (Industri)
                const wedMat = matchedMaterials.find((m) => {
                    const ext = m as Material & { tipe_pengajar?: string };
                    const matchDay = m.dayOfWeek === 'Rabu' || m.type === 'Internal' || ext.tipe_pengajar === 'internal';
                    const matchTeacher = Boolean(internalTeacher && String(m.pembuat_id) === String(internalTeacher.id_user || internalTeacher.id));
                    return matchDay || matchTeacher;
                });

                const thuMat = matchedMaterials.find((m) => {
                    const ext = m as Material & { tipe_pengajar?: string };
                    const matchDay = m.dayOfWeek === 'Kamis' || m.type === 'Industrial' || ext.tipe_pengajar === 'industri';
                    const matchTeacher = Boolean(industryMentor && String(m.pembuat_id) === String(industryMentor.id_user || industryMentor.id));
                    return matchDay || matchTeacher;
                });

                setWednesdayMaterial(wedMat || null);
                setThursdayMaterial(thuMat || null);

                const resolvedBidangName = resolvedBidang?.nama_bidang || studentBidangName;
                const resolvedBidangCode = resolvedBidang?.kode_bidang;
                const prioritizedComps = prioritizeCompetitionsByBidang(
                    compList || [],
                    resolvedBidangName,
                    resolvedBidangCode
                );
                const bidangMatchedComps = prioritizedComps.filter((c) => c.isRelevantBidang);
                setCompetitions((bidangMatchedComps.length > 0 ? bidangMatchedComps : prioritizedComps).slice(0, 2));

                // 5. Presensi & logbook riil siswa
                const studentRecord = allStudents.find(
                    (s) =>
                        String(s.id) === String(currentUserId) ||
                        String(s.id_user) === String(currentUserId) ||
                        (currentUser?.username && s.username === currentUser.username)
                );

                if (studentRecord) {
                    if (studentRecord.nomor_induk || studentRecord.identifier || studentRecord.rekomendasi_pengembangan) {
                        setUser((prev) => {
                            if (!prev) return prev;
                            return {
                                ...prev,
                                nomor_induk: studentRecord.nomor_induk || studentRecord.identifier || prev.nomor_induk,
                                identifier: studentRecord.nomor_induk || studentRecord.identifier || prev.identifier,
                                kelas: studentRecord.kelas || studentRecord.class || prev.kelas,
                                class: studentRecord.class || studentRecord.kelas || prev.class,
                                rekomendasi_pengembangan: studentRecord.rekomendasi_pengembangan || prev.rekomendasi_pengembangan,
                            };
                        });
                    }
                }

                // 6. Verifikasi status logbook hari ini
                const todayIso = today.toLocaleDateString('sv-SE');
                const hasFilledToday = logbooks.some((lb) => {
                    const rawDate = lb.tanggal_kegiatan || lb.tanggal || lb.created_at || '';
                    return rawDate.startsWith(todayIso);
                });
                setIsTodayLogbookFilled(hasFilledToday);
            } catch {
                // abaikan error muat dashboard siswa
            }
        }

        loadData();
        const refreshNotif = () => {
            fetchRoleNotifications('student')
                .then((list) => {
                    if (isMounted) setUnreadNotificationsCount(list.filter((n) => !n.read).length);
                })
                .catch(() => {});
        };
        window.addEventListener(NOTIFICATIONS_UPDATED_EVENT, refreshNotif);
        return () => {
            isMounted = false;
            window.removeEventListener(NOTIFICATIONS_UPDATED_EVENT, refreshNotif);
        };
    }, [today]);

    // Identitas Siswa (tanpa fallback dummy hardcoded)
    const studentName = user?.nama_lengkap || user?.name || 'Siswa DTP';
    const studentClass = user?.kelas || user?.class || 'Kelas DTP';
    const studentSubject =
        bidang?.nama_bidang ||
        user?.bidang_kompetensi?.nama_bidang ||
        (user?.subject && user.subject !== 'Bidang Keahlian' ? user.subject : '') ||
        'Belum memilih bidang';
    const studentBidangCode = bidang?.kode_bidang || user?.bidang_kompetensi?.kode_bidang || 'DTP';
    const targetKompetensi =
        bidang?.target_kompetensi || user?.bidang_kompetensi?.target_kompetensi || '';
    const studentIdentifier =
        user?.nomor_induk && user.nomor_induk !== '-'
            ? user.nomor_induk
            : user?.identifier && user.identifier !== '-' && user.identifier !== user?.username
            ? user.identifier
            : user?.username
            ? `@${user.username}`
            : 'NIS belum diisi';
    const studentMappingCategory = user?.kategori_mapping || 'belum_dipetakan';

    // Pengajar Terdaftar di Bidang Siswa
    const internalTeacher = assignedTeachers.find(
        (t) => t.role === 'pengajar_internal' || t.role === 'internal_mentor'
    );
    const industryMentor = assignedTeachers.find(
        (t) => t.role === 'pengajar_industri' || t.role === 'industry_mentor'
    );

    // Asesmen & Catatan Evaluasi Terakhir dari Pengajar
    const assessments = user?.asesmen_siswa || user?.asesmenSiswa || [];
    const latestAssessment = assessments.length > 0 ? assessments[0] : null;

    // Evaluasi Fokus KBM Utama (Single Actionable Focus Hero)
    const kbmFocus = useMemo(() => {
        if (isWednesday) {
            return {
                isToday: true,
                isInternal: true,
                badge: 'SESI HARI INI',
                title: wednesdayMaterial?.title || wednesdayMaterial?.judul_materi || 'Praktikum Kurikulum Internal',
                description: wednesdayMaterial?.description || wednesdayMaterial?.deskripsi || '',
                teacherName: internalTeacher?.nama_lengkap || 'Pengajar Internal DTP',
                teacherRole: 'Pengajar Internal',
                teacherAvatar: internalTeacher?.foto_profil,
                materialId: wednesdayMaterial?.id,
                time: '08:00 - 15:00',
            };
        }
        if (isThursday) {
            return {
                isToday: true,
                isInternal: false,
                badge: 'SESI HARI INI',
                title: thursdayMaterial?.title || thursdayMaterial?.judul_materi || 'Praktik Standar Industri',
                description: thursdayMaterial?.description || thursdayMaterial?.deskripsi || '',
                teacherName: industryMentor?.nama_lengkap || 'Mentor Industri Praktisi',
                teacherRole: 'Mentor Industri',
                teacherAvatar: industryMentor?.foto_profil,
                materialId: thursdayMaterial?.id,
                time: '08:00 - 15:00',
            };
        }

        // Jika hari ini bukan hari KBM (Senin, Selasa, Jumat, dsb)
        if (dayOfWeek < 3) {
            const daysLeft = 3 - dayOfWeek;
            return {
                isToday: false,
                isInternal: true,
                badge: daysLeft === 1 ? 'BESOK SESI KBM' : `${daysLeft} HARI LAGI`,
                title: wednesdayMaterial?.title || 'Persiapan Sesi Praktikum Internal',
                description: wednesdayMaterial?.description || wednesdayMaterial?.deskripsi || '',
                teacherName: internalTeacher ? internalTeacher.nama_lengkap : 'Pengajar Internal',
                teacherRole: 'Pengajar Internal',
                teacherAvatar: internalTeacher?.foto_profil,
                materialId: wednesdayMaterial?.id,
                time: 'Rabu • 08:00 WIB',
            };
        } else {
            const daysLeft = (3 + 7 - dayOfWeek) % 7;
            return {
                isToday: false,
                isInternal: true,
                badge: `${daysLeft} HARI LAGI`,
                title: wednesdayMaterial?.title || 'Persiapan Kurikulum Lanjutan',
                description: wednesdayMaterial?.description || wednesdayMaterial?.deskripsi || '',
                teacherName: internalTeacher ? internalTeacher.nama_lengkap : (industryMentor ? industryMentor.nama_lengkap : 'Pengajar DTP'),
                teacherRole: internalTeacher ? 'Pengajar Internal' : 'Mentor Industri',
                teacherAvatar: internalTeacher?.foto_profil || industryMentor?.foto_profil,
                materialId: wednesdayMaterial?.id || thursdayMaterial?.id,
                time: 'Rabu Depan • 08:00 WIB',
            };
        }
    }, [dayOfWeek, isWednesday, isThursday, internalTeacher, industryMentor, wednesdayMaterial, thursdayMaterial]);

    // Kode Dosen / Pengajar (Sesuai Format 3 Huruf Referensi iGracias)
    const teacherCode = useMemo(() => {
        const raw = kbmFocus.teacherName || '';
        if (!raw) return 'DTP';
        const clean = raw.replace(/(S\.Pd|S\.Kom|M\.T|M\.Kom|S\.T|\.)/gi, '').trim();
        const words = clean.split(/\s+/).filter(Boolean);
        if (words.length >= 3) {
            return (words[0][0] + words[1][0] + words[2][0]).toUpperCase();
        }
        if (words.length === 2) {
            return (words[0][0] + words[1][0] + (words[1][1] || 'S')).toUpperCase();
        }
        return clean.slice(0, 3).toUpperCase();
    }, [kbmFocus.teacherName]);

    // Avatar Siswa (Hanya bersumber dari foto database; jika tidak ada, gunakan inisial huruf)
    const hasDatabaseAvatar = Boolean(
        user?.foto_profil &&
        typeof user.foto_profil === 'string' &&
        user.foto_profil.trim() !== ''
    );
    const avatarSrc = hasDatabaseAvatar ? getSafeAvatarUrl(user?.foto_profil, studentName) : null;

    // Singkatan Inisial Nama Siswa (Contoh: Aryasatya Kalevi -> "AK")
    const studentInitials = useMemo(() => {
        const clean = (studentName || '').trim();
        if (!clean) return 'SW';
        const words = clean.split(/\s+/).filter(Boolean);
        if (words.length >= 2) {
            return (words[0][0] + words[1][0]).toUpperCase();
        }
        return clean.slice(0, 2).toUpperCase();
    }, [studentName]);

    // Status Kesiapan / Pemetaan Siswa (selaras istilah sekolah)
    const readinessLabel = useMemo(() => {
        if (studentMappingCategory === 'slow' || latestAssessment?.is_perlu_recovery) {
            return {
                label: 'Perlu Pendampingan',
                badgeStyle: 'bg-[#D6001C] text-white'
            };
        }
        if (studentMappingCategory === 'fast') {
            return {
                label: 'Melampaui Target',
                badgeStyle: 'bg-neutral-900 text-white'
            };
        }
        if (latestAssessment?.capaian_kompetensi === 'tercapai') {
            return {
                label: 'Target Tercapai',
                badgeStyle: 'bg-neutral-900 text-white'
            };
        }
        if (studentMappingCategory === 'belum_dipetakan' && !latestAssessment) {
            return {
                label: 'Belum Dinilai',
                badgeStyle: 'bg-neutral-100 text-neutral-600'
            };
        }
        return {
            label: 'Sesuai Target',
            badgeStyle: 'bg-neutral-100 text-neutral-800'
        };
    }, [studentMappingCategory, latestAssessment]);

    // Progres Modul Kejuruan (bersumber status selesai modul milik siswa, tanpa tebakan heuristik)
    const totalFieldModules = fieldMaterials.length;
    const completedModulesCount = fieldMaterials.filter((m) => Boolean(m.is_completed_by_me)).length;
    const moduleProgressPct =
        totalFieldModules > 0 ? Math.round((completedModulesCount / totalFieldModules) * 100) : 0;

    // Lomba Terpilih
    const topCompetition = competitions[0];

    // Mini Thumbnail & Total Likes Portofolio
    const firstProject = myProjects[0];
    const firstProjectImage = firstProject ? getSafeImageUrl(firstProject.image || firstProject.imageUrl) : '';
    const totalLikes = myProjects.reduce((acc, p) => acc + (p.likes || 0), 0);

    // Daftar Fitur Aplikasi Khusus Mobile diurutkan sesuai prioritas utama Siswa (tanpa duplikasi menu)
    const mobileAppFeatures = [
        {
            name: 'Logbook Harian',
            href: '/logbook',
            icon: BookOpen,
        },
        {
            name: 'Materi Belajar',
            href: '/materials',
            icon: LayoutGrid,
        },
        {
            name: 'Presensi Saya',
            href: '/attendance',
            icon: UserCheck,
        },
        {
            name: 'Jadwal KBM',
            href: '/schedule',
            icon: Calendar,
        },
        {
            name: 'Portofolio Saya',
            href: '/portfolio',
            icon: ImageIcon,
        },
        {
            name: 'Galeri Sekolah',
            href: '/gallery',
            icon: ImageIcon,
        },
        {
            name: 'Info Lomba',
            href: '/competition',
            icon: Trophy,
        },
        {
            name: 'Tambah Prestasi',
            href: '/prestasi',
            icon: Award,
        },
    ];

    return (
        <div className="w-full text-neutral-900 font-sans">
            {/* ── 1. TELKOM RED HEADER BANNER (REFERENSI APLIKASI TELKOM IGRACIAS) ── */}
            <div className="relative w-full bg-gradient-to-r from-[#D6001C] via-[#ED1C24] to-[#C00018] text-white rounded-b-[28px] sm:rounded-b-[36px] pt-4 sm:pt-6 pb-16 sm:pb-20 px-4 sm:px-8 shadow-sm overflow-hidden">
                {/* Subtle Ambient Decorative Circles */}
                <div className="absolute -bottom-10 -right-10 w-44 h-44 rounded-full bg-white/10 blur-xl pointer-events-none" />
                <div className="absolute top-0 right-1/4 w-32 h-32 rounded-full bg-black/5 blur-lg pointer-events-none" />

                <div className="relative z-10 max-w-[1400px] mx-auto flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                        {/* Avatar Profil Siswa: Tanpa border putih, dapat diklik langsung untuk menuju Profil & Pengaturan */}
                        <Link
                            href="/settings"
                            className="w-12 h-12 sm:w-13 sm:h-13 rounded-full overflow-hidden shrink-0 relative flex items-center justify-center active:scale-95 transition-transform cursor-pointer shadow-xs"
                            title="Buka Profil & Pengaturan"
                            aria-label="Buka Profil & Pengaturan"
                        >
                            {avatarSrc ? (
                                <Image
                                    src={avatarSrc}
                                    alt={studentName}
                                    fill
                                    className="object-cover rounded-full"
                                />
                            ) : (
                                <div className="w-full h-full rounded-full bg-white text-[#D6001C] font-extrabold text-sm sm:text-base flex items-center justify-center font-mono select-none">
                                    {studentInitials}
                                </div>
                            )}
                        </Link>
                        <div className="min-w-0">
                            <h1 className="text-sm sm:text-lg font-bold text-white tracking-tight leading-snug truncate">
                                {studentName}
                            </h1>
                            <p className="text-[11px] sm:text-xs text-white/90 truncate mt-0.5">
                                <span className="font-mono">{studentIdentifier}</span> &bull; {studentClass}
                                <span className="hidden sm:inline"> &bull; {studentSubject}</span>
                            </p>
                        </div>
                    </div>

                    {/* Informasi Tanggal Realtime Header Sisi Kanan + Tombol Notifikasi */}
                    <div className="flex items-center gap-2.5 sm:gap-3.5 shrink-0">
                        {/* Di Desktop: Menampilkan tanggal realtime */}
                        <div className="hidden sm:flex flex-col items-end text-right">
                            <span className="text-xs font-mono font-medium tracking-tight text-white/90">
                                {formattedDate}
                            </span>
                        </div>

                        {/* Tombol Notifikasi (Tampil di Desktop & Mobile pada Banner Merah) */}
                        <Link
                            href="/notifications"
                            className="relative w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white hover:bg-neutral-100 active:scale-95 text-neutral-900 flex items-center justify-center transition-all cursor-pointer shadow-xs shrink-0"
                            aria-label="Lihat notifikasi siswa"
                            title="Notifikasi"
                        >
                            <Bell className="w-4 h-4 sm:w-4.5 sm:h-4.5 text-neutral-900" />
                            {unreadNotificationsCount > 0 && (
                                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#D6001C] ring-2 ring-white" />
                            )}
                        </Link>
                    </div>
                </div>
            </div>

            {/* Container Konten Utama Siswa: Sisi Kiri & Kanan Simetris Sempurna */}
            <div className="w-full max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 space-y-4 pb-24 md:pb-12">
                {/* ── 2. FLOATING ACADEMIC KBM CARD (PERSIS SEPERTI KARTU MATKUL DI REFERENSI) ── */}
                <div className="relative z-20 -mt-10 sm:-mt-12">
                    <div className="relative bg-white rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-lg transition-all hover:shadow-xl overflow-hidden">
                        {/* Watermark Logo Telkom Shield (Persis Watermark di Kartu Referensi) */}
                        <div className="absolute -right-6 -bottom-6 pointer-events-none opacity-[0.05] select-none" aria-hidden="true">
                            <svg width="140" height="140" viewBox="0 0 100 100" fill="currentColor" className="text-[#D6001C]">
                                <path d="M50 5 L85 22 V52 C85 75 50 95 50 95 C50 95 15 75 15 52 V22 Z" />
                            </svg>
                        </div>

                        {/* Baris Atas: Kode & Judul Modul / Sesi KBM */}
                        <div className="relative z-10 flex items-start justify-between gap-3 pb-3 sm:pb-4 border-b border-neutral-100">
                            <div className="space-y-1 min-w-0 flex-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-neutral-100 text-neutral-800 uppercase">
                                        {studentBidangCode} &bull; KBM TERPADU
                                    </span>
                                    {kbmFocus.isToday ? (
                                        <span className="inline-flex items-center gap-1.5 text-[10px] font-mono font-bold text-emerald-700 bg-white border border-emerald-300 px-2 py-0.5 rounded">
                                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                            SESI AKTIF HARI INI
                                        </span>
                                    ) : (
                                        <span className="text-[10px] font-mono font-bold text-neutral-600 bg-neutral-50 px-2 py-0.5 rounded">
                                            {kbmFocus.badge}
                                        </span>
                                    )}
                                </div>
                                <h2 className="text-sm sm:text-base md:text-lg font-extrabold text-neutral-900 tracking-tight leading-snug line-clamp-1">
                                    {kbmFocus.title}
                                </h2>
                                {kbmFocus.description && (
                                    <p className="text-xs text-neutral-500 line-clamp-1">
                                        {kbmFocus.description}
                                    </p>
                                )}
                            </div>

                            {/* Tombol Aksi Langsung Desktop */}
                            <div className="hidden sm:flex items-center gap-2 shrink-0">
                                {kbmFocus.materialId && (
                                    <Link
                                        href={`/materials/${kbmFocus.materialId}`}
                                        className="h-8.5 px-3.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs transition-all cursor-pointer active:scale-[0.98]"
                                    >
                                        <span>Buka Modul</span>
                                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                                    </Link>
                                )}
                                {kbmFocus.isToday ? (
                                    !isTodayLogbookFilled && (
                                        <Link
                                            href="/logbook"
                                            className="h-8.5 px-3.5 rounded-xl bg-[#D6001C] hover:bg-[#B50018] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs transition-all cursor-pointer active:scale-[0.98]"
                                        >
                                            <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                                            <span>Isi Logbook</span>
                                        </Link>
                                    )
                                ) : (
                                    <Link
                                        href="/logbook"
                                        className="h-8.5 px-3.5 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-neutral-800 text-xs font-semibold inline-flex items-center gap-1.5 border border-neutral-200 transition-all cursor-pointer active:scale-[0.98]"
                                    >
                                        <BookOpen className="w-3.5 h-3.5 text-neutral-600" aria-hidden="true" />
                                        <span>Riwayat Logbook</span>
                                    </Link>
                                )}
                            </div>
                        </div>

                        {/* 2 Kolom Metadata (Waktu & Pengajar) */}
                        <div className="relative z-10 grid grid-cols-2 gap-2 sm:gap-4 pt-3 sm:pt-4 text-xs">
                            {/* Kolom 1: Waktu */}
                            <div className="space-y-0.5 min-w-0">
                                <span className="text-[11px] text-neutral-400 font-medium block">Waktu</span>
                                <span className="font-bold text-neutral-900 text-xs sm:text-sm font-mono block truncate">
                                    {kbmFocus.time}
                                </span>
                            </div>

                            {/* Kolom 2: Pengajar */}
                            <div className="space-y-0.5 border-l border-neutral-100 pl-3 sm:pl-4 min-w-0">
                                <span className="text-[11px] text-neutral-400 font-medium block">Pengajar</span>
                                <div className="flex items-center gap-1.5 min-w-0">
                                    <span className="font-bold text-neutral-900 text-xs sm:text-sm font-mono shrink-0">
                                        {teacherCode}
                                    </span>
                                    <span className="text-[11px] text-neutral-500 truncate hidden sm:inline">
                                        ({kbmFocus.teacherName})
                                    </span>
                                </div>
                            </div>
                        </div>

                        {/* Tombol Aksi Khusus Layar Ponsel */}
                        <div className="flex sm:hidden items-center gap-2 pt-3 mt-3 border-t border-neutral-100">
                            {kbmFocus.materialId && (
                                <Link
                                    href={`/materials/${kbmFocus.materialId}`}
                                    className="flex-1 h-8 rounded-lg bg-neutral-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1 shadow-xs"
                                >
                                    <span>Modul Sesi</span>
                                    <ArrowRight className="w-3 h-3" aria-hidden="true" />
                                </Link>
                            )}
                            <Link
                                href="/logbook"
                                className={`flex-1 h-8 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1 shadow-xs transition-colors ${
                                    kbmFocus.isToday
                                        ? isTodayLogbookFilled
                                            ? 'bg-white text-emerald-700 border border-emerald-300'
                                            : 'bg-[#D6001C] text-white'
                                        : 'bg-neutral-100 text-neutral-800 border border-neutral-200'
                                }`}
                            >
                                <BookOpen className="w-3 h-3" aria-hidden="true" />
                                <span>
                                    {kbmFocus.isToday
                                        ? (isTodayLogbookFilled ? 'Logbook Tuntas' : 'Isi Logbook')
                                        : 'Riwayat Logbook'}
                                </span>
                            </Link>
                        </div>
                    </div>
                </div>

                {/* ── 3. KHUSUS MOBILE: BAGIAN FITUR APLIKASI (PERSIS SEPERTI SCREENSHOT REFERENSI) ── */}
                <div className="block md:hidden pt-2 space-y-3">
                    <h3 className="text-base font-extrabold text-neutral-900 tracking-tight">
                        Fitur Aplikasi
                    </h3>

                    <div className="grid grid-cols-4 gap-y-4 gap-x-2">
                        {mobileAppFeatures.map((feat) => {
                            const IconComponent = feat.icon;
                            return (
                                <Link
                                    key={feat.name}
                                    href={feat.href}
                                    className="flex flex-col items-center gap-1.5 group cursor-pointer"
                                >
                                    <div className="relative w-14 h-14 rounded-2xl bg-white shadow-xs flex items-center justify-center text-[#D6001C] group-hover:shadow-sm group-hover:scale-105 transition-all">
                                        <IconComponent className="w-6 h-6 stroke-[1.8]" aria-hidden="true" />
                                    </div>
                                    <span className="text-[11px] font-medium text-neutral-800 text-center leading-tight line-clamp-2">
                                        {feat.name}
                                    </span>
                                </Link>
                            );
                        })}
                    </div>
                </div>

                {/* ── 4. PANEL EVALUASI & JALUR PINTAS (RESPONSIF MOBILE, TABLET & DESKTOP) ── */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 py-2">
                    {/* Kolom Kiri (7/12): Catatan Bimbingan & Progress Kurikulum (Shadow Seimbang Seperti Radar Kompetisi) */}
                    <section
                        aria-label="Catatan Pengajar dan Status Capaian"
                        className="lg:col-span-7 p-5 rounded-2xl bg-white shadow-sm hover:shadow-md transition-all space-y-3 flex flex-col justify-between"
                    >
                        <div className="space-y-3">
                            <div className="flex items-center justify-between gap-2 border-b border-neutral-100 pb-2.5 flex-wrap">
                                <div className="flex items-center gap-2">
                                    <MessageSquare className="w-4 h-4 text-[#D6001C]" aria-hidden="true" />
                                    <h3 className="text-sm font-bold text-neutral-900">
                                        Catatan Evaluasi Pengajar
                                    </h3>
                                </div>
                                <div className="flex items-center gap-2 flex-wrap">
                                    <span className={`text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full border whitespace-nowrap shrink-0 ${readinessLabel.badgeStyle}`}>
                                        {readinessLabel.label}
                                    </span>
                                    {assessments.length > 0 && (
                                        <button
                                            type="button"
                                            onClick={() => setShowAllAssessmentsModal(true)}
                                            className="text-[11px] font-semibold text-[#D6001C] hover:underline cursor-pointer"
                                        >
                                            Riwayat ({assessments.length})
                                        </button>
                                    )}
                                </div>
                            </div>

                            {latestAssessment ? (
                                (() => {
                                    const origin = formatEvaluationOrigin(
                                        latestAssessment.pengajar?.role,
                                        latestAssessment.sesi?.tanggal_sesi || latestAssessment.created_at
                                    );
                                    return (
                                        <div className="space-y-2">
                                            <blockquote className="text-xs sm:text-sm text-neutral-800 leading-relaxed italic bg-neutral-50/80 p-3.5 rounded-xl">
                                                &ldquo;{latestAssessment.komentar || 'Penguasaan materi praktikum dinilai sangat baik.'}&rdquo;
                                            </blockquote>
                                            <div className="flex items-center justify-between gap-2 text-[11px] text-neutral-500 font-mono flex-wrap pt-0.5">
                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                    <span className="font-bold text-neutral-800">
                                                        &mdash; {latestAssessment.pengajar?.nama_lengkap || 'Pengajar DTP'}
                                                    </span>
                                                    <span className={`font-sans text-[10px] font-bold px-2 py-0.5 rounded-full border whitespace-nowrap shrink-0 ${origin.pillClass}`}>
                                                        {origin.label}
                                                    </span>
                                                </div>
                                                <span className="text-neutral-700 font-semibold bg-neutral-100 px-2 py-0.5 rounded text-[10px] whitespace-nowrap shrink-0">
                                                    Capaian: {latestAssessment.capaian_kompetensi || 'Tercapai'}
                                                </span>
                                            </div>
                                        </div>
                                    );
                                })()
                            ) : (
                                <p className="text-xs text-neutral-500 py-3 italic">
                                    Belum ada catatan evaluasi dari Guru Internal (Rabu) maupun Mentor Industri (Kamis).
                                </p>
                            )}
                            {user?.rekomendasi_pengembangan && (
                                <div className="border-l-2 border-neutral-900 pl-3 py-1 space-y-0.5">
                                    <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 block">
                                        Rekomendasi Pengembangan
                                    </span>
                                    <p className="text-xs text-neutral-800 leading-relaxed">
                                        {user.rekomendasi_pengembangan}
                                    </p>
                                </div>
                            )}
                        </div>

                        {/* Target Kompetensi Bidang & Progres Capaian Kurikulum */}
                        {targetKompetensi && (
                            <div className="pt-2 border-t border-neutral-100 space-y-1">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 block">
                                    Target Kompetensi {studentBidangCode}
                                </span>
                                <p className="text-xs text-neutral-700 leading-relaxed">
                                    {targetKompetensi}
                                </p>
                            </div>
                        )}
                        <div className="pt-2 border-t border-neutral-100 space-y-1.5">
                            <div className="flex items-center justify-between text-[11px] font-mono">
                                <span className="font-bold text-neutral-700">Progres Modul Kejuruan</span>
                                <span className="font-bold text-[#D6001C]">{completedModulesCount} / {totalFieldModules} Modul ({moduleProgressPct}%)</span>
                            </div>
                            <div className="w-full bg-neutral-100 rounded-full h-2 overflow-hidden">
                                <div
                                    className="bg-gradient-to-r from-[#D6001C] via-[#ED1C24] to-rose-500 h-2 rounded-full transition-all duration-500 shadow-xs"
                                    style={{ width: `${moduleProgressPct}%` }}
                                />
                            </div>
                        </div>

                        <Modal
                            isOpen={showAllAssessmentsModal}
                            onClose={() => setShowAllAssessmentsModal(false)}
                            title="Riwayat Evaluasi & Masukan Pengajar"
                            description={`${assessments.length} catatan penilaian untuk ${studentName}`}
                            size="lg"
                            footer={
                                <button
                                    type="button"
                                    onClick={() => setShowAllAssessmentsModal(false)}
                                    className="h-9 px-4 rounded-xl bg-neutral-900 hover:bg-black text-white text-xs font-semibold cursor-pointer transition-colors"
                                >
                                    Tutup
                                </button>
                            }
                        >
                            {assessments.length === 0 ? (
                                <p className="text-xs text-neutral-500 py-6 text-center italic">
                                    Belum ada riwayat evaluasi dari pengajar.
                                </p>
                            ) : (
                                <div className="space-y-3">
                                    {assessments.map((item, idx) => {
                                        const rawDate = item.sesi?.tanggal_sesi || item.created_at || item.updated_at;
                                        const formattedItemDate = rawDate
                                            ? new Date(rawDate).toLocaleDateString('id-ID', {
                                                  day: 'numeric',
                                                  month: 'short',
                                                  year: 'numeric',
                                              })
                                            : `Pertemuan #${assessments.length - idx}`;
                                        const sessionTitle =
                                            item.sesi?.materi?.judul_materi || item.sesi?.topik;

                                        return (
                                            <div
                                                key={item.id_asesmen || idx}
                                                className="p-4 rounded-xl border border-neutral-200/80 bg-neutral-50/50 space-y-2.5"
                                            >
                                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                                    <div className="flex items-center gap-2 text-xs min-w-0 flex-1">
                                                        <span className="font-mono text-[11px] font-semibold text-neutral-500 shrink-0">
                                                            {formattedItemDate}
                                                        </span>
                                                        {sessionTitle && (
                                                            <>
                                                                <span className="text-neutral-300 shrink-0">&bull;</span>
                                                                <span className="font-semibold text-neutral-800 truncate min-w-0">
                                                                    {sessionTitle}
                                                                </span>
                                                            </>
                                                        )}
                                                    </div>
                                                    <div className="flex items-center gap-1.5 flex-wrap">
                                                        <span className="text-neutral-800 font-semibold bg-neutral-100 px-2 py-0.5 rounded text-[10px]">
                                                            Capaian: {item.capaian_kompetensi || 'Tercapai'}
                                                        </span>
                                                        {item.status_portofolio && (
                                                            <span className="text-neutral-600 font-semibold bg-neutral-100 px-2 py-0.5 rounded text-[10px] capitalize">
                                                                Portofolio: {item.status_portofolio}
                                                            </span>
                                                        )}
                                                        {item.is_kandidat_lomba && (
                                                            <span className="text-neutral-900 font-semibold bg-neutral-200/80 px-2 py-0.5 rounded text-[10px]">
                                                                Kandidat Lomba
                                                            </span>
                                                        )}
                                                        {item.is_perlu_recovery && (
                                                            <span className="text-white font-semibold bg-[#D6001C] px-2 py-0.5 rounded text-[10px]">
                                                                Perlu Pendampingan
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>

                                                <blockquote className="text-xs sm:text-sm text-neutral-800 leading-relaxed italic bg-white p-3 rounded-lg border border-neutral-200/60">
                                                    &ldquo;{item.komentar || 'Tidak ada catatan tertulis tambahan untuk pertemuan ini.'}&rdquo;
                                                </blockquote>

                                                <div className="flex items-center gap-1.5 text-[11px] text-neutral-500 font-mono flex-wrap">
                                                    <span className="font-bold text-neutral-800">
                                                        &mdash; {item.pengajar?.nama_lengkap || 'Pengajar DTP'}
                                                    </span>
                                                    <span
                                                        className={`font-sans text-[10px] font-bold px-2 py-0.5 rounded-full border whitespace-nowrap shrink-0 ${
                                                            formatEvaluationOrigin(
                                                                item.pengajar?.role,
                                                                item.sesi?.tanggal_sesi || item.created_at
                                                            ).pillClass
                                                        }`}
                                                    >
                                                        {
                                                            formatEvaluationOrigin(
                                                                item.pengajar?.role,
                                                                item.sesi?.tanggal_sesi || item.created_at
                                                            ).label
                                                        }
                                                    </span>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </Modal>
                    </section>

                    {/* Kolom Kanan (5/12): Mini Portofolio & Radar Lomba (Tanpa Border Hitam) */}
                    <div className="lg:col-span-5 space-y-3.5">
                        {/* Kartu Portofolio Saya */}
                        <div className="p-3.5 rounded-2xl bg-white shadow-sm hover:shadow-md transition-all">
                            <div className="flex items-center justify-between gap-3">
                                <div className="flex items-center gap-3 min-w-0">
                                    <div className="relative w-12 h-12 rounded-xl overflow-hidden bg-neutral-100 shrink-0 flex items-center justify-center">
                                        {firstProjectImage ? (
                                            <Image
                                                src={firstProjectImage}
                                                alt="Portofolio"
                                                fill
                                                className="object-cover"
                                            />
                                        ) : (
                                            <ImageIcon className="w-5 h-5 text-neutral-400" aria-hidden="true" />
                                        )}
                                    </div>
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-2">
                                            <span className="text-[10px] uppercase font-mono font-bold tracking-wider text-neutral-400 block">
                                                Portofolio ({myProjects.length})
                                            </span>
                                            {myProjects.length > 0 && (
                                                <span className="inline-flex items-center gap-0.5 text-[10px] text-rose-600 font-mono font-bold">
                                                    <Heart className="w-3 h-3 fill-rose-500 text-rose-500" aria-hidden="true" />
                                                    {totalLikes}
                                                </span>
                                            )}
                                        </div>
                                        <h4 className="font-bold text-xs sm:text-sm text-neutral-900 truncate mt-0.5">
                                            {myProjects.length > 0 ? myProjects[0].title : 'Belum Ada Karya'}
                                        </h4>
                                        <p className="text-[11px] text-neutral-500 truncate mt-0.5">
                                            {myProjects.length > 0 ? 'Karya terbit di galeri' : 'Unggah karya mandiri Anda'}
                                        </p>
                                    </div>
                                </div>
                                <Link
                                    href="/portfolio"
                                    className="h-8 px-2.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 font-semibold text-neutral-800 hover:text-[#D6001C] transition-colors shrink-0 inline-flex items-center gap-0.5 cursor-pointer text-xs"
                                >
                                    <span>Kelola</span>
                                    <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                                </Link>
                            </div>
                        </div>

                        {/* Kartu Radar Kompetisi (Sesuai Bidang) */}
                        <div className="p-3.5 rounded-2xl bg-white shadow-sm hover:shadow-md transition-all">
                            <div className="flex items-center justify-between gap-3">
                                <div className="flex items-center gap-3 min-w-0">
                                    <div className="w-12 h-12 rounded-xl bg-neutral-100 border border-neutral-200 flex items-center justify-center shrink-0">
                                        <Trophy className="w-5 h-5 text-amber-600" aria-hidden="true" />
                                    </div>
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                            <span className="text-[11px] uppercase font-mono font-bold tracking-wider text-neutral-500 block">
                                                Radar Kompetisi
                                            </span>
                                            {topCompetition?.isRelevantBidang && (
                                                <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-white border border-neutral-300 text-neutral-700">
                                                    Sesuai Bidang
                                                </span>
                                            )}
                                        </div>
                                        <h4 className="font-bold text-xs sm:text-sm text-neutral-900 truncate mt-0.5">
                                            {topCompetition?.title || 'Kompetisi Kejuruan'}
                                        </h4>
                                        <p className="text-xs text-neutral-500 truncate mt-0.5 font-mono">
                                            {topCompetition ? `Tingkat ${topCompetition.level || 'Nasional'} • Batas: ${topCompetition.deadline || 'Segera'}` : 'Peluang prestasi siswa'}
                                        </p>
                                    </div>
                                </div>
                                <Link
                                    href={topCompetition ? `/competition/${topCompetition.id}` : '/competition'}
                                    className="h-9 sm:h-8 px-3 rounded-lg bg-neutral-100 hover:bg-neutral-200 font-semibold text-neutral-800 hover:text-[#D6001C] transition-colors shrink-0 inline-flex items-center gap-0.5 cursor-pointer text-xs"
                                >
                                    <span>Syarat</span>
                                    <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                                </Link>
                            </div>
                        </div>

                        {/* Kartu Ringkasan Prestasi Siswa */}
                        <div className="p-3.5 rounded-2xl bg-white shadow-sm hover:shadow-md transition-all">
                            <div className="flex items-center justify-between gap-3">
                                <div className="flex items-center gap-3 min-w-0">
                                    <div className="w-12 h-12 rounded-xl bg-neutral-100 border border-neutral-200 flex items-center justify-center shrink-0">
                                        <Award className="w-5 h-5 text-[#D6001C]" aria-hidden="true" />
                                    </div>
                                    <div className="min-w-0">
                                        <span className="text-[11px] uppercase font-mono font-bold tracking-wider text-neutral-500 block">
                                            Prestasi ({myPrestasi.length})
                                        </span>
                                        <h4 className="font-bold text-xs sm:text-sm text-neutral-900 truncate mt-0.5">
                                            {myPrestasi.length > 0
                                                ? myPrestasi[0].nama_lomba || myPrestasi[0].nama_lomba_kustom || 'Prestasi Kejuaraan'
                                                : 'Belum Ada Prestasi'}
                                        </h4>
                                        <p className="text-xs text-neutral-500 truncate mt-0.5">
                                            {myPrestasi.length > 0
                                                ? `${myPrestasi[0].capaian_prestasi || myPrestasi[0].capaian || 'Juara'} • ${myPrestasi[0].tingkat_lomba || myPrestasi[0].tingkat || 'Nasional'}`
                                                : 'Catat prestasi kejuaraan Anda'}
                                        </p>
                                    </div>
                                </div>
                                <Link
                                    href="/prestasi"
                                    className="h-9 sm:h-8 px-3 rounded-lg bg-neutral-100 hover:bg-neutral-200 font-semibold text-neutral-800 hover:text-[#D6001C] transition-colors shrink-0 inline-flex items-center gap-0.5 cursor-pointer text-xs"
                                >
                                    <span>Lihat</span>
                                    <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                                </Link>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};
