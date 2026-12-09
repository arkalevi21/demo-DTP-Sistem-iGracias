'use client';

import React from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import {
    BookOpen,
    Calendar as CalendarIcon,
    CheckCircle2,
    ChevronRight,
    ExternalLink,
    Loader2,
    Plus,
    Trash2,
} from 'lucide-react';
import { Material } from '@/types';
import { getStorageUrl } from '@/services/apiClient';

export interface MaterialSessionSlot {
    num: number;
    date: string;
    dayName: string;
    formattedDate: string;
    material: Material | null;
    materials: Material[];
}

interface MaterialTimelineViewProps {
    isLoading: boolean;
    viewMode: 'roadmap' | 'all';
    monthlySessionSlots: MaterialSessionSlot[];
    filteredMaterials: Material[];
    searchQuery: string;
    isTeacher: boolean;
    isAdmin: boolean;
    isStudent?: boolean;
    selectedFilterSubject: string;
    formatDate: (dateStr?: string | null) => string;
    onOpenAdd: (presetDate?: string, presetSubjectId?: string) => void;
    onOpenDelete: (id: string, title: string) => void;
}

const SHORT_WEEKDAYS_ID = ['MIN', 'SEN', 'SEL', 'RAB', 'KAM', 'JUM', 'SAB'];
const SHORT_MONTHS_ID = ['JAN', 'FEB', 'MAR', 'APR', 'MEI', 'JUN', 'JUL', 'AGU', 'SEP', 'OKT', 'NOV', 'DES'];

function getDateBadgeParts(dateStr?: string | null): { dayNum: string; dayShort: string; monthShort: string } | null {
    if (!dateStr) return null;
    const match = String(dateStr).trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!match) return null;
    const year = Number(match[1]);
    const monthIdx = Number(match[2]) - 1;
    const day = Number(match[3]);
    const dt = new Date(year, monthIdx, day);
    if (Number.isNaN(dt.getTime())) return null;
    return {
        dayNum: match[3],
        dayShort: SHORT_WEEKDAYS_ID[dt.getDay()] || '',
        monthShort: SHORT_MONTHS_ID[monthIdx] || '',
    };
}

function isIndustryMaterial(mat: Material, fallbackDayName?: string): boolean {
    if (mat.type === 'Industrial' || mat.dayOfWeek === 'Kamis') return true;
    if (mat.type === 'Internal' || mat.dayOfWeek === 'Rabu') return false;
    return fallbackDayName === 'Kamis';
}

interface DateBadgeBoxProps {
    dateStr?: string | null;
    fallbackLabel: string;
    isToday?: boolean;
    muted?: boolean;
    showMonth?: boolean;
    title?: string;
}

function DateBadgeBox({ dateStr, fallbackLabel, isToday, muted, showMonth, title }: DateBadgeBoxProps) {
    const badge = getDateBadgeParts(dateStr);
    return (
        <div
            title={title}
            className={clsx(
                'w-11 h-11 sm:w-12 sm:h-12 rounded-xl font-mono flex flex-col items-center justify-center shrink-0 border transition-colors',
                isToday
                    ? 'bg-[#D6001C] text-white border-[#D6001C]'
                    : muted
                    ? 'bg-neutral-50 text-neutral-400 border-neutral-200/70'
                    : 'bg-neutral-100 text-neutral-900 border-neutral-200/80'
            )}
        >
            {badge ? (
                <>
                    <span className="text-sm sm:text-base font-black leading-none">{badge.dayNum}</span>
                    <span
                        className={clsx(
                            'text-[10px] font-bold uppercase tracking-tight leading-none mt-1',
                            isToday ? 'text-white/90' : muted ? 'text-neutral-400' : 'text-neutral-500'
                        )}
                    >
                        {showMonth ? badge.monthShort : badge.dayShort}
                    </span>
                </>
            ) : (
                <span className="text-xs font-bold">{fallbackLabel}</span>
            )}
        </div>
    );
}

interface MaterialItemContentProps {
    mat: Material;
    sessionNum?: number;
    dayName?: string;
    showSubject?: boolean;
    canManage: boolean;
    isStudent?: boolean;
    onAddAnother?: () => void;
    onOpenDelete: (id: string, title: string) => void;
}

function formatContentTypeLabel(rawType?: string | null, url?: string): string | null {
    const cleanUrl = (url || '').split('?')[0].toLowerCase();
    if (cleanUrl.endsWith('.zip') || cleanUrl.endsWith('.rar')) return 'Arsip Praktik';
    if (cleanUrl.endsWith('.sql') || cleanUrl.endsWith('.pkt')) return 'File Praktik';
    if (cleanUrl.endsWith('.mp4') || cleanUrl.endsWith('.webm')) return 'Video';
    if (!rawType) return null;
    const lower = rawType.toLowerCase();
    if (lower.includes('video')) return 'Video';
    if (lower.includes('pdf')) return 'PDF';
    if (lower.includes('url') || lower === 'link') return 'Tautan';
    if (lower.includes('file') || lower === 'document') return 'Dokumen';
    return rawType.replace('_', ' ');
}

function summarizeMaterialAttachments(mat: Material): string | null {
    const list = mat.lampiran && mat.lampiran.length > 0 ? mat.lampiran : [];
    if (list.length > 1) {
        const labels = Array.from(
            new Set(
                list
                    .map((l) => formatContentTypeLabel(l.tipe_lampiran, l.file_path_url))
                    .filter((x): x is string => Boolean(x))
            )
        );
        if (labels.length > 1) return `${labels.join(' + ')} (${list.length})`;
        return `${list.length} ${labels[0] || 'Lampiran'}`;
    }
    return formatContentTypeLabel(mat.contentType, mat.contentUrl);
}

function MaterialItemContent({
    mat,
    sessionNum,
    dayName,
    showSubject,
    canManage,
    isStudent,
    onAddAnother,
    onOpenDelete,
}: MaterialItemContentProps) {
    const isIndustry = isIndustryMaterial(mat, dayName);
    const hasLink = Boolean(mat.contentUrl && mat.contentUrl !== '#');
    const attachmentCount = mat.lampiran?.length || (hasLink ? 1 : 0);
    const typeLabel = summarizeMaterialAttachments(mat);
    const modeLabel = mat.learningMode === 'praktik' ? 'Praktik' : mat.learningMode === 'teori' ? 'Teori' : null;

    return (
        <div className="flex items-center justify-between gap-2.5 sm:gap-3.5 py-0.5">
            <Link href={`/materials/${mat.id}`} className="min-w-0 flex-1 group space-y-1">
                <div className="flex items-baseline justify-between gap-2">
                    <p className="text-base sm:text-[17px] font-bold text-neutral-900 group-hover:text-[#D6001C] transition-colors leading-snug line-clamp-2 sm:truncate">
                        {mat.title}
                    </p>
                </div>

                {/* Ringkasan isi materi agar siswa langsung paham konteks tanpa harus masuk detail */}
                {mat.description && (
                    <p className="text-[13px] sm:text-sm text-neutral-600 leading-snug line-clamp-2 sm:line-clamp-1">
                        {mat.description}
                    </p>
                )}

                {mat.latihan_challenge && (
                    <p className="text-xs sm:text-[13px] text-neutral-700 font-medium line-clamp-1">
                        Latihan: <span className="font-normal text-neutral-600">{mat.latihan_challenge}</span>
                    </p>
                )}

                {/* Metadata ringkas & bersih */}
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-neutral-500 pt-0.5">
                    {sessionNum !== undefined && (
                        <span className="hidden sm:inline font-mono font-semibold text-neutral-600">
                            Sesi {String(sessionNum).padStart(2, '0')} ·
                        </span>
                    )}
                    <span className="hidden sm:inline">{isIndustry ? 'Kamis' : 'Rabu'} ·</span>
                    <span className="truncate max-w-[180px] sm:max-w-none">{mat.teacherName || 'Pengajar DTP'}</span>
                    {showSubject && mat.subject && (
                        <>
                            <span className="text-neutral-300">·</span>
                            <span>{mat.subject}</span>
                        </>
                    )}
                    {modeLabel && (
                        <>
                            <span className="text-neutral-300">·</span>
                            <span className="font-medium text-neutral-700">{modeLabel}</span>
                        </>
                    )}
                    {typeLabel && (
                        <>
                            <span className="text-neutral-300">·</span>
                            <span>{typeLabel}</span>
                        </>
                    )}
                    {isStudent && mat.is_completed_by_me && (
                        <>
                            <span className="text-neutral-300">·</span>
                            <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Dipelajari</span>
                            </span>
                        </>
                    )}
                    {canManage && typeof mat.progres_siswas_count === 'number' && mat.progres_siswas_count > 0 && (
                        <>
                            <span className="text-neutral-300">·</span>
                            <span className="font-mono text-neutral-600">{mat.progres_siswas_count} selesai</span>
                        </>
                    )}
                </div>
            </Link>

            <div className="flex items-center gap-0.5 sm:gap-1.5 shrink-0">
                {hasLink && (
                    <a
                        href={getStorageUrl(mat.contentUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={clsx(
                            'h-10 sm:h-9 px-2.5 sm:px-3 rounded-xl text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 text-xs font-semibold items-center justify-center gap-1.5 transition-colors',
                            canManage ? 'hidden sm:inline-flex' : 'inline-flex'
                        )}
                        title="Buka Berkas / Tautan"
                        aria-label="Buka Berkas Materi"
                    >
                        <ExternalLink className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                        <span className="hidden sm:inline">{attachmentCount > 1 ? `${attachmentCount} Berkas` : 'Berkas'}</span>
                    </a>
                )}

                {onAddAnother && (
                    <button
                        type="button"
                        onClick={onAddAnother}
                        className="hidden sm:flex w-9 h-9 rounded-xl items-center justify-center text-neutral-400 hover:text-neutral-900 hover:bg-neutral-100 transition-colors cursor-pointer"
                        title="Tambah Materi Lain di Sesi Ini"
                        aria-label="Tambah materi lain"
                    >
                        <Plus className="w-4 h-4" />
                    </button>
                )}

                {canManage && (
                    <button
                        type="button"
                        onClick={() => onOpenDelete(mat.id, mat.title)}
                        className="w-10 h-10 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center text-neutral-400 hover:text-[#D6001C] hover:bg-neutral-100 transition-colors cursor-pointer"
                        title="Hapus Materi"
                        aria-label="Hapus Materi"
                    >
                        <Trash2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                    </button>
                )}

                <Link
                    href={`/materials/${mat.id}`}
                    className="w-8 h-10 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center text-neutral-400 hover:text-neutral-900 hover:bg-neutral-100 transition-colors"
                    title="Lihat Detail"
                    aria-label="Lihat detail materi"
                >
                    <ChevronRight className="w-5 h-5 sm:w-4 sm:h-4" />
                </Link>
            </div>
        </div>
    );
}

/**
 * Daftar Materi Pembelajaran bergaya Flat Timeline List (Opsi 1, tanpa card di desktop maupun mobile).
 */
export function MaterialTimelineView({
    isLoading,
    viewMode,
    monthlySessionSlots,
    filteredMaterials,
    searchQuery,
    isTeacher,
    isAdmin,
    isStudent,
    selectedFilterSubject,
    formatDate,
    onOpenAdd,
    onOpenDelete,
}: MaterialTimelineViewProps) {
    const canManage = isAdmin || isTeacher;
    const todayIso = new Date().toLocaleDateString('sv-SE');
    const subjectPreset = selectedFilterSubject !== 'all' ? selectedFilterSubject : undefined;

    if (isLoading) {
        return (
            <div className="py-20 flex flex-col items-center justify-center gap-2">
                <Loader2 className="w-5 h-5 text-[#D6001C] animate-spin" />
                <p className="text-xs text-neutral-500 font-medium">Memuat data materi pembelajaran...</p>
            </div>
        );
    }

    if (viewMode === 'roadmap') {
        const filledCount = monthlySessionSlots.filter((s) => s.materials.length > 0).length;

        if (monthlySessionSlots.length === 0) {
            return (
                <div className="py-16 text-center space-y-2 border-y border-neutral-200/80">
                    <CalendarIcon className="h-8 w-8 text-neutral-300 mx-auto" />
                    <h3 className="text-sm font-bold text-neutral-800">
                        Tidak ada jadwal sesi KBM pada bulan ini
                    </h3>
                    <p className="text-xs text-neutral-400">
                        Gunakan pemilih bulan di atas untuk berpindah ke bulan lain.
                    </p>
                </div>
            );
        }

        return (
            <div className="space-y-2">
                <div className="flex items-center justify-between pb-1">
                    <h2 className="text-xs font-bold text-neutral-500 uppercase tracking-wider">
                        Daftar Materi
                    </h2>
                    <span className="text-xs font-mono text-neutral-500">
                        {filledCount} dari {monthlySessionSlots.length} Terisi
                    </span>
                </div>

                <div className="-mx-3.5 sm:-mx-6 md:mx-0 bg-white md:bg-transparent border-y border-neutral-200/80 divide-y divide-neutral-200/70">
                    {monthlySessionSlots.map((slot) => {
                        const isToday = slot.date === todayIso;
                        const hasMaterials = slot.materials.length > 0;

                        if (!hasMaterials) {
                            return (
                                <div
                                    key={slot.num}
                                    className="relative px-3.5 sm:px-6 md:px-2 py-3 flex items-center justify-between gap-3 sm:gap-3.5"
                                >
                                    {isToday && (
                                        <span className="absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-r-full bg-[#D6001C]" />
                                    )}
                                    <div className="flex items-center gap-3.5 min-w-0">
                                        <DateBadgeBox
                                            dateStr={slot.date}
                                            fallbackLabel={`S${slot.num}`}
                                            isToday={isToday}
                                            muted={!isToday}
                                            title={slot.formattedDate}
                                        />
                                        <div className="min-w-0">
                                            <p className="text-[13px] sm:text-sm font-medium text-neutral-400 truncate">
                                                Materi Sesi {String(slot.num).padStart(2, '0')} belum diunggah
                                            </p>
                                            <p className="text-xs text-neutral-400 mt-0.5 truncate">
                                                {slot.dayName} · Menunggu pengajar
                                            </p>
                                        </div>
                                    </div>

                                    {isTeacher ? (
                                        <button
                                            type="button"
                                            onClick={() => onOpenAdd(slot.date, subjectPreset)}
                                            className="min-h-[40px] sm:min-h-[34px] px-3 rounded-xl text-xs font-bold text-[#D6001C] hover:bg-neutral-100 inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                                        >
                                            <Plus className="w-3.5 h-3.5" />
                                            <span>Unggah</span>
                                        </button>
                                    ) : (
                                        <span className="text-xs text-neutral-400 shrink-0 hidden sm:inline">
                                            Belum tersedia
                                        </span>
                                    )}
                                </div>
                            );
                        }

                        return (
                            <div
                                key={slot.num}
                                className={clsx(
                                    'relative px-3.5 sm:px-6 md:px-2 py-3.5 sm:py-4 flex gap-3 sm:gap-3.5 hover:bg-neutral-50/60 transition-colors',
                                    slot.materials.length === 1 ? 'items-center' : 'items-start'
                                )}
                            >
                                {isToday && (
                                    <span className="absolute left-0 top-3 bottom-3 w-[3px] rounded-r-full bg-[#D6001C]" />
                                )}
                                <DateBadgeBox
                                    dateStr={slot.date}
                                    fallbackLabel={`S${slot.num}`}
                                    isToday={isToday}
                                    title={slot.formattedDate}
                                />

                                <div className="min-w-0 flex-1 divide-y divide-neutral-100">
                                    {slot.materials.map((mat, matIdx) => (
                                        <div key={mat.id} className={matIdx > 0 ? 'pt-2.5 mt-2.5' : ''}>
                                            <MaterialItemContent
                                                mat={mat}
                                                sessionNum={matIdx === 0 ? slot.num : undefined}
                                                dayName={slot.dayName}
                                                showSubject={isAdmin && selectedFilterSubject === 'all'}
                                                canManage={canManage}
                                                isStudent={isStudent}
                                                onAddAnother={
                                                    matIdx === 0 && isTeacher
                                                        ? () => onOpenAdd(slot.date, subjectPreset)
                                                        : undefined
                                                }
                                                onOpenDelete={onOpenDelete}
                                            />
                                        </div>
                                    ))}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        );
    }

    /* ── TAMPILAN SEMUA BULAN / HASIL PENCARIAN (Flat Timeline List Tanpa Card) ── */
    const sortedArchive = [...filteredMaterials].sort((a, b) =>
        String(b.date || b.tanggal_sesi || '').localeCompare(String(a.date || a.tanggal_sesi || ''))
    );

    if (sortedArchive.length === 0) {
        return (
            <div className="py-16 text-center space-y-2 border-y border-neutral-200/80 px-4">
                <BookOpen className="h-8 w-8 text-neutral-300 mx-auto" />
                <h3 className="text-sm font-bold text-neutral-800">
                    {searchQuery ? `Tidak ada materi yang sesuai "${searchQuery}"` : 'Belum ada materi pembelajaran'}
                </h3>
                <p className="text-xs text-neutral-400">
                    {searchQuery ? 'Coba kata kunci lain atau hapus pencarian.' : 'Materi akan muncul setelah diunggah oleh pengajar.'}
                </p>
            </div>
        );
    }

    return (
        <div className="space-y-2">
            <div className="flex items-center justify-between pb-1">
                <h2 className="text-xs font-bold text-neutral-500 uppercase tracking-wider">
                    {searchQuery.trim() ? 'Hasil Pencarian' : 'Semua Materi'}
                </h2>
                <span className="text-xs font-mono text-neutral-500">
                    {sortedArchive.length} Materi
                </span>
            </div>

            <div className="-mx-3.5 sm:-mx-6 md:mx-0 bg-white md:bg-transparent border-y border-neutral-200/80 divide-y divide-neutral-200/70">
                {sortedArchive.map((mat) => {
                    const matDate = String(mat.date || mat.tanggal_sesi || '').split('T')[0];
                    const isToday = matDate === todayIso;
                    return (
                        <div
                            key={mat.id}
                            className="relative px-4 sm:px-6 md:px-2 py-3.5 sm:py-4 flex items-start sm:items-center gap-3.5 hover:bg-neutral-50/60 transition-colors"
                        >
                            {isToday && (
                                <span className="absolute left-0 top-3 bottom-3 w-[3px] rounded-r-full bg-[#D6001C]" />
                            )}
                            <DateBadgeBox
                                dateStr={matDate}
                                fallbackLabel="DTP"
                                isToday={isToday}
                                showMonth
                                title={formatDate(matDate)}
                            />
                            <div className="min-w-0 flex-1">
                                <MaterialItemContent
                                    mat={mat}
                                    showSubject={isAdmin && selectedFilterSubject === 'all'}
                                    canManage={canManage}
                                    isStudent={isStudent}
                                    onOpenDelete={onOpenDelete}
                                />
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
