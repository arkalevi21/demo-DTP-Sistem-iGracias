'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
    BookOpen,
    Search,
    Users,
    CheckCircle2,
    Loader2,
    Clock,
    ChevronRight,
} from 'lucide-react';
import clsx from 'clsx';
import { journalService } from '@/services/journalService';
import { authStorage } from '@/services/apiClient';
import { useSidebar } from '@/components/SidebarContext';
import { JournalEntry, AppUserDTO } from '@/types';
import { EmptyState } from '@/components/ui/EmptyState';

export default function JurnalHistoryPage() {
    const { userRole } = useSidebar();
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedType] = useState('Semua');
    const [entries, setEntries] = useState<JournalEntry[]>([]);
    const [currentUser, setCurrentUser] = useState<AppUserDTO | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    const isIndustryMentor = userRole === 'industry_mentor' || currentUser?.role === 'industry_mentor';

    useEffect(() => {
        let isMounted = true;
        const u = authStorage.getUser();
        if (u && isMounted) setCurrentUser(u);

        async function loadHistory() {
            setIsLoading(true);
            try {
                const journalList = await journalService.getAll().catch(() => []);
                if (!isMounted) return;
                setEntries(journalList);
            } finally {
                if (isMounted) setIsLoading(false);
            }
        }
        loadHistory();
        return () => {
            isMounted = false;
        };
    }, []);

    const roleFilteredEntries = React.useMemo(() => {
        if (isIndustryMentor) {
            return entries.filter(e => {
                const subj = (e.subject || '').toLowerCase();
                const mentor = (e.mentorName || '').toLowerCase();
                return subj.includes('fiber') || mentor.includes('budi') || (currentUser?.id_user && e.mentorId === currentUser.id_user);
            });
        }
        return entries;
    }, [entries, isIndustryMentor, currentUser]);

    const filteredEntries = roleFilteredEntries.filter((entry) => {
        const topic = entry.topic || '';
        const mentor = entry.mentorName || '';
        const subject = entry.subject || '';
        const notes = entry.notes || entry.ringkasan_jurnal || '';
        const matchesSearch =
            topic.toLowerCase().includes(searchQuery.toLowerCase()) ||
            mentor.toLowerCase().includes(searchQuery.toLowerCase()) ||
            subject.toLowerCase().includes(searchQuery.toLowerCase()) ||
            notes.toLowerCase().includes(searchQuery.toLowerCase());
        const matchesType =
            selectedType === 'Semua' || (entry.sessionType || 'regular').toLowerCase() === selectedType.toLowerCase();
        return matchesSearch && matchesType;
    });

    const formatTime = (timeStr?: string) => {
        if (!timeStr) return '-';
        try {
            const date = new Date(timeStr);
            if (isNaN(date.getTime())) return timeStr;
            return date.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WIB';
        } catch {
            return timeStr;
        }
    };

    const formatDate = (dateStr?: string) => {
        if (!dateStr) return '-';
        try {
            const date = new Date(dateStr);
            if (isNaN(date.getTime())) return dateStr;
            return date.toLocaleDateString('id-ID', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                year: 'numeric',
            });
        } catch {
            return dateStr;
        }
    };

    const totalSessions = roleFilteredEntries.length;
    const totalStudentsTrained = roleFilteredEntries.reduce((acc, curr) => acc + (curr.presensi?.length || curr.evaluations?.length || 0), 0);

    return (
        <div className="w-full max-w-[1680px] mx-auto space-y-4 pb-16">
            {/* Header & Aksi */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                <div>
                    <h1 className="text-xl sm:text-2xl font-black text-neutral-900 tracking-tight">
                        Riwayat Jurnal &amp; Sesi Mengajar
                    </h1>
                    <p className="text-xs text-neutral-500 mt-0.5">
                        Pencatatan resmi KBM, rekap presensi kehadiran, dan evaluasi asesmen capaian siswa
                    </p>
                </div>

                <Link
                    href="/jurnal"
                    className="inline-flex items-center gap-1.5 h-9 px-4 bg-white border border-neutral-200/90 hover:border-neutral-900 rounded-xl text-neutral-800 text-xs font-semibold shadow-2xs transition-all self-start sm:self-auto cursor-pointer"
                >
                    <span>Ke Lembar Jurnal</span>
                    <ChevronRight className="w-3.5 h-3.5 text-neutral-500" />
                </Link>
            </div>

            {/* Strip Ringkasan Statistik Arsip */}
            <div className="bg-white rounded-2xl border border-neutral-200/90 shadow-2xs p-4 sm:p-5">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 divide-y sm:divide-y-0 sm:divide-x divide-neutral-200/80">
                    <div className="sm:px-3 first:sm:pl-0">
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-neutral-600 uppercase tracking-wider block">
                                Total Sesi Terlaksana
                            </span>
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        </div>
                        <div className="mt-1 flex items-baseline">
                            <span className="text-2xl sm:text-3xl font-black font-mono text-neutral-900 tracking-tight">
                                {isLoading ? '...' : totalSessions}
                            </span>
                            <span className="text-xs text-neutral-500 ml-1.5 font-medium">Sesi KBM</span>
                        </div>
                    </div>

                    <div className="sm:px-3 pt-3 sm:pt-0">
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-neutral-600 uppercase tracking-wider block">
                                Total Catatan Presensi
                            </span>
                            <Users className="w-4 h-4 text-blue-600 shrink-0" />
                        </div>
                        <div className="mt-1 flex items-baseline">
                            <span className="text-2xl sm:text-3xl font-black font-mono text-neutral-900 tracking-tight">
                                {isLoading ? '...' : totalStudentsTrained}
                            </span>
                            <span className="text-xs text-neutral-500 ml-1.5 font-medium">Siswa Terdata</span>
                        </div>
                        <p className="text-[11px] text-neutral-400 mt-0.5">Rekap kehadiran per pertemuan</p>
                    </div>

                    <div className="sm:px-3 pt-3 sm:pt-0">
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-neutral-600 uppercase tracking-wider block">
                                Jadwal KBM Mingguan
                            </span>
                            <Clock className="w-4 h-4 text-[#D6001C] shrink-0" />
                        </div>
                        <div className="mt-1 flex items-baseline">
                            <span className="text-2xl sm:text-3xl font-black font-mono text-neutral-900 tracking-tight">
                                {isIndustryMentor ? 'Hari Kamis' : 'Hari Rabu'}
                            </span>
                        </div>
                        <p className="text-[11px] text-neutral-400 mt-0.5">
                            {isIndustryMentor ? '07:30 - 15:30 WIB • Praktik Industri' : '1 Sesi terisi per jadwal pertemuan'}
                        </p>
                    </div>
                </div>
            </div>

            {/* Filter & Toolbar Pencarian */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-2.5">
                <div className="relative w-full sm:w-80">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-400 pointer-events-none" />
                    <input
                        type="text"
                        placeholder="Cari topik modul atau materi..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full h-8.5 pl-8.5 pr-3 bg-white border border-neutral-200/90 rounded-xl text-xs text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:border-neutral-900 transition-colors shadow-2xs"
                    />
                </div>

                <span className="text-xs font-mono text-neutral-500 self-end sm:self-center">
                    Menampilkan {filteredEntries.length} dari {entries.length} Sesi
                </span>
            </div>

            {/* Konten Daftar Riwayat */}
            {isLoading ? (
                <div className="py-20 flex flex-col items-center justify-center gap-3 bg-white rounded-2xl border border-neutral-200 shadow-2xs">
                    <Loader2 className="w-8 h-8 text-[#D6001C] animate-spin" />
                    <p className="text-xs font-medium text-neutral-500">Memuat riwayat jurnal mengajar...</p>
                </div>
            ) : filteredEntries.length === 0 ? (
                <div className="bg-white rounded-2xl border border-neutral-200 shadow-2xs p-12 text-center">
                    <EmptyState
                        icon={BookOpen}
                        title="Belum Ada Riwayat Jurnal Tersimpan"
                        description="Data jurnal mengajar dan evaluasi asesmen siswa yang Anda simpan akan tercatat rapi di sini."
                        actionLabel="Ke Halaman Jurnal"
                        onAction={() => (window.location.href = '/jurnal')}
                    />
                </div>
            ) : (
                <div className="space-y-3">
                    {filteredEntries.map((entry) => {
                        const attStats = entry.attendanceStats;
                        const presensiList = entry.presensi || [];
                        const evaluations = entry.evaluations || [];
                        const greenCount = evaluations.filter((e) => e.capaian_kompetensi === 'tercapai' || e.flag === 'green').length;

                        return (
                            <div
                                key={entry.id}
                                className="bg-white rounded-2xl border border-neutral-200/90 shadow-2xs overflow-hidden hover:border-neutral-300 transition-all p-3.5 sm:p-5 lg:p-6"
                            >
                                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4">
                                    <div className="space-y-1.5 sm:space-y-2 flex-1 min-w-0">
                                        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                                            <span className="text-[11px] sm:text-xs font-mono font-bold text-neutral-900">
                                                {formatDate(entry.waktu_mulai || entry.date)}
                                            </span>
                                            <span className="text-neutral-300">•</span>
                                            <span className="px-2 sm:px-2.5 py-0.5 rounded text-[10px] sm:text-[11px] font-bold bg-neutral-100 text-neutral-700 border border-neutral-200/60 font-mono">
                                                {entry.subject || 'Jaringan Akses'}
                                            </span>
                                            <span className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-semibold text-neutral-800 border border-neutral-200/80 font-mono">
                                                <span className={clsx(
                                                    "w-1.5 h-1.5 rounded-full",
                                                    entry.status_sesi === 'aktif' ? "bg-emerald-500 animate-pulse" : "bg-emerald-500"
                                                )} />
                                                <span>{entry.status_sesi === 'aktif' ? 'Sedang Berlangsung' : 'Selesai Diajarkan'}</span>
                                            </span>
                                        </div>

                                        <h3 className="text-sm sm:text-base lg:text-lg font-black text-neutral-900 tracking-tight">
                                            {entry.topic || 'Sesi Pembelajaran DTP'}
                                        </h3>

                                        <p className="text-[11px] sm:text-xs text-neutral-500 line-clamp-2 max-w-3xl leading-relaxed">
                                            {entry.notes || entry.ringkasan_jurnal || 'Tidak ada catatan ringkasan khusus untuk sesi pembelajaran ini.'}
                                        </p>

                                        {/* Chips Konteks Cepat */}
                                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 pt-0.5 sm:pt-1 text-[11px] sm:text-xs text-neutral-500 font-mono">
                                            <span className="inline-flex items-center gap-1 text-neutral-700">
                                                <Clock className="w-3.5 h-3.5 text-neutral-400" />
                                                <span>
                                                    {formatTime(entry.waktu_mulai)} - {entry.status_sesi === 'aktif' ? 'Sekarang' : formatTime(entry.waktu_selesai)}
                                                </span>
                                            </span>

                                            {entry.durasi && entry.durasi !== '-' && (
                                                <>
                                                    <span className="text-neutral-300">•</span>
                                                    <span>Durasi: {entry.durasi}</span>
                                                </>
                                            )}

                                            <span className="text-neutral-300">•</span>
                                            <span className="text-neutral-700 font-semibold">
                                                {attStats ? `${attStats.hadir}/${attStats.total} Siswa Hadir` : `${presensiList.length} Siswa`}
                                            </span>

                                            <span className="text-neutral-300">•</span>
                                            <span className="text-neutral-700">
                                                {evaluations.length} Evaluasi ({greenCount} Tercapai)
                                            </span>
                                        </div>
                                    </div>

                                    {/* Tombol Aksi Buka Detail Sesi */}
                                    <div className="shrink-0 flex items-center pt-2 lg:pt-0 border-t border-neutral-100 lg:border-t-0">
                                        {entry.status_sesi === 'aktif' ? (
                                            <Link
                                                href="/jurnal"
                                                className="w-full sm:w-auto px-4 py-2 sm:py-2.5 bg-[#D6001C] hover:bg-[#B50018] active:scale-[0.98] text-white text-xs font-semibold rounded-xl shadow-2xs transition-all inline-flex items-center justify-center gap-2 cursor-pointer"
                                            >
                                                <span>Lanjutkan Isi Jurnal</span>
                                                <ChevronRight className="w-3.5 h-3.5" />
                                            </Link>
                                        ) : (
                                            <Link
                                                href={`/jurnal/history/${entry.id}`}
                                                className="w-full sm:w-auto px-4 py-2 sm:py-2.5 bg-neutral-900 hover:bg-black active:scale-[0.98] text-white text-xs font-semibold rounded-xl shadow-2xs transition-all inline-flex items-center justify-center gap-2 cursor-pointer"
                                            >
                                                <span>Lihat Detail Sesi</span>
                                                <ChevronRight className="w-3.5 h-3.5" />
                                            </Link>
                                        )}
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
