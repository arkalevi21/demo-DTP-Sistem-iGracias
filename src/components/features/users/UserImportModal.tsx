'use client';

import React from 'react';
import { AlertCircle, CheckCircle2, Download, FileSpreadsheet, Loader2, Sparkles, Upload } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';

export type ImportTargetRole = 'auto' | 'student' | 'internal_mentor' | 'industry_mentor';

export interface UserImportModalProps {
    isOpen: boolean;
    isImporting: boolean;
    importFile: File | null;
    importError: string | null;
    defaultRole: ImportTargetRole;
    onDefaultRoleChange: (role: ImportTargetRole) => void;
    hasSubjects: boolean;
    isInitializingBidang: boolean;
    onInitOfficialBidangs: () => void;
    onClose: () => void;
    onDownloadTemplate: (format?: 'xlsx' | 'csv') => void;
    onFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
    onExecuteImport: () => void;
}

/**
 * Bulk user Excel/CSV import dialog supporting students, internal teachers, and industry mentors.
 */
export function UserImportModal({
    isOpen,
    isImporting,
    importFile,
    importError,
    defaultRole,
    onDefaultRoleChange,
    hasSubjects,
    isInitializingBidang,
    onInitOfficialBidangs,
    onClose,
    onDownloadTemplate,
    onFileChange,
    onExecuteImport,
}: UserImportModalProps) {
    return (
        <Modal
            isOpen={isOpen}
            onClose={() => {
                if (!isImporting && !isInitializingBidang) onClose();
            }}
            title="Impor Data Pengguna (.xlsx / .csv)"
            description="Unggah berkas Excel atau CSV (mendukung format Rapor Siswa maupun Rekap Mentor)"
            size="md"
            footer={
                <div className="grid grid-cols-2 gap-2 w-full">
                    <button
                        type="button"
                        disabled={isImporting}
                        onClick={onClose}
                        className="h-10 sm:h-9 px-3.5 text-xs font-semibold text-neutral-700 bg-neutral-100 hover:bg-neutral-200 rounded-xl transition-colors cursor-pointer disabled:opacity-50 text-center"
                    >
                        Batal
                    </button>
                    <button
                        type="button"
                        disabled={!importFile || isImporting}
                        onClick={onExecuteImport}
                        className="inline-flex items-center justify-center gap-1.5 h-10 sm:h-9 px-4 text-xs font-bold text-white bg-[#D6001C] hover:bg-[#A30015] active:scale-[0.98] rounded-xl shadow-2xs transition-all cursor-pointer disabled:opacity-50 disabled:pointer-events-none text-center"
                    >
                        {isImporting ? (
                            <>
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                <span>Memproses...</span>
                            </>
                        ) : (
                            <>
                                <Upload className="h-3.5 w-3.5" />
                                <span>Proses &amp; Simpan</span>
                            </>
                        )}
                    </button>
                </div>
            }
        >
            <div className="space-y-4">
                {importError && (
                    <div className="flex items-start gap-2 p-3 rounded-xl bg-white border border-red-300 text-[#D6001C] text-xs">
                        <AlertCircle className="h-4 w-4 shrink-0 text-[#D6001C] mt-0.5" />
                        <span>{importError}</span>
                    </div>
                )}

                {!hasSubjects ? (
                    <div className="p-3 rounded-xl bg-amber-50/90 border border-amber-200 space-y-2">
                        <div className="flex items-start gap-2">
                            <Sparkles className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                            <div className="text-[11px] text-amber-900 leading-relaxed">
                                <p className="font-semibold">Master 9 Bidang DTP belum ada di database.</p>
                                <p className="text-amber-800/90 mt-0.5">
                                    Anda dapat menyiapkan 9 bidang sekarang atau langsung impor (bidang resmi yang cocok akan otomatis dibuatkan).
                                </p>
                            </div>
                        </div>
                        <button
                            type="button"
                            disabled={isInitializingBidang || isImporting}
                            onClick={onInitOfficialBidangs}
                            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-50"
                        >
                            {isInitializingBidang ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                                <Sparkles className="h-3.5 w-3.5" />
                            )}
                            <span>{isInitializingBidang ? 'Menyiapkan...' : 'Siapkan 9 Bidang DTP Resmi'}</span>
                        </button>
                    </div>
                ) : (
                    <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-50/70 border border-emerald-200/80 text-[11px] text-emerald-900">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                        <span>Master bidang siap — kolom Bidang DTP akan otomatis dipetakan.</span>
                    </div>
                )}

                <div className="space-y-1.5">
                    <label
                        htmlFor="import-target-role"
                        className="block text-xs font-semibold text-neutral-800"
                    >
                        Impor Sebagai
                    </label>
                    <select
                        id="import-target-role"
                        value={defaultRole}
                        disabled={isImporting}
                        onChange={(e) => onDefaultRoleChange(e.target.value as ImportTargetRole)}
                        className="w-full h-9 px-3 rounded-xl border border-neutral-300 bg-white text-xs font-medium text-neutral-800 focus:outline-none focus:ring-2 focus:ring-[#D6001C]/20 focus:border-[#D6001C] cursor-pointer"
                    >
                        <option value="auto">Otomatis (Deteksi dari Kolom Excel)</option>
                        <option value="student">Siswa DTP</option>
                        <option value="internal_mentor">Guru Internal (Rabu)</option>
                        <option value="industry_mentor">Mentor Industri (Kamis)</option>
                    </select>
                    <p className="text-[11px] text-neutral-500 leading-relaxed">
                        Password kosong otomatis diset <span className="font-mono font-semibold text-neutral-700">password123</span>. Username diambil dari NIS/NIP atau slug nama.
                    </p>
                </div>

                <div className="p-3.5 bg-neutral-50 rounded-xl border border-neutral-200/80 space-y-3">
                    <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                        <div className="h-8 w-8 rounded-lg bg-white border border-neutral-200 text-neutral-700 flex items-center justify-center shrink-0">
                            <FileSpreadsheet className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                            <p className="text-xs font-semibold text-neutral-800">
                                1. Unduh Template Berkas (Opsional)
                            </p>
                            <p className="text-[11px] text-neutral-500 mt-0.5 break-words">
                                Mendukung template standar maupun format <span className="font-medium text-neutral-700">FINAL RAPOR DTP</span> &amp; <span className="font-medium text-neutral-700">master.xlsx</span>
                            </p>
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                        <button
                            type="button"
                            onClick={() => onDownloadTemplate('xlsx')}
                            className="inline-flex items-center justify-center gap-1.5 h-9 px-3 text-xs font-semibold text-neutral-800 bg-white hover:bg-neutral-100 border border-neutral-300 rounded-lg shadow-2xs transition-colors cursor-pointer"
                        >
                            <Download className="h-3.5 w-3.5 text-neutral-700" />
                            <span>Template .xlsx</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => onDownloadTemplate('csv')}
                            className="inline-flex items-center justify-center gap-1.5 h-9 px-3 text-xs font-semibold text-neutral-700 bg-white hover:bg-neutral-100 border border-neutral-200 rounded-lg shadow-2xs transition-colors cursor-pointer"
                        >
                            <Download className="h-3.5 w-3.5 text-neutral-500" />
                            <span>Template .csv</span>
                        </button>
                    </div>
                </div>

                <div>
                    <p className="text-xs font-semibold text-neutral-800 mb-2">
                        2. Unggah Berkas (.xlsx, .xls, atau .csv)
                    </p>
                    <label className="flex flex-col items-center justify-center p-5 sm:p-6 border-2 border-dashed border-neutral-300 hover:border-[#D6001C] bg-neutral-50/50 hover:bg-neutral-100/60 rounded-xl cursor-pointer transition-colors group">
                        <Upload className="h-7 w-7 text-neutral-400 group-hover:text-[#D6001C] transition-colors mb-2" />
                        <span className="text-xs font-semibold text-neutral-700 group-hover:text-[#D6001C] text-center">
                            {importFile ? importFile.name : 'Pilih berkas .xlsx / .csv atau tarik ke sini'}
                        </span>
                        <span className="text-[11px] text-neutral-400 mt-1">
                            Format .xlsx / .xls / .csv • Maksimal 5MB
                        </span>
                        <input
                            type="file"
                            accept=".xlsx,.xls,.csv"
                            onChange={onFileChange}
                            className="hidden"
                        />
                    </label>
                </div>
            </div>
        </Modal>
    );
}
