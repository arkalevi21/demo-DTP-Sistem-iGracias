'use client';

import React from 'react';
import {
    AlertTriangle,
    Check,
    CheckCircle2,
    Copy,
    Download,
    FileSpreadsheet,
    Layers,
    Loader2,
    RotateCcw,
    Upload,
} from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { FormNotice } from '@/components/ui/Toast';
import type { BulkImportResult } from '@/types/api';
import type { PreviewRoleCode, SpreadsheetAnalysis } from '@/utils/userImportPreview';

export type ImportTargetRole = 'auto' | 'student' | 'internal_mentor' | 'industry_mentor';

export interface UserImportModalProps {
    isOpen: boolean;
    isImporting: boolean;
    importFile: File | null;
    importError: string | null;
    defaultRole: ImportTargetRole;
    onDefaultRoleChange: (role: ImportTargetRole) => void;
    sheetNames: string[];
    selectedSheetIdx: number;
    onSelectSheet: (idx: number) => void;
    preview: SpreadsheetAnalysis | null;
    importResult: BulkImportResult | null;
    copiedCredentials: boolean;
    onCopyCredentials: () => void;
    onDownloadCredentials: () => void;
    onResetImport: () => void;
    hasSubjects: boolean;
    isInitializingBidang: boolean;
    onInitOfficialBidangs: () => void;
    onClose: () => void;
    onDownloadTemplate: (format?: 'xlsx' | 'csv') => void;
    onFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
    onExecuteImport: () => void;
}

const ROLE_LABEL_MAP: Record<string, string> = {
    siswa: 'Siswa DTP',
    student: 'Siswa DTP',
    pengajar_internal: 'Guru Internal (Rabu)',
    internal_mentor: 'Guru Internal (Rabu)',
    pengajar_industri: 'Mentor Industri (Kamis)',
    industry_mentor: 'Mentor Industri (Kamis)',
    admin: 'Admin',
};

function formatRoleLabel(role?: string | PreviewRoleCode): string {
    if (!role) return 'Siswa DTP';
    return ROLE_LABEL_MAP[role] || role;
}

export function UserImportModal({
    isOpen,
    isImporting,
    importFile,
    importError,
    defaultRole,
    onDefaultRoleChange,
    sheetNames,
    selectedSheetIdx,
    onSelectSheet,
    preview,
    importResult,
    copiedCredentials,
    onCopyCredentials,
    onDownloadCredentials,
    onResetImport,
    hasSubjects,
    isInitializingBidang,
    onInitOfficialBidangs,
    onClose,
    onDownloadTemplate,
    onFileChange,
    onExecuteImport,
}: UserImportModalProps) {
    const isResultView = importResult !== null;

    return (
        <Modal
            isOpen={isOpen}
            onClose={() => {
                if (!isImporting && !isInitializingBidang) onClose();
            }}
            title={isResultView ? 'Hasil Impor Data Pengguna' : 'Impor Data Pengguna (.xlsx / .csv)'}
            description={
                isResultView
                    ? 'Ringkasan akun yang berhasil dibuat dan catatan per baris.'
                    : 'Deteksi otomatis peran, sheet Excel, dan username dari nama depan.'
            }
            size="lg"
            footer={
                isResultView ? (
                    <div className="grid grid-cols-2 gap-2 w-full">
                        <button
                            type="button"
                            onClick={onResetImport}
                            className="inline-flex items-center justify-center gap-1.5 h-10 sm:h-9 px-3.5 text-xs font-semibold text-neutral-700 bg-neutral-100 hover:bg-neutral-200 rounded-xl transition-colors cursor-pointer text-center"
                        >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>Impor File Lain</span>
                        </button>
                        <button
                            type="button"
                            onClick={onClose}
                            className="inline-flex items-center justify-center gap-1.5 h-10 sm:h-9 px-4 text-xs font-bold text-white bg-neutral-900 hover:bg-black rounded-xl shadow-2xs transition-all cursor-pointer text-center"
                        >
                            <Check className="h-3.5 w-3.5" />
                            <span>Selesai</span>
                        </button>
                    </div>
                ) : (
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
                            disabled={!importFile || isImporting || (preview !== null && preview.totalValidRows === 0)}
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
                                    <span>
                                        {preview && preview.totalValidRows > 0
                                            ? `Proses & Simpan (${preview.newRowCount} baru)`
                                            : 'Proses & Simpan'}
                                    </span>
                                </>
                            )}
                        </button>
                    </div>
                )
            }
        >
            {isResultView && importResult ? (
                <div className="space-y-4">
                    <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200/80 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                            <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
                            <div>
                                <p className="text-xs font-bold text-neutral-900">
                                    {importResult.importedCount} akun berhasil diimpor
                                    {importResult.skippedCount && importResult.skippedCount > 0
                                        ? ` • ${importResult.skippedCount} baris dilewati`
                                        : ''}
                                </p>
                                <p className="text-[11px] text-neutral-600 mt-0.5">
                                    {importResult.roleCounts && Object.keys(importResult.roleCounts).length > 0 ? (
                                        <>
                                            Rincian:{' '}
                                            <span className="font-semibold text-neutral-900">
                                                {Object.entries(importResult.roleCounts)
                                                    .map(([r, c]) => `${c} ${formatRoleLabel(r)}`)
                                                    .join(' • ')}
                                            </span>
                                        </>
                                    ) : (
                                        <>
                                            Peran terdeteksi:{' '}
                                            <span className="font-semibold text-neutral-900">
                                                {formatRoleLabel(importResult.detectedRole)}
                                            </span>
                                        </>
                                    )}{' '}
                                    • Password default:{' '}
                                    <span className="font-mono font-semibold text-neutral-900">password123</span>
                                </p>
                            </div>
                        </div>
                        {importResult.users.length > 0 && (
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={onCopyCredentials}
                                    className="inline-flex items-center gap-1.5 h-8 px-3 text-[11px] font-semibold text-neutral-800 bg-white hover:bg-neutral-100 border border-neutral-300 rounded-lg transition-colors cursor-pointer"
                                >
                                    {copiedCredentials ? (
                                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                                    ) : (
                                        <Copy className="h-3.5 w-3.5 text-neutral-600" />
                                    )}
                                    <span>{copiedCredentials ? 'Tersalin' : 'Salin Akun'}</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={onDownloadCredentials}
                                    className="inline-flex items-center gap-1.5 h-8 px-3 text-[11px] font-semibold text-[#D6001C] bg-white hover:bg-neutral-50 border border-red-300 rounded-lg transition-colors cursor-pointer"
                                >
                                    <Download className="h-3.5 w-3.5" />
                                    <span>Unduh Kredensial (.xlsx)</span>
                                </button>
                            </div>
                        )}
                    </div>

                    {importResult.errors && importResult.errors.length > 0 && (
                        <div className="p-3 rounded-xl bg-white border border-neutral-200 space-y-1.5">
                            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-900">
                                <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                                <span>Catatan / Baris Dilewati ({importResult.errors.length})</span>
                            </p>
                            <ul className="max-h-28 overflow-y-auto space-y-1 text-[11px] text-neutral-600 list-disc pl-4">
                                {importResult.errors.map((errMsg, idx) => (
                                    <li key={`${idx}-${errMsg}`}>{errMsg}</li>
                                ))}
                            </ul>
                        </div>
                    )}

                    {importResult.users.length > 0 && (
                        <div className="rounded-xl border border-neutral-200 overflow-hidden">
                            <div className="max-h-56 overflow-y-auto">
                                <table className="w-full text-left border-collapse text-xs">
                                    <thead className="bg-neutral-50 border-b border-neutral-200 sticky top-0">
                                        <tr className="text-[11px] font-semibold text-neutral-600">
                                            <th className="py-2 px-3">Nama Lengkap</th>
                                            <th className="py-2 px-3">Username Login</th>
                                            <th className="py-2 px-3">Peran</th>
                                            <th className="py-2 px-3">Bidang</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-neutral-100 bg-white">
                                        {importResult.users.map((u, idx) => (
                                            <tr key={u.id || u.username || idx}>
                                                <td className="py-2 px-3 font-medium text-neutral-900">{u.name}</td>
                                                <td className="py-2 px-3 font-mono font-semibold text-neutral-800">{u.username}</td>
                                                <td className="py-2 px-3 text-neutral-600">{formatRoleLabel(u.role)}</td>
                                                <td className="py-2 px-3 text-neutral-600">{u.subject || '-'}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}
                </div>
            ) : (
                <div className="space-y-4">
                    {importError && <FormNotice variant="error">{importError}</FormNotice>}

                    {!hasSubjects && (
                        <FormNotice
                            variant="warning"
                            title="Master 9 Bidang DTP belum ada di database."
                        >
                            <p className="mt-0.5 text-neutral-600">
                                Bidang akan dibuat otomatis saat impor, atau siapkan sekarang.
                            </p>
                            <button
                                type="button"
                                disabled={isInitializingBidang || isImporting}
                                onClick={onInitOfficialBidangs}
                                className="mt-2 inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-neutral-900 hover:bg-black text-white text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-50"
                            >
                                {isInitializingBidang ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                    <Layers className="h-3.5 w-3.5" />
                                )}
                                <span>{isInitializingBidang ? 'Menyiapkan...' : 'Siapkan 9 Bidang DTP Resmi'}</span>
                            </button>
                        </FormNotice>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                                <option value="auto">Otomatis (Deteksi dari Isi Berkas)</option>
                                <option value="student">Siswa DTP</option>
                                <option value="internal_mentor">Guru Internal (Rabu)</option>
                                <option value="industry_mentor">Mentor Industri (Kamis)</option>
                            </select>
                        </div>

                        {sheetNames.length > 1 ? (
                            <div className="space-y-1.5">
                                <label
                                    htmlFor="import-sheet-picker"
                                    className="block text-xs font-semibold text-neutral-800"
                                >
                                    Sheet Excel ({sheetNames.length} sheet)
                                </label>
                                <select
                                    id="import-sheet-picker"
                                    value={selectedSheetIdx}
                                    disabled={isImporting}
                                    onChange={(e) => onSelectSheet(Number(e.target.value))}
                                    className="w-full h-9 px-3 rounded-xl border border-neutral-300 bg-white text-xs font-medium text-neutral-800 focus:outline-none focus:ring-2 focus:ring-[#D6001C]/20 focus:border-[#D6001C] cursor-pointer"
                                >
                                    {sheetNames.map((name, idx) => (
                                        <option key={`${name}-${idx}`} value={idx}>
                                            {name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        ) : (
                            <div className="flex items-end pb-1">
                                <p className="text-[11px] text-neutral-500 leading-relaxed">
                                    Username diambil otomatis dari nama depan (ditambah nama belakang jika ada yang sama). Password default:{' '}
                                    <span className="font-mono font-semibold text-neutral-700">password123</span>.
                                </p>
                            </div>
                        )}
                    </div>

                    <div className="p-3 bg-neutral-50 rounded-xl border border-neutral-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                            <div className="h-8 w-8 rounded-lg bg-white border border-neutral-200 text-neutral-700 flex items-center justify-center shrink-0">
                                <FileSpreadsheet className="h-4 w-4" />
                            </div>
                            <div className="min-w-0">
                                <p className="text-xs font-semibold text-neutral-800">
                                    Unduh Template ({formatRoleLabel(defaultRole === 'auto' ? 'siswa' : defaultRole)})
                                </p>
                                <p className="text-[11px] text-neutral-500 truncate">
                                    Mendukung format standar, rapor siswa, atau rekap mentor.
                                </p>
                            </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                            <button
                                type="button"
                                onClick={() => onDownloadTemplate('xlsx')}
                                className="inline-flex items-center justify-center gap-1 h-8 px-2.5 text-[11px] font-semibold text-neutral-800 bg-white hover:bg-neutral-100 border border-neutral-300 rounded-lg transition-colors cursor-pointer"
                            >
                                <Download className="h-3 w-3 text-neutral-700" />
                                <span>.xlsx</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => onDownloadTemplate('csv')}
                                className="inline-flex items-center justify-center gap-1 h-8 px-2.5 text-[11px] font-semibold text-neutral-700 bg-white hover:bg-neutral-100 border border-neutral-200 rounded-lg transition-colors cursor-pointer"
                            >
                                <Download className="h-3 w-3 text-neutral-500" />
                                <span>.csv</span>
                            </button>
                        </div>
                    </div>

                    <div>
                        <label className="flex flex-col items-center justify-center p-4 sm:p-5 border-2 border-dashed border-neutral-300 hover:border-[#D6001C] bg-neutral-50/50 hover:bg-neutral-100/60 rounded-xl cursor-pointer transition-colors group">
                            <Upload className="h-6 w-6 text-neutral-400 group-hover:text-[#D6001C] transition-colors mb-1.5" />
                            <span className="text-xs font-semibold text-neutral-700 group-hover:text-[#D6001C] text-center">
                                {importFile ? importFile.name : 'Pilih berkas .xlsx / .xls / .csv atau tarik ke sini'}
                            </span>
                            <span className="text-[11px] text-neutral-400 mt-0.5">
                                Mendukung pemisah koma (,) atau titik koma (;) • Maksimal 5MB
                            </span>
                            <input
                                type="file"
                                accept=".xlsx,.xls,.csv"
                                onChange={onFileChange}
                                className="hidden"
                            />
                        </label>
                    </div>

                    {preview && (
                        <div className="space-y-2 rounded-xl border border-neutral-200 bg-white p-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-1.5">
                                    <p className="text-xs font-semibold text-neutral-900">
                                        Preview Deteksi ({preview.totalValidRows} baris)
                                    </p>
                                    {preview.newRowCount > 0 && (
                                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-white text-emerald-700 border border-emerald-300">
                                            {preview.newRowCount} Baru
                                        </span>
                                    )}
                                    {preview.duplicateRowCount > 0 && (
                                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-neutral-100 text-neutral-700">
                                            {preview.duplicateRowCount} Sudah Ada (Dilewati)
                                        </span>
                                    )}
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                    {Object.entries(preview.roleCounts).length > 1 ? (
                                        Object.entries(preview.roleCounts).map(([roleKey, count]) => (
                                            <span
                                                key={roleKey}
                                                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                                                    roleKey === 'pengajar_industri'
                                                        ? 'bg-white text-[#D6001C] border border-red-300'
                                                        : 'bg-neutral-100 text-neutral-700'
                                                }`}
                                            >
                                                {count} {formatRoleLabel(roleKey)}
                                            </span>
                                        ))
                                    ) : (
                                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white text-[#D6001C] border border-red-300">
                                            Terdeteksi: {formatRoleLabel(preview.detectedRole)}
                                        </span>
                                    )}
                                </div>
                            </div>

                            {preview.totalValidRows === 0 ? (
                                <p className="text-[11px] text-neutral-600">
                                    Kolom nama tidak ditemukan pada sheet ini. Coba ganti sheet atau periksa judul kolom Excel Anda.
                                </p>
                            ) : (
                                <>
                                    <div className="overflow-x-auto rounded-lg border border-neutral-200/80">
                                        <table className="w-full text-left border-collapse text-[11px]">
                                            <thead className="bg-neutral-50 border-b border-neutral-200/80 text-neutral-600 font-semibold">
                                                <tr>
                                                    <th className="py-1.5 px-2.5">Nama</th>
                                                    <th className="py-1.5 px-2.5">Username</th>
                                                    <th className="py-1.5 px-2.5">Peran</th>
                                                    <th className="py-1.5 px-2.5">Bidang</th>
                                                    <th className="py-1.5 px-2.5">Status</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-neutral-100">
                                                {preview.previewRows.map((row) => (
                                                    <tr key={row.rowNumber} className={row.isDuplicate ? 'opacity-65' : ''}>
                                                        <td className="py-1.5 px-2.5 font-medium text-neutral-900">{row.nama}</td>
                                                        <td className="py-1.5 px-2.5 font-mono font-semibold text-neutral-800">{row.username}</td>
                                                        <td className="py-1.5 px-2.5 text-neutral-600">{formatRoleLabel(row.role)}</td>
                                                        <td className="py-1.5 px-2.5 text-neutral-600">{row.bidang || '-'}</td>
                                                        <td className="py-1.5 px-2.5 whitespace-nowrap">
                                                            {row.isDuplicate ? (
                                                                <span
                                                                    title={row.duplicateReason}
                                                                    className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-neutral-100 text-neutral-700"
                                                                >
                                                                    {row.duplicateReason || 'Sudah Ada'}
                                                                </span>
                                                            ) : (
                                                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-white text-emerald-700 border border-emerald-300">
                                                                    Baru
                                                                </span>
                                                            )}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                    {preview.totalValidRows > preview.previewRows.length && (
                                        <p className="text-[11px] text-neutral-500">
                                            Menampilkan {preview.previewRows.length} contoh perwakilan dari {preview.totalValidRows} baris yang akan diimpor.
                                        </p>
                                    )}
                                </>
                            )}
                        </div>
                    )}
                </div>
            )}
        </Modal>
    );
}
