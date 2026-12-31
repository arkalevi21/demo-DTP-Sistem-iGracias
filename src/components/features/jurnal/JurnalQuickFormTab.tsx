'use client';

import React, { RefObject, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import clsx from 'clsx';
import {
    BookOpen,
    Calendar,
    Camera,
    Check,
    CheckCheck,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    Clock,
    GraduationCap,
    Loader2,
    Play,
    Save,
    User,
    X,
} from 'lucide-react';
import { OpsiMateriItem, SesiKelasStatus, SiswaSesiItem } from '@/services/sesiBelajarService';
import { JournalEntry } from '@/types';
import { formatJournalDateId } from '@/components/dashboard/mentor/mentorDashboardHelpers';
import { getSafeAvatarUrl } from '@/utils/imageHelper';
import { CompletedSessionSummary, JurnalTab } from './types';

interface JurnalQuickFormTabProps {
    sesiStatus: SesiKelasStatus;
    justCompletedSession: CompletedSessionSummary | null;
    mentorBidangName: string;
    targetDayName: string;
    isNotTeachingDay: boolean;
    isBeforeHours: boolean;
    isNoMaterials: boolean;
    isCheckingIn: boolean;
    submitting: boolean;
    sessionDate: string;
    matchedMaterialToday: OpsiMateriItem | null;
    partnerLatestJournal?: JournalEntry | null;
    partnerRoleLabel?: string;
    materiList: OpsiMateriItem[];
    selectedMateriId: string;
    setSelectedMateriId: (id: string) => void;
    teacherDisplayName: string;
    theoryActivities: string;
    setTheoryActivities: (val: string) => void;
    practiceActivities: string;
    setPracticeActivities: (val: string) => void;
    challenges: string;
    setChallenges: (val: string) => void;
    ringkasanJurnal: string;
    setRingkasanJurnal: (val: string) => void;
    rekomendasiBerikutnya: string;
    setRekomendasiBerikutnya: (val: string) => void;
    fileInputRef: RefObject<HTMLInputElement | null>;
    fotoFile: File | null;
    fieldErrors?: {
        materi?: string;
        ringkasan?: string;
        activities?: string;
        foto?: string;
    };
    students: SiswaSesiItem[];
    attendance: Record<string, 'hadir' | 'izin' | 'sakit' | 'alfa'>;
    attendanceNotes: Record<string, string>;
    lateStatus: Record<string, boolean>;
    lateMinutes: Record<string, number>;
    attendanceStats: { hadir: number; izin: number; sakit: number; alfa: number };
    formatStartTime: (timeStr?: string) => string;
    formatReadableDate: (dateStr: string) => string;
    onSwitchTab: (tab: JurnalTab) => void;
    onDirectCheckIn: () => void;
    onFotoChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
    onRemoveFoto: () => void;
    onSaveDraft: () => void;
    onOpenEndClassModal: () => void;
    onMarkAllPresent: () => void;
    onAttendanceChange: (sid: string, status: 'hadir' | 'izin' | 'sakit' | 'alfa') => void;
    onLateToggle: (sid: string) => void;
    onLateMinutesChange: (sid: string, mins: number) => void;
    onNoteChange: (sid: string, value: string) => void;
    onNoteBlur: (sid: string) => void;
}

export function JurnalQuickFormTab({
    sesiStatus,
    justCompletedSession,
    mentorBidangName,
    targetDayName,
    isNotTeachingDay,
    isBeforeHours,
    isNoMaterials,
    isCheckingIn,
    submitting,
    sessionDate,
    matchedMaterialToday,
    partnerLatestJournal,
    partnerRoleLabel = 'Partner Lintas Hari',
    materiList,
    selectedMateriId,
    setSelectedMateriId,
    teacherDisplayName,
    theoryActivities,
    setTheoryActivities,
    practiceActivities,
    setPracticeActivities,
    challenges,
    setChallenges,
    ringkasanJurnal,
    setRingkasanJurnal,
    rekomendasiBerikutnya,
    setRekomendasiBerikutnya,
    fileInputRef,
    fotoFile,
    fieldErrors = {},
    students,
    attendance,
    attendanceNotes,
    lateStatus,
    lateMinutes,
    attendanceStats,
    formatStartTime,
    formatReadableDate,
    onSwitchTab,
    onDirectCheckIn,
    onFotoChange,
    onRemoveFoto,
    onSaveDraft,
    onOpenEndClassModal,
    onMarkAllPresent,
    onAttendanceChange,
    onLateToggle,
    onLateMinutesChange,
    onNoteChange,
    onNoteBlur,
}: JurnalQuickFormTabProps) {
    const [mobileStep, setMobileStep] = useState<1 | 2 | 3>(1);

    const step1HasError = Boolean(fieldErrors.materi || fieldErrors.ringkasan || fieldErrors.activities);
    const step3HasError = Boolean(fieldErrors.foto);
    const step1Done = Boolean(selectedMateriId && ringkasanJurnal.trim());
    const step3Done = Boolean(fotoFile || sesiStatus.foto_dokumentasi);
    const selectedMateriObj =
        (matchedMaterialToday &&
        String(matchedMaterialToday.id_materi || matchedMaterialToday.id) === String(selectedMateriId)
            ? matchedMaterialToday
            : null) || materiList.find((m) => String(m.id_materi || m.id) === String(selectedMateriId));
    const partnerAttentionCount = partnerLatestJournal
        ? (partnerLatestJournal.evaluations || []).filter(
              (ev) => ev.is_perlu_recovery || ev.capaian_kompetensi === 'pendampingan' || ev.flag === 'red'
          ).length
        : 0;

    return (
        <div className="space-y-4">
            {partnerLatestJournal && (
            <div className="-mx-3.5 sm:mx-0 bg-white border-y sm:border border-neutral-200/90 sm:rounded-2xl px-4 py-3.5 sm:px-5 sm:py-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-neutral-100">
                    <div className="flex items-center gap-2 min-w-0">
                        <span className="w-2 h-2 rounded-full bg-[#A30015] shrink-0" />
                        <h3 className="text-[13px] sm:text-sm font-extrabold text-neutral-900 truncate">
                            Catatan Partner Sebelumnya
                        </h3>
                        <span className="text-neutral-300">&bull;</span>
                        <span className="text-xs font-medium text-neutral-600 truncate">
                            {partnerRoleLabel}
                        </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                        {partnerAttentionCount > 0 && (
                            <span className="text-xs font-semibold text-[#D6001C]">
                                {partnerAttentionCount} tindak lanjut
                            </span>
                        )}
                        <Link
                            href={`/jurnal/history/${partnerLatestJournal.id}`}
                            className="inline-flex items-center py-1 px-2 -mr-1 rounded-lg text-xs font-bold text-[#D6001C] hover:bg-neutral-100 whitespace-nowrap"
                        >
                            Detail →
                        </Link>
                    </div>
                </div>

                <div className="pt-2.5 space-y-2 text-xs">
                    <div className="min-w-0">
                        <p className="font-bold text-neutral-900 text-[13px] sm:text-sm truncate">
                            {partnerLatestJournal.topic || 'Sesi Praktikum'}
                        </p>
                        <p className="text-xs text-neutral-500 mt-0.5">
                            <strong className="text-neutral-800">{partnerLatestJournal.mentorName || 'Partner'}</strong> &bull;{' '}
                            <span className="font-mono">{formatJournalDateId(partnerLatestJournal)}</span>
                        </p>
                    </div>

                    {(partnerLatestJournal.ringkasan_jurnal || partnerLatestJournal.notes) && (
                        <p className="text-xs text-neutral-700 leading-relaxed border-l-2 border-neutral-200 pl-3 py-0.5">
                            {partnerLatestJournal.ringkasan_jurnal || partnerLatestJournal.notes}
                        </p>
                    )}
                    {partnerLatestJournal.rekomendasi_berikutnya && (
                        <p className="text-xs text-neutral-800 border-l-2 border-[#D6001C] pl-3 py-0.5">
                            <span className="font-bold text-neutral-900">Rekomendasi: </span>
                            {partnerLatestJournal.rekomendasi_berikutnya}
                        </p>
                    )}
                </div>
            </div>
            )}

            {(sesiStatus.is_completed_today || justCompletedSession) && (
                <div className="bg-white rounded-2xl border border-neutral-200/90 shadow-2xs p-5 sm:p-8 text-center max-w-xl mx-auto space-y-4">
                    <div className="w-12 h-12 rounded-2xl bg-neutral-100 mx-auto flex items-center justify-center text-neutral-800 border border-neutral-200">
                        <CheckCheck className="w-6 h-6 text-emerald-600" />
                    </div>

                    <div className="space-y-1.5">
                        <h2 className="text-base sm:text-xl font-bold text-neutral-900 tracking-tight">
                            Jurnal Kelas Disimpan
                        </h2>
                        <p className="text-xs text-neutral-500 max-w-md mx-auto leading-relaxed">
                            Oleh <strong className="text-neutral-800">{teacherDisplayName}</strong>. Sesi berikutnya: <strong>{targetDayName}</strong>.
                        </p>
                    </div>

                    <div className="p-3 sm:p-4 text-xs text-left max-w-md mx-auto space-y-2 rounded-xl bg-neutral-50 border border-neutral-200/80 font-mono">
                        <div className="flex justify-between">
                            <span className="text-neutral-500 font-sans">Bidang:</span>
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

                    <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 sm:gap-3">
                        <button
                            type="button"
                            onClick={() => onSwitchTab('asesmen')}
                            className="w-full sm:w-auto px-5 h-11 sm:h-10 bg-neutral-900 hover:bg-black text-white text-[13px] sm:text-xs font-semibold rounded-xl shadow-2xs transition-all inline-flex items-center justify-center gap-2 cursor-pointer"
                        >
                            <GraduationCap className="w-4 h-4 text-white" />
                            <span>Buka Penilaian Siswa</span>
                        </button>

                        <Link
                            href="/jurnal/history"
                            className="w-full sm:w-auto px-5 h-11 sm:h-10 bg-white hover:bg-neutral-50 text-neutral-700 text-[13px] sm:text-xs font-semibold rounded-xl border border-neutral-200 transition-colors inline-flex items-center justify-center"
                        >
                            Riwayat Sesi
                        </Link>
                    </div>
                </div>
            )}

            {!sesiStatus.is_active && !sesiStatus.is_completed_today && !justCompletedSession && (
                <div className="bg-white rounded-2xl border border-neutral-200/90 shadow-2xs p-5 sm:p-8 text-center max-w-xl mx-auto space-y-4">
                    {isNotTeachingDay ? (
                        <>
                            <div className="w-12 h-12 rounded-2xl bg-neutral-100 mx-auto flex items-center justify-center text-neutral-700 border border-neutral-200">
                                <Calendar className="w-6 h-6" />
                            </div>
                            <div className="space-y-1">
                                <h2 className="text-base sm:text-lg font-bold text-neutral-900">
                                    Bukan Jadwal Hari Ini
                                </h2>
                                <p className="text-xs text-neutral-500 max-w-md mx-auto">
                                    Jadwal {mentorBidangName}: <strong>{targetDayName}</strong>, 13:00–15:30 WIB.
                                </p>
                            </div>
                            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 pt-2">
                                <button
                                    type="button"
                                    onClick={onDirectCheckIn}
                                    disabled={isCheckingIn}
                                    className="w-full sm:w-auto px-5 h-11 sm:h-10 bg-[#D6001C] hover:bg-[#B50017] text-white text-[13px] sm:text-xs font-semibold rounded-xl transition-all shadow-2xs inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                                >
                                    <Play className="w-3.5 h-3.5 fill-current" />
                                    <span>Mulai Sesi</span>
                                </button>
                                <Link
                                    href="/materials"
                                    className="w-full sm:w-auto px-5 h-11 sm:h-10 bg-white border border-neutral-200 text-neutral-700 hover:text-neutral-900 text-[13px] sm:text-xs font-semibold rounded-xl transition-all inline-flex items-center justify-center cursor-pointer"
                                >
                                    Kelola Materi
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
                                    Sesi hari {targetDayName} dibuka pukul <strong>13:00 WIB</strong>.
                                </p>
                            </div>
                            <div className="pt-2">
                                <button
                                    type="button"
                                    onClick={onDirectCheckIn}
                                    disabled={isCheckingIn}
                                    className="w-full sm:w-auto px-5 h-11 sm:h-10 bg-[#D6001C] hover:bg-[#B50017] text-white text-[13px] sm:text-xs font-semibold rounded-xl shadow-2xs cursor-pointer inline-flex items-center justify-center gap-2 disabled:opacity-50"
                                >
                                    <Play className="w-3.5 h-3.5 fill-current" />
                                    <span>Mulai Kelas</span>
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
                                    Modul Belum Tersedia
                                </h2>
                                <p className="text-xs text-neutral-500 max-w-md mx-auto">
                                    Belum ada modul untuk bidang <strong>{mentorBidangName}</strong>.
                                </p>
                            </div>
                            <div className="pt-2">
                                <Link
                                    href="/materials"
                                    className="w-full sm:w-auto px-5 h-11 sm:h-10 bg-[#D6001C] hover:bg-[#B50017] text-white text-[13px] sm:text-xs font-semibold rounded-xl shadow-2xs inline-flex items-center justify-center gap-2 cursor-pointer"
                                >
                                    <BookOpen className="w-4 h-4" />
                                    <span>Buat Materi</span>
                                </Link>
                            </div>
                        </>
                    ) : (
                        <>
                            <div className="w-12 h-12 rounded-2xl bg-neutral-100 border border-neutral-200 mx-auto flex items-center justify-center text-[#D6001C]">
                                <Play className="w-6 h-6 fill-current" />
                            </div>
                            <div className="space-y-1">
                                <h2 className="text-base sm:text-lg font-bold text-neutral-900">
                                    Mulai Sesi Mengajar
                                </h2>
                            </div>

                            <div className="max-w-md mx-auto p-3.5 bg-neutral-50 rounded-xl border border-neutral-200/90 text-left space-y-2">
                                <div className="flex items-center justify-between text-xs">
                                    <span className="text-neutral-500">Tanggal:</span>
                                    <span className="font-semibold text-neutral-800">{formatReadableDate(sessionDate)}</span>
                                </div>
                                <div className="flex items-start justify-between gap-2 text-xs">
                                    <span className="text-neutral-500 shrink-0">Modul:</span>
                                    {matchedMaterialToday ? (
                                        <span className="font-bold text-neutral-900 text-right">
                                            {matchedMaterialToday.judul_materi || matchedMaterialToday.judul}
                                        </span>
                                    ) : (
                                        <span className="text-neutral-500 font-medium text-right">
                                            Belum terjadwal
                                        </span>
                                    )}
                                </div>
                            </div>

                            <div className="pt-2">
                                <button
                                    type="button"
                                    onClick={onDirectCheckIn}
                                    disabled={isCheckingIn}
                                    className="w-full sm:w-auto px-6 h-11 sm:h-10 bg-[#D6001C] hover:bg-[#B50017] text-white text-[13px] sm:text-xs font-bold rounded-xl shadow-xs inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                                >
                                    {isCheckingIn ? (
                                        <Loader2 className="w-4 h-4 animate-spin text-white" />
                                    ) : (
                                        <Play className="w-4 h-4 fill-current text-white" />
                                    )}
                                    <span>Mulai Kelas</span>
                                </button>
                            </div>
                        </>
                    )}
                </div>
            )}

            {sesiStatus.is_active && (
                <div className="space-y-3.5">
                    <div className="p-3 sm:px-4 bg-neutral-900 text-white rounded-xl flex flex-wrap items-center justify-between gap-2.5 shadow-2xs">
                        <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                            <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-xs font-bold truncate">
                                        {teacherDisplayName}
                                    </span>
                                    <span className="text-neutral-500 text-xs">&bull;</span>
                                    <span className="text-[11px] sm:text-xs text-neutral-300 font-mono shrink-0">
                                        Mulai {formatStartTime(sesiStatus.waktu_mulai || sesiStatus.waktu_check_in)}
                                    </span>
                                </div>
                            </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                            <button
                                type="button"
                                onClick={onSaveDraft}
                                disabled={submitting}
                                className="h-9 sm:h-8 px-3.5 text-xs font-semibold text-neutral-200 bg-neutral-800 hover:bg-neutral-700 rounded-lg transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                                <Save className="w-3.5 h-3.5 text-neutral-400" />
                                <span className="hidden sm:inline">Simpan Draf</span>
                                <span className="sm:hidden">Draf</span>
                            </button>
                            <button
                                type="button"
                                onClick={onOpenEndClassModal}
                                disabled={submitting}
                                className="h-9 sm:h-8 px-3.5 text-xs font-bold text-white bg-[#D6001C] hover:bg-[#B50017] rounded-lg transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                            >
                                {submitting ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                    <CheckCheck className="w-3.5 h-3.5" />
                                )}
                                <span>{submitting ? 'Menyimpan...' : 'Simpan & Akhiri'}</span>
                            </button>
                        </div>
                    </div>

                    <div className="md:hidden grid grid-cols-3 gap-1.5 bg-neutral-100 p-1 rounded-xl border border-neutral-200/80">
                        {[
                            {
                                step: 1 as const,
                                label: '1. Materi',
                                done: step1Done && !step1HasError,
                                hasError: step1HasError,
                            },
                            {
                                step: 2 as const,
                                label: `2. Absen (${attendanceStats.hadir})`,
                                done: students.length > 0,
                                hasError: false,
                            },
                            {
                                step: 3 as const,
                                label: '3. Foto',
                                done: step3Done && !step3HasError,
                                hasError: step3HasError,
                            },
                        ].map((item) => {
                            const active = mobileStep === item.step;
                            return (
                                <button
                                    key={item.step}
                                    type="button"
                                    onClick={() => setMobileStep(item.step)}
                                    className={clsx(
                                        'h-9 px-2 rounded-lg text-[11px] font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer truncate',
                                        active
                                            ? 'bg-white text-neutral-900 shadow-2xs border border-neutral-200/80'
                                            : 'text-neutral-500 hover:text-neutral-800',
                                        item.hasError && !active && 'text-[#D6001C]'
                                    )}
                                >
                                    <span className="truncate">{item.label}</span>
                                    {item.hasError ? (
                                        <span className="w-1.5 h-1.5 rounded-full bg-[#D6001C] shrink-0" />
                                    ) : item.done && !active ? (
                                        <Check className="w-3 h-3 text-emerald-600 shrink-0" />
                                    ) : null}
                                </button>
                            );
                        })}
                    </div>

                    <div
                        className={clsx(
                            '-mx-3.5 sm:-mx-6 md:mx-0 bg-white border-y md:border border-neutral-200/90 md:rounded-xl md:shadow-2xs px-4 py-4 sm:px-6 md:p-5 space-y-4',
                            mobileStep === 1 || mobileStep === 3 ? 'block' : 'hidden md:block'
                        )}
                    >
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-100 pb-2.5">
                            <div className="flex items-center gap-2 min-w-0">
                                <h3 className="text-xs font-bold text-neutral-900 uppercase tracking-wider truncate">
                                    <span className="hidden md:inline">Catatan Sesi Mengajar</span>
                                    <span className="md:hidden">
                                        {mobileStep === 1 ? '1. Materi & Catatan Kelas' : '3. Foto & Ringkasan Sesi'}
                                    </span>
                                </h3>
                                <span className="hidden sm:inline text-neutral-300">&bull;</span>
                                <span className="hidden sm:inline-flex items-center gap-1 text-xs font-medium text-neutral-600">
                                    <User className="w-3.5 h-3.5 text-neutral-400" />
                                    <span>{teacherDisplayName}</span>
                                </span>
                            </div>
                            <div className="flex items-center gap-1.5 text-xs text-neutral-700 shrink-0">
                                <span
                                    className="inline-flex items-center gap-1.5 h-8 px-2.5 bg-neutral-100 border border-neutral-200 rounded-lg text-xs font-semibold text-neutral-800 select-none"
                                    title="Tanggal sesi KBM terkunci sesuai sesi aktif"
                                >
                                    <Calendar className="w-3.5 h-3.5 text-neutral-500" />
                                    <span>{formatReadableDate(sessionDate)}</span>
                                </span>
                            </div>
                        </div>

                        <div className={clsx('space-y-4', mobileStep === 1 ? 'block' : 'hidden md:block')}>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 sm:gap-3">
                            <div className="space-y-1.5">
                                <label className="block text-xs font-semibold text-neutral-700">
                                    Modul Pembelajaran <span className="text-[#D6001C]">*</span>
                                </label>
                                <select
                                    id="jurnal-field-materi"
                                    value={selectedMateriId}
                                    onChange={(e) => setSelectedMateriId(e.target.value)}
                                    className={clsx(
                                        'w-full h-11 sm:h-9 px-3 rounded-lg border text-base sm:text-xs text-neutral-900 focus:outline-none focus:border-neutral-900 bg-white',
                                        fieldErrors.materi ? 'border-[#D6001C] bg-neutral-50/50' : 'border-neutral-200'
                                    )}
                                >
                                    <option value="">Pilih Modul</option>
                                    {matchedMaterialToday && (
                                        <option value={String(matchedMaterialToday.id_materi || matchedMaterialToday.id)}>
                                            {matchedMaterialToday.judul_materi || matchedMaterialToday.judul} (Hari Ini)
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
                                {fieldErrors.materi && (
                                    <p className="text-[11px] font-medium text-[#D6001C]">{fieldErrors.materi}</p>
                                )}
                                {!matchedMaterialToday && (
                                    <p className="text-xs text-neutral-500 flex items-center justify-between pt-0.5">
                                        <span>Belum terjadwal</span>
                                        <Link
                                            href={`/materials?date=${sessionDate}`}
                                            className="text-neutral-900 hover:text-[#D6001C] underline font-semibold py-1"
                                        >
                                            Kelola Materi
                                        </Link>
                                    </p>
                                )}
                            </div>

                            <div className="space-y-1.5 md:col-span-2">
                                <label className="block text-xs font-semibold text-neutral-700">
                                    Ringkasan Materi &amp; KBM <span className="text-[#D6001C]">*</span>
                                </label>
                                <input
                                    id="jurnal-field-ringkasan"
                                    type="text"
                                    value={ringkasanJurnal}
                                    onChange={(e) => setRingkasanJurnal(e.target.value)}
                                    placeholder="Ringkasan singkat pertemuan..."
                                    className={clsx(
                                        'w-full h-11 sm:h-9 px-3 rounded-lg border text-base sm:text-xs text-neutral-900 focus:outline-none focus:border-neutral-900 placeholder:text-neutral-400',
                                        fieldErrors.ringkasan ? 'border-[#D6001C] bg-neutral-50/50' : 'border-neutral-200'
                                    )}
                                />
                                {fieldErrors.ringkasan && (
                                    <p className="text-[11px] font-medium text-[#D6001C]">{fieldErrors.ringkasan}</p>
                                )}
                            </div>
                        </div>

                        <div id="jurnal-field-activities" className="space-y-2 pt-1 border-t border-neutral-100">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-3">
                                <div className="space-y-1.5">
                                    <label className="block text-xs font-semibold text-neutral-700">
                                        Aktivitas Teori <span className="text-neutral-400 font-normal">(min. salah satu *)</span>
                                    </label>
                                    <textarea
                                        rows={2}
                                        value={theoryActivities}
                                        onChange={(e) => setTheoryActivities(e.target.value)}
                                        placeholder="Penjelasan konsep atau diskusi..."
                                        className={clsx(
                                            'w-full px-3 py-2 rounded-lg border text-base sm:text-xs text-neutral-900 focus:outline-none focus:border-neutral-900 placeholder:text-neutral-400 resize-none',
                                            fieldErrors.activities ? 'border-[#D6001C] bg-neutral-50/50' : 'border-neutral-200'
                                        )}
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <label className="block text-xs font-semibold text-neutral-700">
                                        Aktivitas Praktik <span className="text-neutral-400 font-normal">(min. salah satu *)</span>
                                    </label>
                                    <textarea
                                        rows={2}
                                        value={practiceActivities}
                                        onChange={(e) => setPracticeActivities(e.target.value)}
                                        placeholder="Lab, simulasi, atau pengerjaan..."
                                        className={clsx(
                                            'w-full px-3 py-2 rounded-lg border text-base sm:text-xs text-neutral-900 focus:outline-none focus:border-neutral-900 placeholder:text-neutral-400 resize-none',
                                            fieldErrors.activities ? 'border-[#D6001C] bg-neutral-50/50' : 'border-neutral-200'
                                        )}
                                    />
                                </div>
                            </div>
                            {fieldErrors.activities && (
                                <p className="text-[11px] font-medium text-[#D6001C]">{fieldErrors.activities}</p>
                            )}
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-3 pt-1 border-t border-neutral-100">
                            <div className="space-y-1.5">
                                <label className="block text-xs font-semibold text-neutral-700">
                                    Kendala Pembelajaran
                                </label>
                                <input
                                    type="text"
                                    value={challenges}
                                    onChange={(e) => setChallenges(e.target.value)}
                                    placeholder="Hambatan alat atau pemahaman..."
                                    className="w-full h-11 sm:h-9 px-3 rounded-lg border border-neutral-200 text-base sm:text-xs text-neutral-900 focus:outline-none focus:border-neutral-900 placeholder:text-neutral-400"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <label className="block text-xs font-semibold text-neutral-700">
                                    Rekomendasi Sesi Berikutnya
                                </label>
                                <textarea
                                    rows={2}
                                    value={rekomendasiBerikutnya}
                                    onChange={(e) => setRekomendasiBerikutnya(e.target.value)}
                                    placeholder="Lanjutan materi sesi berikutnya..."
                                    className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-base sm:text-xs text-neutral-900 focus:outline-none focus:border-neutral-900 placeholder:text-neutral-400 resize-y min-h-[56px]"
                                />
                            </div>
                        </div>
                        </div>

                        <div
                            id="jurnal-field-foto"
                            className={clsx('space-y-2.5 pt-1', mobileStep === 3 ? 'block' : 'hidden md:block')}
                        >
                            {step1HasError && (
                                <div className="md:hidden flex items-center justify-between gap-2 p-2.5 rounded-lg border border-[#D6001C]/40 bg-neutral-50 text-xs">
                                    <span className="font-medium text-[#D6001C]">
                                        Ada bagian materi/catatan di Langkah 1 yang belum lengkap.
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => setMobileStep(1)}
                                        className="shrink-0 font-bold text-neutral-900 underline cursor-pointer"
                                    >
                                        Perbaiki
                                    </button>
                                </div>
                            )}

                            <div className="md:hidden rounded-xl border border-neutral-200 bg-neutral-50/70 divide-y divide-neutral-200/80 text-xs">
                                <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                                    <span className="text-neutral-500">Modul</span>
                                    <button
                                        type="button"
                                        onClick={() => setMobileStep(1)}
                                        className={clsx(
                                            'font-semibold truncate max-w-[210px] text-right cursor-pointer',
                                            selectedMateriObj ? 'text-neutral-900' : 'text-[#D6001C]'
                                        )}
                                    >
                                        {selectedMateriObj
                                            ? selectedMateriObj.judul_materi || selectedMateriObj.judul
                                            : 'Pilih Modul'}
                                    </button>
                                </div>
                                <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                                    <span className="text-neutral-500">Presensi Siswa</span>
                                    <button
                                        type="button"
                                        onClick={() => setMobileStep(2)}
                                        className="font-semibold text-neutral-900 cursor-pointer"
                                    >
                                        {attendanceStats.hadir}/{students.length} Hadir &middot; Ubah
                                    </button>
                                </div>
                            </div>
                            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5">
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept="image/png,image/jpeg,image/jpg"
                                    onChange={onFotoChange}
                                    className="hidden"
                                />
                                <button
                                    type="button"
                                    onClick={() => fileInputRef.current?.click()}
                                    className={clsx(
                                        'w-full sm:w-auto h-11 sm:h-9 px-3.5 border text-[13px] sm:text-xs font-semibold rounded-lg inline-flex items-center justify-center sm:justify-start gap-2 cursor-pointer transition-colors shadow-2xs',
                                        fotoFile || sesiStatus.foto_dokumentasi
                                            ? 'bg-neutral-100 text-neutral-900 border-neutral-300'
                                            : fieldErrors.foto
                                            ? 'bg-neutral-50 text-[#D6001C] border-[#D6001C]'
                                            : 'bg-white text-neutral-700 border-neutral-200 hover:bg-neutral-50'
                                    )}
                                >
                                <Camera className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-neutral-600" />
                                <span>
                                    {fotoFile
                                        ? 'Ganti Foto'
                                        : sesiStatus.foto_dokumentasi
                                        ? 'Foto Tersimpan'
                                        : 'Lampirkan Foto'}
                                </span>
                                {!fotoFile && !sesiStatus.foto_dokumentasi && (
                                    <span className="text-[#D6001C] font-bold text-xs sm:text-[11px]">*Wajib</span>
                                )}
                            </button>

                            {fotoFile ? (
                                <div className="flex items-center justify-between sm:justify-start gap-2 px-3 py-1.5 bg-neutral-50 rounded-lg border border-neutral-200 text-xs">
                                    <div className="flex items-center gap-1.5 min-w-0">
                                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                        <span className="text-xs text-neutral-700 font-mono truncate max-w-[200px]">
                                            {fotoFile.name}
                                        </span>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={onRemoveFoto}
                                        className="p-1.5 -mr-1 text-neutral-400 hover:text-red-600 cursor-pointer shrink-0"
                                        title="Hapus foto"
                                    >
                                        <X className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                                    </button>
                                </div>
                            ) : sesiStatus.foto_dokumentasi ? (
                                <div className="flex items-center gap-1.5 px-3 py-2 bg-neutral-50 rounded-lg border border-neutral-200 text-xs">
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                    <span className="text-xs text-neutral-700 font-mono">
                                        Foto Tersimpan
                                    </span>
                                </div>
                            ) : null}
                            </div>
                            {fieldErrors.foto && (
                                <p className="text-[11px] font-medium text-[#D6001C]">{fieldErrors.foto}</p>
                            )}
                        </div>
                    </div>

                    <div
                        className={clsx(
                            '-mx-3.5 sm:-mx-6 md:mx-0 bg-white border-y md:border border-neutral-200/90 md:rounded-xl md:shadow-2xs overflow-hidden',
                            mobileStep === 2 ? 'block' : 'hidden md:block'
                        )}
                    >
                        <div className="px-3.5 sm:px-6 md:px-5 pt-3.5 md:pt-5 pb-3 space-y-3">
                            <div className="flex items-center justify-between gap-3 border-b border-neutral-100 pb-2.5">
                                <h3 className="text-xs font-bold text-neutral-900 uppercase tracking-wider">
                                    Presensi Siswa ({students.length})
                                </h3>

                                <button
                                    type="button"
                                    onClick={onMarkAllPresent}
                                    className="h-9 px-3.5 bg-neutral-100 hover:bg-neutral-200 text-neutral-800 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
                                >
                                    <Check className="w-3.5 h-3.5 text-neutral-700" />
                                    <span>Hadirkan Semua</span>
                                </button>
                            </div>

                            <div className="flex items-center gap-1.5 font-mono text-xs font-semibold text-neutral-700 flex-wrap">
                                <span className="px-2.5 py-0.5 rounded bg-neutral-100 text-neutral-800">
                                    {attendanceStats.hadir} Hadir
                                </span>
                                <span className="px-2.5 py-0.5 rounded bg-neutral-100 text-neutral-800">
                                    {attendanceStats.izin} Izin
                                </span>
                                <span className="px-2.5 py-0.5 rounded bg-neutral-100 text-neutral-800">
                                    {attendanceStats.sakit} Sakit
                                </span>
                                <span className="px-2.5 py-0.5 rounded bg-neutral-100 text-neutral-800">
                                    {attendanceStats.alfa} Alpa
                                </span>
                            </div>
                        </div>

                        <div className="hidden md:block px-5 pb-5">
                            <div className="overflow-x-auto border border-neutral-200/80 rounded-xl bg-white">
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
                                                                <p className="text-[11px] text-neutral-500 font-mono truncate">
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
                                                                { key: 'alfa' as const, label: 'A', title: 'Alpa' },
                                                            ].map((opt) => {
                                                                const isSelected = currentStatus === opt.key;
                                                                return (
                                                                    <button
                                                                        key={opt.key}
                                                                        type="button"
                                                                        title={opt.title}
                                                                        onClick={() => onAttendanceChange(sid, opt.key)}
                                                                        className={clsx(
                                                                            'w-8 h-7.5 rounded-md text-xs font-semibold transition-all cursor-pointer flex items-center justify-center',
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
                                                                placeholder="Catatan (opsional)..."
                                                                value={attendanceNotes[sid] || ''}
                                                                onChange={(e) => onNoteChange(sid, e.target.value)}
                                                                onBlur={() => onNoteBlur(sid)}
                                                                className="w-full h-8 px-2.5 text-xs bg-white border border-neutral-200 rounded-lg focus:outline-none focus:border-neutral-900 transition-colors placeholder:text-neutral-400"
                                                            />
                                                        ) : (
                                                            <div className="flex items-center gap-2">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => onLateToggle(sid)}
                                                                    className={clsx(
                                                                        'h-7.5 px-2.5 rounded-md text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap',
                                                                        lateStatus[sid]
                                                                            ? 'bg-white text-amber-700 border-amber-400 font-bold'
                                                                            : 'bg-neutral-50 text-neutral-600 border-neutral-200 hover:text-neutral-900'
                                                                    )}
                                                                >
                                                                    {lateStatus[sid] ? 'Telat ✓' : 'Tandai Telat'}
                                                                </button>
                                                                {lateStatus[sid] && (
                                                                    <div className="inline-flex items-center gap-1 text-xs text-neutral-600">
                                                                        <input
                                                                            type="number"
                                                                            min={1}
                                                                            max={240}
                                                                            value={lateMinutes[sid] ?? 15}
                                                                            onChange={(e) => onLateMinutesChange(sid, Number(e.target.value))}
                                                                            onBlur={() => onNoteBlur(sid)}
                                                                            className="w-14 h-7.5 px-1.5 text-center font-mono text-xs border border-neutral-200 rounded-md focus:outline-none focus:border-neutral-900"
                                                                        />
                                                                        <span>mnt</span>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>
                            </div>
                        </div>

                        <div className="block md:hidden divide-y divide-neutral-200/80 border-t border-neutral-200/80 bg-white">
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
                                        <div key={sid} className="px-3.5 sm:px-6 py-3.5 space-y-2.5">
                                            <div className="flex items-center gap-3 min-w-0">
                                                <div className="w-9 h-9 rounded-full bg-neutral-100 border border-neutral-200 overflow-hidden shrink-0">
                                                    <Image
                                                        src={getSafeAvatarUrl(undefined, s.name || s.nama_lengkap)}
                                                        alt={s.name}
                                                        width={36}
                                                        height={36}
                                                        unoptimized
                                                        className="w-full h-full object-cover"
                                                    />
                                                </div>
                                                <div className="min-w-0 flex-1">
                                                    <p className="font-bold text-sm text-neutral-900 truncate">
                                                        {s.name || s.nama_lengkap}
                                                    </p>
                                                    <p className="text-xs text-neutral-500 font-mono truncate">
                                                        {s.identifier || s.username || '-'} • {s.class || s.kelas || 'XI DTP'}
                                                    </p>
                                                </div>
                                            </div>

                                            <div className="grid grid-cols-4 gap-1.5 bg-neutral-100 p-1 rounded-xl border border-neutral-200/80">
                                                {[
                                                    { key: 'hadir' as const, label: 'Hadir' },
                                                    { key: 'izin' as const, label: 'Izin' },
                                                    { key: 'sakit' as const, label: 'Sakit' },
                                                    { key: 'alfa' as const, label: 'Alpa' },
                                                ].map((opt) => {
                                                    const isSelected = currentStatus === opt.key;
                                                    return (
                                                        <button
                                                            key={opt.key}
                                                            type="button"
                                                            onClick={() => onAttendanceChange(sid, opt.key)}
                                                            className={clsx(
                                                                'h-10 rounded-lg text-xs font-bold transition-all text-center cursor-pointer flex items-center justify-center',
                                                                isSelected
                                                                    ? 'bg-neutral-900 text-white shadow-2xs'
                                                                    : 'text-neutral-600 hover:text-neutral-900 active:bg-neutral-200/70'
                                                            )}
                                                        >
                                                            {opt.label}
                                                        </button>
                                                    );
                                                })}
                                            </div>

                                            {shouldShowNote ? (
                                                <input
                                                    type="text"
                                                    placeholder="Catatan (opsional)..."
                                                    value={attendanceNotes[sid] || ''}
                                                    onChange={(e) => onNoteChange(sid, e.target.value)}
                                                    onBlur={() => onNoteBlur(sid)}
                                                    className="w-full h-10 px-3 text-base sm:text-xs bg-neutral-50 border border-neutral-200 rounded-lg focus:outline-none focus:border-neutral-900 placeholder:text-neutral-400"
                                                />
                                            ) : (
                                                <div className="flex items-center gap-2.5 pt-0.5">
                                                    <button
                                                        type="button"
                                                        onClick={() => onLateToggle(sid)}
                                                        className={clsx(
                                                            'h-9 px-3 rounded-lg text-xs font-semibold border transition-colors cursor-pointer',
                                                            lateStatus[sid]
                                                                ? 'bg-white text-amber-700 border-amber-400 font-bold'
                                                                : 'bg-neutral-50 text-neutral-600 border-neutral-200'
                                                        )}
                                                    >
                                                        {lateStatus[sid] ? 'Telat ✓' : 'Telat?'}
                                                    </button>
                                                    {lateStatus[sid] && (
                                                        <div className="inline-flex items-center gap-1.5 text-xs text-neutral-600">
                                                            <input
                                                                type="number"
                                                                min={1}
                                                                max={240}
                                                                value={lateMinutes[sid] ?? 15}
                                                                onChange={(e) => onLateMinutesChange(sid, Number(e.target.value))}
                                                                onBlur={() => onNoteBlur(sid)}
                                                                className="w-20 h-9 px-2 text-center font-mono text-base sm:text-xs border border-neutral-200 rounded-lg focus:outline-none focus:border-neutral-900"
                                                            />
                                                            <span>menit</span>
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>

                    <div className="sticky bottom-22 md:bottom-4 z-20 bg-white/95 backdrop-blur-md rounded-2xl border border-neutral-200/90 p-3 shadow-lg">
                        <div className="flex md:hidden items-center justify-between gap-2.5">
                            {mobileStep === 1 ? (
                                <>
                                    <button
                                        type="button"
                                        onClick={onSaveDraft}
                                        disabled={submitting}
                                        className="h-11 px-3.5 bg-white hover:bg-neutral-100 text-neutral-800 text-[13px] font-semibold rounded-xl border border-neutral-200 transition-all inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                                    >
                                        <Save className="w-3.5 h-3.5 text-neutral-500" />
                                        <span>Simpan Draf</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setMobileStep(2)}
                                        className="flex-1 h-11 px-4 bg-neutral-900 hover:bg-neutral-800 text-white text-[13px] font-bold rounded-xl shadow-xs transition-all inline-flex items-center justify-center gap-1.5 cursor-pointer"
                                    >
                                        <span>Lanjut: Absen Siswa</span>
                                        <ChevronRight className="w-4 h-4" />
                                    </button>
                                </>
                            ) : mobileStep === 2 ? (
                                <>
                                    <button
                                        type="button"
                                        onClick={() => setMobileStep(1)}
                                        className="h-11 px-3.5 bg-white hover:bg-neutral-100 text-neutral-800 text-[13px] font-semibold rounded-xl border border-neutral-200 transition-all inline-flex items-center gap-1 cursor-pointer"
                                    >
                                        <ChevronLeft className="w-4 h-4 text-neutral-500" />
                                        <span>Materi</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setMobileStep(3)}
                                        className="flex-1 h-11 px-4 bg-neutral-900 hover:bg-neutral-800 text-white text-[13px] font-bold rounded-xl shadow-xs transition-all inline-flex items-center justify-center gap-1.5 cursor-pointer"
                                    >
                                        <span>Lanjut: Foto &amp; Tutup</span>
                                        <ChevronRight className="w-4 h-4" />
                                    </button>
                                </>
                            ) : (
                                <>
                                    <button
                                        type="button"
                                        onClick={() => setMobileStep(2)}
                                        className="h-11 px-3.5 bg-white hover:bg-neutral-100 text-neutral-800 text-[13px] font-semibold rounded-xl border border-neutral-200 transition-all inline-flex items-center gap-1 cursor-pointer"
                                    >
                                        <ChevronLeft className="w-4 h-4 text-neutral-500" />
                                        <span>Absen</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={onOpenEndClassModal}
                                        disabled={submitting}
                                        className="flex-1 h-11 px-4 bg-[#D6001C] hover:bg-[#B50017] text-white text-[13px] font-bold rounded-xl shadow-xs transition-all inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                                    >
                                        {submitting ? (
                                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        ) : (
                                            <CheckCheck className="w-3.5 h-3.5" />
                                        )}
                                        <span>{submitting ? 'Menyimpan...' : 'Simpan & Akhiri'}</span>
                                    </button>
                                </>
                            )}
                        </div>

                        <div className="hidden md:flex items-center justify-between gap-3">
                            <div className="text-xs text-neutral-600 font-mono">
                                <span className="font-bold text-neutral-900">{attendanceStats.hadir}</span>/{students.length} Hadir
                            </div>

                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={onSaveDraft}
                                    disabled={submitting}
                                    className="h-9 px-3.5 bg-white hover:bg-neutral-100 text-neutral-800 text-xs font-semibold rounded-xl border border-neutral-200 transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                                >
                                    <Save className="w-3.5 h-3.5 text-neutral-500" />
                                    <span>Simpan Draf</span>
                                </button>

                                <button
                                    type="button"
                                    onClick={onOpenEndClassModal}
                                    disabled={submitting}
                                    className="h-9 px-4 bg-[#D6001C] hover:bg-[#B50017] text-white text-xs font-bold rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                                >
                                    {submitting ? (
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                        <CheckCheck className="w-3.5 h-3.5" />
                                    )}
                                    <span>{submitting ? 'Menyimpan...' : 'Simpan & Akhiri Kelas'}</span>
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
