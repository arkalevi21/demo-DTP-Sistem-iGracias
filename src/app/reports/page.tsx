'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import {
    BookOpen,
    Users,
    TrendingUp,
    Search,
    FileText,
    ChevronRight,
    Download,
} from 'lucide-react';
import clsx from 'clsx';
import Link from 'next/link';
import { studentService } from '@/services/studentService';
import { subjectService } from '@/services/subjectService';
import { materialService } from '@/services/materialService';
import { journalService } from '@/services/journalService';
import { Student, SubjectDTO, Material, JournalEntry } from '@/types';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingState } from '@/components/ui/LoadingState';
import { Button } from '@/components/ui/Button';
import { downloadCsv } from '@/utils/csvExport';
import { downloadExcel } from '@/utils/excelExport';
import { groupBidangExportSections } from '@/utils/dtpDocxExports';
import { downloadNilaiDocx } from '@/utils/dtpWordExport';
import {
    extractMonthOptionsFromDates,
    formatYearMonthLabel,
    getCurrentSemesterLabel,
    matchesYearMonth,
} from '@/utils/dateHelpers';

export default function ReportsPage() {
    const router = useRouter();
    const [subjects, setSubjects] = useState<SubjectDTO[]>([]);
    const [students, setStudents] = useState<Student[]>([]);
    const [materials, setMaterials] = useState<Material[]>([]);
    const [journals, setJournals] = useState<JournalEntry[]>([]);
    const [selectedPeriod, setSelectedPeriod] = useState<string>('all');
    const [searchTerm, setSearchTerm] = useState('');
    const [isLoading, setIsLoading] = useState(true);
    const skipInitialPeriodFetchRef = useRef(true);

    useEffect(() => {
        let isMounted = true;
        Promise.all([
            subjectService.getAll().catch(() => []),
            studentService.getAll().catch(() => []),
            materialService.getAll().catch(() => []),
            journalService.getAll().catch(() => []),
        ]).then(([sbList, stList, matList, journalList]) => {
            if (isMounted) {
                setSubjects(sbList);
                const onlyStudents = stList.filter(
                    (s) => !s.role || s.role === 'student' || (s.role as string) === 'siswa'
                );
                setStudents(onlyStudents);
                setMaterials(matList);
                setJournals(journalList || []);
                setIsLoading(false);
            }
        });
        return () => {
            isMounted = false;
        };
    }, []);

    useEffect(() => {
        if (isLoading) return;
        if (skipInitialPeriodFetchRef.current) {
            skipInitialPeriodFetchRef.current = false;
            return;
        }
        let isMounted = true;
        studentService
            .getAll({ bulan: selectedPeriod !== 'all' ? selectedPeriod : undefined })
            .then((stList) => {
                if (!isMounted) return;
                const onlyStudents = stList.filter(
                    (s) => !s.role || s.role === 'student' || (s.role as string) === 'siswa'
                );
                setStudents(onlyStudents);
            })
            .catch(() => {});
        return () => {
            isMounted = false;
        };
    }, [selectedPeriod, isLoading]);

    const periodOptions = useMemo(() => {
        const dates = [
            ...journals.map((j) => j.waktu_mulai || j.date),
            ...materials.map((m) => m.tanggal_sesi || m.date),
        ];
        return extractMonthOptionsFromDates(dates);
    }, [journals, materials]);

    const filteredMaterialsByPeriod = useMemo(() => {
        if (selectedPeriod === 'all') return materials;
        return materials.filter((m) => matchesYearMonth(m.tanggal_sesi || m.date, selectedPeriod));
    }, [materials, selectedPeriod]);

    const filteredSubjects = subjects.filter((sub) => {
        const query = searchTerm.toLowerCase();
        return (
            (sub.name || '').toLowerCase().includes(query) ||
            (sub.code || '').toLowerCase().includes(query) ||
            (sub.description || '').toLowerCase().includes(query)
        );
    });

    const totalSubjects = subjects.length;
    const studentsInSubjects = students.filter((s) => s.bidang_id).length;
    const studentsWithAtt = students.filter((s) => s.attendance !== null && s.attendance !== undefined);
    const globalAvgAttendance =
        studentsWithAtt.length > 0
            ? Math.round(
                  studentsWithAtt.reduce((acc, curr) => acc + (curr.attendance as number), 0) /
                      studentsWithAtt.length
              )
            : null;
    const totalMaterials = filteredMaterialsByPeriod.length;

    const getSubjectStudents = (subjectId: string) => {
        return students.filter((s) => s.bidang_id === subjectId);
    };

    const getSubjectMaterials = (subjectId: string) => {
        return filteredMaterialsByPeriod.filter((m) => m.bidang_id === subjectId);
    };

    const handleNavigateDetail = (subjectId: string) => {
        router.push(`/reports/${subjectId}`);
    };

    const buildReportExportPayload = () => {
        const headers = [
            'Kode Bidang',
            'Nama Bidang',
            'Total Siswa',
            'Modul Ajar',
            'Rata-rata Presensi (%)',
            'Melampaui Target',
            'Sesuai Target',
            'Perlu Pendampingan',
            'Belum Dinilai',
        ];
        const rows = filteredSubjects.map((sub) => {
            const subStudents = getSubjectStudents(sub.id);
            const subMaterials = getSubjectMaterials(sub.id);
            const subStudentsWithAtt = subStudents.filter(
                (s) => s.attendance !== null && s.attendance !== undefined
            );
            const subAvgAtt =
                subStudentsWithAtt.length > 0
                    ? `${Math.round(
                          subStudentsWithAtt.reduce((acc, curr) => acc + (curr.attendance as number), 0) /
                              subStudentsWithAtt.length
                      )}%`
                    : '-';
            const fast = subStudents.filter((s) => s.kategori_mapping === 'fast').length;
            const mid = subStudents.filter((s) => s.kategori_mapping === 'middle').length;
            const slow = subStudents.filter((s) => s.kategori_mapping === 'slow').length;
            const unmapped = Math.max(0, subStudents.length - fast - mid - slow);

            return [
                sub.code || 'BD',
                sub.name,
                subStudents.length,
                subMaterials.length,
                subAvgAtt,
                fast,
                mid,
                slow,
                unmapped,
            ];
        });
        return { headers, rows };
    };

    const handleExportCSV = () => {
        const { headers, rows } = buildReportExportPayload();
        downloadCsv('rekap_laporan_bidang_dtp.csv', headers, rows);
    };

    const handleExportExcel = async () => {
        const { headers, rows } = buildReportExportPayload();
        await downloadExcel('rekap_laporan_bidang_dtp.xlsx', headers, rows, 'Laporan Bidang');
    };

    const handleExportNilaiDocx = async () => {
        const filteredJournals =
            selectedPeriod === 'all'
                ? journals
                : journals.filter((j) => matchesYearMonth(j.waktu_mulai || j.date, selectedPeriod));

        const sections = groupBidangExportSections({
            subjects: filteredSubjects,
            students,
            journals: filteredJournals,
        });
        if (sections.length === 0) return;

        const periodSuffix = selectedPeriod !== 'all' ? `_${selectedPeriod}` : '_lengkap';
        const periodeLabel =
            selectedPeriod === 'all'
                ? `Akumulasi Semua Bulan (${getCurrentSemesterLabel()})`
                : `Periode: ${formatYearMonthLabel(selectedPeriod)}`;

        await downloadNilaiDocx(`daftar_nilai_dtp${periodSuffix}.docx`, {
            sections,
            periodeLabel,
        });
    };

    if (isLoading) {
        return (
            <div className="max-w-6xl mx-auto py-12">
                <LoadingState message="Memuat data laporan bidang..." />
            </div>
        );
    }

    return (
        <div className="w-full max-w-[1680px] mx-auto space-y-3 md:space-y-4 pb-12">
            <div className="flex lg:hidden flex-col xl:flex-row xl:items-center justify-between gap-3 pt-0.5 md:pt-1">
                <div className="hidden md:block shrink-0">
                    <h1 className="text-xl sm:text-2xl font-extrabold text-neutral-900 tracking-tight whitespace-nowrap">
                        Laporan Bidang
                    </h1>
                    <p className="text-xs text-neutral-500 mt-0.5 font-medium whitespace-nowrap">
                        {selectedPeriod === 'all'
                            ? `Akumulasi Semua Bulan · ${getCurrentSemesterLabel()}`
                            : `Periode: ${formatYearMonthLabel(selectedPeriod)}`}
                    </p>
                </div>

                <div className="flex flex-wrap xl:flex-nowrap xl:justify-end items-center gap-2 w-full xl:w-auto">
                    <select
                        value={selectedPeriod}
                        onChange={(e) => setSelectedPeriod(e.target.value)}
                        aria-label="Pilih periode laporan"
                        className="h-9 sm:h-8.5 px-2.5 bg-white border border-neutral-200/90 hover:border-neutral-400 rounded-xl text-xs font-semibold text-neutral-800 shadow-2xs focus:outline-none focus:border-neutral-900 cursor-pointer shrink-0"
                    >
                        <option value="all">Semua Bulan</option>
                        {periodOptions.map((opt) => (
                            <option key={opt.code} value={opt.code}>
                                {opt.label}
                            </option>
                        ))}
                    </select>
                    <div className="relative flex-1 sm:w-44 xl:w-44 min-w-[140px]">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-400 pointer-events-none" />
                        <input
                            type="text"
                            placeholder="Cari bidang..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full h-9 sm:h-8.5 pl-8.5 pr-3 bg-white border border-neutral-200/90 rounded-xl text-base sm:text-xs text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:border-neutral-900 transition-colors shadow-2xs"
                        />
                    </div>
                    <button
                        type="button"
                        onClick={handleExportNilaiDocx}
                        disabled={filteredSubjects.length === 0}
                        className="inline-flex items-center gap-1.5 h-8.5 px-3 bg-white border border-neutral-300 hover:border-neutral-900 rounded-xl text-xs font-semibold text-neutral-900 shadow-2xs transition-colors disabled:opacity-50 cursor-pointer shrink-0 whitespace-nowrap"
                        title="Unduh Daftar Nilai Lengkap Semua Bidang (.DOCX)"
                    >
                        <FileText className="h-3.5 w-3.5 text-[#D6001C] shrink-0" />
                        <span>Daftar Nilai (.docx)</span>
                    </button>
                    <button
                        type="button"
                        onClick={handleExportExcel}
                        disabled={filteredSubjects.length === 0}
                        className="inline-flex items-center gap-1.5 h-8.5 px-2.5 bg-white border border-neutral-200/90 hover:border-neutral-900 rounded-xl text-xs font-semibold text-neutral-800 shadow-2xs transition-colors disabled:opacity-50 cursor-pointer shrink-0 whitespace-nowrap"
                        title="Unduh Rekap Laporan Bidang (.XLSX)"
                    >
                        <Download className="h-3.5 w-3.5 text-neutral-600 shrink-0" />
                        <span>.xlsx</span>
                    </button>
                    <button
                        type="button"
                        onClick={handleExportCSV}
                        disabled={filteredSubjects.length === 0}
                        className="inline-flex items-center gap-1.5 h-8.5 px-2.5 bg-white border border-neutral-200/90 hover:border-neutral-900 rounded-xl text-xs font-semibold text-neutral-600 shadow-2xs transition-colors disabled:opacity-50 cursor-pointer shrink-0 whitespace-nowrap"
                        title="Unduh Rekap Laporan Bidang (.CSV)"
                    >
                        <span>.csv</span>
                    </button>
                </div>
            </div>

            <div className="-mx-3.5 sm:-mx-6 md:mx-0 px-3.5 sm:px-6 border-t border-b md:border border-neutral-200/90 bg-white py-3.5 sm:py-4 md:rounded-2xl md:shadow-2xs select-none">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3 lg:gap-0 lg:divide-x lg:divide-neutral-200">
                    <div className="p-3 sm:p-3.5 lg:p-0 lg:pr-4 rounded-xl lg:rounded-none bg-neutral-50/70 lg:bg-transparent border border-neutral-200/80 lg:border-0 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-neutral-800 uppercase tracking-wide block truncate">Total Bidang</span>
                            <BookOpen className="w-4 h-4 text-neutral-600 shrink-0" />
                        </div>
                        <div className="mt-1 flex items-baseline gap-1.5 flex-wrap">
                            <span className="text-xl sm:text-3xl font-bold font-mono text-neutral-900 tracking-tight">{totalSubjects}</span>
                            <span className="text-xs text-neutral-700 font-medium">Bidang</span>
                        </div>
                    </div>

                    <div className="p-3 sm:p-3.5 lg:p-0 lg:px-4 rounded-xl lg:rounded-none bg-neutral-50/70 lg:bg-transparent border border-neutral-200/80 lg:border-0 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-neutral-800 uppercase tracking-wide block truncate">Siswa Terdaftar</span>
                            <Users className="w-4 h-4 text-neutral-600 shrink-0" />
                        </div>
                        <div className="mt-1 flex items-baseline gap-1.5 flex-wrap">
                            <span className="text-xl sm:text-3xl font-bold font-mono text-neutral-900 tracking-tight">{studentsInSubjects}</span>
                            <span className="text-xs text-neutral-700 font-medium">Siswa</span>
                        </div>
                    </div>

                    <div className="p-3 sm:p-3.5 lg:p-0 lg:px-4 rounded-xl lg:rounded-none bg-neutral-50/70 lg:bg-transparent border border-neutral-200/80 lg:border-0 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-neutral-800 uppercase tracking-wide block truncate">Rata Presensi</span>
                            <TrendingUp className="w-4 h-4 text-neutral-600 shrink-0" />
                        </div>
                        <div className="mt-1">
                            <span className={clsx(
                                "text-xl sm:text-3xl font-bold font-mono tracking-tight",
                                globalAvgAttendance !== null
                                    ? globalAvgAttendance >= 90
                                        ? "text-emerald-700"
                                        : globalAvgAttendance >= 75
                                        ? "text-neutral-900"
                                        : "text-red-700"
                                    : "text-neutral-500"
                            )}>
                                {globalAvgAttendance !== null ? `${globalAvgAttendance}%` : '—'}
                            </span>
                        </div>
                    </div>

                    <div className="p-3 sm:p-3.5 lg:p-0 lg:pl-4 rounded-xl lg:rounded-none bg-neutral-50/70 lg:bg-transparent border border-neutral-200/80 lg:border-0 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-neutral-800 uppercase tracking-wide block truncate">Modul Ajar</span>
                            <FileText className="w-4 h-4 text-neutral-600 shrink-0" />
                        </div>
                        <div className="mt-1 flex items-baseline gap-1.5 flex-wrap">
                            <span className="text-xl sm:text-3xl font-bold font-mono text-neutral-900 tracking-tight">{totalMaterials}</span>
                            <span className="text-xs text-neutral-700 font-medium">Materi</span>
                        </div>
                    </div>
                </div>
            </div>

            <div className="-mx-3.5 sm:-mx-6 md:mx-0 bg-white border-y md:border border-neutral-200/90 md:rounded-2xl md:shadow-2xs overflow-hidden">
                <div className="hidden lg:flex items-center justify-between gap-3 px-5 py-2.5 border-b border-neutral-200/80 bg-white">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                        <select
                            value={selectedPeriod}
                            onChange={(e) => setSelectedPeriod(e.target.value)}
                            aria-label="Pilih periode laporan"
                            className="h-8.5 px-2.5 bg-neutral-50 border border-neutral-200/90 hover:border-neutral-400 rounded-xl text-xs font-semibold text-neutral-800 focus:outline-none focus:border-neutral-900 cursor-pointer shrink-0"
                        >
                            <option value="all">Semua Bulan</option>
                            {periodOptions.map((opt) => (
                                <option key={opt.code} value={opt.code}>
                                    {opt.label}
                                </option>
                            ))}
                        </select>
                        <div className="relative w-64 min-w-[180px]">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-400 pointer-events-none" />
                            <input
                                type="text"
                                placeholder="Cari bidang..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="w-full h-8.5 pl-8.5 pr-3 bg-white border border-neutral-200/90 rounded-xl text-xs text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:border-neutral-900 transition-colors"
                            />
                        </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                        <button
                            type="button"
                            onClick={handleExportNilaiDocx}
                            disabled={filteredSubjects.length === 0}
                            className="inline-flex items-center gap-1.5 h-8.5 px-3 bg-white border border-neutral-300 hover:border-neutral-900 rounded-xl text-xs font-semibold text-neutral-900 transition-colors disabled:opacity-50 cursor-pointer shrink-0 whitespace-nowrap"
                            title="Unduh Daftar Nilai Lengkap Semua Bidang (.DOCX)"
                        >
                            <FileText className="h-3.5 w-3.5 text-[#D6001C] shrink-0" />
                            <span>Daftar Nilai (.docx)</span>
                        </button>
                        <button
                            type="button"
                            onClick={handleExportExcel}
                            disabled={filteredSubjects.length === 0}
                            className="inline-flex items-center gap-1.5 h-8.5 px-2.5 bg-white border border-neutral-200/90 hover:border-neutral-900 rounded-xl text-xs font-semibold text-neutral-800 transition-colors disabled:opacity-50 cursor-pointer shrink-0 whitespace-nowrap"
                            title="Unduh Rekap Laporan Bidang (.XLSX)"
                        >
                            <Download className="h-3.5 w-3.5 text-neutral-600 shrink-0" />
                            <span>.xlsx</span>
                        </button>
                        <button
                            type="button"
                            onClick={handleExportCSV}
                            disabled={filteredSubjects.length === 0}
                            className="inline-flex items-center gap-1.5 h-8.5 px-2.5 bg-white border border-neutral-200/90 hover:border-neutral-900 rounded-xl text-xs font-semibold text-neutral-600 transition-colors disabled:opacity-50 cursor-pointer shrink-0 whitespace-nowrap"
                            title="Unduh Rekap Laporan Bidang (.CSV)"
                        >
                            <span>.csv</span>
                        </button>
                    </div>
                </div>

            {filteredSubjects.length === 0 ? (
                <div className="p-8 text-center">
                    <EmptyState
                        title="Bidang Tidak Ditemukan"
                        description="Tidak ada bidang yang cocok."
                    />
                </div>
            ) : (
                <>
                    <div className="block lg:hidden divide-y divide-neutral-100 bg-white">
                        {filteredSubjects.map((sub) => {
                            const subStudents = getSubjectStudents(sub.id);
                            const subMaterials = getSubjectMaterials(sub.id);
                            const subStudentsWithAtt = subStudents.filter((s) => s.attendance !== null && s.attendance !== undefined);
                            const subAvgAtt =
                                subStudentsWithAtt.length > 0
                                    ? Math.round(
                                          subStudentsWithAtt.reduce(
                                              (acc, curr) => acc + (curr.attendance as number),
                                              0
                                          ) / subStudentsWithAtt.length
                                      )
                                    : null;
                            const fast = subStudents.filter((s) => s.kategori_mapping === 'fast').length;
                            const mid = subStudents.filter((s) => s.kategori_mapping === 'middle').length;
                            const slow = subStudents.filter((s) => s.kategori_mapping === 'slow').length;

                            return (
                                <Link
                                    key={sub.id}
                                    href={`/reports/${sub.id}`}
                                    className="flex items-center justify-between py-3.5 px-3.5 sm:px-6 hover:bg-neutral-50 active:bg-neutral-100/80 transition-colors gap-3"
                                >
                                    <div className="min-w-0 flex-1">
                                        <p className="font-bold text-neutral-900 text-sm truncate">
                                            {sub.name}
                                        </p>
                                        <p className="text-xs text-neutral-600 font-mono truncate mt-0.5">
                                            {subStudents.length} siswa • {subMaterials.length} modul • Hadir{' '}
                                            <span className={clsx(
                                                "font-semibold",
                                                subAvgAtt !== null
                                                    ? subAvgAtt >= 90
                                                        ? "text-emerald-700"
                                                        : subAvgAtt >= 75
                                                        ? "text-neutral-700"
                                                        : "text-red-700"
                                                    : "text-neutral-500 font-normal"
                                            )}>
                                                {subAvgAtt !== null ? `${subAvgAtt}%` : '—'}
                                            </span>
                                        </p>
                                    </div>

                                    <div className="flex items-center gap-2.5 shrink-0">
                                        {subStudents.length > 0 ? (
                                            <div className="text-right">
                                                <div className="h-2 w-20 rounded-full bg-neutral-100 flex overflow-hidden border border-neutral-200 ml-auto mb-1">
                                                    {fast > 0 && (
                                                        <div
                                                            style={{ width: `${(fast / subStudents.length) * 100}%` }}
                                                            className="bg-emerald-500"
                                                        />
                                                    )}
                                                    {mid > 0 && (
                                                        <div
                                                            style={{ width: `${(mid / subStudents.length) * 100}%` }}
                                                            className="bg-neutral-700"
                                                        />
                                                    )}
                                                    {slow > 0 && (
                                                        <div
                                                            style={{ width: `${(slow / subStudents.length) * 100}%` }}
                                                            className="bg-[#D6001C]"
                                                        />
                                                    )}
                                                </div>
                                                <div className="text-xs font-mono text-neutral-500 flex items-center justify-end gap-1">
                                                    <span className="text-emerald-700 font-bold">{fast}M</span>
                                                    <span className="text-neutral-300">•</span>
                                                    <span className="text-neutral-700 font-medium">{mid}S</span>
                                                    <span className="text-neutral-300">•</span>
                                                    <span className="text-[#D6001C] font-medium">{slow}P</span>
                                                </div>
                                            </div>
                                        ) : (
                                            <span className="text-xs font-mono text-neutral-500 italic">0 Siswa</span>
                                        )}
                                        <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
                                    </div>
                                </Link>
                            );
                        })}
                    </div>

                    <div className="hidden lg:block overflow-x-auto bg-white">
                        <table className="w-full min-w-[820px] text-left border-collapse text-xs">
                            <thead>
                                <tr className="border-b border-neutral-200 text-xs uppercase text-neutral-500 font-bold tracking-wider bg-neutral-50/70 whitespace-nowrap">
                                    <th className="py-3 pl-4 sm:pl-5 pr-3 min-w-[230px]">Bidang</th>
                                    <th className="py-3 px-3 text-center">Siswa</th>
                                    <th className="py-3 px-3 text-center">Modul</th>
                                    <th className="py-3 px-3 text-center">Presensi</th>
                                    <th className="py-3 px-3 text-center">Komposisi</th>
                                    <th className="py-3 pr-4 sm:pr-5 pl-3 text-right">Aksi</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-neutral-200/70">
                                {filteredSubjects.map((sub) => {
                                    const subStudents = getSubjectStudents(sub.id);
                                    const subMaterials = getSubjectMaterials(sub.id);
                                    const subStudentsWithAtt = subStudents.filter((s) => s.attendance !== null && s.attendance !== undefined);
                                    const subAvgAtt =
                                        subStudentsWithAtt.length > 0
                                            ? Math.round(
                                                  subStudentsWithAtt.reduce(
                                                      (acc, curr) => acc + (curr.attendance as number),
                                                      0
                                                  ) / subStudentsWithAtt.length
                                              )
                                            : null;
                                    const fast = subStudents.filter((s) => s.kategori_mapping === 'fast').length;
                                    const mid = subStudents.filter((s) => s.kategori_mapping === 'middle').length;
                                    const slow = subStudents.filter((s) => s.kategori_mapping === 'slow').length;

                                    return (
                                        <tr
                                            key={sub.id}
                                            onClick={() => handleNavigateDetail(sub.id)}
                                            className="hover:bg-neutral-50/80 transition-colors cursor-pointer group"
                                        >
                                            <td className="py-3.5 pl-4 sm:pl-5 pr-3">
                                                <div className="min-w-0">
                                                    <p className="font-bold text-neutral-900 text-sm group-hover:text-[#D6001C] transition-colors truncate">
                                                        {sub.name}
                                                    </p>
                                                    <p className="text-xs text-neutral-500 line-clamp-1">
                                                        {sub.description || 'Bidang keahlian DTP'}
                                                    </p>
                                                </div>
                                            </td>

                                            <td className="py-3.5 px-3 text-center font-mono text-sm md:text-base font-bold text-neutral-900 whitespace-nowrap">
                                                {subStudents.length}
                                            </td>

                                            <td className="py-3.5 px-3 text-center font-mono text-sm md:text-base font-bold text-neutral-900 whitespace-nowrap">
                                                {subMaterials.length}
                                            </td>

                                            <td className={clsx(
                                                "py-3.5 px-3 text-center font-mono text-sm md:text-base font-bold whitespace-nowrap",
                                                subAvgAtt !== null
                                                    ? subAvgAtt >= 90
                                                        ? "text-emerald-700"
                                                        : subAvgAtt >= 75
                                                        ? "text-neutral-800"
                                                        : "text-red-700"
                                                    : "text-neutral-500 font-normal"
                                            )}>
                                                {subAvgAtt !== null ? `${subAvgAtt}%` : '—'}
                                            </td>

                                            <td className="py-3.5 px-3">
                                                {subStudents.length > 0 ? (
                                                    <div className="w-36 mx-auto space-y-1.5">
                                                        <div className="h-2 w-full rounded-full bg-neutral-100 flex overflow-hidden border border-neutral-200">
                                                            {fast > 0 && (
                                                                <div
                                                                    style={{ width: `${(fast / subStudents.length) * 100}%` }}
                                                                    className="bg-emerald-500"
                                                                    title={`Melampaui Target: ${fast}`}
                                                                />
                                                            )}
                                                            {mid > 0 && (
                                                                <div
                                                                    style={{ width: `${(mid / subStudents.length) * 100}%` }}
                                                                    className="bg-neutral-700"
                                                                    title={`Sesuai Target: ${mid}`}
                                                                />
                                                            )}
                                                            {slow > 0 && (
                                                                <div
                                                                    style={{ width: `${(slow / subStudents.length) * 100}%` }}
                                                                    className="bg-[#D6001C]"
                                                                    title={`Perlu Pendampingan: ${slow}`}
                                                                />
                                                            )}
                                                        </div>
                                                        <div className="flex items-center justify-between text-xs font-mono">
                                                            <span className="font-bold text-emerald-700" title="Melampaui Target">{fast}M</span>
                                                            <span className="text-neutral-300">•</span>
                                                            <span className="font-medium text-neutral-700" title="Sesuai Target">{mid}S</span>
                                                            <span className="text-neutral-300">•</span>
                                                            <span className="font-medium text-[#D6001C]" title="Perlu Pendampingan">{slow}P</span>
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <div className="text-center">
                                                        <span className="text-xs text-neutral-500 italic">-</span>
                                                    </div>
                                                )}
                                            </td>

                                            <td className="py-3.5 pr-4 sm:pr-5 pl-3 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                                                <Link href={`/reports/${sub.id}`}>
                                                    <Button
                                                        size="sm"
                                                        variant="secondary"
                                                        rightIcon={<ChevronRight className="h-3.5 w-3.5" />}
                                                    >
                                                        Detail
                                                    </Button>
                                                </Link>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </>
            )}
            </div>
        </div>
    );
}
