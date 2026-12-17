'use client';

import React, { useMemo } from 'react';
import {
    ArrowUpRight,
    ChevronDown,
    ChevronUp,
    Clock,
    Download,
    Edit3,
    Eye,
    FileText,
    ImageIcon,
    Link2,
    Loader2,
    Search,
} from 'lucide-react';
import { LogbookEntryDTO } from '@/services/logbookService';
import { getStorageUrl } from '@/services/apiClient';
import { Material } from '@/types';
import {
    UnifiedSessionItem,
    formatLogbookSubmitTime,
    getArtifactMeta,
    hasDistinctUpdatedTime,
    parseStructuredReflection,
} from './types';

interface LogbookTimelineSectionProps {
    mobileTab: 'today' | 'archive';
    unifiedSessions: UnifiedSessionItem[];
    logbooks: LogbookEntryDTO[];
    filteredSessions: UnifiedSessionItem[];
    loading: boolean;
    searchQuery: string;
    setSearchQuery: (value: string) => void;
    filterStatus: 'all' | 'hijau' | 'kuning' | 'merah';
    setFilterStatus: (value: 'all' | 'hijau' | 'kuning' | 'merah') => void;
    selectedMonthKey: string;
    setSelectedMonthKey: (value: string) => void;
    monthOptions: Array<{ key: string; label: string }>;
    stats: { green: number; yellow: number; red: number };
    expandedIds: Record<string | number, boolean>;
    toggleExpand: (id: string | number) => void;
    openDates?: string[];
    onOpenActiveSession?: () => void;
    onOpenPreviewMaterial: (mat: Material) => void;
    onOpenPreviewPhoto: (url: string) => void;
}

export function LogbookTimelineSection({
    mobileTab,
    unifiedSessions,
    filteredSessions,
    loading,
    searchQuery,
    setSearchQuery,
    filterStatus,
    setFilterStatus,
    selectedMonthKey,
    setSelectedMonthKey,
    monthOptions,
    stats,
    expandedIds,
    toggleExpand,
    openDates = [],
    onOpenActiveSession,
    onOpenPreviewMaterial,
    onOpenPreviewPhoto,
}: LogbookTimelineSectionProps) {
    const groupedByMonth = useMemo(() => {
        const groups: Array<{ monthKey: string; monthLabel: string; items: UnifiedSessionItem[] }> = [];
        filteredSessions.forEach((item) => {
            const existing = groups.find((g) => g.monthKey === item.monthKey);
            if (existing) {
                existing.items.push(item);
            } else {
                groups.push({
                    monthKey: item.monthKey,
                    monthLabel: item.monthLabel,
                    items: [item],
                });
            }
        });
        return groups;
    }, [filteredSessions]);

    return (
        <div className={`space-y-4 ${mobileTab === 'today' ? 'hidden md:block' : 'block'}`}>
            <div className="bg-transparent md:bg-white rounded-none md:rounded-2xl border-0 md:border md:border-neutral-200/90 py-2 px-0 md:p-5 shadow-none md:shadow-xs space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-3 border-b border-neutral-200/80 md:border-neutral-100">
                    <div className="flex items-center gap-2">
                        <h2 className="text-base font-bold text-neutral-900 tracking-tight">
                            Riwayat Praktikum &amp; Modul
                        </h2>
                        <span className="text-xs md:text-[11px] font-mono font-bold text-neutral-700 bg-neutral-100 px-2.5 py-0.5 rounded">
                            {unifiedSessions.length} Sesi
                        </span>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                        {monthOptions.length > 1 && (
                            <select
                                value={selectedMonthKey}
                                onChange={(e) => setSelectedMonthKey(e.target.value)}
                                aria-label="Filter bulan riwayat"
                                className="h-10 md:h-8 px-3 md:px-2.5 text-base md:text-xs font-semibold rounded-xl md:rounded-lg border border-neutral-200 bg-white text-neutral-800 shadow-2xs focus:border-[#D6001C] focus:outline-hidden cursor-pointer"
                            >
                                <option value="all">Semua Bulan</option>
                                {monthOptions.map((m) => (
                                    <option key={m.key} value={m.key}>
                                        {m.label}
                                    </option>
                                ))}
                            </select>
                        )}

                        <div className="relative flex-1 sm:w-48 min-w-[140px]">
                            <Search className="w-4 h-4 md:w-3.5 md:h-3.5 text-neutral-400 absolute left-3 md:left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Cari sesi..."
                                className="w-full h-10 md:h-8 pl-9 md:pl-8 pr-3 md:pr-2.5 text-base md:text-xs rounded-xl md:rounded-lg border border-neutral-200 bg-white text-neutral-900 placeholder:text-neutral-400 shadow-2xs focus:border-[#D6001C] focus:outline-hidden"
                            />
                        </div>
                    </div>
                </div>

                <div className="flex items-center gap-2 md:gap-1.5 flex-wrap">
                    <button
                        type="button"
                        onClick={() => setFilterStatus('all')}
                        className={`min-h-[38px] md:min-h-0 px-3.5 py-2 md:px-3 md:py-1 rounded-xl md:rounded-lg text-[13px] md:text-xs font-semibold transition-all cursor-pointer ${
                            filterStatus === 'all'
                                ? 'bg-neutral-900 text-white shadow-2xs'
                                : 'bg-neutral-100 text-neutral-600 hover:text-neutral-900'
                        }`}
                    >
                        Semua ({unifiedSessions.length})
                    </button>

                    <button
                        type="button"
                        onClick={() => setFilterStatus('hijau')}
                        className={`min-h-[38px] md:min-h-0 px-3 py-2 md:px-2.5 md:py-1 rounded-xl md:rounded-lg text-[13px] md:text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                            filterStatus === 'hijau'
                                ? 'bg-white text-emerald-700 border border-emerald-300 font-bold'
                                : 'bg-neutral-100 text-neutral-600 hover:text-neutral-900'
                        }`}
                    >
                        <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                        <span>Tuntas</span>
                        <span className="text-xs md:text-[11px] font-mono text-neutral-500">({stats.green})</span>
                    </button>

                    <button
                        type="button"
                        onClick={() => setFilterStatus('kuning')}
                        className={`min-h-[38px] md:min-h-0 px-3 py-2 md:px-2.5 md:py-1 rounded-xl md:rounded-lg text-[13px] md:text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                            filterStatus === 'kuning'
                                ? 'bg-white text-amber-700 border border-amber-300 font-bold'
                                : 'bg-neutral-100 text-neutral-600 hover:text-neutral-900'
                        }`}
                    >
                        <span className="w-2 h-2 rounded-full bg-amber-600 shrink-0" />
                        <span>Proses</span>
                        <span className="text-xs md:text-[11px] font-mono text-neutral-500">({stats.yellow})</span>
                    </button>

                    <button
                        type="button"
                        onClick={() => setFilterStatus('merah')}
                        className={`min-h-[38px] md:min-h-0 px-3 py-2 md:px-2.5 md:py-1 rounded-xl md:rounded-lg text-[13px] md:text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                            filterStatus === 'merah'
                                ? 'bg-white text-[#D6001C] border border-red-300 font-bold'
                                : 'bg-neutral-100 text-neutral-600 hover:text-neutral-900'
                        }`}
                    >
                        <span className="w-2 h-2 rounded-full bg-[#D6001C] shrink-0" />
                        <span>Butuh Arahan</span>
                        <span className="text-xs md:text-[11px] font-mono text-neutral-500">({stats.red})</span>
                    </button>
                </div>

                {loading ? (
                    <div className="py-12 flex flex-col items-center justify-center text-neutral-400 gap-2">
                        <Loader2 className="w-6 h-6 animate-spin text-[#D6001C]" />
                        <span className="text-xs">Memuat linimasa praktikum...</span>
                    </div>
                ) : groupedByMonth.length > 0 ? (
                    <div className="space-y-6 pt-1">
                        {groupedByMonth.map((group) => (
                            <div key={group.monthKey} className="space-y-3">
                                <div className="flex items-center justify-between border-b border-neutral-200/80 pb-1.5">
                                    <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                                        {group.monthLabel}
                                    </h3>
                                    <span className="text-[11px] font-mono text-neutral-400">
                                        {group.items.length} sesi
                                    </span>
                                </div>

                                <div className="relative pl-0 md:pl-7 space-y-3 md:space-y-4">
                                    <div className="hidden md:block absolute left-3 top-3 bottom-4 w-0.5 bg-neutral-200" />

                                    {group.items.map((item) => {
                                        const rawStatus = (item.logbook?.status_capaian || '').toLowerCase();
                                        const isGreen = rawStatus.includes('hijau') || rawStatus === 'green';
                                        const isRed = rawStatus.includes('merah') || rawStatus === 'red';
                                        const entryId = item.logbook?.id_logbook || item.logbook?.id || item.date;
                                        const isExpanded = Boolean(expandedIds[entryId]);
                                        const { capaian, kendala, solusi, refleksi } = parseStructuredReflection(
                                            item.logbook?.ringkasan_aktivitas || item.logbook?.kegiatan || ''
                                        );
                                        const artifactMeta = getArtifactMeta(item.logbook?.link_bukti_karya);

                                        return (
                                            <div key={item.date} className="relative group">
                                                <div
                                                    className={`hidden md:block absolute -left-[22px] top-3 w-3.5 h-3.5 rounded-full border-2 border-white ring-2 transition-transform group-hover:scale-110 ${
                                                        item.logbook
                                                            ? isGreen
                                                                ? 'bg-emerald-500 ring-emerald-200'
                                                                : isRed
                                                                ? 'bg-[#D6001C] ring-red-200'
                                                                : 'bg-amber-500 ring-amber-200'
                                                            : item.isFuture
                                                            ? 'bg-neutral-200 ring-neutral-100'
                                                            : 'bg-neutral-300 ring-neutral-200'
                                                    }`}
                                                />

                                                <div className="py-3 px-0 md:p-4 rounded-none md:rounded-xl border-0 border-b md:border border-neutral-200/80 md:border-neutral-200/90 bg-transparent md:bg-white md:hover:border-neutral-300 transition-all shadow-none md:shadow-2xs space-y-2.5">
                                                    <div className="flex items-center justify-between gap-2 flex-wrap">
                                                        <div className="flex items-center gap-2">
                                                            <span className="text-[13px] md:text-xs font-bold text-neutral-900">
                                                                {item.formattedDate}
                                                            </span>
                                                            {item.isToday && (
                                                                <span className="text-[11px] md:text-[10px] font-bold font-mono px-2 py-0.5 rounded bg-white text-emerald-700 border border-emerald-300">
                                                                    HARI INI
                                                                </span>
                                                            )}
                                                        </div>

                                                        <div className="flex items-center gap-2">
                                                            {item.logbook ? (
                                                                <>
                                                                    <span
                                                                        className={`text-xs md:text-[11px] font-semibold px-2.5 py-1 md:px-2 md:py-0.5 rounded-md inline-flex items-center gap-1.5 bg-white ${
                                                                            isGreen
                                                                                ? 'text-emerald-700 border border-emerald-300'
                                                                                : isRed
                                                                                ? 'text-[#D6001C] border border-red-300'
                                                                                : 'text-amber-700 border border-amber-300'
                                                                        }`}
                                                                    >
                                                                        <span
                                                                            className={`w-1.5 h-1.5 rounded-full ${
                                                                                isGreen
                                                                                    ? 'bg-emerald-500'
                                                                                    : isRed
                                                                                    ? 'bg-[#D6001C]'
                                                                                    : 'bg-amber-500'
                                                                            }`}
                                                                        />
                                                                        {isGreen ? 'Tuntas' : isRed ? 'Butuh Arahan' : 'Proses'}
                                                                    </span>
                                                                     {openDates.includes(item.date) && onOpenActiveSession && (
                                                                         <button
                                                                             type="button"
                                                                             onClick={onOpenActiveSession}
                                                                             className="inline-flex items-center gap-1 text-xs md:text-[11px] font-bold text-neutral-700 hover:text-[#D6001C] underline cursor-pointer py-1"
                                                                         >
                                                                             <Edit3 className="w-3 h-3" />
                                                                             <span>{isGreen ? 'Edit' : 'Lanjutkan'}</span>
                                                                         </button>
                                                                     )}
                                                                 </>
                                                             ) : item.isFuture ? (
                                                                 <span className="text-xs md:text-[11px] font-medium text-neutral-500 bg-neutral-100 px-2.5 py-1 md:px-2 md:py-0.5 rounded">
                                                                     Terjadwal
                                                                 </span>
                                                             ) : openDates.includes(item.date) ? (
                                                                 <>
                                                                     <span className="text-xs md:text-[11px] font-semibold text-emerald-700 bg-white border border-emerald-300 px-2.5 py-1 md:px-2 md:py-0.5 rounded-md">
                                                                         Terbuka 24 Jam
                                                                     </span>
                                                                     {onOpenActiveSession && (
                                                                         <button
                                                                             type="button"
                                                                             onClick={onOpenActiveSession}
                                                                             className="inline-flex items-center gap-1 text-xs md:text-[11px] font-bold text-[#D6001C] hover:underline cursor-pointer py-1"
                                                                         >
                                                                             <Edit3 className="w-3 h-3" />
                                                                             <span>Isi Logbook</span>
                                                                         </button>
                                                                     )}
                                                                 </>
                                                             ) : (
                                                                 <span className="text-xs md:text-[11px] font-semibold text-neutral-600 bg-white border border-neutral-300 px-2.5 py-1 md:px-2 md:py-0.5 rounded-md">
                                                                     Belum Diisi
                                                                 </span>
                                                             )}
                                                        </div>
                                                    </div>

                                                    {item.material && (
                                                        <div className="flex items-center justify-between gap-3 py-2.5 px-3 md:py-2 md:px-2.5 rounded-xl md:rounded-lg bg-neutral-100/70 md:bg-neutral-50 border-0 md:border md:border-neutral-200/70 text-[13px] md:text-xs">
                                                            <div className="min-w-0 flex items-center gap-2">
                                                                <FileText className="w-4 h-4 text-neutral-500 shrink-0" />
                                                                <div className="truncate">
                                                                    <span className="font-semibold text-neutral-800 mr-2 truncate">
                                                                        {item.material.title}
                                                                    </span>
                                                                    <span className="text-[11px] text-neutral-400 hidden sm:inline">
                                                                        ({item.material.teacherName})
                                                                    </span>
                                                                </div>
                                                            </div>

                                                            <div className="flex items-center gap-3 md:gap-2 shrink-0">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => onOpenPreviewMaterial(item.material!)}
                                                                    className="min-h-[32px] md:min-h-0 text-xs md:text-[11px] text-neutral-600 hover:text-neutral-900 font-semibold inline-flex items-center gap-1 cursor-pointer"
                                                                >
                                                                    <Eye className="w-3.5 h-3.5 md:w-3 md:h-3 text-neutral-400" />
                                                                    <span>Lihat</span>
                                                                </button>

                                                                {item.material.contentUrl && (
                                                                    <a
                                                                        href={getStorageUrl(item.material.contentUrl)}
                                                                        target="_blank"
                                                                        rel="noopener noreferrer"
                                                                        className="min-h-[32px] md:min-h-0 text-xs md:text-[11px] text-neutral-700 hover:text-neutral-900 font-semibold inline-flex items-center gap-1"
                                                                    >
                                                                        <Download className="w-3.5 h-3.5 md:w-3 md:h-3 text-neutral-400" />
                                                                        <span>Unduh</span>
                                                                    </a>
                                                                )}
                                                            </div>
                                                        </div>
                                                    )}

                                                    {item.logbook && (
                                                        <div className="space-y-1.5 pt-0.5">
                                                            {(() => {
                                                                const submittedTime = formatLogbookSubmitTime(item.logbook.created_at);
                                                                const updatedTime = hasDistinctUpdatedTime(
                                                                    item.logbook.created_at,
                                                                    item.logbook.updated_at
                                                                )
                                                                    ? formatLogbookSubmitTime(item.logbook.updated_at)
                                                                    : null;
                                                                if (!submittedTime) return null;
                                                                return (
                                                                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] font-mono text-neutral-500">
                                                                        <span className="inline-flex items-center gap-1">
                                                                            <Clock className="w-3 h-3 text-neutral-400 shrink-0" />
                                                                            <span>Dikirim: {submittedTime}</span>
                                                                        </span>
                                                                        {updatedTime && (
                                                                            <span className="text-neutral-400">
                                                                                • Diperbarui: {updatedTime}
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                );
                                                            })()}
                                                            <p
                                                                className={`text-[13px] md:text-xs text-neutral-700 leading-relaxed ${
                                                                    isExpanded ? '' : 'line-clamp-2'
                                                                }`}
                                                            >
                                                                {capaian}
                                                            </p>

                                                            {isExpanded && (kendala || solusi || refleksi) && (
                                                                <div className="py-2 px-3 border-l-2 border-neutral-300 text-[13px] md:text-xs text-neutral-800 space-y-2 mt-2">
                                                                    {kendala && (
                                                                        <div>
                                                                            <span className="text-[11px] md:text-[10px] font-bold text-neutral-500 uppercase tracking-wider block">
                                                                                Kendala
                                                                            </span>
                                                                            <p className="whitespace-pre-line leading-relaxed">{kendala}</p>
                                                                        </div>
                                                                    )}
                                                                    {solusi && (
                                                                        <div>
                                                                            <span className="text-[11px] md:text-[10px] font-bold text-neutral-500 uppercase tracking-wider block">
                                                                                Solusi yang Dilakukan
                                                                            </span>
                                                                            <p className="whitespace-pre-line leading-relaxed">{solusi}</p>
                                                                        </div>
                                                                    )}
                                                                    {refleksi && (
                                                                        <div>
                                                                            <span className="text-[11px] md:text-[10px] font-bold text-neutral-500 uppercase tracking-wider block">
                                                                                Refleksi Pembelajaran
                                                                            </span>
                                                                            <p className="whitespace-pre-line leading-relaxed">{refleksi}</p>
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            )}

                                                            <div className="flex items-center justify-between pt-1 gap-2 flex-wrap">
                                                                {artifactMeta ? (
                                                                    item.logbook.link_bukti_karya && artifactMeta.isPhoto ? (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => onOpenPreviewPhoto(getStorageUrl(item.logbook!.link_bukti_karya!))}
                                                                            className="inline-flex items-center gap-1.5 py-1 text-xs md:text-[11px] text-neutral-600 hover:text-neutral-900 cursor-pointer font-medium"
                                                                        >
                                                                            <ImageIcon className="w-4 h-4 md:w-3.5 md:h-3.5 text-emerald-600" />
                                                                            <span>Lihat Foto Dokumentasi</span>
                                                                        </button>
                                                                    ) : artifactMeta.isFile && item.logbook.link_bukti_karya ? (
                                                                        <a
                                                                            href={getStorageUrl(item.logbook.link_bukti_karya)}
                                                                            target="_blank"
                                                                            rel="noopener noreferrer"
                                                                            download={artifactMeta.fileName}
                                                                            className="inline-flex items-center gap-1.5 py-1 text-xs md:text-[11px] text-neutral-800 hover:text-[#D6001C] font-semibold"
                                                                        >
                                                                            <Download className="w-4 h-4 md:w-3.5 md:h-3.5 text-neutral-500" />
                                                                            <span>Unduh {artifactMeta.fileName}</span>
                                                                        </a>
                                                                    ) : (
                                                                        <a
                                                                            href={item.logbook.link_bukti_karya || '#'}
                                                                            target="_blank"
                                                                            rel="noopener noreferrer"
                                                                            className="inline-flex items-center gap-1.5 py-1 text-xs md:text-[11px] text-neutral-600 hover:text-neutral-900 font-medium truncate max-w-xs"
                                                                        >
                                                                            <Link2 className="w-4 h-4 md:w-3.5 md:h-3.5 text-neutral-400" />
                                                                            <span className="truncate">{item.logbook.link_bukti_karya}</span>
                                                                            <ArrowUpRight className="w-3.5 h-3.5 md:w-3 md:h-3 text-neutral-400" />
                                                                        </a>
                                                                    )
                                                                ) : (
                                                                    <span />
                                                                )}

                                                                {(capaian.length > 120 || kendala || solusi || refleksi) && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => toggleExpand(entryId)}
                                                                        className="py-1 text-xs md:text-[11px] font-semibold text-neutral-500 hover:text-neutral-900 inline-flex items-center gap-1 cursor-pointer ml-auto"
                                                                    >
                                                                        <span>{isExpanded ? 'Ringkas' : 'Selengkapnya'}</span>
                                                                        {isExpanded ? <ChevronUp className="w-3.5 h-3.5 md:w-3 md:h-3" /> : <ChevronDown className="w-3.5 h-3.5 md:w-3 md:h-3" />}
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="py-10 text-center space-y-1">
                        <FileText className="w-6 h-6 text-neutral-300 mx-auto" />
                        <p className="text-xs font-semibold text-neutral-700">Belum Ada Riwayat Sesi</p>
                    </div>
                )}
            </div>
        </div>
    );
}
