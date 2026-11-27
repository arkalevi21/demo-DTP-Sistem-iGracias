'use client';

import React from 'react';
import { AlertCircle, Download, FileSpreadsheet, Loader2, Upload } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';

export interface UserImportModalProps {
    isOpen: boolean;
    isImporting: boolean;
    importFile: File | null;
    importError: string | null;
    onClose: () => void;
    onDownloadTemplate: () => void;
    onFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
    onExecuteImport: () => void;
}

/**
 * Bulk student CSV import dialog with template download and file validation feedback.
 */
export function UserImportModal({
    isOpen,
    isImporting,
    importFile,
    importError,
    onClose,
    onDownloadTemplate,
    onFileChange,
    onExecuteImport,
}: UserImportModalProps) {
    return (
        <Modal
            isOpen={isOpen}
            onClose={() => {
                if (!isImporting) onClose();
            }}
            title="Import Data Siswa (CSV)"
            description="Unggah berkas untuk generate akun siswa otomatis"
            size="md"
            footer={
                <div className="grid grid-cols-2 gap-2 w-full">
                    <button
                        type="button"
                        disabled={isImporting}
                        onClick={onClose}
                        className="h-9 px-3.5 text-xs font-semibold text-neutral-700 bg-neutral-100 hover:bg-neutral-200 rounded-xl transition-colors cursor-pointer disabled:opacity-50 text-center"
                    >
                        Batal
                    </button>
                    <button
                        type="button"
                        disabled={!importFile || isImporting}
                        onClick={onExecuteImport}
                        className="inline-flex items-center justify-center gap-1.5 h-9 px-4 text-xs font-bold text-white bg-[#D6001C] hover:bg-[#A30015] active:scale-[0.98] rounded-xl shadow-2xs transition-all cursor-pointer disabled:opacity-50 disabled:pointer-events-none text-center"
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
                    <div className="flex items-center gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs">
                        <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
                        <span>{importError}</span>
                    </div>
                )}

                <div className="p-3.5 bg-neutral-50 rounded-xl border border-neutral-200/80 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <div className="h-8 w-8 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
                            <FileSpreadsheet className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                            <p className="text-xs font-semibold text-neutral-800">
                                1. Unduh Template Berkas
                            </p>
                            <p className="text-[11px] text-neutral-500 mt-0.5 truncate">
                                Format kolom: Nama, NISN/NIM, Kelas XI, Bidang, Email
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onDownloadTemplate}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-neutral-700 bg-white hover:bg-neutral-100 border border-neutral-300 rounded-lg shadow-2xs transition-colors cursor-pointer shrink-0"
                    >
                        <Download className="h-3.5 w-3.5 text-neutral-600" />
                        <span>Unduh Template</span>
                    </button>
                </div>

                <div>
                    <p className="text-xs font-semibold text-neutral-800 mb-2">
                        2. Unggah Berkas Siswa (.csv)
                    </p>
                    <label className="flex flex-col items-center justify-center p-5 sm:p-6 border-2 border-dashed border-neutral-300 hover:border-[#D6001C] bg-neutral-50/50 hover:bg-red-50/20 rounded-xl cursor-pointer transition-colors group">
                        <Upload className="h-7 w-7 text-neutral-400 group-hover:text-[#D6001C] transition-colors mb-2" />
                        <span className="text-xs font-semibold text-neutral-700 group-hover:text-red-700 text-center">
                            {importFile ? importFile.name : 'Pilih berkas CSV atau drag & drop ke sini'}
                        </span>
                        <span className="text-[11px] text-neutral-400 mt-0.5">
                            {importFile
                                ? `${(importFile.size / 1024).toFixed(1)} KB`
                                : 'Maksimal ukuran berkas 5MB'}
                        </span>
                        <input
                            type="file"
                            accept=".csv, text/csv"
                            onChange={onFileChange}
                            className="hidden"
                        />
                    </label>
                </div>
            </div>
        </Modal>
    );
}
