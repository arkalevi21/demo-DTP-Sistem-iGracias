'use client';

import React, { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { Check, ChevronDown, ChevronLeft, ChevronRight, Info } from 'lucide-react';
import {
    ACADEMIC_MONTHS,
    AcademicMonth,
    CumulativeAttendanceStats,
    FormattedStudentAttendance,
    TimelineSessionItem,
    getDefaultAcademicMonthIndex,
    getStatusConfig,
} from './types';

const SHORT_WEEKDAYS_ID = ['MIN', 'SEN', 'SEL', 'RAB', 'KAM', 'JUM', 'SAB'];

function getStatusTextClass(status?: string | null): string {
    if (status === 'hadir') return 'text-emerald-700';
    if (status === 'izin') return 'text-blue-700';
    if (status === 'sakit') return 'text-amber-700';
    if (status === 'alpa') return 'text-[#D6001C]';
    return 'text-neutral-500';
}

function getDateBadgeParts(dateStr?: string | null): { dayNum: string; dayShort: string } | null {
    if (!dateStr) return null;
    const match = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]) - 1;
    const day = Number(match[3]);
    const dt = new Date(year, month, day);
    if (Number.isNaN(dt.getTime())) return null;
    return {
        dayNum: match[3],
        dayShort: SHORT_WEEKDAYS_ID[dt.getDay()] || '',
    };
}

interface AttendanceStudentViewProps {
    me: FormattedStudentAttendance;
    activeMonth: AcademicMonth;
    selectedMonthIndex: number;
    onPrevMonth: () => void;
    onNextMonth: () => void;
    onSelectMonthIndex?: (idx: number) => void;
    cumStats: CumulativeAttendanceStats;
    ganjilStats?: CumulativeAttendanceStats;
    genapStats?: CumulativeAttendanceStats;
    hasCumEvaluated: boolean;
    isCumEligible: boolean;
    timelineSessions: TimelineSessionItem[];
    semesterSessions?: TimelineSessionItem[];
    onSubmitCorrection?: (presensiId: string, alasanKoreksi: string) => Promise<boolean>;
}

/**
 * Tampilan halaman Presensi Saya khusus peran siswa beserta agenda sesi bulanan.
 */
export function AttendanceStudentView({
    me,
    activeMonth,
    selectedMonthIndex,
    onPrevMonth,
    onNextMonth,
    onSelectMonthIndex,
    cumStats,
    ganjilStats,
    genapStats,
    hasCumEvaluated,
    isCumEligible,
    timelineSessions,
    semesterSessions,
    onSubmitCorrection,
}: AttendanceStudentViewProps) {
    const [periodMode, setPeriodMode] = useState<'monthly' | 'ganjil' | 'genap' | 'all_sem'>('monthly');
    const [activeCorrectionId, setActiveCorrectionId] = useState<string | null>(null);
    const [correctionReason, setCorrectionReason] = useState('');
    const [correctionError, setCorrectionError] = useState<string | null>(null);
    const [isSubmittingCorr, setIsSubmittingCorr] = useState(false);
    const [isMonthDropdownOpen, setIsMonthDropdownOpen] = useState(false);

    const desktopPickerRef = useRef<HTMLDivElement>(null);
    const mobilePickerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!isMonthDropdownOpen) return;
        const handleClickOutside = (event: MouseEvent) => {
            const target = event.target as Node;
            const clickedInsideDesktop = desktopPickerRef.current?.contains(target) ?? false;
            const clickedInsideMobile = mobilePickerRef.current?.contains(target) ?? false;
            if (!clickedInsideDesktop && !clickedInsideMobile) {
                setIsMonthDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [isMonthDropdownOpen]);

    const handleSelectMonth = (idx: number) => {
        onSelectMonthIndex?.(idx);
        setIsMonthDropdownOpen(false);
    };

    const renderMonthDropdownMenu = (align: 'left' | 'right') => {
        if (!isMonthDropdownOpen || !onSelectMonthIndex) return null;
        return (
            <div
                className={clsx(
                    'absolute top-full mt-1.5 w-60 max-h-64 overflow-y-auto bg-white border border-neutral-200 rounded-xl shadow-lg py-1.5 z-40',
                    align === 'right' ? 'right-0' : 'left-0'
                )}
            >
                {ACADEMIC_MONTHS.map((m, idx) => {
                    const isSelected = idx === selectedMonthIndex;
                    return (
                        <button
                            key={m.key}
                            type="button"
                            onClick={() => handleSelectMonth(idx)}
                            className={clsx(
                                'w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer',
                                isSelected
                                    ? 'bg-neutral-100 text-neutral-900 font-bold'
                                    : 'text-neutral-700 hover:bg-neutral-50 font-medium'
                            )}
                        >
                            <span className="truncate">{m.label}</span>
                            <span className="inline-flex items-center gap-1.5 shrink-0">
                                {m.isCurrent && (
                                    <span className="bg-white text-[#D6001C] border border-red-300 text-[10px] font-semibold px-1.5 py-0.5 rounded-full">
                                        Bulan Ini
                                    </span>
                                )}
                                {isSelected && <Check className="w-3.5 h-3.5 text-[#D6001C]" />}
                            </span>
                        </button>
                    );
                })}
            </div>
        );
    };

    const handleSendCorrection = async (presensiId: string) => {
        if (!correctionReason.trim()) {
            setCorrectionError('Alasan koreksi kehadiran wajib diisi sebelum mengirim pengajuan.');
            return;
        }
        if (!onSubmitCorrection) return;
        setCorrectionError(null);
        setIsSubmittingCorr(true);
        try {
            const ok = await onSubmitCorrection(presensiId, correctionReason.trim());
            if (ok) {
                setActiveCorrectionId(null);
                setCorrectionReason('');
                setCorrectionError(null);
            }
        } finally {
            setIsSubmittingCorr(false);
        }
    };
    const renderMonthStepper = (
        align: 'left' | 'right',
        pickerRef: React.RefObject<HTMLDivElement | null>
    ) => (
        <div ref={pickerRef} className="relative inline-flex items-center">
            <div className="inline-flex items-center bg-white border border-neutral-200 rounded-xl p-0.5 shadow-2xs h-10 sm:h-9">
                <button
                    type="button"
                    disabled={selectedMonthIndex === 0}
                    onClick={onPrevMonth}
                    className="w-8 h-8 sm:w-7 sm:h-7 text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer disabled:opacity-30 flex items-center justify-center"
                    title="Bulan sebelumnya"
                >
                    <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                    type="button"
                    onClick={() => onSelectMonthIndex && setIsMonthDropdownOpen((prev) => !prev)}
                    className={clsx(
                        'inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 min-w-[136px] h-8 sm:h-7 rounded-lg text-[13px] sm:text-xs font-bold text-neutral-800 font-mono transition-colors',
                        onSelectMonthIndex ? 'hover:bg-neutral-50 cursor-pointer' : 'cursor-default'
                    )}
                    title={onSelectMonthIndex ? 'Pilih bulan langsung' : undefined}
                >
                    <span className="truncate">{activeMonth.label}</span>
                    {onSelectMonthIndex && (
                        <ChevronDown
                            className={clsx(
                                'w-3.5 h-3.5 text-neutral-500 transition-transform shrink-0',
                                isMonthDropdownOpen && 'rotate-180'
                            )}
                        />
                    )}
                </button>
                <button
                    type="button"
                    disabled={selectedMonthIndex === ACADEMIC_MONTHS.length - 1}
                    onClick={onNextMonth}
                    className="w-8 h-8 sm:w-7 sm:h-7 text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer disabled:opacity-30 flex items-center justify-center"
                    title="Bulan berikutnya"
                >
                    <ChevronRight className="w-4 h-4" />
                </button>
            </div>
            {renderMonthDropdownMenu(align)}
        </div>
    );

    const handleJumpToCurrentMonth = () => {
        handleSelectMonth(getDefaultAcademicMonthIndex());
    };

    const displayedStats =
        periodMode === 'monthly'
            ? me.stats
            : periodMode === 'ganjil'
              ? ganjilStats || cumStats
              : periodMode === 'genap'
                ? genapStats || cumStats
                : cumStats;

    const displayedSessions =
        periodMode === 'monthly'
            ? timelineSessions
            : (semesterSessions || timelineSessions).filter((s) => {
                  if (periodMode === 'all_sem' || !s.dateStr) return true;
                  const m = Number(s.dateStr.slice(5, 7));
                  if (!m) return true;
                  return periodMode === 'ganjil' ? m >= 7 : m <= 6;
              });

    const displayedConductedCount =
        periodMode === 'monthly'
            ? me.totalSessionsConducted
            : displayedSessions.filter((s) => s.isRecorded).length;

    return (
        <div className="w-full max-w-[1680px] mx-auto space-y-5 sm:space-y-6 pb-24 sm:pb-16">
            {/* -- 1. DESKTOP APP HEADER (Mobile title & back button already in TopHeader) -- */}
            <div className="hidden sm:flex flex-row items-center justify-between gap-4 pt-1 py-2 border-b border-neutral-200/80">
                <h1 className="text-xl sm:text-2xl font-extrabold text-neutral-900 tracking-tight">
                    Presensi Saya
                </h1>

                {/* Desktop Month & Semester Switcher */}
                <div className="flex items-center gap-2.5 flex-wrap">
                    <div className="inline-flex items-center p-0.5 bg-neutral-100 border border-neutral-200 rounded-xl">
                        {(
                            [
                                { key: 'monthly', label: 'Bulanan' },
                                { key: 'ganjil', label: 'Sem. Ganjil' },
                                { key: 'genap', label: 'Sem. Genap' },
                                { key: 'all_sem', label: 'Semua' },
                            ] as const
                        ).map((opt) => (
                            <button
                                key={opt.key}
                                type="button"
                                onClick={() => setPeriodMode(opt.key)}
                                className={clsx(
                                    'px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap',
                                    periodMode === opt.key
                                        ? 'bg-white text-neutral-900 shadow-2xs font-bold'
                                        : 'text-neutral-600 hover:text-neutral-900'
                                )}
                            >
                                {opt.label}
                            </button>
                        ))}
                    </div>

                    {periodMode === 'monthly' && (
                        <>
                            {!activeMonth.isCurrent && onSelectMonthIndex && (
                                <button
                                    type="button"
                                    onClick={handleJumpToCurrentMonth}
                                    className="h-9 px-2.5 rounded-lg text-xs font-bold text-[#D6001C] hover:bg-neutral-100 transition-colors cursor-pointer"
                                >
                                    Bulan Ini
                                </button>
                            )}
                            {renderMonthStepper('right', desktopPickerRef)}
                        </>
                    )}
                </div>
            </div>

            {/* -- 2. CUMULATIVE STANDING & MONTHLY METRIC STRIP -- */}
            <div className="space-y-3.5">
                <div className="space-y-1 pt-1 sm:pt-0">
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                            Kehadiran Semester
                        </span>
                        <span className={clsx(
                            'text-xs font-semibold',
                            !hasCumEvaluated ? 'text-neutral-500' : isCumEligible ? 'text-emerald-700' : 'text-[#D6001C]'
                        )}>
                            {!hasCumEvaluated
                                ? 'Belum Ada Sesi'
                                : isCumEligible
                                    ? 'Memenuhi (≥85%)'
                                    : 'Perlu Ditingkatkan (<85%)'}
                        </span>
                    </div>
                    <div className="flex items-baseline gap-2.5">
                        <span className={clsx(
                            'text-2xl sm:text-3xl font-black font-mono tracking-tight',
                            !hasCumEvaluated ? 'text-neutral-400' : isCumEligible ? 'text-neutral-900' : 'text-[#D6001C]'
                        )}>
                            {hasCumEvaluated ? `${cumStats.percent}%` : '—'}
                        </span>
                        <span className="text-xs text-neutral-500 font-mono">
                            {cumStats.totalSessionsConducted > 0 ? `${cumStats.hadir}/${cumStats.totalSessionsConducted} Sesi` : '0 Sesi'}
                        </span>
                    </div>
                </div>

                {/* Mobile Unified Filter Bar (Periode Semester + Month Stepper) */}
                <div className="flex flex-col sm:hidden gap-2">
                    <div className="grid grid-cols-4 gap-1 p-1 bg-neutral-100 border border-neutral-200 rounded-xl">
                        {(
                            [
                                { key: 'monthly', label: 'Bulanan' },
                                { key: 'ganjil', label: 'Ganjil' },
                                { key: 'genap', label: 'Genap' },
                                { key: 'all_sem', label: 'Semua' },
                            ] as const
                        ).map((opt) => (
                            <button
                                key={opt.key}
                                type="button"
                                onClick={() => setPeriodMode(opt.key)}
                                className={clsx(
                                    'h-8.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer',
                                    periodMode === opt.key
                                        ? 'bg-white text-neutral-900 shadow-2xs font-bold'
                                        : 'text-neutral-600'
                                )}
                            >
                                {opt.label}
                            </button>
                        ))}
                    </div>

                    {periodMode === 'monthly' && (
                        <div className="flex items-center justify-between gap-2">
                            {renderMonthStepper('left', mobilePickerRef)}
                            {!activeMonth.isCurrent && onSelectMonthIndex && (
                                <button
                                    type="button"
                                    onClick={handleJumpToCurrentMonth}
                                    className="h-9 px-2.5 rounded-lg text-xs font-bold text-[#D6001C] hover:bg-neutral-100 shrink-0 cursor-pointer"
                                >
                                    Bulan Ini
                                </button>
                            )}
                        </div>
                    )}
                </div>

                {/* Flat 4-Column Metric Strip (Bulan atau Semester Aktif) */}
                <div className="border-y border-neutral-200/80 py-3.5 sm:py-4 grid grid-cols-4 divide-x divide-neutral-200 text-center select-none bg-neutral-50/40 rounded-xl sm:rounded-none">
                    <div>
                        <span className="text-xl sm:text-2xl font-bold font-mono text-neutral-900 block">{displayedStats.hadir}</span>
                        <span className="text-xs text-neutral-600 font-medium">Hadir</span>
                    </div>
                    <div>
                        <span className="text-xl sm:text-2xl font-bold font-mono text-blue-700 block">{displayedStats.izin}</span>
                        <span className="text-xs text-neutral-600 font-medium">Izin</span>
                    </div>
                    <div>
                        <span className="text-xl sm:text-2xl font-bold font-mono text-amber-700 block">{displayedStats.sakit}</span>
                        <span className="text-xs text-neutral-600 font-medium">Sakit</span>
                    </div>
                    <div>
                        <span className="text-xl sm:text-2xl font-bold font-mono text-[#D6001C] block">{displayedStats.alpa}</span>
                        <span className="text-xs text-neutral-600 font-medium">Alpa</span>
                    </div>
                </div>
            </div>

            {/* -- 3. SESI PEMBELAJARAN LIST (Clean Flat Timeline) -- */}
            <div className="space-y-2.5 pt-1">
                <div className="flex items-center justify-between pb-1">
                    <h3 className="text-xs font-bold text-neutral-500 uppercase tracking-wider">
                        {periodMode === 'monthly'
                            ? 'Daftar Sesi'
                            : periodMode === 'ganjil'
                              ? 'Daftar Sesi Semester Ganjil (Jul–Des)'
                              : periodMode === 'genap'
                                ? 'Daftar Sesi Semester Genap (Jan–Jun)'
                                : 'Daftar Sesi Semua Semester'}
                    </h3>
                    <span className="text-xs font-mono text-neutral-500">
                        {displayedConductedCount}/{displayedSessions.length} Terlaksana
                    </span>
                </div>

                {displayedConductedCount === 0 && (
                    <div className="flex items-center gap-2.5 py-2.5 px-3 bg-neutral-50 border border-neutral-200/80 rounded-xl text-xs text-neutral-600">
                        <Info className="w-4 h-4 text-neutral-500 shrink-0" />
                        <span>
                            {periodMode === 'monthly' ? (
                                <>
                                    Belum ada catatan presensi di bulan <strong>{activeMonth.label}</strong>.
                                </>
                            ) : (
                                'Belum ada catatan presensi pada periode semester ini.'
                            )}
                        </span>
                    </div>
                )}

                <div className="divide-y divide-neutral-200/70 border-t border-b border-neutral-200/80">
                    {displayedSessions.map((item) => {
                        const cfg = getStatusConfig(item.status);
                        const statusLabel = item.status ? cfg.label : 'Belum Ada';
                        const statusTextClass = getStatusTextClass(item.status);
                        const isEditingThis = activeCorrectionId && item.id_presensi === activeCorrectionId;
                        const isPendingCorrection = item.status_koreksi === 'diajukan' || item.status_koreksi === 'menunggu';
                        const dateBadge = getDateBadgeParts(item.dateStr);
                        return (
                            <div
                                key={item.id}
                                className="py-4 sm:py-4.5 min-h-[80px] space-y-3 hover:bg-neutral-50/50 transition-colors"
                            >
                                <div className="flex items-center justify-between gap-3.5">
                                    <div className="flex items-center gap-3.5 min-w-0 flex-1">
                                        <div
                                            className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-neutral-100 text-neutral-900 font-mono flex flex-col items-center justify-center shrink-0 border border-neutral-200/80"
                                            title={item.formattedDate}
                                        >
                                            {dateBadge ? (
                                                <>
                                                    <span className="text-base sm:text-lg font-black leading-none">
                                                        {dateBadge.dayNum}
                                                    </span>
                                                    <span className="text-[11px] font-bold text-neutral-500 uppercase tracking-tight leading-none mt-1">
                                                        {dateBadge.dayShort}
                                                    </span>
                                                </>
                                            ) : (
                                                <span className="text-sm font-bold">S{item.sessionNumber}</span>
                                            )}
                                        </div>
                                        <div className="min-w-0 flex-1 space-y-1">
                                            <p className="text-xs text-neutral-500 font-mono">
                                                Sesi {String(item.sessionNumber).padStart(2, '0')}
                                            </p>
                                            <p className="text-[15px] sm:text-base font-bold text-neutral-900 leading-snug line-clamp-2">
                                                {item.title}
                                            </p>
                                            {(item.is_terlambat || item.catatan) && (
                                                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs pt-0.5">
                                                    {item.is_terlambat && (
                                                        <span className="font-semibold text-amber-700">
                                                            Terlambat{item.menit_terlambat ? ` ${item.menit_terlambat} mnt` : ''}
                                                        </span>
                                                    )}
                                                    {item.catatan && (
                                                        <span className="text-neutral-600 italic" title={item.catatan}>
                                                            {item.catatan}
                                                        </span>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    {/* Status & Action */}
                                    <div className="flex flex-col sm:flex-row items-end sm:items-center gap-2 shrink-0">
                                        <span className={clsx('inline-flex items-center gap-1.5 text-xs sm:text-[13px] font-semibold whitespace-nowrap', statusTextClass)}>
                                            <span className={clsx('w-2 h-2 rounded-full shrink-0', cfg.dotClass)} />
                                            <span>{statusLabel}</span>
                                        </span>

                                        {isPendingCorrection ? (
                                            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-white text-amber-700 border border-amber-300 whitespace-nowrap">
                                                Koreksi Menunggu
                                            </span>
                                        ) : item.status_koreksi === 'disetujui' ? (
                                            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-white text-emerald-700 border border-emerald-300 whitespace-nowrap">
                                                Koreksi Disetujui
                                            </span>
                                        ) : item.status_koreksi === 'ditolak' ? (
                                            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-white text-[#D6001C] border border-red-300 whitespace-nowrap">
                                                Koreksi Ditolak
                                            </span>
                                        ) : null}

                                        {item.isRecorded && item.id_presensi && onSubmitCorrection && !isPendingCorrection && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setActiveCorrectionId(item.id_presensi || null);
                                                    setCorrectionReason('');
                                                    setCorrectionError(null);
                                                }}
                                                className="h-8 px-2.5 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-50 text-xs font-semibold text-neutral-700 hover:text-[#D6001C] transition-colors cursor-pointer whitespace-nowrap"
                                            >
                                                Ajukan Koreksi
                                            </button>
                                        )}
                                    </div>
                                </div>

                                {(item.alasan_koreksi || item.tanggapan_koreksi) && (
                                    <div className="ml-0 sm:ml-[62px] text-xs text-neutral-600 bg-neutral-50 border border-neutral-200/80 rounded-xl px-3 py-2 space-y-1">
                                        {item.alasan_koreksi && (
                                            <p><span className="font-semibold text-neutral-800">Pengajuan koreksi:</span> {item.alasan_koreksi}</p>
                                        )}
                                        {item.tanggapan_koreksi && (
                                            <p><span className="font-semibold text-neutral-800">Tanggapan pengajar:</span> {item.tanggapan_koreksi}</p>
                                        )}
                                    </div>
                                )}

                                {isEditingThis && item.id_presensi && (
                                    <div className="ml-0 sm:ml-[62px] bg-neutral-50/80 border border-neutral-200/90 rounded-xl p-3.5 space-y-2.5">
                                        <div className="flex items-center justify-between gap-2">
                                            <label className="text-xs font-bold text-neutral-800">
                                                Alasan Koreksi Kehadiran
                                            </label>
                                            <span className="text-[11px] text-neutral-500">
                                                Dikirim ke Pengajar &amp; Admin
                                            </span>
                                        </div>
                                        {correctionError && (
                                            <p role="alert" className="text-xs font-medium text-[#D6001C]">
                                                {correctionError}
                                            </p>
                                        )}
                                        <textarea
                                            rows={2}
                                            placeholder="Tuliskan alasan atau kronologi kehadiran..."
                                            value={correctionReason}
                                            onChange={(e) => {
                                                setCorrectionReason(e.target.value);
                                                if (correctionError) setCorrectionError(null);
                                            }}
                                            className={clsx(
                                                'w-full p-2.5 rounded-lg border bg-white text-base sm:text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none resize-none leading-relaxed',
                                                correctionError
                                                    ? 'border-red-500 focus:border-red-600'
                                                    : 'border-neutral-300 focus:border-neutral-900'
                                            )}
                                        />
                                        <div className="flex items-center justify-end gap-2">
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setActiveCorrectionId(null);
                                                    setCorrectionError(null);
                                                }}
                                                className="h-9 px-3.5 rounded-lg bg-white hover:bg-neutral-100 border border-neutral-300 text-neutral-700 text-xs font-semibold transition-colors cursor-pointer"
                                            >
                                                Batal
                                            </button>
                                            <button
                                                type="button"
                                                disabled={isSubmittingCorr}
                                                onClick={() => handleSendCorrection(item.id_presensi!)}
                                                className="h-9 px-4 rounded-lg bg-[#D6001C] hover:bg-[#A30015] text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                                            >
                                                {isSubmittingCorr ? 'Mengirim...' : 'Kirim Koreksi'}
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}
