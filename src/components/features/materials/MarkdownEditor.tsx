'use client';

import React, { useRef, useState } from 'react';
import clsx from 'clsx';
import { Bold, Code, Eye, Heading2, Italic, Link2, List, ListOrdered, PenLine } from 'lucide-react';
import { MarkdownContent } from '@/components/ui/MarkdownContent';

interface MarkdownEditorProps {
    label: string;
    value: string;
    onChange: (next: string) => void;
    placeholder?: string;
    rows?: number;
    maxLength?: number;
    hasError?: boolean;
    helperText?: string;
}

export function MarkdownEditor({
    label,
    value,
    onChange,
    placeholder = 'Tulis materi pembelajaran dalam format Markdown...',
    rows = 7,
    maxLength = 15000,
    hasError = false,
    helperText = 'Mendukung format Markdown (judul, tebal, daftar, kode, tautan). Lampiran berkas di bawah opsional.',
}: MarkdownEditorProps) {
    const [tab, setTab] = useState<'write' | 'preview'>('write');
    const textareaRef = useRef<HTMLTextAreaElement>(null);

    const insertSnippet = (before: string, after = '', fallbackText = 'teks') => {
        const el = textareaRef.current;
        if (!el) {
            onChange(`${value}${before}${fallbackText}${after}`);
            return;
        }
        const start = el.selectionStart ?? value.length;
        const end = el.selectionEnd ?? value.length;
        const selected = value.slice(start, end) || fallbackText;
        const nextVal = value.slice(0, start) + before + selected + after + value.slice(end);
        onChange(nextVal.slice(0, maxLength));

        requestAnimationFrame(() => {
            el.focus();
            const cursorStart = start + before.length;
            const cursorEnd = cursorStart + selected.length;
            el.setSelectionRange(cursorStart, cursorEnd);
        });
    };

    const insertLinePrefix = (prefix: string, placeholderText: string) => {
        const el = textareaRef.current;
        if (!el) {
            onChange(`${value ? value + '\n' : ''}${prefix}${placeholderText}`);
            return;
        }
        const start = el.selectionStart ?? value.length;
        const lineStart = value.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
        const needsNewline = start > 0 && value[start - 1] !== '\n' && start !== lineStart;
        const insertText = (needsNewline ? '\n' : '') + prefix + placeholderText;
        const nextVal = value.slice(0, start) + insertText + value.slice(start);
        onChange(nextVal.slice(0, maxLength));

        requestAnimationFrame(() => {
            el.focus();
            const pos = start + insertText.length;
            el.setSelectionRange(pos, pos);
        });
    };

    return (
        <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="block text-[13px] md:text-xs font-bold text-neutral-700">
                    {label}
                </label>
                <div className="inline-flex rounded-lg border border-neutral-200 bg-neutral-100 p-0.5">
                    <button
                        type="button"
                        onClick={() => setTab('write')}
                        className={clsx(
                            'inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer',
                            tab === 'write'
                                ? 'bg-white text-neutral-900 shadow-2xs'
                                : 'text-neutral-500 hover:text-neutral-800'
                        )}
                    >
                        <PenLine className="w-3 h-3" />
                        <span>Tulis</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => setTab('preview')}
                        className={clsx(
                            'inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer',
                            tab === 'preview'
                                ? 'bg-white text-neutral-900 shadow-2xs'
                                : 'text-neutral-500 hover:text-neutral-800'
                        )}
                    >
                        <Eye className="w-3 h-3" />
                        <span>Pratinjau</span>
                    </button>
                </div>
            </div>

            <div
                className={clsx(
                    'rounded-xl border bg-white overflow-hidden transition-colors',
                    hasError ? 'border-red-500' : 'border-neutral-200 focus-within:border-[#D6001C]'
                )}
            >
                {tab === 'write' && (
                    <div className="flex items-center gap-0.5 px-2 py-1.5 border-b border-neutral-200/80 bg-neutral-50/70 overflow-x-auto no-scrollbar">
                        <button
                            type="button"
                            onClick={() => insertLinePrefix('## ', 'Subjudul Materi')}
                            className="p-1.5 rounded-lg text-neutral-600 hover:text-neutral-900 hover:bg-neutral-200/60 transition-colors cursor-pointer shrink-0"
                            title="Subjudul (##)"
                            aria-label="Sisipkan Subjudul"
                        >
                            <Heading2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                            type="button"
                            onClick={() => insertSnippet('**', '**', 'teks tebal')}
                            className="p-1.5 rounded-lg text-neutral-600 hover:text-neutral-900 hover:bg-neutral-200/60 transition-colors cursor-pointer shrink-0"
                            title="Tebal (**teks**)"
                            aria-label="Format Tebal"
                        >
                            <Bold className="w-3.5 h-3.5" />
                        </button>
                        <button
                            type="button"
                            onClick={() => insertSnippet('*', '*', 'teks miring')}
                            className="p-1.5 rounded-lg text-neutral-600 hover:text-neutral-900 hover:bg-neutral-200/60 transition-colors cursor-pointer shrink-0"
                            title="Miring (*teks*)"
                            aria-label="Format Miring"
                        >
                            <Italic className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-px h-4 bg-neutral-200 mx-1 shrink-0" />
                        <button
                            type="button"
                            onClick={() => insertLinePrefix('- ', 'Poin pembahasan')}
                            className="p-1.5 rounded-lg text-neutral-600 hover:text-neutral-900 hover:bg-neutral-200/60 transition-colors cursor-pointer shrink-0"
                            title="Daftar Poin (-)"
                            aria-label="Daftar Poin"
                        >
                            <List className="w-3.5 h-3.5" />
                        </button>
                        <button
                            type="button"
                            onClick={() => insertLinePrefix('1. ', 'Langkah pertama')}
                            className="p-1.5 rounded-lg text-neutral-600 hover:text-neutral-900 hover:bg-neutral-200/60 transition-colors cursor-pointer shrink-0"
                            title="Daftar Angka (1.)"
                            aria-label="Daftar Angka"
                        >
                            <ListOrdered className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-px h-4 bg-neutral-200 mx-1 shrink-0" />
                        <button
                            type="button"
                            onClick={() => insertSnippet('`', '`', 'kode')}
                            className="p-1.5 rounded-lg text-neutral-600 hover:text-neutral-900 hover:bg-neutral-200/60 transition-colors cursor-pointer shrink-0"
                            title="Kode Inline (`kode`)"
                            aria-label="Sisipkan Kode"
                        >
                            <Code className="w-3.5 h-3.5" />
                        </button>
                        <button
                            type="button"
                            onClick={() => insertSnippet('[', '](https://)', 'judul tautan')}
                            className="p-1.5 rounded-lg text-neutral-600 hover:text-neutral-900 hover:bg-neutral-200/60 transition-colors cursor-pointer shrink-0"
                            title="Tautan ([label](https://...))"
                            aria-label="Sisipkan Tautan"
                        >
                            <Link2 className="w-3.5 h-3.5" />
                        </button>
                    </div>
                )}

                {tab === 'write' ? (
                    <textarea
                        ref={textareaRef}
                        rows={rows}
                        maxLength={maxLength}
                        placeholder={placeholder}
                        value={value}
                        onChange={(e) => onChange(e.target.value)}
                        className="w-full p-3.5 md:p-3 bg-white text-base md:text-xs text-neutral-900 placeholder:text-neutral-400 focus:outline-none leading-relaxed resize-y min-h-[140px]"
                    />
                ) : (
                    <div className="p-3.5 md:p-3 min-h-[140px] max-h-[340px] overflow-y-auto bg-white">
                        {value.trim() ? (
                            <MarkdownContent content={value} className="text-[13px] md:text-xs" />
                        ) : (
                            <p className="text-xs text-neutral-400 italic">
                                Belum ada teks materi untuk dipratinjau.
                            </p>
                        )}
                    </div>
                )}
            </div>

            <div className="flex items-center justify-between gap-2 text-[11px] text-neutral-500">
                <span>{helperText}</span>
                <span className="font-mono shrink-0">{value.length}/{maxLength}</span>
            </div>
        </div>
    );
}
