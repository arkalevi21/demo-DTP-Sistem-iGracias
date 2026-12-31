'use client';

import React from 'react';
import clsx from 'clsx';
import { FileText, Link2, Plus, Trash2, Upload, Video, CheckCircle2 } from 'lucide-react';
import { Material, MaterialAttachmentInput, MaterialAttachmentMode } from '@/types';
import { normalizeHttpUrlInput } from '@/utils/urlHelper';
import { validateUploadFile, MATERIAL_UPLOAD_EXTENSIONS } from '@/utils/fileValidation';

export const MAX_MATERIAL_ATTACHMENTS = 5;
export const MAX_MATERIAL_FILE_BYTES = 15 * 1024 * 1024;
export const MATERIAL_FILE_ACCEPT = '.pdf,.doc,.docx,.ppt,.pptx,.zip,.rar,.sql,.pkt,.txt,.csv,.mp4,.webm';

export interface AttachmentDraftItem {
    key: string;
    id_lampiran?: string;
    mode: MaterialAttachmentMode;
    label: string;
    file: File | null;
    url: string;
    existingUrl?: string;
}

let draftCounter = 0;

export function createEmptyAttachmentDraft(mode: MaterialAttachmentMode = 'file'): AttachmentDraftItem {
    draftCounter += 1;
    return {
        key: `att-${Date.now()}-${draftCounter}`,
        mode,
        label: '',
        file: null,
        url: '',
    };
}

export function mapMaterialToAttachmentDrafts(material: Material): AttachmentDraftItem[] {
    if (material.lampiran && material.lampiran.length > 0) {
        return material.lampiran.slice(0, MAX_MATERIAL_ATTACHMENTS).map((l, idx) => {
            const tipe = (l.tipe_lampiran || '').toLowerCase();
            const mode: MaterialAttachmentMode =
                tipe === 'tautan_video' || tipe === 'video'
                    ? 'video'
                    : tipe === 'url_eksternal' || tipe === 'link'
                    ? 'link'
                    : 'file';

            return {
                key: l.id_lampiran || `existing-${idx}-${Date.now()}`,
                id_lampiran: l.id_lampiran,
                mode,
                label: l.nama_lampiran || '',
                file: null,
                url: mode === 'file' ? '' : l.file_path_url || '',
                existingUrl: l.file_path_url || '',
            };
        });
    }

    if (material.contentUrl && material.contentUrl !== '#') {
        const rawType = (material.contentType || '').toLowerCase();
        const mode: MaterialAttachmentMode =
            rawType === 'video' || rawType === 'tautan_video'
                ? 'video'
                : rawType === 'link' || rawType === 'url_eksternal'
                ? 'link'
                : 'file';

        return [
            {
                key: `legacy-${Date.now()}`,
                mode,
                label: material.title || '',
                file: null,
                url: mode === 'file' ? '' : material.contentUrl,
                existingUrl: material.contentUrl,
            },
        ];
    }

    return [];
}

export function validateAttachmentDrafts(
    items: AttachmentDraftItem[],
    fallbackTitle: string,
    requireAtLeastOne = false
): { error: string | null; attachments: MaterialAttachmentInput[] } {
    if (items.length === 0) {
        if (requireAtLeastOne) {
            return { error: 'Minimal 1 lampiran materi pembelajaran wajib disertakan.', attachments: [] };
        }
        return { error: null, attachments: [] };
    }

    const normalized: MaterialAttachmentInput[] = [];

    for (let i = 0; i < items.length; i += 1) {
        const item = items[i];
        const num = i + 1;
        const cleanLabel = item.label.trim();

        if (item.mode === 'file') {
            if (!item.file && !item.existingUrl) {
                return {
                    error: `Berkas pada Lampiran ${num} belum dipilih.`,
                    attachments: [],
                };
            }
            if (item.file) {
                const fileErr = validateUploadFile(item.file, {
                    allowedExtensions: MATERIAL_UPLOAD_EXTENSIONS,
                    maxSizeMb: 15,
                    label: 'Berkas materi',
                });
                if (fileErr) {
                    return {
                        error: `Lampiran ${num}: ${fileErr}`,
                        attachments: [],
                    };
                }
            }

            const existingBaseName = item.existingUrl
                ? item.existingUrl.split('/').pop()?.split('?')[0] || ''
                : '';

            normalized.push({
                id_lampiran: item.id_lampiran,
                mode: 'file',
                nama_lampiran: cleanLabel || item.file?.name || existingBaseName || `${fallbackTitle} (${num})`,
                file: item.file,
                existingUrl: item.existingUrl,
            });
        } else {
            const rawUrl = item.url.trim();
            if (!rawUrl) {
                return {
                    error:
                        item.mode === 'video'
                            ? `Tautan URL video pada Lampiran ${num} wajib diisi.`
                            : `Tautan URL pada Lampiran ${num} wajib diisi.`,
                    attachments: [],
                };
            }
            const parsedUrl = normalizeHttpUrlInput(rawUrl);
            if (!parsedUrl) {
                return {
                    error: `Format URL pada Lampiran ${num} tidak valid. Gunakan awalan http:// atau https://.`,
                    attachments: [],
                };
            }

            let hostLabel = '';
            try {
                hostLabel = new URL(parsedUrl).hostname.replace(/^www\./, '');
            } catch {
                hostLabel = '';
            }

            normalized.push({
                id_lampiran: item.id_lampiran,
                mode: item.mode,
                nama_lampiran:
                    cleanLabel ||
                    (items.length === 1
                        ? fallbackTitle
                        : hostLabel
                        ? `${item.mode === 'video' ? 'Video' : 'Tautan'} (${hostLabel})`
                        : `${fallbackTitle} (${num})`),
                url: parsedUrl,
                existingUrl: item.existingUrl,
            });
        }
    }

    return { error: null, attachments: normalized };
}

function getFileDisplayName(path?: string): string {
    if (!path) return 'Berkas tersimpan';
    const base = path.split('/').pop()?.split('?')[0];
    return base || 'Berkas tersimpan';
}

interface MaterialAttachmentListEditorProps {
    items: AttachmentDraftItem[];
    onChange: (next: AttachmentDraftItem[]) => void;
    onError?: (message: string | null) => void;
    hasAttachmentError?: boolean;
    maxItems?: number;
}

export function MaterialAttachmentListEditor({
    items,
    onChange,
    onError,
    hasAttachmentError = false,
    maxItems = MAX_MATERIAL_ATTACHMENTS,
}: MaterialAttachmentListEditorProps) {
    const updateItem = (key: string, patch: Partial<AttachmentDraftItem>) => {
        onError?.(null);
        onChange(items.map((it) => (it.key === key ? { ...it, ...patch } : it)));
    };

    const handleRemove = (key: string) => {
        onError?.(null);
        onChange(items.filter((it) => it.key !== key));
    };

    const handleAdd = (mode: MaterialAttachmentMode) => {
        if (items.length >= maxItems) return;
        onError?.(null);
        onChange([...items, createEmptyAttachmentDraft(mode)]);
    };

    const handleFilePicked = (item: AttachmentDraftItem, e: React.ChangeEvent<HTMLInputElement>) => {
        const picked = e.target.files?.[0];
        if (!picked) return;
        const fileErr = validateUploadFile(picked, {
            allowedExtensions: MATERIAL_UPLOAD_EXTENSIONS,
            maxSizeMb: 15,
            label: 'Berkas materi',
        });
        if (fileErr) {
            onError?.(fileErr);
            e.target.value = '';
            return;
        }
        updateItem(item.key, {
            file: picked,
            label: item.label || picked.name.replace(/\.[^/.]+$/, ''),
        });
    };

    return (
        <div className="space-y-2.5 pt-2 border-t border-neutral-100">
            <div className="flex items-center justify-between gap-2">
                <label className="block text-[13px] md:text-xs font-bold text-neutral-700">
                    Lampiran Pembelajaran <span className="font-normal text-neutral-400">(Opsional)</span>
                </label>
                <span className="text-[11px] font-mono font-semibold text-neutral-500">
                    {items.length}/{maxItems} lampiran
                </span>
            </div>

            {items.length === 0 && (
                <div className="rounded-xl border border-dashed border-neutral-200 bg-neutral-50/60 px-3.5 py-3 text-center space-y-1">
                    <p className="text-xs font-medium text-neutral-600">
                        Belum ada lampiran berkas atau tautan.
                    </p>
                    <p className="text-[11px] text-neutral-500">
                        Modul tetap dapat disimpan hanya dengan konten teks Markdown di atas.
                    </p>
                </div>
            )}

            <div className="space-y-3">
                {items.map((item, idx) => {
                    const isExistingSaved = Boolean(item.id_lampiran && item.existingUrl && !item.file);
                    return (
                        <div
                            key={item.key}
                            className="rounded-xl border border-neutral-200/90 bg-neutral-50/40 p-3 space-y-2.5"
                        >
                            <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0">
                                    <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-neutral-900 text-white font-mono text-[11px] font-bold shrink-0">
                                        {idx + 1}
                                    </span>
                                    <span className="text-xs font-bold text-neutral-800 truncate">
                                        Lampiran {idx + 1}
                                    </span>
                                    {isExistingSaved && (
                                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white border border-emerald-200 text-emerald-700 text-[10px] font-semibold shrink-0">
                                            <CheckCircle2 className="w-2.5 h-2.5" />
                                            Tersimpan
                                        </span>
                                    )}
                                </div>

                                <button
                                    type="button"
                                    onClick={() => handleRemove(item.key)}
                                    className="p-1.5 rounded-lg text-neutral-400 hover:text-[#D6001C] hover:bg-white transition-colors cursor-pointer shrink-0"
                                    title={`Hapus Lampiran ${idx + 1}`}
                                    aria-label={`Hapus Lampiran ${idx + 1}`}
                                >
                                    <Trash2 className="w-3.5 h-3.5" />
                                </button>
                            </div>

                            <div className="grid grid-cols-3 gap-1 p-1 bg-neutral-200/70 rounded-xl">
                                {[
                                    { key: 'file' as const, label: 'Dokumen' },
                                    { key: 'video' as const, label: 'Video' },
                                    { key: 'link' as const, label: 'Tautan' },
                                ].map((opt) => (
                                    <button
                                        key={opt.key}
                                        type="button"
                                        onClick={() =>
                                            updateItem(item.key, {
                                                mode: opt.key,
                                                ...(opt.key === 'file'
                                                    ? { url: '', existingUrl: '' }
                                                    : {
                                                          file: null,
                                                          ...(item.mode === 'file' ? { existingUrl: '' } : {}),
                                                      }),
                                            })
                                        }
                                        className={clsx(
                                            'min-h-[38px] md:min-h-[30px] py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer text-center',
                                            item.mode === opt.key
                                                ? 'bg-white text-neutral-900 shadow-2xs font-bold'
                                                : 'text-neutral-600 hover:text-neutral-900'
                                        )}
                                    >
                                        {opt.label}
                                    </button>
                                ))}
                            </div>

                            <input
                                type="text"
                                maxLength={100}
                                value={item.label}
                                onChange={(e) => updateItem(item.key, { label: e.target.value })}
                                placeholder={
                                    item.mode === 'file'
                                        ? 'Label berkas (mis. Modul PDF / Jobsheet)'
                                        : item.mode === 'video'
                                        ? 'Label video (mis. Rekaman Pembahasan)'
                                        : 'Label tautan (mis. Repo Starter / Figma)'
                                }
                                className="w-full h-10 md:h-9 px-3 rounded-lg border border-neutral-200 bg-white text-base md:text-xs font-medium text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:border-[#D6001C] transition-colors"
                            />

                            {item.mode === 'file' ? (
                                <label
                                    className={clsx(
                                        'block p-3.5 border border-dashed rounded-xl text-center cursor-pointer transition-colors bg-white',
                                        hasAttachmentError && !item.file && !item.existingUrl
                                            ? 'border-[#D6001C] bg-neutral-50/50'
                                            : item.file
                                            ? 'border-emerald-600 bg-neutral-50/50'
                                            : 'border-neutral-300 hover:border-neutral-400'
                                    )}
                                >
                                    <input
                                        type="file"
                                        accept={MATERIAL_FILE_ACCEPT}
                                        onChange={(e) => handleFilePicked(item, e)}
                                        className="hidden"
                                    />
                                    {item.file ? (
                                        <div className="flex items-center justify-between gap-2 text-left">
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                <FileText className="w-4 h-4 text-emerald-600 shrink-0" />
                                                <div className="min-w-0">
                                                    <p className="text-xs font-bold text-neutral-900 truncate">
                                                        {item.file.name}
                                                    </p>
                                                    <p className="text-[11px] font-mono text-neutral-500">
                                                        {(item.file.size / (1024 * 1024)).toFixed(2)} MB • Klik untuk ganti
                                                    </p>
                                                </div>
                                            </div>
                                        </div>
                                    ) : item.existingUrl ? (
                                        <div className="flex items-center justify-between gap-2 text-left">
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                <FileText className="w-4 h-4 text-neutral-500 shrink-0" />
                                                <div className="min-w-0">
                                                    <p className="text-xs font-semibold text-neutral-800 truncate">
                                                        {getFileDisplayName(item.existingUrl)}
                                                    </p>
                                                    <p className="text-[11px] text-neutral-500">
                                                        Klik untuk ganti
                                                    </p>
                                                </div>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="space-y-1">
                                            <Upload className="w-4.5 h-4.5 text-neutral-400 mx-auto" />
                                            <p className="text-xs font-semibold text-neutral-700">
                                                Pilih PDF, PPTX, DOCX, ZIP/SQL/PKT, atau MP4
                                            </p>
                                            <p className="text-[11px] text-neutral-400">Maksimal 15 MB</p>
                                        </div>
                                    )}
                                </label>
                            ) : (
                                <div className="space-y-1">
                                    <div className="relative">
                                        {item.mode === 'video' ? (
                                            <Video className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                        ) : (
                                            <Link2 className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                        )}
                                        <input
                                            type="text"
                                            inputMode="url"
                                            value={item.url}
                                            onChange={(e) => updateItem(item.key, { url: e.target.value })}
                                            placeholder={
                                                item.mode === 'video'
                                                    ? 'https://youtube.com/watch?v=...'
                                                    : 'https://drive.google.com/... atau https://github.com/...'
                                            }
                                            className={clsx(
                                                'w-full h-10 md:h-9 pl-9 pr-3 rounded-lg border bg-white text-base md:text-xs font-mono text-neutral-900 placeholder:text-neutral-400 focus:outline-none transition-colors',
                                                hasAttachmentError && !item.url.trim()
                                                    ? 'border-red-500 focus:border-red-600'
                                                    : 'border-neutral-200 focus:border-[#D6001C]'
                                            )}
                                        />
                                    </div>
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>

            {items.length < maxItems && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-0.5">
                    <button
                        type="button"
                        onClick={() => handleAdd('file')}
                        className="inline-flex items-center justify-center gap-1.5 h-10 md:h-8.5 px-2.5 rounded-xl border border-dashed border-neutral-300 bg-white hover:bg-neutral-50 hover:border-neutral-400 text-xs font-semibold text-neutral-700 transition-colors cursor-pointer"
                    >
                        <Plus className="w-3.5 h-3.5 text-[#D6001C] shrink-0" />
                        <span className="truncate">Dokumen</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => handleAdd('link')}
                        className="inline-flex items-center justify-center gap-1.5 h-10 md:h-8.5 px-2.5 rounded-xl border border-dashed border-neutral-300 bg-white hover:bg-neutral-50 hover:border-neutral-400 text-xs font-semibold text-neutral-700 transition-colors cursor-pointer"
                    >
                        <Plus className="w-3.5 h-3.5 text-[#D6001C] shrink-0" />
                        <span className="truncate">Tautan</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => handleAdd('video')}
                        className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 h-10 md:h-8.5 px-2.5 rounded-xl border border-dashed border-neutral-300 bg-white hover:bg-neutral-50 hover:border-neutral-400 text-xs font-semibold text-neutral-700 transition-colors cursor-pointer"
                    >
                        <Plus className="w-3.5 h-3.5 text-[#D6001C] shrink-0" />
                        <span className="truncate">Video</span>
                    </button>
                </div>
            )}
        </div>
    );
}
