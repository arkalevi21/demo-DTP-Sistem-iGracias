'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useParams, useRouter } from 'next/navigation';
import {
    ArrowLeft,
    BookOpen,
    Users,
    CheckCircle2,
    AlertCircle,
    Loader2,
    CheckSquare,
    ExternalLink,
    Trophy,
    Search,
    Printer,
} from 'lucide-react';
import { journalService } from '@/services/journalService';
import { JournalEntry } from '@/types';
import { getSafeAvatarUrl } from '@/utils/imageHelper';
import { EmptyState } from '@/components/ui/EmptyState';

export default function DetailJurnalHistoryPage() {
    const params = useParams();
    const router = useRouter();
    const sessionId = (params?.id as string) || '';

    const [entry, setEntry] = useState<JournalEntry | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [studentSearch, setStudentSearch] = useState('');
    const [selectedPhoto, setSelectedPhoto] = useState<string | null>(null);

    useEffect(() => {
        let isMounted = true;
        async function fetchDetail() {
            if (!sessionId) return;
            setIsLoading(true);
            try {
                const data = await journalService.getById(sessionId);
                if (isMounted) {
                    setEntry(data);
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

    if (isLoading) {
        return (
            <div className="w-full max-w-[1680px] mx-auto py-24 flex flex-col items-center justify-center gap-3">
                <Loader2 className="w-8 h-8 text-[#D6001C] animate-spin" />
                <p className="text-xs font-medium text-neutral-500">Memuat rincian sesi KBM...</p>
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
                        description="Sesi jurnal yang Anda cari tidak ditemukan pada riwayat kelas."
                        actionLabel="Kembali ke Riwayat"
                        onAction={() => router.push('/jurnal/history')}
                    />
                </div>
            </div>
        );
    }

    const evaluations = entry.evaluations || [];
    const presensiList = entry.presensi || [];
    const attStats = entry.attendanceStats || {
        hadir: presensiList.filter((p) => p.status_kehadiran === 'hadir').length,
        izin: presensiList.filter((p) => p.status_kehadiran === 'izin').length,
        sakit: presensiList.filter((p) => p.status_kehadiran === 'sakit').length,
        alfa: presensiList.filter((p) => p.status_kehadiran === 'alfa').length,
        total: presensiList.length,
        percentage: presensiList.length > 0
            ? Math.round((presensiList.filter((p) => p.status_kehadiran === 'hadir').length / presensiList.length) * 100)
            : 100,
    };

    const greenCount = evaluations.filter((e) => e.capaian_kompetensi === 'tercapai' || e.flag === 'green').length;
    const yellowCount = evaluations.filter((e) => e.capaian_kompetensi === 'proses' || e.flag === 'yellow').length;
    const redCount = evaluations.filter((e) => e.capaian_kompetensi === 'pendampingan' || e.flag === 'red').length;

    const portoDone = evaluations.filter((e) => e.status_portofolio === 'selesai').length;
    const portoProcess = evaluations.filter((e) => e.status_portofolio === 'proses').length;
    const portoNot = evaluations.filter((e) => e.status_portofolio === 'belum').length;

    const kandidatCount = evaluations.filter((e) => e.is_kandidat_lomba).length;
    const recoveryCount = evaluations.filter((e) => e.is_perlu_recovery).length;

    // Filter siswa untuk tabel asesmen
    const filteredEvaluations = evaluations.filter((ev) => {
        const q = studentSearch.toLowerCase();
        const name = (ev.studentName || '').toLowerCase();
        const iden = (ev.identifier || ev.nisn || '').toLowerCase();
        return name.includes(q) || iden.includes(q);
    });

    return (
        <div className="w-full max-w-[1680px] mx-auto space-y-5 pb-16">
            {/* ── BREADCRUMB & HEADER AKSI ── */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-2 text-xs text-neutral-500">
                    <Link
                        href="/jurnal/history"
                        className="hover:text-neutral-900 transition-colors flex items-center gap-1 font-semibold"
                    >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Riwayat Jurnal</span>
                    </Link>
                    <span>/</span>
                    <span className="font-mono text-neutral-900 font-bold truncate max-w-xs">
                        {entry.topic || 'Detail Sesi'}
                    </span>
                </div>

                <div className="flex items-center gap-2 self-start sm:self-auto">
                    <button
                        type="button"
                        onClick={() => window.print()}
                        className="inline-flex items-center gap-1.5 h-8.5 px-3 bg-white border border-neutral-200/90 hover:border-neutral-900 rounded-xl text-neutral-800 text-xs font-semibold shadow-2xs transition-all cursor-pointer"
                    >
                        <Printer className="w-3.5 h-3.5 text-neutral-500" />
                        <span>Cetak Laporan</span>
                    </button>
                    <Link
                        href="/jurnal/history"
                        className="inline-flex items-center gap-1.5 h-8.5 px-3.5 bg-neutral-900 hover:bg-black text-white rounded-xl text-xs font-semibold shadow-2xs transition-all cursor-pointer"
                    >
                        <span>Kembali ke Riwayat</span>
                    </Link>
                </div>
            </div>

            {/* ── HERO BANNER: DETAIL UTAMA SESI KBM ── */}
            <div className="bg-white rounded-2xl border border-neutral-200/90 shadow-2xs p-5 sm:p-6 relative overflow-hidden">
                <div className="absolute top-0 left-0 right-0 h-1 bg-[#D6001C]" />

                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                    <div className="space-y-2 max-w-3xl">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold text-neutral-800 border border-neutral-200/80 font-mono">
                                {entry.subject || 'Bidang Keahlian DTP'}
                            </span>
                            <span className="text-neutral-300">•</span>
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold text-neutral-800 border border-neutral-200">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                <span>Sesi Selesai Diajarkan</span>
                            </span>
                            <span className="text-neutral-300">•</span>
                            <span className="font-mono text-neutral-500 text-xs">
                                Sesi ID: {String(entry.id || entry.id_sesi || '').slice(0, 8)}
                            </span>
                        </div>

                        <div>
                            <h1 className="text-xl sm:text-2xl lg:text-3xl font-black text-neutral-900 tracking-tight">
                                {entry.topic || 'Sesi Pembelajaran DTP'}
                            </h1>
                            <p className="text-xs sm:text-sm text-neutral-500 mt-1 leading-relaxed">
                                Dilaksanakan oleh <strong>{entry.mentorName || 'Pengajar'}</strong> pada{' '}
                                <span className="font-mono font-semibold text-neutral-800">
                                    {formatDate(entry.waktu_mulai || entry.date)}
                                </span>
                            </p>
                        </div>
                    </div>

                    {/* Meta Waktu & Pelaksanaan */}
                    <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 p-3.5 bg-neutral-50/80 rounded-xl border border-neutral-200/80 text-xs shrink-0 font-mono">
                        <div className="space-y-0.5">
                            <span className="text-[10px] uppercase font-bold text-neutral-400 block tracking-wider">
                                Waktu KBM
                            </span>
                            <span className="font-bold text-neutral-900">
                                {formatTime(entry.waktu_mulai)} - {formatTime(entry.waktu_selesai)}
                            </span>
                        </div>
                        <div className="w-px h-7 bg-neutral-200 hidden sm:block" />
                        <div className="space-y-0.5">
                            <span className="text-[10px] uppercase font-bold text-neutral-400 block tracking-wider">
                                Durasi Sesi
                            </span>
                            <span className="font-bold text-neutral-900">{entry.durasi || '2 Jam'}</span>
                        </div>
                        <div className="w-px h-7 bg-neutral-200 hidden sm:block" />
                        <div className="space-y-0.5">
                            <span className="text-[10px] uppercase font-bold text-neutral-400 block tracking-wider">
                                Total Siswa
                            </span>
                            <span className="font-bold text-neutral-900">{presensiList.length} Siswa</span>
                        </div>
                    </div>
                </div>
            </div>

            {/* ── 4 KPI METRICS STRIP (Ringkas, Padat, Terang & Berpola Bersih) ── */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                {/* 1. Presensi */}
                <div className="bg-white p-4.5 rounded-2xl border border-neutral-200/90 shadow-2xs space-y-2">
                    <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider">
                            Presensi Kehadiran
                        </span>
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    </div>
                    <div>
                        <div className="text-2xl font-black font-mono text-neutral-900 tracking-tight">
                            {attStats.percentage}%
                        </div>
                        <p className="text-xs text-neutral-500 mt-0.5 font-mono">
                            {attStats.hadir} Hadir • {attStats.izin} Izin • {attStats.sakit} Sakit • {attStats.alfa} Alpa
                        </p>
                    </div>
                </div>

                {/* 2. Capaian Kompetensi */}
                <div className="bg-white p-4.5 rounded-2xl border border-neutral-200/90 shadow-2xs space-y-2">
                    <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider">
                            Capaian Materi
                        </span>
                        <BookOpen className="w-4 h-4 text-neutral-700" />
                    </div>
                    <div>
                        <div className="text-2xl font-black font-mono text-neutral-900 tracking-tight">
                            {greenCount} <span className="text-xs text-neutral-500 font-normal">/ {evaluations.length} Siswa</span>
                        </div>
                        <p className="text-xs text-neutral-500 mt-0.5 font-mono">
                            {greenCount} Tercapai • {yellowCount} Proses • {redCount} Perlu Pendampingan
                        </p>
                    </div>
                </div>

                {/* 3. Portofolio Praktik */}
                <div className="bg-white p-4.5 rounded-2xl border border-neutral-200/90 shadow-2xs space-y-2">
                    <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider">
                            Portofolio Tugas
                        </span>
                        <CheckSquare className="w-4 h-4 text-neutral-700" />
                    </div>
                    <div>
                        <div className="text-2xl font-black font-mono text-neutral-900 tracking-tight">
                            {portoDone} <span className="text-xs text-neutral-500 font-normal">Selesai</span>
                        </div>
                        <p className="text-xs text-neutral-500 mt-0.5 font-mono">
                            {portoProcess} Dalam Pengerjaan • {portoNot} Belum Selesai
                        </p>
                    </div>
                </div>

                {/* 4. Tindak Lanjut Talenta */}
                <div className="bg-white p-4.5 rounded-2xl border border-neutral-200/90 shadow-2xs space-y-2">
                    <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider">
                            Talenta Khusus
                        </span>
                        <Trophy className="w-4 h-4 text-amber-600" />
                    </div>
                    <div>
                        <div className="text-2xl font-black font-mono text-neutral-900 tracking-tight">
                            {kandidatCount} <span className="text-xs text-neutral-500 font-normal">Kandidat Lomba</span>
                        </div>
                        <p className="text-xs font-mono mt-0.5">
                            {recoveryCount > 0 ? (
                                <span className="text-[#D6001C] font-semibold">{recoveryCount} Siswa Perlu Remediasi</span>
                            ) : (
                                <span className="text-neutral-500">0 Siswa Perlu Remediasi</span>
                            )}
                        </p>
                    </div>
                </div>
            </div>

            {/* ── MEJA KERJA DUA KOLOM: MATERI & PRESENSI ── */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Kolom Kiri: Modul Materi & Jurnal Pengajar (7 Kolom) */}
                <div className="lg:col-span-7 space-y-5">
                    <div className="bg-white rounded-2xl border border-neutral-200/90 shadow-2xs p-5 sm:p-6 space-y-4">
                        <div className="flex items-center justify-between pb-3 border-b border-neutral-100">
                            <div className="flex items-center gap-2">
                                <BookOpen className="w-4 h-4 text-[#D6001C]" />
                                <h2 className="text-sm font-bold text-neutral-900 uppercase tracking-wider">
                                    Materi &amp; Catatan KBM Pengajar
                                </h2>
                            </div>
                            <span className="text-xs text-neutral-500 font-mono">
                                Pengajar: {entry.mentorName}
                            </span>
                        </div>

                        <div className="space-y-3.5 text-xs">
                            <div>
                                <span className="font-bold text-neutral-700 block mb-0.5">Topik Bahasan Modul:</span>
                                <p className="text-sm font-semibold text-neutral-900 bg-neutral-50/80 p-3 rounded-xl border border-neutral-200/70">
                                    {entry.topic || 'Sesi Pembelajaran DTP'}
                                </p>
                            </div>

                            {entry.materi_deskripsi && (
                                <div>
                                    <span className="font-bold text-neutral-700 block mb-0.5">Deskripsi Modul Pembelajaran:</span>
                                    <p className="text-xs text-neutral-600 bg-neutral-50/80 p-3 rounded-xl border border-neutral-200/70 leading-relaxed">
                                        {entry.materi_deskripsi}
                                    </p>
                                </div>
                            )}

                            <div>
                                <span className="font-bold text-neutral-700 block mb-0.5">
                                    Ringkasan Pembelajaran &amp; Refleksi Kelas:
                                </span>
                                <div className="bg-neutral-50/80 p-3.5 rounded-xl border border-neutral-200/70 text-neutral-800 leading-relaxed text-xs">
                                    {entry.notes || entry.ringkasan_jurnal || 'Tidak ada catatan refleksi tambahan yang diinputkan untuk sesi ini.'}
                                </div>
                            </div>

                            {/* Foto Dokumentasi */}
                            {entry.foto_dokumentasi && (
                                <div className="pt-2">
                                    <span className="font-bold text-neutral-700 block mb-1.5">
                                        Foto Dokumentasi Kelas:
                                    </span>
                                    <div className="inline-block relative rounded-xl border border-neutral-200 overflow-hidden group">
                                        <Image
                                            src={entry.foto_dokumentasi}
                                            alt="Dokumentasi KBM"
                                            width={640}
                                            height={360}
                                            unoptimized
                                            className="w-auto max-h-56 object-cover rounded-xl cursor-pointer hover:opacity-95 transition-opacity"
                                            onClick={() => setSelectedPhoto(entry.foto_dokumentasi || null)}
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setSelectedPhoto(entry.foto_dokumentasi || null)}
                                            className="absolute bottom-2 right-2 px-3 py-1.5 bg-black/80 hover:bg-black text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
                                        >
                                            <ExternalLink className="w-3.5 h-3.5" />
                                            <span>Perbesar Foto</span>
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Kolom Kanan: Rekapitulasi Presensi Kehadiran Siswa (5 Kolom) */}
                <div className="lg:col-span-5 space-y-5">
                    <div className="bg-white rounded-2xl border border-neutral-200/90 shadow-2xs p-5 sm:p-6 space-y-4">
                        <div className="flex items-center justify-between pb-3 border-b border-neutral-100">
                            <div className="flex items-center gap-2">
                                <Users className="w-4 h-4 text-neutral-700" />
                                <h2 className="text-sm font-bold text-neutral-900 uppercase tracking-wider">
                                    Presensi Siswa ({presensiList.length})
                                </h2>
                            </div>
                            <span className="text-xs font-mono font-bold text-neutral-900">
                                {attStats.percentage}% Hadir
                            </span>
                        </div>

                        <div className="divide-y divide-neutral-100 max-h-[460px] overflow-y-auto pr-1">
                            {presensiList.length === 0 ? (
                                <p className="text-xs text-neutral-400 py-6 text-center">Belum ada record presensi siswa tersimpan.</p>
                            ) : (
                                presensiList.map((rawP, idx: number) => {
                                    const p = rawP as NonNullable<JournalEntry['presensi']>[number] & {
                                        siswa?: { nama_lengkap?: string; nomor_induk?: string; username?: string; kelas?: string };
                                    };
                                    const st = p.status_kehadiran || 'hadir';
                                    return (
                                        <div key={p.id_presensi || p.siswa_id || idx} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                                            <div className="min-w-0">
                                                <div className="font-semibold text-neutral-900 truncate">
                                                    {p.studentName || p.siswa?.nama_lengkap || 'Siswa DTP'}
                                                </div>
                                                <div className="text-[11px] font-mono text-neutral-400 flex items-center gap-1.5 mt-0.5">
                                                    <span>{p.identifier || p.siswa?.nomor_induk || p.siswa?.username || '-'}</span>
                                                    <span>•</span>
                                                    <span>{p.kelas || p.siswa?.kelas || 'XI DTP'}</span>
                                                </div>
                                                {p.catatan && (
                                                    <p className="text-[11px] text-neutral-600 italic mt-0.5">
                                                        Alasan: {p.catatan}
                                                    </p>
                                                )}
                                            </div>

                                            <div className="shrink-0">
                                                {st === 'hadir' && (
                                                    <span className="px-2.5 py-1 rounded-md text-[11px] font-mono font-bold bg-white text-emerald-700 border border-emerald-300">
                                                        Hadir
                                                    </span>
                                                )}
                                                {st === 'izin' && (
                                                    <span className="px-2.5 py-1 rounded-md text-[11px] font-mono font-bold bg-white text-blue-700 border border-blue-300">
                                                        Izin
                                                    </span>
                                                )}
                                                {st === 'sakit' && (
                                                    <span className="px-2.5 py-1 rounded-md text-[11px] font-mono font-bold bg-white text-amber-700 border border-amber-300">
                                                        Sakit
                                                    </span>
                                                )}
                                                {st === 'alfa' && (
                                                    <span className="px-2.5 py-1 rounded-md text-[11px] font-mono font-bold bg-white text-[#D6001C] border border-red-300">
                                                        Alpa
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {/* ── TABEL UTAMA: HASIL EVALUASI ASESMEN & PEMETAAN BELAJAR SISWA ── */}
            <div className="bg-white rounded-2xl border border-neutral-200/90 shadow-2xs p-5 sm:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-neutral-100">
                    <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                            <CheckSquare className="w-4 h-4 text-[#D6001C]" />
                            <h2 className="text-sm font-bold text-neutral-900 uppercase tracking-wider">
                                Evaluasi Capaian &amp; Pemetaan Siswa
                            </h2>
                        </div>
                        <p className="text-xs text-neutral-500">
                            Hasil asesmen pemahaman kompetensi, portofolio tugas, dan rekomendasi talenta per siswa
                        </p>
                    </div>

                    <div className="relative w-full sm:w-72">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-400 pointer-events-none" />
                        <input
                            type="text"
                            placeholder="Cari nama siswa atau NISN..."
                            value={studentSearch}
                            onChange={(e) => setStudentSearch(e.target.value)}
                            className="w-full h-8.5 pl-8.5 pr-3 bg-white border border-neutral-200/90 rounded-xl text-xs text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:border-neutral-900 transition-colors shadow-2xs"
                        />
                    </div>
                </div>

                {filteredEvaluations.length === 0 ? (
                    <div className="py-12 text-center text-xs text-neutral-500">
                        Tidak ada data siswa yang cocok dengan pencarian Anda.
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs border-collapse">
                            <thead>
                                <tr className="border-b border-neutral-200 text-neutral-600 bg-neutral-50/60">
                                    <th className="py-3 px-3 font-bold uppercase tracking-wider text-[11px]">Siswa</th>
                                    <th className="py-3 px-3 font-bold uppercase tracking-wider text-[11px]">Pemahaman</th>
                                    <th className="py-3 px-3 font-bold uppercase tracking-wider text-[11px]">Portofolio</th>
                                    <th className="py-3 px-3 font-bold uppercase tracking-wider text-[11px]">Pemetaan</th>
                                    <th className="py-3 px-3 font-bold uppercase tracking-wider text-[11px]">Status Talenta</th>
                                    <th className="py-3 px-3 font-bold uppercase tracking-wider text-[11px]">Catatan / Rekomendasi</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-neutral-100">
                                {filteredEvaluations.map((ev, idx: number) => {
                                    const mapping = ev.kategori_mapping || (ev.capaian_kompetensi === 'tercapai' && ev.status_portofolio === 'selesai' ? 'fast' : (ev.capaian_kompetensi === 'pendampingan' ? 'slow' : 'middle'));
                                    return (
                                        <tr key={ev.studentId || ev.siswa_id || idx} className="hover:bg-neutral-50/50 transition-colors">
                                            {/* Nama Siswa */}
                                            <td className="py-3 px-3">
                                                <div className="flex items-center gap-2.5">
                                                    <Image
                                                        src={getSafeAvatarUrl(undefined, ev.studentName)}
                                                        alt={ev.studentName}
                                                        width={32}
                                                        height={32}
                                                        unoptimized
                                                        className="w-8 h-8 rounded-full border border-neutral-200 shrink-0 bg-neutral-100"
                                                    />
                                                    <div>
                                                        <div className="font-bold text-neutral-900">{ev.studentName}</div>
                                                        <div className="font-mono text-[11px] text-neutral-400">
                                                            {ev.identifier || ev.nisn || '-'} • {ev.kelas || 'XI DTP'}
                                                        </div>
                                                    </div>
                                                </div>
                                            </td>

                                            {/* Pemahaman */}
                                            <td className="py-3 px-3">
                                                {ev.capaian_kompetensi === 'tercapai' || ev.flag === 'green' ? (
                                                    <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 bg-white border border-emerald-300 px-2 py-0.5 rounded-md font-mono text-[11px]">
                                                        Tercapai
                                                    </span>
                                                ) : ev.capaian_kompetensi === 'pendampingan' || ev.flag === 'red' ? (
                                                    <span className="inline-flex items-center gap-1 font-semibold text-[#D6001C] bg-white border border-red-300 px-2 py-0.5 rounded-md font-mono text-[11px]">
                                                        Pendampingan
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center gap-1 font-semibold text-neutral-700 bg-white border border-neutral-300 px-2 py-0.5 rounded-md font-mono text-[11px]">
                                                        Proses
                                                    </span>
                                                )}
                                            </td>

                                            {/* Portofolio */}
                                            <td className="py-3 px-3">
                                                <span className="capitalize font-mono text-neutral-800 font-medium">
                                                    {ev.status_portofolio || 'Proses'}
                                                </span>
                                            </td>

                                            {/* Pemetaan Belajar */}
                                            <td className="py-3 px-3">
                                                {mapping === 'fast' && (
                                                    <span className="px-2.5 py-0.5 rounded-md text-[11px] font-mono font-bold bg-white text-emerald-700 border border-emerald-300">
                                                        Fast Learner
                                                    </span>
                                                )}
                                                {mapping === 'middle' && (
                                                    <span className="px-2.5 py-0.5 rounded-md text-[11px] font-mono font-bold bg-white text-neutral-800 border border-neutral-300">
                                                        Middle Learner
                                                    </span>
                                                )}
                                                {mapping === 'slow' && (
                                                    <span className="px-2.5 py-0.5 rounded-md text-[11px] font-mono font-bold bg-white text-[#D6001C] border border-red-300">
                                                        Slow Learner
                                                    </span>
                                                )}
                                            </td>

                                            {/* Status Talenta */}
                                            <td className="py-3 px-3">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    {ev.is_kandidat_lomba && (
                                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-white text-amber-700 border border-amber-300 font-mono">
                                                            <Trophy className="w-3 h-3 text-amber-600" />
                                                            <span>Kandidat Lomba</span>
                                                        </span>
                                                    )}
                                                    {ev.is_perlu_recovery && (
                                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-white text-[#D6001C] border border-red-300 font-mono">
                                                            <AlertCircle className="w-3 h-3 text-[#D6001C]" />
                                                            <span>Perlu Recovery</span>
                                                        </span>
                                                    )}
                                                    {!ev.is_kandidat_lomba && !ev.is_perlu_recovery && (
                                                        <span className="text-neutral-400 font-mono text-[11px]">-</span>
                                                    )}
                                                </div>
                                            </td>

                                            {/* Catatan / Rekomendasi */}
                                            <td className="py-3 px-3 max-w-xs text-neutral-600 leading-relaxed">
                                                {ev.note || ev.komentar || (
                                                    <span className="text-neutral-400 italic font-mono">-</span>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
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
