'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
    Search,
    ChevronDown,
    Check,
    SlidersHorizontal,
    Calendar,
    User,
    Layers,
    Download,
    X,
} from 'lucide-react';
import clsx from 'clsx';

export interface FilterOptionItem {
    key: string;
    label: string;
    count?: number;
    group?: string;
}

interface CustomFilterDropdownProps {
    icon: React.ComponentType<{ className?: string }>;
    defaultLabel: string;
    value: string;
    options: FilterOptionItem[];
    onChange: (value: string) => void;
    searchable?: boolean;
    searchPlaceholder?: string;
    align?: 'left' | 'right';
}

/**
 * Custom popover dropdown bergaya modern SaaS dengan check icon & hitungan sesi.
 */
function CustomFilterDropdown({
    icon: Icon,
    defaultLabel,
    value,
    options,
    onChange,
    searchable = false,
    searchPlaceholder = 'Cari...',
    align = 'left',
}: CustomFilterDropdownProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [localSearch, setLocalSearch] = useState('');
    const containerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!isOpen) return;
        const handleOutside = (e: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
                setIsOpen(false);
            }
        };
        const handleEsc = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setIsOpen(false);
        };
        document.addEventListener('mousedown', handleOutside);
        document.addEventListener('keydown', handleEsc);
        return () => {
            document.removeEventListener('mousedown', handleOutside);
            document.removeEventListener('keydown', handleEsc);
        };
    }, [isOpen]);

    const isActive = value !== 'all';
    const selectedOption = options.find((opt) => opt.key === value);
    const displayLabel = isActive && selectedOption ? selectedOption.label : defaultLabel;

    const filteredOptions = localSearch.trim()
        ? options.filter((o) => o.label.toLowerCase().includes(localSearch.toLowerCase()))
        : options;

    const groups = Array.from(new Set(filteredOptions.map((o) => o.group || '')));

    const handleToggle = () => {
        setIsOpen((prev) => {
            const next = !prev;
            if (!next) setLocalSearch('');
            return next;
        });
    };

    const handleSelect = (key: string) => {
        onChange(key);
        setIsOpen(false);
        setLocalSearch('');
    };

    return (
        <div className="relative shrink-0" ref={containerRef}>
            <button
                type="button"
                onClick={handleToggle}
                aria-expanded={isOpen}
                className={clsx(
                    'h-9 px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shadow-2xs',
                    isActive
                        ? 'bg-neutral-900 text-white border-neutral-900'
                        : 'bg-white text-neutral-700 border-neutral-200/90 hover:bg-neutral-50 hover:border-neutral-300'
                )}
            >
                <Icon className={clsx('w-3.5 h-3.5 shrink-0', isActive ? 'text-white/90' : 'text-neutral-400')} />
                <span className="max-w-[140px] truncate">{displayLabel}</span>
                <ChevronDown
                    className={clsx(
                        'w-3.5 h-3.5 shrink-0 transition-transform duration-150',
                        isOpen && 'rotate-180',
                        isActive ? 'text-white/80' : 'text-neutral-400'
                    )}
                />
            </button>

            {isOpen && (
                <div
                    className={clsx(
                        'absolute top-full mt-1.5 w-64 bg-white border border-neutral-200 rounded-2xl shadow-xl z-40 overflow-hidden animate-in fade-in zoom-in-95 duration-100',
                        align === 'right' ? 'right-0' : 'left-0'
                    )}
                >
                    {searchable && options.length > 5 && (
                        <div className="p-2 border-b border-neutral-100 bg-neutral-50/70">
                            <div className="relative">
                                <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                <input
                                    type="text"
                                    value={localSearch}
                                    onChange={(e) => setLocalSearch(e.target.value)}
                                    placeholder={searchPlaceholder}
                                    autoFocus
                                    className="w-full h-8 pl-8 pr-2.5 text-xs bg-white border border-neutral-200 rounded-lg focus:outline-none focus:border-neutral-900 text-neutral-900 placeholder:text-neutral-400"
                                />
                            </div>
                        </div>
                    )}

                    <div className="max-h-72 overflow-y-auto py-1">
                        {!localSearch.trim() && (
                            <button
                                type="button"
                                onClick={() => handleSelect('all')}
                                className={clsx(
                                    'w-full px-3 py-2 text-left text-xs flex items-center justify-between transition-colors cursor-pointer',
                                    value === 'all'
                                        ? 'bg-neutral-50 text-[#D6001C] font-semibold'
                                        : 'text-neutral-700 hover:bg-neutral-50'
                                )}
                            >
                                <span>{defaultLabel}</span>
                                {value === 'all' && <Check className="w-3.5 h-3.5 text-[#D6001C] shrink-0" />}
                            </button>
                        )}

                        {filteredOptions.length === 0 ? (
                            <p className="px-3 py-4 text-center text-[11px] text-neutral-400">
                                Tidak ditemukan
                            </p>
                        ) : (
                            groups.map((grp) => {
                                const items = filteredOptions.filter((o) => (o.group || '') === grp);
                                return (
                                    <div key={grp || 'default'}>
                                        {grp && (
                                            <div className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-neutral-400 border-t border-neutral-100 mt-1">
                                                {grp}
                                            </div>
                                        )}
                                        {items.map((opt) => {
                                            const isSelected = value === opt.key;
                                            return (
                                                <button
                                                    key={opt.key}
                                                    type="button"
                                                    onClick={() => handleSelect(opt.key)}
                                                    className={clsx(
                                                        'w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer',
                                                        isSelected
                                                            ? 'bg-neutral-50 text-[#D6001C] font-semibold'
                                                            : 'text-neutral-700 hover:bg-neutral-50'
                                                    )}
                                                >
                                                    <span className="truncate">{opt.label}</span>
                                                    <div className="flex items-center gap-1.5 shrink-0">
                                                        {typeof opt.count === 'number' && (
                                                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-neutral-100 text-neutral-600 font-semibold">
                                                                {opt.count}
                                                            </span>
                                                        )}
                                                        {isSelected && <Check className="w-3.5 h-3.5 text-[#D6001C]" />}
                                                    </div>
                                                </button>
                                            );
                                        })}
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}

interface HistoryFilterBarProps {
    searchQuery: string;
    onSearchChange: (val: string) => void;
    selectedDayFilter: 'all' | 'rabu' | 'kamis';
    onDayFilterChange: (val: 'all' | 'rabu' | 'kamis') => void;
    selectedPeriod: string;
    onPeriodChange: (val: string) => void;
    periodOptions: FilterOptionItem[];
    dateFrom: string;
    onDateFromChange: (val: string) => void;
    dateTo: string;
    onDateToChange: (val: string) => void;
    selectedMentor: string;
    onMentorChange: (val: string) => void;
    mentorOptions: FilterOptionItem[];
    isAdmin: boolean;
    selectedBidang: string;
    onBidangChange: (val: string) => void;
    bidangOptions: FilterOptionItem[];
    filteredCount: number;
    totalCount: number;
    onResetAll: () => void;
    onExportCSV: () => void;
    onExportExcel?: () => void;
}

/**
 * Toolbar pencarian & filter terpadu untuk Riwayat Jurnal:
 * - Desktop: search + segmented hari + custom popover dropdown (Periode, Pengajar, Bidang).
 * - Mobile: tetap 2 baris simetris (Baris 1: Search + CSV, Baris 2: Hari + Tombol Filter Bottom Sheet).
 */
export function HistoryFilterBar({
    searchQuery,
    onSearchChange,
    selectedDayFilter,
    onDayFilterChange,
    selectedPeriod,
    onPeriodChange,
    periodOptions,
    dateFrom,
    onDateFromChange,
    dateTo,
    onDateToChange,
    selectedMentor,
    onMentorChange,
    mentorOptions,
    isAdmin,
    selectedBidang,
    onBidangChange,
    bidangOptions,
    filteredCount,
    totalCount,
    onResetAll,
    onExportCSV,
    onExportExcel,
}: HistoryFilterBarProps) {
    const [isMobileSheetOpen, setIsMobileSheetOpen] = useState(false);

    const activeDropdownCount =
        (selectedPeriod !== 'all' ? 1 : 0) +
        (dateFrom || dateTo ? 1 : 0) +
        (selectedMentor !== 'all' ? 1 : 0) +
        (isAdmin && selectedBidang !== 'all' ? 1 : 0);

    const hasAnyFilter =
        Boolean(searchQuery) ||
        selectedDayFilter !== 'all' ||
        activeDropdownCount > 0;

    return (
        <>
            <div className="space-y-2 lg:space-y-0 lg:flex lg:items-center lg:justify-between lg:gap-3">
                <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 flex-1 min-w-0">
                    {/* Baris 1 Mobile (Search + CSV) */}
                    <div className="flex items-center gap-2 w-full sm:w-auto">
                        <div className="relative flex-1 sm:w-60 lg:w-64">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-400 pointer-events-none" />
                            <input
                                type="text"
                                placeholder="Cari topik atau pengajar..."
                                value={searchQuery}
                                onChange={(e) => onSearchChange(e.target.value)}
                                className="w-full h-10 sm:h-9 pl-8.5 pr-8 bg-white border border-neutral-200/90 rounded-xl text-base sm:text-xs text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:border-neutral-900 transition-colors shadow-2xs"
                            />
                            {searchQuery && (
                                <button
                                    type="button"
                                    onClick={() => onSearchChange('')}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-800 cursor-pointer"
                                    aria-label="Hapus pencarian"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>
                            )}
                        </div>

                        <div className="sm:hidden inline-flex items-center gap-1 shrink-0">
                            {onExportExcel && (
                                <button
                                    type="button"
                                    onClick={onExportExcel}
                                    disabled={filteredCount === 0}
                                    className="inline-flex items-center justify-center gap-1 h-10 px-2.5 bg-white border border-neutral-200/90 hover:border-neutral-900 rounded-xl text-xs font-semibold text-neutral-800 shadow-2xs transition-colors disabled:opacity-50 cursor-pointer"
                                    title="Unduh Riwayat Jurnal (.XLSX)"
                                >
                                    <Download className="w-3.5 h-3.5 text-neutral-600" />
                                    <span>.xlsx</span>
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={onExportCSV}
                                disabled={filteredCount === 0}
                                className="inline-flex items-center justify-center h-10 px-2.5 bg-white border border-neutral-200/90 hover:border-neutral-900 rounded-xl text-xs font-semibold text-neutral-600 shadow-2xs transition-colors disabled:opacity-50 cursor-pointer"
                                title="Unduh Riwayat Jurnal (.CSV)"
                            >
                                <span>.csv</span>
                            </button>
                        </div>
                    </div>

                    {/* Baris 2 Mobile: Pill Hari + Tombol Filter Bottom Sheet (Selalu rapi 2 baris) */}
                    <div className="flex sm:hidden items-center justify-between gap-2 w-full">
                        <div className="flex-1 inline-flex items-center p-0.5 bg-white border border-neutral-200/90 rounded-xl shadow-2xs min-w-0">
                            {(
                                [
                                    { key: 'all', label: 'Semua' },
                                    { key: 'rabu', label: 'Rabu' },
                                    { key: 'kamis', label: 'Kamis' },
                                ] as const
                            ).map((opt) => (
                                <button
                                    key={opt.key}
                                    type="button"
                                    onClick={() => onDayFilterChange(opt.key)}
                                    className={clsx(
                                        'flex-1 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer text-center whitespace-nowrap',
                                        selectedDayFilter === opt.key
                                            ? 'bg-neutral-900 text-white'
                                            : 'text-neutral-600'
                                    )}
                                >
                                    {opt.label}
                                </button>
                            ))}
                        </div>

                        <button
                            type="button"
                            onClick={() => setIsMobileSheetOpen(true)}
                            className={clsx(
                                'h-9 px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer shadow-2xs',
                                activeDropdownCount > 0
                                    ? 'bg-neutral-900 text-white border-neutral-900'
                                    : 'bg-white text-neutral-800 border-neutral-200/90'
                            )}
                        >
                            <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                            <span>Filter</span>
                            {activeDropdownCount > 0 && (
                                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold bg-white text-neutral-900">
                                    {activeDropdownCount}
                                </span>
                            )}
                        </button>
                    </div>

                    {/* Desktop/Tablet Controls: Segmented Hari + Custom Popover Dropdowns */}
                    <div className="hidden sm:flex flex-wrap items-center gap-2 min-w-0">
                        <div className="inline-flex items-center p-1 bg-white border border-neutral-200/90 rounded-xl shadow-2xs shrink-0">
                            {(
                                [
                                    { key: 'all', label: 'Semua' },
                                    { key: 'rabu', label: 'Rabu (Internal)' },
                                    { key: 'kamis', label: 'Kamis (Industri)' },
                                ] as const
                            ).map((opt) => (
                                <button
                                    key={opt.key}
                                    type="button"
                                    onClick={() => onDayFilterChange(opt.key)}
                                    className={clsx(
                                        'px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap',
                                        selectedDayFilter === opt.key
                                            ? 'bg-neutral-900 text-white'
                                            : 'text-neutral-600 hover:text-neutral-900'
                                    )}
                                >
                                    {opt.label}
                                </button>
                            ))}
                        </div>

                        <CustomFilterDropdown
                            icon={Calendar}
                            defaultLabel="Semua Periode"
                            value={selectedPeriod}
                            options={periodOptions}
                            onChange={onPeriodChange}
                        />

                        <div className="inline-flex items-center gap-1 h-9 px-2.5 bg-white border border-neutral-200/90 rounded-xl shadow-2xs shrink-0">
                            <input
                                type="date"
                                value={dateFrom}
                                onChange={(e) => onDateFromChange(e.target.value)}
                                aria-label="Tanggal mulai"
                                className="text-xs font-mono text-neutral-800 bg-transparent focus:outline-none cursor-pointer w-[112px]"
                            />
                            <span className="text-neutral-300 text-xs">–</span>
                            <input
                                type="date"
                                value={dateTo}
                                onChange={(e) => onDateToChange(e.target.value)}
                                aria-label="Tanggal akhir"
                                className="text-xs font-mono text-neutral-800 bg-transparent focus:outline-none cursor-pointer w-[112px]"
                            />
                        </div>

                        {mentorOptions.length > 0 && (
                            <CustomFilterDropdown
                                icon={User}
                                defaultLabel="Semua Pengajar"
                                value={selectedMentor}
                                options={mentorOptions}
                                onChange={onMentorChange}
                                searchable
                                searchPlaceholder="Cari nama pengajar..."
                            />
                        )}

                        {isAdmin && bidangOptions.length > 0 && (
                            <CustomFilterDropdown
                                icon={Layers}
                                defaultLabel="Semua Bidang"
                                value={selectedBidang}
                                options={bidangOptions}
                                onChange={onBidangChange}
                                searchable
                                searchPlaceholder="Cari bidang..."
                            />
                        )}

                        {hasAnyFilter && (
                            <button
                                type="button"
                                onClick={onResetAll}
                                className="h-9 px-2.5 text-xs font-semibold text-[#D6001C] hover:underline cursor-pointer"
                            >
                                Reset
                            </button>
                        )}
                    </div>
                </div>

                {/* Desktop Right Info & Export */}
                <div className="hidden lg:flex items-center gap-2.5 shrink-0">
                    <span className="text-xs font-mono text-neutral-500">
                        {filteredCount} / {totalCount} Sesi
                    </span>
                    {onExportExcel && (
                        <button
                            type="button"
                            onClick={onExportExcel}
                            disabled={filteredCount === 0}
                            className="inline-flex items-center gap-1.5 h-9 px-3 bg-white border border-neutral-200/90 hover:border-neutral-900 rounded-xl text-xs font-semibold text-neutral-800 shadow-2xs transition-colors disabled:opacity-50 cursor-pointer shrink-0"
                            title="Unduh Riwayat Jurnal (.XLSX)"
                        >
                            <Download className="w-3.5 w-3.5 text-neutral-600" />
                            <span>Ekspor .xlsx</span>
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={onExportCSV}
                        disabled={filteredCount === 0}
                        className="inline-flex items-center gap-1.5 h-9 px-2.5 bg-white border border-neutral-200/90 hover:border-neutral-900 rounded-xl text-xs font-semibold text-neutral-600 shadow-2xs transition-colors disabled:opacity-50 cursor-pointer shrink-0"
                        title="Unduh Riwayat Jurnal (.CSV)"
                    >
                        <span>.csv</span>
                    </button>
                </div>
            </div>

            {/* Active Filter Summary Chips di Mobile (hanya muncul kalau ada filter dropdown aktif) */}
            {activeDropdownCount > 0 && (
                <div className="flex sm:hidden flex-wrap items-center gap-1.5">
                    {selectedPeriod !== 'all' && (
                        <button
                            type="button"
                            onClick={() => onPeriodChange('all')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-neutral-300 text-[11px] font-semibold text-neutral-800"
                        >
                            <span>{periodOptions.find((p) => p.key === selectedPeriod)?.label || selectedPeriod}</span>
                            <X className="w-3 h-3 text-neutral-400" />
                        </button>
                    )}
                    {selectedMentor !== 'all' && (
                        <button
                            type="button"
                            onClick={() => onMentorChange('all')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-neutral-300 text-[11px] font-semibold text-neutral-800"
                        >
                            <span className="truncate max-w-[140px]">{selectedMentor}</span>
                            <X className="w-3 h-3 text-neutral-400" />
                        </button>
                    )}
                    {isAdmin && selectedBidang !== 'all' && (
                        <button
                            type="button"
                            onClick={() => onBidangChange('all')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-neutral-300 text-[11px] font-semibold text-neutral-800"
                        >
                            <span className="truncate max-w-[140px]">{selectedBidang}</span>
                            <X className="w-3 h-3 text-neutral-400" />
                        </button>
                    )}
                </div>
            )}

            {/* Mobile Filter Bottom Sheet */}
            {isMobileSheetOpen && (
                <div
                    className="fixed inset-0 z-50 flex items-end bg-black/45 backdrop-blur-2xs sm:hidden animate-in fade-in duration-150"
                    onClick={() => setIsMobileSheetOpen(false)}
                >
                    <div
                        className="w-full bg-white rounded-t-3xl max-h-[82vh] flex flex-col border-t border-neutral-200 shadow-2xl animate-in slide-in-from-bottom duration-200"
                        role="dialog"
                        aria-modal="true"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="pt-3 pb-1 flex justify-center shrink-0">
                            <div className="w-12 h-1.5 bg-neutral-300 rounded-full" />
                        </div>

                        <div className="px-4 py-3 border-b border-neutral-100 flex items-center justify-between shrink-0">
                            <h3 className="text-sm font-bold text-neutral-900">Filter Riwayat Jurnal</h3>
                            <button
                                type="button"
                                onClick={() => setIsMobileSheetOpen(false)}
                                className="p-1.5 text-neutral-400 hover:text-neutral-700 rounded-full"
                                aria-label="Tutup filter"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <div className="flex-1 overflow-y-auto p-4 space-y-5">
                            {/* Rentang Tanggal Spesifik */}
                            <div className="space-y-2">
                                <span className="text-xs font-bold text-neutral-900 block">Rentang Tanggal</span>
                                <div className="grid grid-cols-2 gap-2">
                                    <div className="space-y-1">
                                        <span className="text-[11px] text-neutral-500 block">Dari</span>
                                        <input
                                            type="date"
                                            value={dateFrom}
                                            onChange={(e) => onDateFromChange(e.target.value)}
                                            className="w-full h-10 px-2.5 rounded-xl border border-neutral-200 bg-white text-base font-mono text-neutral-800 focus:outline-none focus:border-neutral-900"
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <span className="text-[11px] text-neutral-500 block">Sampai</span>
                                        <input
                                            type="date"
                                            value={dateTo}
                                            onChange={(e) => onDateToChange(e.target.value)}
                                            className="w-full h-10 px-2.5 rounded-xl border border-neutral-200 bg-white text-base font-mono text-neutral-800 focus:outline-none focus:border-neutral-900"
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Periode (Semester + Bulan) */}
                            <div className="space-y-2 pt-3 border-t border-neutral-100">
                                <span className="text-xs font-bold text-neutral-900 block">Periode</span>
                                <div className="flex flex-wrap gap-1.5">
                                    <button
                                        type="button"
                                        onClick={() => onPeriodChange('all')}
                                        className={clsx(
                                            'px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors',
                                            selectedPeriod === 'all'
                                                ? 'bg-neutral-900 text-white border-neutral-900'
                                                : 'bg-white text-neutral-700 border-neutral-200'
                                        )}
                                    >
                                        Semua Periode
                                    </button>
                                    {periodOptions.map((opt) => (
                                        <button
                                            key={opt.key}
                                            type="button"
                                            onClick={() => onPeriodChange(opt.key)}
                                            className={clsx(
                                                'px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors',
                                                selectedPeriod === opt.key
                                                    ? 'bg-neutral-900 text-white border-neutral-900'
                                                    : 'bg-white text-neutral-700 border-neutral-200'
                                            )}
                                        >
                                            {opt.label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Pengajar */}
                            {mentorOptions.length > 0 && (
                                <div className="space-y-2 pt-3 border-t border-neutral-100">
                                    <span className="text-xs font-bold text-neutral-900 block">Pengajar</span>
                                    <div className="divide-y divide-neutral-100 border border-neutral-200 rounded-2xl overflow-hidden">
                                        <button
                                            type="button"
                                            onClick={() => onMentorChange('all')}
                                            className={clsx(
                                                'w-full px-3.5 py-2.5 text-left text-xs flex items-center justify-between',
                                                selectedMentor === 'all'
                                                    ? 'bg-neutral-50 text-[#D6001C] font-semibold'
                                                    : 'bg-white text-neutral-700'
                                            )}
                                        >
                                            <span>Semua Pengajar</span>
                                            {selectedMentor === 'all' && <Check className="w-4 h-4 text-[#D6001C]" />}
                                        </button>
                                        {mentorOptions.map((opt) => (
                                            <button
                                                key={opt.key}
                                                type="button"
                                                onClick={() => onMentorChange(opt.key)}
                                                className={clsx(
                                                    'w-full px-3.5 py-2.5 text-left text-xs flex items-center justify-between gap-2',
                                                    selectedMentor === opt.key
                                                        ? 'bg-neutral-50 text-[#D6001C] font-semibold'
                                                        : 'bg-white text-neutral-700'
                                                )}
                                            >
                                                <span className="truncate">{opt.label}</span>
                                                <div className="flex items-center gap-2 shrink-0">
                                                    {typeof opt.count === 'number' && (
                                                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-neutral-100 text-neutral-600">
                                                            {opt.count}
                                                        </span>
                                                    )}
                                                    {selectedMentor === opt.key && <Check className="w-4 h-4 text-[#D6001C]" />}
                                                </div>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* Bidang (Admin) */}
                            {isAdmin && bidangOptions.length > 0 && (
                                <div className="space-y-2 pt-3 border-t border-neutral-100">
                                    <span className="text-xs font-bold text-neutral-900 block">Bidang Keahlian</span>
                                    <div className="flex flex-wrap gap-1.5">
                                        <button
                                            type="button"
                                            onClick={() => onBidangChange('all')}
                                            className={clsx(
                                                'px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors',
                                                selectedBidang === 'all'
                                                    ? 'bg-neutral-900 text-white border-neutral-900'
                                                    : 'bg-white text-neutral-700 border-neutral-200'
                                            )}
                                        >
                                            Semua Bidang
                                        </button>
                                        {bidangOptions.map((opt) => (
                                            <button
                                                key={opt.key}
                                                type="button"
                                                onClick={() => onBidangChange(opt.key)}
                                                className={clsx(
                                                    'px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors',
                                                    selectedBidang === opt.key
                                                        ? 'bg-neutral-900 text-white border-neutral-900'
                                                        : 'bg-white text-neutral-700 border-neutral-200'
                                                )}
                                            >
                                                {opt.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>

                        <div className="p-4 border-t border-neutral-100 flex items-center gap-2.5 bg-white shrink-0">
                            <button
                                type="button"
                                onClick={() => {
                                    onResetAll();
                                    setIsMobileSheetOpen(false);
                                }}
                                className="h-10 px-4 rounded-xl border border-neutral-200 text-xs font-semibold text-neutral-700 bg-white"
                            >
                                Reset
                            </button>
                            <button
                                type="button"
                                onClick={() => setIsMobileSheetOpen(false)}
                                className="flex-1 h-10 rounded-xl bg-[#D6001C] text-white text-xs font-bold shadow-2xs"
                            >
                                Tampilkan ({filteredCount} Sesi)
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}
