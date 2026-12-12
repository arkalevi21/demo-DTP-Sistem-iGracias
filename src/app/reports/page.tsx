'use client';

import { useState, useEffect } from 'react';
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
import { Student, SubjectDTO, Material } from '@/types';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingState } from '@/components/ui/LoadingState';
import { Button } from '@/components/ui/Button';
import { downloadCsv } from '@/utils/csvExport';
import { downloadExcel } from '@/utils/excelExport';

export default function ReportsPage() {
    const router = useRouter();
    const [subjects, setSubjects] = useState<SubjectDTO[]>([]);
    const [students, setStudents] = useState<Student[]>([]);
    const [materials, setMaterials] = useState<Material[]>([]);
    const [searchTerm, setSearchTerm] = useState('');
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        let isMounted = true;
        Promise.all([
            subjectService.getAll().catch(() => []),
            studentService.getAll().catch(() => []),
            materialService.getAll().catch(() => []),
        ]).then(([sbList, stList, matList]) => {
            if (isMounted) {
                setSubjects(sbList);
                const onlyStudents = stList.filter(
                    (s) => !s.role || s.role === 'student' || (s.role as string) === 'siswa'
                );
                setStudents(onlyStudents);
                setMaterials(matList);
                setIsLoading(false);
            }
        });
        return () => {
            isMounted = false;
        };
    }, []);

    // Filter daftar bidang berdasarkan search query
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
    const totalMaterials = materials.length;

    const getSubjectStudents = (subjectId: string) => {
        return students.filter((s) => s.bidang_id === subjectId);
    };

    const getSubjectMaterials = (subjectId: string) => {
        return materials.filter((m) => m.bidang_id === subjectId);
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

    if (isLoading) {
        return (
            <div className="max-w-6xl mx-auto py-12">
                <LoadingState message="Memuat data laporan bidang..." />
            </div>
        );
    }

    return (
        <div className="w-full space-y-4 pb-12">
            {/* HEADER */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-0.5 md:pt-1">
                <div className="hidden md:block">
                    <h1 className="text-xl sm:text-3xl font-extrabold text-neutral-900 tracking-tight">
                        Laporan Bidang
                    </h1>
                    <p className="text-xs text-neutral-500 mt-0.5">
                        Rekap kurikulum, partisipasi siswa, dan kesiapan industri per bidang DTP.
                    </p>
                </div>

                {/* Search Bar & Export CSV */}
                <div className="flex items-center gap-2 w-full sm:w-auto">
                    <div className="relative flex-1 sm:w-64">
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
                        onClick={handleExportExcel}
                        disabled={filteredSubjects.length === 0}
                        className="inline-flex items-center gap-1.5 h-8.5 px-3 bg-white border border-neutral-200/90 hover:border-neutral-900 rounded-xl text-xs font-semibold text-neutral-800 shadow-2xs transition-colors disabled:opacity-50 cursor-pointer shrink-0"
                        title="Unduh Rekap Laporan Bidang (.XLSX)"
                    >
                        <Download className="h-3.5 w-3.5 text-neutral-600" />
                        <span>.xlsx</span>
                    </button>
                    <button
                        type="button"
                        onClick={handleExportCSV}
                        disabled={filteredSubjects.length === 0}
                        className="inline-flex items-center gap-1.5 h-8.5 px-2.5 bg-white border border-neutral-200/90 hover:border-neutral-900 rounded-xl text-xs font-semibold text-neutral-600 shadow-2xs transition-colors disabled:opacity-50 cursor-pointer shrink-0"
                        title="Unduh Rekap Laporan Bidang (.CSV)"
                    >
                        <span>.csv</span>
                    </button>
                </div>
            </div>

            {/* TOP KPI METRICS: Rapi 2x2 di mobile/tablet, flat divider strip di desktop */}
            <div className="-mx-3.5 sm:-mx-6 lg:-mx-7 2xl:-mx-9 px-3.5 sm:px-6 lg:px-7 2xl:px-9 border-t border-b border-neutral-200/80 bg-white py-3.5 sm:py-4 !mb-0 select-none">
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
                        <p className="text-[11px] text-neutral-600 mt-0.5 truncate">Kompetensi DTP aktif</p>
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
                        <p className="text-[11px] text-neutral-600 mt-0.5 truncate">Terpetakan di bidang</p>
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
                        <p className="text-[11px] text-neutral-600 mt-0.5 truncate">Kehadiran program</p>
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
                        <p className="text-[11px] text-neutral-600 mt-0.5 truncate">Tersedia untuk sesi</p>
                    </div>
                </div>
            </div>

            {/* MAIN CONTENT: DUAL VIEW (Mobile List + Desktop Table) */}
            {filteredSubjects.length === 0 ? (
                <div className="bg-white rounded-2xl border border-neutral-200/90 p-8 text-center">
                    <EmptyState
                        title="Bidang Tidak Ditemukan"
                        description="Tidak ada data bidang kompetensi yang cocok dengan pencarian Anda."
                    />
                </div>
            ) : (
                <>
                    {/* MOBILE & TABLET VIEW (block lg:hidden): Selaras dengan padding ClientLayout */}
                    <div className="block lg:hidden divide-y divide-neutral-100 border-b border-neutral-200/80 bg-white -mx-3.5 sm:-mx-6 !mt-0">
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
                                    {/* Left: Code Badge + Title & Subtitle */}
                                    <div className="flex items-center gap-3 min-w-0 flex-1">
                                        <span className="font-mono text-xs font-bold text-neutral-700 bg-neutral-100 px-2 py-1 rounded border border-neutral-200 shrink-0">
                                            {sub.code || 'BD'}
                                        </span>
                                        <div className="min-w-0">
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
                                    </div>

                                    {/* Right: Micro Bar + Counts + Chevron */}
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
                                                            className="bg-blue-500"
                                                        />
                                                    )}
                                                    {slow > 0 && (
                                                        <div
                                                            style={{ width: `${(slow / subStudents.length) * 100}%` }}
                                                            className="bg-amber-500"
                                                        />
                                                    )}
                                                </div>
                                                <div className="text-xs font-mono text-neutral-500 flex items-center justify-end gap-1">
                                                    <span className="text-emerald-700 font-bold">{fast}C</span>
                                                    <span className="text-neutral-300">•</span>
                                                    <span className="text-blue-700 font-medium">{mid}M</span>
                                                    <span className="text-neutral-300">•</span>
                                                    <span className="text-amber-700 font-medium">{slow}P</span>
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

                    {/* DESKTOP VIEW (hidden lg:block): Edge-to-Edge Full Table (Seamless Tanpa Jarak) */}
                    <div className="hidden lg:block -mx-3.5 sm:-mx-6 lg:-mx-7 2xl:-mx-9 overflow-x-auto border-b border-neutral-200/80 bg-white !mt-0">
                        <table className="w-full min-w-[820px] text-left border-collapse text-xs">
                            <thead>
                                <tr className="border-b border-neutral-200 text-xs uppercase text-neutral-500 font-bold tracking-wider bg-neutral-50/70 whitespace-nowrap">
                                    <th className="py-3 pl-4 sm:pl-6 lg:pl-7 2xl:pl-9 pr-3 min-w-[230px]">Bidang</th>
                                    <th className="py-3 px-3 text-center">Siswa</th>
                                    <th className="py-3 px-3 text-center">Modul</th>
                                    <th className="py-3 px-3 text-center">Presensi</th>
                                    <th className="py-3 px-3 text-center">Komposisi</th>
                                    <th className="py-3 pr-4 sm:pr-6 lg:pr-7 2xl:pr-9 pl-3 text-right">Aksi</th>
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
                                            <td className="py-3.5 pl-4 sm:pl-6 lg:pl-7 2xl:pl-9 pr-3">
                                                <div className="flex items-center gap-2.5 min-w-0">
                                                    <span className="inline-block whitespace-nowrap font-mono text-xs font-bold text-neutral-700 bg-neutral-100 px-2 py-0.5 rounded border border-neutral-200 shrink-0">
                                                        {sub.code || 'BD'}
                                                    </span>
                                                    <div className="min-w-0">
                                                        <p className="font-bold text-neutral-900 text-sm group-hover:text-[#D6001C] transition-colors truncate">
                                                            {sub.name}
                                                        </p>
                                                        <p className="text-xs text-neutral-500 line-clamp-1">
                                                            {sub.description || 'Bidang keahlian DTP'}
                                                        </p>
                                                    </div>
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
                                                        {/* Micro Segmented Bar */}
                                                        <div className="h-2 w-full rounded-full bg-neutral-100 flex overflow-hidden border border-neutral-200">
                                                            {fast > 0 && (
                                                                <div
                                                                    style={{ width: `${(fast / subStudents.length) * 100}%` }}
                                                                    className="bg-emerald-500"
                                                                    title={`Cepat: ${fast}`}
                                                                />
                                                            )}
                                                            {mid > 0 && (
                                                                <div
                                                                    style={{ width: `${(mid / subStudents.length) * 100}%` }}
                                                                    className="bg-blue-500"
                                                                    title={`Menengah: ${mid}`}
                                                                />
                                                            )}
                                                            {slow > 0 && (
                                                                <div
                                                                    style={{ width: `${(slow / subStudents.length) * 100}%` }}
                                                                    className="bg-amber-500"
                                                                    title={`Pendampingan: ${slow}`}
                                                                />
                                                            )}
                                                        </div>
                                                        <div className="flex items-center justify-between text-xs font-mono">
                                                            <span className="font-bold text-emerald-700">{fast}C</span>
                                                            <span className="text-neutral-300">•</span>
                                                            <span className="font-medium text-blue-700">{mid}M</span>
                                                            <span className="text-neutral-300">•</span>
                                                            <span className="font-medium text-amber-700">{slow}P</span>
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <div className="text-center">
                                                        <span className="text-xs text-neutral-500 italic">-</span>
                                                    </div>
                                                )}
                                            </td>

                                            <td className="py-3.5 pr-4 sm:pr-6 lg:pr-7 2xl:pr-9 pl-3 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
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
    );
}
