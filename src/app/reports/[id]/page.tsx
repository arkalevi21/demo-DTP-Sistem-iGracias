'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import {
    ArrowLeft,
    Download,
    Search,
    Loader2,
    ExternalLink,
    ChevronRight,
    Printer
} from 'lucide-react';
import clsx from 'clsx';
import { studentService } from '@/services/studentService';
import { subjectService } from '@/services/subjectService';
import { materialService } from '@/services/materialService';
import { Student, SubjectDTO, Material } from '@/types';
import { EmptyState } from '@/components/ui/EmptyState';
import { Button } from '@/components/ui/Button';
import { getSafeAvatarUrl } from '@/utils/imageHelper';
import { getStorageUrl } from '@/services/apiClient';
import { downloadCsv } from '@/utils/csvExport';
import { downloadExcel } from '@/utils/excelExport';

export default function SubjectReportDetailPage() {
    const params = useParams();
    const router = useRouter();
    const subjectId = params.id as string;

    const [subject, setSubject] = useState<SubjectDTO | null>(null);
    const [allStudents, setAllStudents] = useState<Student[]>([]);
    const [allMaterials, setAllMaterials] = useState<Material[]>([]);
    const [isLoading, setIsLoading] = useState(true);

    const [activeTab, setActiveTab] = useState<'summary' | 'students' | 'materials'>('summary');
    const [studentSearch, setStudentSearch] = useState('');
    const [studentFilter, setStudentFilter] = useState<'all' | 'fast' | 'middle' | 'slow'>('all');

    useEffect(() => {
        let isMounted = true;
        Promise.all([
            subjectService.getById(subjectId).catch(() => null),
            studentService.getAll().catch(() => []),
            materialService.getAll().catch(() => []),
            subjectService.getAll().catch(() => [])
        ]).then(([sbDetail, stList, matList, allSb]) => {
            if (isMounted) {
                const foundSubject = sbDetail || allSb.find((s) => s.id === subjectId) || null;
                setSubject(foundSubject);

                const onlyStudents = stList.filter(
                    (s) => !s.role || s.role === 'student' || (s.role as string) === 'siswa'
                );
                setAllStudents(onlyStudents);
                setAllMaterials(matList);
                setIsLoading(false);
            }
        });

        return () => {
            isMounted = false;
        };
    }, [subjectId]);

    if (isLoading) {
        return (
            <div className="max-w-6xl mx-auto py-24 flex flex-col items-center justify-center gap-3">
                <Loader2 className="w-8 h-8 text-neutral-400 animate-spin stroke-[1.8]" />
                <p className="text-xs text-neutral-500 font-medium">Memuat data laporan bidang...</p>
            </div>
        );
    }

    if (!subject) {
        return (
            <div className="max-w-4xl mx-auto py-16 text-center space-y-4">
                <EmptyState
                    title="Bidang Keahlian Tidak Ditemukan"
                    description="Bidang tidak ditemukan."
                />
                <Button
                    variant="secondary"
                    onClick={() => router.push('/reports')}
                    leftIcon={<ArrowLeft className="h-4 w-4" />}
                >
                    Kembali ke Laporan
                </Button>
            </div>
        );
    }

    // Data per bidang
    const subjectStudents = allStudents.filter((s) => s.bidang_id === subject.id);
    const subjectMaterials = allMaterials.filter((m) => m.bidang_id === subject.id);

    const totalStudents = subjectStudents.length;
    const subjectStudentsWithAtt = subjectStudents.filter((s) => s.attendance !== null && s.attendance !== undefined);
    const avgAttendance =
        subjectStudentsWithAtt.length > 0
            ? Math.round(
                  subjectStudentsWithAtt.reduce((acc, curr) => acc + (curr.attendance as number), 0) /
                      subjectStudentsWithAtt.length
              )
            : null;

    const fastCount = subjectStudents.filter((s) => s.kategori_mapping === 'fast').length;
    const middleCount = subjectStudents.filter((s) => s.kategori_mapping === 'middle').length;
    const slowCount = subjectStudents.filter((s) => s.kategori_mapping === 'slow').length;

    const fastPercent = totalStudents > 0 ? Math.round((fastCount / totalStudents) * 100) : 0;
    const middlePercent = totalStudents > 0 ? Math.round((middleCount / totalStudents) * 100) : 0;
    const slowPercent = totalStudents > 0 ? Math.round((slowCount / totalStudents) * 100) : 0;

    // Indeks Kesiapan Industri (0 - 100)
    const moduleCoverage = Math.min(100, Math.round((subjectMaterials.length / 4) * 100));
    const readinessScore =
        totalStudents > 0
            ? Math.min(
                  100,
                  Math.round(
                      (avgAttendance ?? 0) * 0.4 + fastPercent * 0.4 + moduleCoverage * 0.2
                  )
              )
            : 0;

    const readinessTier =
        readinessScore >= 80
            ? 'Siap Industri'
            : readinessScore >= 60
            ? 'Sesuai Target'
            : 'Dalam Penguatan';

    // Filter siswa di Tab Siswa
    const filteredStudents = subjectStudents.filter((st) => {
        const query = studentSearch.toLowerCase();
        const matchesQuery =
            (st.name || '').toLowerCase().includes(query) ||
            (st.nama_lengkap || '').toLowerCase().includes(query) ||
            (st.username || '').toLowerCase().includes(query) ||
            (st.identifier || '').toLowerCase().includes(query);

        if (!matchesQuery) return false;
        if (studentFilter === 'all') return true;
        return st.kategori_mapping === studentFilter;
    });

    const buildReportDetailExportPayload = () => {
        const headers = ['Nama Siswa', 'Username', 'Nomor Induk', 'Kelas', 'Bidang Keahlian', 'Kategori Pemetaan', 'Persentase Presensi'];
        const rows = filteredStudents.map((st) => [
            st.nama_lengkap || st.name || 'Siswa DTP',
            st.username || '-',
            st.identifier || '-',
            st.class || '-',
            subject.name,
            st.kategori_mapping === 'fast'
                ? 'Melampaui Target'
                : st.kategori_mapping === 'middle'
                ? 'Sesuai Target'
                : st.kategori_mapping === 'slow'
                ? 'Perlu Pendampingan'
                : 'Belum Dinilai',
            st.attendance !== null && st.attendance !== undefined ? `${st.attendance}%` : '-',
        ]);
        const slug = (subject.code || subject.name || 'bidang').toLowerCase().replace(/[^a-z0-9]+/g, '_');
        return { headers, rows, slug };
    };

    const handleExportCSV = () => {
        const { headers, rows, slug } = buildReportDetailExportPayload();
        downloadCsv(`laporan_bidang_${slug}.csv`, headers, rows);
    };

    const handleExportExcel = async () => {
        const { headers, rows, slug } = buildReportDetailExportPayload();
        await downloadExcel(`laporan_bidang_${slug}.xlsx`, headers, rows, subject.name || 'Detail Bidang');
    };

    return (
        <div className="w-full space-y-4 sm:space-y-5 pb-16">
            {/* HEADER: Title, Subject Code & Actions sejajar di Mobile & Desktop */}
            <div className="space-y-1.5 pt-0.5 md:pt-1">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2 min-w-0">
                        <Link
                            href="/reports"
                            className="hidden md:inline-flex items-center gap-1 text-xs font-semibold text-neutral-500 hover:text-neutral-900 transition-colors shrink-0"
                            title="Kembali ke Laporan Bidang"
                        >
                            <ArrowLeft className="h-3.5 w-3.5" />
                            <span>Laporan</span>
                        </Link>
                        <span className="hidden md:inline text-neutral-300 shrink-0">/</span>
                        <span className="font-mono text-xs font-bold text-neutral-700 bg-neutral-100 px-2 sm:px-2.5 py-1 rounded border border-neutral-200 shrink-0">
                            {subject.code || 'BD'}
                        </span>
                        <h1 className="text-lg sm:text-2xl font-black text-neutral-900 tracking-tight truncate">
                            {subject.name}
                        </h1>
                    </div>

                    <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                        <button
                            type="button"
                            onClick={handleExportExcel}
                            disabled={filteredStudents.length === 0}
                            className="px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-50 text-xs font-medium text-neutral-800 inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
                            title="Unduh Data Siswa Bidang (.XLSX)"
                        >
                            <Download className="h-3.5 w-3.5 text-neutral-600" />
                            <span>.xlsx</span>
                        </button>
                        <button
                            type="button"
                            onClick={handleExportCSV}
                            disabled={filteredStudents.length === 0}
                            className="px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-50 text-xs font-medium text-neutral-600 inline-flex items-center gap-1 transition-colors disabled:opacity-50 cursor-pointer"
                            title="Unduh Data Siswa Bidang (.CSV)"
                        >
                            <span>.csv</span>
                        </button>

                        <button
                            type="button"
                            onClick={() => window.print()}
                            className="px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-50 text-xs font-medium text-neutral-600 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                            <Printer className="h-3.5 w-3.5 text-neutral-400" />
                            <span>Cetak</span>
                        </button>
                    </div>
                </div>

                <div className="flex items-center gap-2 text-xs text-neutral-500">
                    <span>Kesiapan:</span>
                    <span className="font-mono font-bold text-neutral-900">{readinessScore}/100</span>
                    <span className="text-neutral-300">•</span>
                    <span className="font-medium text-neutral-700">{readinessTier}</span>
                </div>
            </div>

            {/* KPI STATS: Clean & Compact */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
                <div className="p-2.5 sm:p-3.5 rounded-xl border border-neutral-200/90 bg-white shadow-2xs">
                    <span className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider block">Siswa</span>
                    <p className="text-lg sm:text-xl font-black font-mono text-neutral-900 mt-0.5">{totalStudents}</p>
                </div>

                <div className="p-2.5 sm:p-3.5 rounded-xl border border-neutral-200/90 bg-white shadow-2xs">
                    <span className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider block">Presensi</span>
                    <p className={clsx(
                        "text-lg sm:text-xl font-black font-mono mt-0.5",
                        avgAttendance !== null
                            ? avgAttendance >= 90
                                ? "text-emerald-700"
                                : avgAttendance >= 75
                                ? "text-neutral-900"
                                : "text-red-700"
                            : "text-neutral-500 font-normal"
                    )}>
                        {avgAttendance !== null ? `${avgAttendance}%` : '—'}
                    </p>
                </div>

                <div className="p-2.5 sm:p-3.5 rounded-xl border border-neutral-200/90 bg-white shadow-2xs">
                    <span className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider block">Progres Cepat</span>
                    <p className="text-lg sm:text-xl font-black font-mono text-neutral-900 mt-0.5">
                        {fastCount} <span className="text-xs font-normal text-neutral-500 font-sans">({fastPercent}%)</span>
                    </p>
                </div>

                <div className="p-2.5 sm:p-3.5 rounded-xl border border-neutral-200/90 bg-white shadow-2xs">
                    <span className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider block">Modul Ajar</span>
                    <p className="text-lg sm:text-xl font-black font-mono text-neutral-900 mt-0.5">{subjectMaterials.length}</p>
                </div>
            </div>

            {/* TABS */}
            <div className="border-b border-neutral-200 flex items-center gap-1 overflow-x-auto no-scrollbar">
                <button
                    type="button"
                    onClick={() => setActiveTab('summary')}
                    className={clsx(
                        "px-3 sm:px-3.5 py-2 text-xs font-semibold rounded-t-lg border-b-2 transition-colors cursor-pointer shrink-0",
                        activeTab === 'summary'
                            ? "border-[#D6001C] text-[#D6001C] font-bold"
                            : "border-transparent text-neutral-500 hover:text-neutral-900"
                    )}
                >
                    Ringkasan &amp; Evaluasi
                </button>
                <button
                    type="button"
                    onClick={() => setActiveTab('students')}
                    className={clsx(
                        "px-3 sm:px-3.5 py-2 text-xs font-semibold rounded-t-lg border-b-2 transition-colors cursor-pointer shrink-0",
                        activeTab === 'students'
                            ? "border-[#D6001C] text-[#D6001C] font-bold"
                            : "border-transparent text-neutral-500 hover:text-neutral-900"
                    )}
                >
                    Siswa ({totalStudents})
                </button>
                <button
                    type="button"
                    onClick={() => setActiveTab('materials')}
                    className={clsx(
                        "px-3 sm:px-3.5 py-2 text-xs font-semibold rounded-t-lg border-b-2 transition-colors cursor-pointer shrink-0",
                        activeTab === 'materials'
                            ? "border-[#D6001C] text-[#D6001C] font-bold"
                            : "border-transparent text-neutral-500 hover:text-neutral-900"
                    )}
                >
                    Modul ({subjectMaterials.length})
                </button>
            </div>

            {/* TAB CONTENT 1: RINGKASAN */}
            {activeTab === 'summary' && (
                <div className="space-y-4">
                    {/* CARD 1: KOMPOSISI TALENTA & BAR */}
                    <div className="bg-white p-4 sm:p-5 rounded-2xl border border-neutral-200/90 shadow-2xs space-y-3.5">
                        <div className="flex items-center justify-between">
                            <h2 className="text-xs font-bold text-neutral-900 uppercase tracking-wider">
                                Distribusi Pemetaan Talenta
                            </h2>
                            <span className="text-[11px] font-mono text-neutral-500">
                                Total {totalStudents} Siswa
                            </span>
                        </div>

                        {/* Segmented Stacked Bar */}
                        <div className="w-full h-2 rounded-full bg-neutral-100 overflow-hidden flex border border-neutral-200">
                            {fastPercent > 0 && (
                                <div
                                    style={{ width: `${fastPercent}%` }}
                                    className="bg-emerald-500 transition-all duration-300"
                                    title={`Melampaui Target: ${fastCount} siswa`}
                                />
                            )}
                            {middlePercent > 0 && (
                                <div
                                    style={{ width: `${middlePercent}%` }}
                                    className="bg-neutral-700 transition-all duration-300"
                                    title={`Sesuai Target: ${middleCount} siswa`}
                                />
                            )}
                            {slowPercent > 0 && (
                                <div
                                    style={{ width: `${slowPercent}%` }}
                                    className="bg-[#D6001C] transition-all duration-300"
                                    title={`Perlu Pendampingan: ${slowCount} siswa`}
                                />
                            )}
                            {totalStudents === 0 && <div className="w-full bg-neutral-200" />}
                        </div>

                        {/* 3 Interactive Stat Buttons */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                            <button
                                type="button"
                                onClick={() => {
                                    setStudentFilter('fast');
                                    setActiveTab('students');
                                }}
                                className="p-3 rounded-xl border border-neutral-200/80 bg-neutral-50/50 hover:bg-neutral-100/70 text-left transition-colors flex items-center justify-between cursor-pointer"
                            >
                                <div className="flex items-center gap-2">
                                    <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                                    <span className="text-xs font-semibold text-neutral-700">Melampaui Target</span>
                                </div>
                                <div className="font-mono text-xs font-bold text-neutral-900">
                                    {fastCount} <span className="text-[11px] text-neutral-500 font-normal">({fastPercent}%)</span>
                                </div>
                            </button>

                            <button
                                type="button"
                                onClick={() => {
                                    setStudentFilter('middle');
                                    setActiveTab('students');
                                }}
                                className="p-3 rounded-xl border border-neutral-200/80 bg-neutral-50/50 hover:bg-neutral-100/70 text-left transition-colors flex items-center justify-between cursor-pointer"
                            >
                                <div className="flex items-center gap-2">
                                    <span className="w-2 h-2 rounded-full bg-neutral-700 shrink-0" />
                                    <span className="text-xs font-semibold text-neutral-700">Sesuai Target</span>
                                </div>
                                <div className="font-mono text-xs font-bold text-neutral-900">
                                    {middleCount} <span className="text-[11px] text-neutral-500 font-normal">({middlePercent}%)</span>
                                </div>
                            </button>

                            <button
                                type="button"
                                onClick={() => {
                                    setStudentFilter('slow');
                                    setActiveTab('students');
                                }}
                                className="p-3 rounded-xl border border-neutral-200/80 bg-neutral-50/50 hover:bg-neutral-100/70 text-left transition-colors flex items-center justify-between cursor-pointer"
                            >
                                <div className="flex items-center gap-2">
                                    <span className="w-2 h-2 rounded-full bg-[#D6001C] shrink-0" />
                                    <span className="text-xs font-semibold text-neutral-700">Perlu Pendampingan</span>
                                </div>
                                <div className="font-mono text-xs font-bold text-neutral-900">
                                    {slowCount} <span className="text-[11px] text-neutral-500 font-normal">({slowPercent}%)</span>
                                </div>
                            </button>
                        </div>
                    </div>

                    {/* CARD 2: STATUS & REKOMENDASI TINDAK LANJUT */}
                    <div className="bg-white p-4 sm:p-5 rounded-2xl border border-neutral-200/90 shadow-2xs space-y-3">
                        <h2 className="text-xs font-bold text-neutral-900 uppercase tracking-wider">
                            Status &amp; Tindak Lanjut
                        </h2>

                        <div className="divide-y divide-neutral-100 text-xs">
                            {/* Row 1: Pendampingan / Intervensi */}
                            <div className="py-2.5 flex items-center justify-between gap-3">
                                <span className="text-neutral-700">
                                    {slowCount > 0
                                        ? `${slowCount} siswa memerlukan asistensi materi remedial`
                                        : 'Semua siswa memenuhi target capaian materi'}
                                </span>
                                <span className="font-mono text-neutral-400 shrink-0">
                                    {slowCount > 0 ? `${slowCount} Siswa` : 'Tuntas'}
                                </span>
                            </div>

                            {/* Row 2: Penyaluran Industri */}
                            <div className="py-2.5 flex items-center justify-between gap-3">
                                <span className="text-neutral-700">
                                    {fastCount > 0
                                        ? `${fastCount} siswa memenuhi kualifikasi siap magang industri`
                                        : 'Belum ada siswa berkategori siap magang'}
                                </span>
                                <span className="font-mono text-neutral-400 shrink-0">
                                    {fastCount > 0 ? `${fastCount} Siswa` : '-'}
                                </span>
                            </div>

                            {/* Row 3: Modul Silabus */}
                            <div className="py-2.5 flex items-center justify-between gap-3">
                                <span className="text-neutral-700">
                                    {subjectMaterials.length > 0
                                        ? `${subjectMaterials.length} modul pembelajaran telah diterbitkan`
                                        : 'Modul ajar belum diunggah'}
                                </span>
                                <span className="font-mono text-neutral-400 shrink-0">
                                    {subjectMaterials.length} Modul
                                </span>
                            </div>

                            {/* Row 4: Presensi */}
                            <div className="py-2.5 flex items-center justify-between gap-3">
                                <span className="text-neutral-700">
                                    Tingkat kehadiran siswa
                                </span>
                                <span className={clsx(
                                    "font-mono font-bold shrink-0",
                                    avgAttendance !== null
                                        ? avgAttendance >= 90
                                            ? "text-emerald-700"
                                            : avgAttendance >= 75
                                            ? "text-neutral-900"
                                            : "text-red-700"
                                        : "text-neutral-400 font-normal"
                                )}>
                                    {avgAttendance !== null ? `${avgAttendance}%` : '—'}
                                </span>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* TAB CONTENT 2: DAFTAR SISWA */}
            {activeTab === 'students' && (
                <div className="space-y-3">
                    {/* Search & Filter */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div className="relative w-full sm:w-64">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-400 pointer-events-none" />
                            <input
                                type="text"
                                placeholder="Cari nama siswa..."
                                value={studentSearch}
                                onChange={(e) => setStudentSearch(e.target.value)}
                                className="w-full h-9 sm:h-8 pl-8 pr-3 bg-white border border-neutral-200/90 rounded-lg text-base sm:text-xs text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:border-neutral-900 transition-colors"
                            />
                        </div>

                        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-1 sm:pb-0 text-xs">
                            <button
                                type="button"
                                onClick={() => setStudentFilter('all')}
                                className={clsx(
                                    "px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0",
                                    studentFilter === 'all'
                                        ? "bg-neutral-900 text-white"
                                        : "bg-neutral-100 text-neutral-600 hover:bg-neutral-200"
                                )}
                            >
                                Semua ({subjectStudents.length})
                            </button>
                            <button
                                type="button"
                                onClick={() => setStudentFilter('fast')}
                                className={clsx(
                                    "px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0",
                                    studentFilter === 'fast'
                                        ? "bg-neutral-900 text-white"
                                        : "bg-neutral-100 text-neutral-600 hover:bg-neutral-200"
                                )}
                            >
                                Melampaui Target ({fastCount})
                            </button>
                            <button
                                type="button"
                                onClick={() => setStudentFilter('middle')}
                                className={clsx(
                                    "px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0",
                                    studentFilter === 'middle'
                                        ? "bg-neutral-900 text-white"
                                        : "bg-neutral-100 text-neutral-600 hover:bg-neutral-200"
                                )}
                            >
                                Sesuai Target ({middleCount})
                            </button>
                            <button
                                type="button"
                                onClick={() => setStudentFilter('slow')}
                                className={clsx(
                                    "px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0",
                                    studentFilter === 'slow'
                                        ? "bg-neutral-900 text-white"
                                        : "bg-neutral-100 text-neutral-600 hover:bg-neutral-200"
                                )}
                            >
                                Perlu Pendampingan ({slowCount})
                            </button>
                        </div>
                    </div>

                    {/* Table Siswa */}
                    {filteredStudents.length > 0 ? (
                        <div className="bg-white rounded-xl border border-neutral-200/90 shadow-2xs divide-y divide-neutral-100 overflow-hidden">
                            {filteredStudents.map((st) => (
                                <div
                                    key={st.id}
                                    className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 hover:bg-neutral-50/60 transition-colors"
                                >
                                    <div className="flex items-center gap-3 min-w-0 flex-1">
                                        <div className="relative h-8 w-8 rounded-full overflow-hidden bg-neutral-100 border border-neutral-200 shrink-0">
                                            <Image
                                                src={getSafeAvatarUrl(st.avatar, st.name)}
                                                alt={st.name}
                                                fill
                                                className="object-cover"
                                            />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <p className="text-xs font-bold text-neutral-900 truncate">
                                                {st.nama_lengkap || st.name}
                                            </p>
                                            <p className="text-[11px] text-neutral-500 font-mono truncate">
                                                {st.class || 'XI DTP'} • @{st.username || st.identifier || '-'}
                                            </p>
                                        </div>
                                    </div>

                                    <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pl-11 sm:pl-0">
                                        <span className="text-xs font-medium text-neutral-600">
                                            {st.kategori_mapping === 'fast'
                                                ? 'Melampaui Target'
                                                : st.kategori_mapping === 'middle'
                                                ? 'Sesuai Target'
                                                : st.kategori_mapping === 'slow'
                                                ? 'Perlu Pendampingan'
                                                : '-'}
                                        </span>

                                        <span className={clsx(
                                            "font-mono text-xs font-semibold px-2 py-0.5 rounded border",
                                            st.attendance !== null && st.attendance !== undefined
                                                ? st.attendance >= 90
                                                    ? "bg-white text-emerald-700 border-emerald-300"
                                                    : st.attendance >= 75
                                                    ? "bg-neutral-100 text-neutral-700 border-neutral-200"
                                                    : "bg-white text-[#D6001C] border-red-300"
                                                : "bg-neutral-50 text-neutral-400 border-neutral-200"
                                        )}>
                                            {st.attendance !== null && st.attendance !== undefined ? `${st.attendance}%` : '—'}
                                        </span>

                                        <Link
                                            href={`/students/${st.id}`}
                                            className="p-1 text-neutral-400 hover:text-neutral-900 transition-colors"
                                            title="Lihat Profil"
                                        >
                                            <ExternalLink className="h-3.5 w-3.5" />
                                        </Link>
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div className="bg-white p-8 rounded-xl border border-neutral-200/90 text-center">
                            <p className="text-xs text-neutral-500">Tidak ada siswa yang sesuai.</p>
                        </div>
                    )}
                </div>
            )}

            {/* TAB CONTENT 3: MODUL */}
            {activeTab === 'materials' && (
                <div className="space-y-3">
                    {subjectMaterials.length > 0 ? (
                        <div className="bg-white rounded-xl border border-neutral-200/90 shadow-2xs divide-y divide-neutral-100 overflow-hidden">
                            {subjectMaterials.map((mat) => (
                                <div
                                    key={mat.id}
                                    className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 hover:bg-neutral-50/60 transition-colors"
                                >
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-2 mb-0.5">
                                            <span className="font-mono text-[10px] font-semibold text-neutral-500 uppercase">
                                                {mat.type === 'Industrial' ? 'Industri' : 'Internal'}
                                            </span>
                                            <span className="text-neutral-300">•</span>
                                            <span className="text-[10px] text-neutral-400 font-mono">
                                                {mat.date}
                                            </span>
                                        </div>
                                        <p className="text-xs font-bold text-neutral-900 truncate">
                                            {mat.title}
                                        </p>
                                        <p className="text-[10px] text-neutral-400 mt-0.5 truncate">
                                            Pengajar: {mat.teacherName || '-'}
                                        </p>
                                    </div>

                                    <div className="flex items-center gap-2 shrink-0">
                                        {mat.contentUrl && (
                                            <a
                                                href={getStorageUrl(mat.contentUrl)}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="px-2.5 py-1 rounded-md text-xs font-medium border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-700 inline-flex items-center gap-1 transition-colors"
                                            >
                                                <Download className="h-3 w-3 text-neutral-400" />
                                                Unduh
                                            </a>
                                        )}
                                        <Link
                                            href={`/materials/${mat.id}`}
                                            className="px-2.5 py-1 rounded-md text-xs font-medium bg-neutral-900 text-white hover:bg-neutral-800 inline-flex items-center gap-1 transition-colors"
                                        >
                                            Detail
                                            <ChevronRight className="h-3 w-3" />
                                        </Link>
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div className="bg-white p-8 rounded-xl border border-neutral-200/90 text-center">
                            <p className="text-xs text-neutral-500">Belum ada modul ajar.</p>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
