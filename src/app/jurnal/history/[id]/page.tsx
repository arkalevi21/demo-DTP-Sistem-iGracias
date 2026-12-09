'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useParams, useRouter } from 'next/navigation';
import {
    ArrowLeft,
    AlertCircle,
    Loader2,
    ExternalLink,
    Trophy,
    Search,
    Printer,
    Calendar,
    User,
} from 'lucide-react';
import clsx from 'clsx';
import { journalService, saveJournalStructuredMeta } from '@/services/journalService';
import { useSidebar } from '@/components/SidebarContext';
import { JournalEntry, JournalFollowUpStatus } from '@/types';
import { getSafeAvatarUrl } from '@/utils/imageHelper';
import { EmptyState } from '@/components/ui/EmptyState';

interface MergedStudentRow {
    key: string;
    name: string;
    identifier: string;
    kelas: string;
    attendanceStatus?: 'hadir' | 'izin' | 'sakit' | 'alfa' | string;
    attendanceNote?: string;
    is_terlambat?: boolean;
    menit_terlambat?: number;
    capaian_kompetensi?: string;
    flag?: 'green' | 'yellow' | 'red';
    status_portofolio?: string;
    kategori_mapping?: string;
    is_kandidat_lomba?: boolean;
    is_perlu_recovery?: boolean;
    evalNote?: string;
}

export default function DetailJurnalHistoryPage() {
    const params = useParams();
    const router = useRouter();
    const { userRole } = useSidebar();
    const sessionId = (params?.id as string) || '';

    const [entry, setEntry] = useState<JournalEntry | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [studentSearch, setStudentSearch] = useState('');
    const [selectedPhoto, setSelectedPhoto] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState<'catatan' | 'siswa'>('catatan');
    const [validasiNote, setValidasiNote] = useState('');
    const [isValidating, setIsValidating] = useState(false);
    const [validasiMsg, setValidasiMsg] = useState<string | null>(null);
    const [followUpMsg, setFollowUpMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
    const [isSavingFollowUp, setIsSavingFollowUp] = useState(false);

    const isAdmin = userRole === 'admin';
    const isMentor = userRole === 'internal_mentor' || userRole === 'industry_mentor';

    useEffect(() => {
        if (typeof window !== 'undefined') {
            const tabParam = new URLSearchParams(window.location.search).get('tab');
            if (tabParam === 'siswa') {
                setActiveTab('siswa');
            }
        }
    }, []);

    useEffect(() => {
        let isMounted = true;
        async function fetchDetail() {
            if (!sessionId) return;
            setIsLoading(true);
            try {
                const data = await journalService.getById(sessionId);
                if (isMounted) {
                    setEntry(data);
                    setValidasiNote(data?.catatan_validasi || '');
                }
            } catch {
                if (isMounted) {
                    setEntry(null);
                }
            } finally {
                if (isMounted) {
                    setIsLoading(false);
                }
            }
        }
        fetchDetail();
        return () => {
            isMounted = false;
        };
    }, [sessionId]);

    const formatClock = (timeStr?: string) => {
        if (!timeStr) return null;
        const date = new Date(timeStr);
        if (isNaN(date.getTime())) return null;
        return date.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    };

    const formatDateTimeRange = (start?: string, end?: string, fallbackDate?: string) => {
        const ref = start || fallbackDate;
        if (!ref) return '-';
        const dateObj = new Date(ref);
        const dateLabel = isNaN(dateObj.getTime())
            ? ref
            : dateObj.toLocaleDateString('id-ID', {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
              });
        const tStart = formatClock(start);
        const tEnd = formatClock(end);
        if (tStart && tEnd) return `${dateLabel}, ${tStart}–${tEnd} WIB`;
        if (tStart) return `${dateLabel}, ${tStart} WIB`;
        return dateLabel;
    };

    const handleValidateJournal = async (status: 'disetujui' | 'perlu_revisi') => {
        if (!entry) return;
        const targetId = String(entry.id || entry.id_sesi || sessionId);
        setIsValidating(true);
        setValidasiMsg(null);
        try {
            const updated = await journalService.validateJournal(targetId, status, validasiNote.trim() || undefined);
            setEntry((prev) =>
                prev
                    ? {
                          ...prev,
                          status_validasi: updated?.status_validasi || status,
                          catatan_validasi: updated?.catatan_validasi ?? (validasiNote.trim() || undefined),
                      }
                    : prev
            );
            setValidasiMsg(status === 'disetujui' ? 'Tervalidasi.' : 'Permintaan revisi terkirim.');
        } catch {
            setValidasiMsg('Gagal menyimpan validasi.');
        } finally {
            setIsValidating(false);
        }
    };

    const evaluations = useMemo(() => entry?.evaluations || [], [entry?.evaluations]);
    const presensiList = useMemo(() => entry?.presensi || [], [entry?.presensi]);

    const mergedStudents = useMemo<MergedStudentRow[]>(() => {
        const map = new Map<string, MergedStudentRow>();

        presensiList.forEach((rawP, idx) => {
            const p = rawP as NonNullable<JournalEntry['presensi']>[number] & {
                siswa?: { nama_lengkap?: string; nomor_induk?: string; username?: string; kelas?: string };
            };
            const name = p.studentName || p.siswa?.nama_lengkap || 'Siswa DTP';
            const key = String(p.siswa_id || name || idx);
            map.set(key, {
                key,
                name,
                identifier: p.identifier || p.siswa?.nomor_induk || p.siswa?.username || '-',
                kelas: p.kelas || p.siswa?.kelas || 'XI DTP',
                attendanceStatus: p.status_kehadiran || 'hadir',
                attendanceNote: p.catatan || undefined,
                is_terlambat: p.is_terlambat,
                menit_terlambat: p.menit_terlambat ?? undefined,
            });
        });

        evaluations.forEach((ev, idx) => {
            const name = ev.studentName || 'Siswa DTP';
            const rawKey = String(ev.studentId || ev.siswa_id || name || idx);
            const existing =
                map.get(rawKey) ||
                Array.from(map.values()).find((r) => r.name.toLowerCase() === name.toLowerCase());

            if (existing) {
                existing.capaian_kompetensi = ev.capaian_kompetensi;
                existing.flag = ev.flag;
                existing.status_portofolio = ev.status_portofolio;
                existing.kategori_mapping = ev.kategori_mapping;
                existing.is_kandidat_lomba = ev.is_kandidat_lomba;
                existing.is_perlu_recovery = ev.is_perlu_recovery;
                existing.evalNote = ev.note || ev.komentar || undefined;
            } else {
                map.set(rawKey, {
                    key: rawKey,
                    name,
                    identifier: ev.identifier || ev.nisn || '-',
                    kelas: ev.kelas || 'XI DTP',
                    capaian_kompetensi: ev.capaian_kompetensi,
                    flag: ev.flag,
                    status_portofolio: ev.status_portofolio,
                    kategori_mapping: ev.kategori_mapping,
                    is_kandidat_lomba: ev.is_kandidat_lomba,
                    is_perlu_recovery: ev.is_perlu_recovery,
                    evalNote: ev.note || ev.komentar || undefined,
                });
            }
        });

        return Array.from(map.values());
    }, [presensiList, evaluations]);

    const filteredStudents = useMemo(() => {
        const q = studentSearch.toLowerCase().trim();
        if (!q) return mergedStudents;
        return mergedStudents.filter(
            (s) => s.name.toLowerCase().includes(q) || s.identifier.toLowerCase().includes(q)
        );
    }, [mergedStudents, studentSearch]);

    if (isLoading) {
        return (
            <div className="w-full max-w-[1680px] mx-auto py-24 flex flex-col items-center justify-center gap-3">
                <Loader2 className="w-8 h-8 text-[#D6001C] animate-spin" />
                <p className="text-xs font-medium text-neutral-500">Memuat detail jurnal...</p>
            </div>
        );
    }

    if (!entry) {
        return (
            <div className="w-full max-w-[1680px] mx-auto py-12">
                <div className="bg-white rounded-2xl border border-neutral-200/90 shadow-2xs p-10 text-center max-w-lg mx-auto space-y-4">
                    <EmptyState
                        icon={AlertCircle}
                        title="Data Sesi Tidak Ditemukan"
                        description="Sesi jurnal yang Anda cari tidak tersedia."
                        actionLabel="Kembali ke Riwayat"
                        onAction={() => router.push('/jurnal/history')}
                    />
                </div>
            </div>
        );
    }

    const attStats = entry.attendanceStats || {
        hadir: presensiList.filter((p) => p.status_kehadiran === 'hadir').length,
        izin: presensiList.filter((p) => p.status_kehadiran === 'izin').length,
        sakit: presensiList.filter((p) => p.status_kehadiran === 'sakit').length,
        alfa: presensiList.filter((p) => p.status_kehadiran === 'alfa' || (p.status_kehadiran as string) === 'alpa').length,
        total: presensiList.length,
        percentage:
            presensiList.length > 0
                ? Math.round((presensiList.filter((p) => p.status_kehadiran === 'hadir').length / presensiList.length) * 100)
                : 100,
    };

    const greenCount = evaluations.filter((e) => e.capaian_kompetensi === 'tercapai' || e.flag === 'green').length;
    const portoDone = evaluations.filter((e) => e.status_portofolio === 'selesai').length;
    const kandidatCount = evaluations.filter((e) => e.is_kandidat_lomba).length;
    const recoveryCount = evaluations.filter((e) => e.is_perlu_recovery).length;

    const validasiBadge =
        entry.status_sesi === 'aktif'
            ? { label: 'Berlangsung', cls: 'text-[#D6001C] border-red-300' }
            : entry.status_validasi === 'disetujui'
            ? { label: 'Tervalidasi', cls: 'text-emerald-700 border-emerald-300' }
            : entry.status_validasi === 'perlu_revisi'
            ? { label: 'Perlu Revisi', cls: 'text-amber-700 border-amber-300' }
            : { label: 'Menunggu Validasi', cls: 'text-neutral-600 border-neutral-300' };

    const renderValidationSection = () => {
        if (!isAdmin && !entry.catatan_validasi) return null;
        return (
            <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-neutral-900">Validasi Admin</span>
                    <span className={clsx('px-2 py-0.5 rounded-full text-[10px] font-semibold border bg-white', validasiBadge.cls)}>
                        {validasiBadge.label}
                    </span>
                </div>

                {entry.catatan_validasi && !isAdmin && (
                    <div className="space-y-2">
                        <p className="text-xs text-neutral-700 leading-relaxed">{entry.catatan_validasi}</p>
                        {isMentor && entry.status_validasi === 'perlu_revisi' && (
                            <Link
                                href={`/jurnal?revisi=${encodeURIComponent(String(entry.id || entry.id_sesi || sessionId))}`}
                                className="inline-flex items-center justify-center w-full h-9 px-3 rounded-xl bg-[#D6001C] hover:bg-[#B50017] text-white text-xs font-bold transition-colors"
                            >
                                Revisi Jurnal Sekarang
                            </Link>
                        )}
                    </div>
                )}

                {!entry.catatan_validasi && !isAdmin && isMentor && entry.status_validasi === 'perlu_revisi' && (
                    <Link
                        href={`/jurnal?revisi=${encodeURIComponent(String(entry.id || entry.id_sesi || sessionId))}`}
                        className="inline-flex items-center justify-center w-full h-9 px-3 rounded-xl bg-[#D6001C] hover:bg-[#B50017] text-white text-xs font-bold transition-colors"
                    >
                        Revisi Jurnal Sekarang
                    </Link>
                )}

                {isAdmin && (
                    <div className="space-y-2">
                        <input
                            type="text"
                            placeholder="Catatan validasi atau revisi..."
                            value={validasiNote}
                            onChange={(e) => setValidasiNote(e.target.value)}
                            className="w-full h-10 sm:h-9 px-3 rounded-xl border border-neutral-200 bg-white text-base sm:text-xs text-neutral-800 focus:outline-none focus:border-neutral-900"
                        />
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                disabled={isValidating}
                                onClick={() => handleValidateJournal('disetujui')}
                                className="flex-1 h-8.5 px-3 bg-neutral-900 hover:bg-black text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                            >
                                Validasi
                            </button>
                            <button
                                type="button"
                                disabled={isValidating}
                                onClick={() => handleValidateJournal('perlu_revisi')}
                                className="flex-1 h-8.5 px-3 bg-white hover:bg-neutral-50 text-amber-700 border border-amber-300 text-xs font-semibold rounded-xl transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                            >
                                Minta Revisi
                            </button>
                        </div>
                        {validasiMsg && <p className="text-[11px] font-semibold text-neutral-700">{validasiMsg}</p>}
                    </div>
                )}
            </div>
        );
    };

    const getAttendancePill = (status?: string) => {
        const st = (status || '').toLowerCase();
        if (st === 'hadir') return { label: 'Hadir', cls: 'text-emerald-700 border-emerald-300' };
        if (st === 'izin') return { label: 'Izin', cls: 'text-blue-700 border-blue-300' };
        if (st === 'sakit') return { label: 'Sakit', cls: 'text-amber-700 border-amber-300' };
        if (st === 'alfa' || st === 'alpa') return { label: 'Alpa', cls: 'text-[#D6001C] border-red-300' };
        return null;
    };

    const getCapaianPill = (row: MergedStudentRow) => {
        if (!row.capaian_kompetensi && !row.flag) return null;
        if (row.capaian_kompetensi === 'tercapai' || row.flag === 'green') {
            return { label: 'Tercapai', cls: 'text-emerald-700 border-emerald-300' };
        }
        if (row.capaian_kompetensi === 'pendampingan' || row.flag === 'red') {
            return { label: 'Pendampingan', cls: 'text-[#D6001C] border-red-300' };
        }
        return { label: 'Proses', cls: 'text-neutral-700 border-neutral-300' };
    };

    return (
        <div className="w-full max-w-[1680px] mx-auto space-y-0 md:space-y-5 pb-16">
            {/* ── BREADCRUMB & HEADER AKSI (Desktop; Mobile hanya breadcrumb siswa) ── */}
            <div className={clsx('items-center justify-between gap-2 pt-0.5 md:pt-1', userRole !== 'student' ? 'hidden md:flex' : 'flex mb-2 md:mb-0')}>
                <div className="flex items-center gap-2 text-xs text-neutral-500 min-w-0">
                    <Link
                        href="/jurnal/history"
                        className="hover:text-neutral-900 transition-colors flex items-center gap-1 font-semibold shrink-0"
                    >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Riwayat Jurnal</span>
                    </Link>
                    <span className="text-neutral-300">/</span>
                    <span className="font-mono text-neutral-900 font-bold truncate max-w-xs">
                        {entry.topic || 'Detail Sesi'}
                    </span>
                </div>

                <div className="hidden md:flex items-center gap-2 shrink-0">
                    <button
                        type="button"
                        onClick={() => window.print()}
                        className="inline-flex items-center gap-1.5 h-8.5 px-3 bg-white border border-neutral-200/90 hover:border-neutral-900 rounded-xl text-neutral-800 text-xs font-semibold shadow-2xs transition-all cursor-pointer"
                    >
                        <Printer className="w-3.5 h-3.5 text-neutral-500" />
                        <span>Cetak</span>
                    </button>
                    <Link
                        href="/jurnal/history"
                        className="inline-flex items-center gap-1.5 h-8.5 px-3.5 bg-neutral-900 hover:bg-black text-white rounded-xl text-xs font-semibold shadow-2xs transition-all cursor-pointer"
                    >
                        <span>Kembali</span>
                    </Link>
                </div>
            </div>

            {/* ── FLAT DOCUMENT HEADER (Tanpa Hero Card Tebal & Tanpa Middot Berlebihan) ── */}
            <div
                className={clsx(
                    '-mx-3.5 sm:-mx-6 md:mx-0 bg-white md:bg-transparent border-b border-neutral-200/80 px-4 py-3.5 md:px-0 md:pt-0 md:pb-4 space-y-2.5',
                    userRole !== 'student' && '-mt-3.5 sm:-mt-6 md:mt-0'
                )}
            >
                <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-neutral-100 text-neutral-800">
                            {entry.subject || 'Bidang DTP'}
                        </span>
                        <span className={clsx('inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border bg-white', validasiBadge.cls)}>
                            {validasiBadge.label}
                        </span>
                    </div>

                    <button
                        type="button"
                        onClick={() => window.print()}
                        title="Cetak Laporan"
                        aria-label="Cetak Laporan"
                        className="md:hidden inline-flex items-center justify-center w-8 h-8 rounded-lg border border-neutral-200 bg-neutral-50 text-neutral-600 hover:text-neutral-900 shrink-0 cursor-pointer"
                    >
                        <Printer className="w-3.5 h-3.5" />
                    </button>
                </div>

                <h1 className="text-lg sm:text-2xl font-black text-neutral-900 tracking-tight leading-snug">
                    {entry.topic || 'Sesi Pembelajaran DTP'}
                </h1>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-neutral-600">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-neutral-800">
                        <User className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                        <span>{entry.mentorName || 'Pengajar'}</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                        <span>{formatDateTimeRange(entry.waktu_mulai, entry.waktu_selesai, entry.date)}</span>
                    </span>
                </div>
            </div>

            {/* ── MOBILE/TABLET COMPACT KPI STRIP (1 BARIS RINGKAS) ── */}
            <div className="-mx-3.5 sm:-mx-6 md:mx-0 lg:hidden bg-white md:rounded-2xl border-b md:border border-neutral-200/80 grid grid-cols-4 divide-x divide-neutral-200 py-2.5 text-center">
                <div className="px-1">
                    <span className="text-sm font-black font-mono text-neutral-900 block">{attStats.percentage}%</span>
                    <span className="text-[10px] text-neutral-500 font-medium">Hadir</span>
                </div>
                <div className="px-1">
                    <span className="text-sm font-black font-mono text-neutral-900 block">{greenCount}/{evaluations.length}</span>
                    <span className="text-[10px] text-neutral-500 font-medium">Tuntas</span>
                </div>
                <div className="px-1">
                    <span className="text-sm font-black font-mono text-neutral-900 block">{portoDone}</span>
                    <span className="text-[10px] text-neutral-500 font-medium">Porto</span>
                </div>
                <div className="px-1">
                    <span className="text-sm font-black font-mono text-neutral-900 block">{kandidatCount}</span>
                    <span className="text-[10px] text-neutral-500 font-medium">Kandidat</span>
                </div>
            </div>

            {/* ── WORKSPACE 2 PANEL (DESKTOP & MOBILE): TAB DI KIRI + INSPECTOR STICKY DI KANAN ── */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-0 md:gap-6 items-start">
                {/* Panel Kiri: Tabbed Content (Catatan & Foto vs Daftar Siswa Terpadu) */}
                <div className="lg:col-span-8 -mx-3.5 sm:-mx-6 md:mx-0 bg-white md:rounded-2xl border-b md:border border-neutral-200/90 md:shadow-2xs overflow-hidden">
                    {/* Unified Tab Switcher */}
                    <div className="flex items-center border-b border-neutral-200/80 px-2 md:px-5 bg-white">
                        {(
                            [
                                { key: 'catatan', label: 'Catatan & Foto' },
                                { key: 'siswa', label: `Daftar Siswa & Penilaian (${mergedStudents.length})` },
                            ] as const
                        ).map((tab) => {
                            const isActive = activeTab === tab.key;
                            return (
                                <button
                                    key={tab.key}
                                    type="button"
                                    onClick={() => setActiveTab(tab.key)}
                                    className={clsx(
                                        'flex-1 md:flex-initial py-3 px-4 text-xs font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap',
                                        isActive
                                            ? 'border-[#D6001C] text-[#D6001C] font-bold'
                                            : 'border-transparent text-neutral-500 hover:text-neutral-900'
                                    )}
                                >
                                    {tab.label}
                                </button>
                            );
                        })}
                    </div>

                    {/* TAB 1: CATATAN, REKOMENDASI, FOTO & VALIDASI MOBILE */}
                    {activeTab === 'catatan' && (
                        <div className="px-4 py-4 md:p-6 divide-y divide-neutral-100 text-xs space-y-4">
                            {entry.materi_deskripsi && (
                                <div className="pb-4">
                                    <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-400 block mb-1">
                                        Deskripsi Modul
                                    </span>
                                    <p className="text-neutral-700 leading-relaxed">{entry.materi_deskripsi}</p>
                                </div>
                            )}

                            <div className={clsx(entry.materi_deskripsi && 'pt-1', 'pb-4')}>
                                <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-400 block mb-1">
                                    Ringkasan &amp; Refleksi Kelas
                                </span>
                                <p className="text-neutral-800 leading-relaxed whitespace-pre-line">
                                    {entry.notes || entry.ringkasan_jurnal || 'Belum ada catatan pembelajaran.'}
                                </p>
                            </div>

                            {/* Rincian Aktivitas Teori & Praktik */}
                            {(entry.theoryActivities || entry.practiceActivities) && (
                                <div className="pt-1 pb-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-400 block mb-1">
                                            Aktivitas Teori
                                        </span>
                                        <p className="text-neutral-800 leading-relaxed whitespace-pre-line">
                                            {entry.theoryActivities || '-'}
                                        </p>
                                    </div>
                                    <div>
                                        <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-400 block mb-1">
                                            Aktivitas Praktik
                                        </span>
                                        <p className="text-neutral-800 leading-relaxed whitespace-pre-line">
                                            {entry.practiceActivities || '-'}
                                        </p>
                                    </div>
                                </div>
                            )}

                            {/* Kendala Pembelajaran */}
                            {entry.challenges && (
                                <div className="pt-1 pb-4">
                                    <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-400 block mb-1">
                                        Kendala Pembelajaran
                                    </span>
                                    <p className="text-neutral-800 leading-relaxed">{entry.challenges}</p>
                                </div>
                            )}

                            {/* Rekomendasi & Status Catatan Tindak Lanjut */}
                            {(entry.rekomendasi_berikutnya || entry.challenges || entry.followUpStatus) && (
                                <div className="pt-1 pb-4 space-y-2.5">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-400 block">
                                            Catatan &amp; Status Tindak Lanjut
                                        </span>
                                        <select
                                            value={entry.followUpStatus || 'belum_ditindaklanjuti'}
                                            disabled={isSavingFollowUp}
                                            onChange={async (e) => {
                                                const next = e.target.value as JournalFollowUpStatus;
                                                const targetId = String(entry.id || entry.id_sesi || sessionId);
                                                setEntry((prev) => (prev ? { ...prev, followUpStatus: next } : prev));
                                                setIsSavingFollowUp(true);
                                                setFollowUpMsg(null);
                                                try {
                                                    await journalService.updateFollowUpStatus(targetId, next);
                                                    setFollowUpMsg({ type: 'success', text: 'Status tindak lanjut tersimpan.' });
                                                } catch {
                                                    saveJournalStructuredMeta(targetId, { followUpStatus: next });
                                                    setFollowUpMsg({ type: 'error', text: 'Gagal menyinkronkan ke server.' });
                                                } finally {
                                                    setIsSavingFollowUp(false);
                                                }
                                            }}
                                            aria-label="Status tindak lanjut"
                                            className="h-9 sm:h-8 px-2.5 rounded-lg border border-neutral-200 bg-white text-base sm:text-xs font-semibold text-neutral-800 focus:outline-none focus:border-neutral-900 cursor-pointer disabled:opacity-60"
                                        >
                                            <option value="belum_ditindaklanjuti">Belum Ditindaklanjuti</option>
                                            <option value="dalam_proses">Dalam Proses</option>
                                            <option value="selesai">Selesai</option>
                                        </select>
                                    </div>
                                    {followUpMsg && (
                                        <p className={clsx('text-[11px] font-semibold', followUpMsg.type === 'error' ? 'text-[#D6001C]' : 'text-emerald-700')}>
                                            {followUpMsg.text}
                                        </p>
                                    )}
                                    {entry.rekomendasi_berikutnya && (
                                        <p className="text-neutral-800 leading-relaxed whitespace-pre-line">
                                            {entry.rekomendasi_berikutnya}
                                        </p>
                                    )}
                                </div>
                            )}

                            {entry.foto_dokumentasi && (
                                <div className="pt-1 pb-2">
                                    <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-400 block mb-2">
                                        Foto Dokumentasi
                                    </span>
                                    <div className="inline-block relative rounded-xl border border-neutral-200 overflow-hidden">
                                        <Image
                                            src={entry.foto_dokumentasi}
                                            alt="Dokumentasi KBM"
                                            width={640}
                                            height={360}
                                            unoptimized
                                            className="w-auto max-h-60 object-cover rounded-xl cursor-pointer hover:opacity-95 transition-opacity"
                                            onClick={() => setSelectedPhoto(entry.foto_dokumentasi || null)}
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setSelectedPhoto(entry.foto_dokumentasi || null)}
                                            className="absolute bottom-2 right-2 px-2.5 py-1 bg-black/80 hover:bg-black text-white text-[11px] font-semibold rounded-lg flex items-center gap-1 transition-colors cursor-pointer"
                                        >
                                            <ExternalLink className="w-3 h-3" />
                                            <span>Perbesar</span>
                                        </button>
                                    </div>
                                </div>
                            )}

                            {(isAdmin || entry.catatan_validasi) && (
                                <div className="pt-4 lg:hidden">{renderValidationSection()}</div>
                            )}
                        </div>
                    )}

                    {/* TAB 2: DAFTAR SISWA TERPADU (PRESENSI + EVALUASI DALAM 1 TABEL / LIST) */}
                    {activeTab === 'siswa' && (
                        <div>
                            <div className="px-4 py-3 md:px-5 border-b border-neutral-100 flex items-center justify-between gap-3">
                                <div className="relative flex-1 sm:max-w-xs">
                                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-400 pointer-events-none" />
                                    <input
                                        type="text"
                                        placeholder="Cari nama atau NIS..."
                                        value={studentSearch}
                                        onChange={(e) => setStudentSearch(e.target.value)}
                                        className="w-full h-10 sm:h-8.5 pl-8.5 pr-3 bg-white border border-neutral-200/90 rounded-xl text-base sm:text-xs text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:border-neutral-900"
                                    />
                                </div>
                                <span className="text-[11px] font-mono text-neutral-500 shrink-0">
                                    {filteredStudents.length} siswa
                                </span>
                            </div>

                            {filteredStudents.length === 0 ? (
                                <div className="py-12 text-center text-xs text-neutral-500">
                                    Tidak ada data siswa.
                                </div>
                            ) : (
                                <>
                                    {/* Mobile Compact List */}
                                    <div className="md:hidden divide-y divide-neutral-100">
                                        {filteredStudents.map((row) => {
                                            const attPill = getAttendancePill(row.attendanceStatus);
                                            const capPill = getCapaianPill(row);
                                            const note = row.evalNote || row.attendanceNote;
                                            return (
                                                <div key={row.key} className="px-4 py-3 space-y-1.5 text-xs">
                                                    <div className="flex items-start justify-between gap-2">
                                                        <div className="min-w-0">
                                                            <p className="font-bold text-neutral-900 truncate">{row.name}</p>
                                                            <p className="text-[11px] font-mono text-neutral-400">
                                                                {row.identifier} {row.kelas}
                                                            </p>
                                                        </div>
                                                        <div className="flex items-center gap-1 shrink-0 flex-wrap justify-end">
                                                            {row.is_terlambat && (
                                                                <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-white text-amber-700 border border-amber-300">
                                                                    Telat{row.menit_terlambat ? ` ${row.menit_terlambat}m` : ''}
                                                                </span>
                                                            )}
                                                            {attPill && (
                                                                <span className={clsx('px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-white border', attPill.cls)}>
                                                                    {attPill.label}
                                                                </span>
                                                            )}
                                                            {capPill && (
                                                                <span className={clsx('px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-white border', capPill.cls)}>
                                                                    {capPill.label}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>

                                                    {(row.status_portofolio || row.is_kandidat_lomba || row.is_perlu_recovery) && (
                                                        <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                                                            {row.status_portofolio && (
                                                                <span className="px-2 py-0.5 rounded bg-neutral-100 text-neutral-700 font-medium capitalize">
                                                                    Porto: {row.status_portofolio}
                                                                </span>
                                                            )}
                                                            {row.is_kandidat_lomba && (
                                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white text-amber-700 border border-amber-300 font-semibold">
                                                                    <Trophy className="w-2.5 h-2.5 text-amber-600" />
                                                                    <span>Kandidat Lomba</span>
                                                                </span>
                                                            )}
                                                            {row.is_perlu_recovery && (
                                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white text-[#D6001C] border border-red-300 font-semibold">
                                                                    <span>Perlu Recovery</span>
                                                                </span>
                                                            )}
                                                        </div>
                                                    )}

                                                    {note && (
                                                        <p className="text-[11px] text-neutral-600 leading-relaxed">{note}</p>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>

                                    {/* Desktop Unified Table */}
                                    <div className="hidden md:block overflow-x-auto">
                                        <table className="w-full text-left text-xs border-collapse">
                                            <thead>
                                                <tr className="border-b border-neutral-200 text-neutral-500 bg-neutral-50/70 text-[11px] uppercase tracking-wider font-bold whitespace-nowrap">
                                                    <th className="py-3 pl-5 pr-3">Siswa</th>
                                                    <th className="py-3 px-3">Presensi</th>
                                                    <th className="py-3 px-3">Capaian</th>
                                                    <th className="py-3 px-3">Portofolio</th>
                                                    <th className="py-3 px-3">Catatan</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-neutral-100">
                                                {filteredStudents.map((row) => {
                                                    const attPill = getAttendancePill(row.attendanceStatus);
                                                    const capPill = getCapaianPill(row);
                                                    const note = row.evalNote || row.attendanceNote;
                                                    return (
                                                        <tr key={row.key} className="hover:bg-neutral-50/60 transition-colors">
                                                            <td className="py-3 pl-5 pr-3">
                                                                <div className="flex items-center gap-2.5">
                                                                    <Image
                                                                        src={getSafeAvatarUrl(undefined, row.name)}
                                                                        alt={row.name}
                                                                        width={30}
                                                                        height={30}
                                                                        unoptimized
                                                                        className="w-7.5 h-7.5 rounded-full border border-neutral-200 shrink-0 bg-neutral-100"
                                                                    />
                                                                    <div className="min-w-0">
                                                                        <p className="font-bold text-neutral-900 truncate">{row.name}</p>
                                                                        <p className="font-mono text-[11px] text-neutral-400">
                                                                            {row.identifier} {row.kelas}
                                                                        </p>
                                                                    </div>
                                                                </div>
                                                            </td>
                                                            <td className="py-3 px-3 whitespace-nowrap">
                                                                <div className="flex items-center gap-1.5">
                                                                    {attPill ? (
                                                                        <span className={clsx('px-2 py-0.5 rounded text-[11px] font-mono font-bold bg-white border', attPill.cls)}>
                                                                            {attPill.label}
                                                                        </span>
                                                                    ) : (
                                                                        <span className="text-neutral-400">-</span>
                                                                    )}
                                                                    {row.is_terlambat && (
                                                                        <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-white text-amber-700 border border-amber-300">
                                                                            Telat{row.menit_terlambat ? ` ${row.menit_terlambat}m` : ''}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </td>
                                                            <td className="py-3 px-3 whitespace-nowrap">
                                                                <div className="flex items-center gap-1.5">
                                                                    {capPill ? (
                                                                        <span className={clsx('px-2 py-0.5 rounded text-[11px] font-mono font-bold bg-white border', capPill.cls)}>
                                                                            {capPill.label}
                                                                        </span>
                                                                    ) : (
                                                                        <span className="text-neutral-400">-</span>
                                                                    )}
                                                                    {row.is_kandidat_lomba && (
                                                                        <span title="Kandidat Lomba" className="text-amber-600">
                                                                            <Trophy className="w-3.5 h-3.5" />
                                                                        </span>
                                                                    )}
                                                                    {row.is_perlu_recovery && (
                                                                        <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-white text-[#D6001C] border border-red-300">
                                                                            Recovery
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </td>
                                                            <td className="py-3 px-3 capitalize font-mono text-neutral-700 whitespace-nowrap">
                                                                {row.status_portofolio || '-'}
                                                            </td>
                                                            <td className="py-3 px-3 max-w-xs text-neutral-600 leading-relaxed">
                                                                {note || <span className="text-neutral-400">-</span>}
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
                    )}
                </div>

                {/* Panel Kanan Desktop: Sticky Inspector (Ringkasan Angka + Info + Validasi Admin) */}
                <aside className="hidden lg:block lg:col-span-4 lg:sticky lg:top-6 bg-white rounded-2xl border border-neutral-200/90 shadow-2xs divide-y divide-neutral-100">
                    {/* Ringkasan Angka 2x2 */}
                    <div className="grid grid-cols-2 divide-x divide-y divide-neutral-100">
                        <div className="p-4">
                            <span className="text-[11px] font-semibold text-neutral-500 block">Presensi Hadir</span>
                            <span className="text-xl font-black font-mono text-neutral-900 mt-0.5 block">
                                {attStats.percentage}%
                            </span>
                            <span className="text-[11px] font-mono text-neutral-400">
                                {attStats.hadir}/{attStats.total} siswa
                            </span>
                        </div>
                        <div className="p-4">
                            <span className="text-[11px] font-semibold text-neutral-500 block">Materi Tuntas</span>
                            <span className="text-xl font-black font-mono text-neutral-900 mt-0.5 block">
                                {greenCount}/{evaluations.length}
                            </span>
                            <span className="text-[11px] text-neutral-400">siswa tuntas</span>
                        </div>
                        <div className="p-4">
                            <span className="text-[11px] font-semibold text-neutral-500 block">Portofolio</span>
                            <span className="text-xl font-black font-mono text-neutral-900 mt-0.5 block">
                                {portoDone}
                            </span>
                            <span className="text-[11px] text-neutral-400">selesai</span>
                        </div>
                        <div className="p-4">
                            <span className="text-[11px] font-semibold text-neutral-500 block">Kandidat Lomba</span>
                            <span className="text-xl font-black font-mono text-neutral-900 mt-0.5 block">
                                {kandidatCount}
                            </span>
                            <span className={clsx('text-[11px]', recoveryCount > 0 ? 'text-[#D6001C] font-semibold' : 'text-neutral-400')}>
                                {recoveryCount} perlu recovery
                            </span>
                        </div>
                    </div>

                    {/* Info Pelaksanaan */}
                    <div className="p-4 space-y-2 text-xs">
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-neutral-500">Durasi</span>
                            <span className="font-mono font-semibold text-neutral-900">{entry.durasi || '2 Jam'}</span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-neutral-500">Total Siswa</span>
                            <span className="font-mono font-semibold text-neutral-900">{mergedStudents.length} siswa</span>
                        </div>
                    </div>

                    {/* Panel Validasi Admin */}
                    {(isAdmin || entry.catatan_validasi) && (
                        <div className="p-4">{renderValidationSection()}</div>
                    )}
                </aside>
            </div>

            {/* ── LIGHTBOX MODAL UNTUK PREVIEW FOTO DOKUMENTASI ── */}
            {selectedPhoto && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4 animate-in fade-in"
                    onClick={() => setSelectedPhoto(null)}
                >
                    <div
                        className="bg-white rounded-2xl max-w-3xl w-full p-4 space-y-3 shadow-2xl border border-neutral-200"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between pb-2 border-b border-neutral-100">
                            <span className="text-xs font-bold text-neutral-900">Foto Dokumentasi Sesi KBM</span>
                            <button
                                type="button"
                                onClick={() => setSelectedPhoto(null)}
                                className="text-xs font-semibold text-neutral-500 hover:text-neutral-900 px-2.5 py-1 rounded-lg border border-neutral-200 cursor-pointer"
                            >
                                Tutup
                            </button>
                        </div>
                        <Image
                            src={selectedPhoto}
                            alt="Dokumentasi KBM Full"
                            width={1000}
                            height={700}
                            unoptimized
                            className="w-full max-h-[70vh] object-contain rounded-xl"
                        />
                    </div>
                </div>
            )}
        </div>
    );
}
