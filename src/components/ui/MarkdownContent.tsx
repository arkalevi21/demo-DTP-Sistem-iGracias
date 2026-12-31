'use client';

import React from 'react';
import clsx from 'clsx';

interface MarkdownContentProps {
    content: string;
    className?: string;
}

function sanitizeSafeHref(raw: string): string | null {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    return null;
}

function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
    const tokens: React.ReactNode[] = [];
    const pattern = /(\[([^\]]+)\]\(([^)\s]+)\)|`([^`]+)`|\*\*([^*]+)\*\*|__([^_]+)__|\*([^*\n]+)\*)/g;
    let lastIndex = 0;
    let match: RegExpExecArray | null;
    let partIdx = 0;

    while ((match = pattern.exec(text)) !== null) {
        if (match.index > lastIndex) {
            tokens.push(text.slice(lastIndex, match.index));
        }

        if (match[2] && match[3]) {
            const safeUrl = sanitizeSafeHref(match[3]);
            if (safeUrl) {
                tokens.push(
                    <a
                        key={`${keyPrefix}-lnk-${partIdx++}`}
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#D6001C] underline underline-offset-2 hover:text-[#A30015] font-medium break-words"
                    >
                        {match[2]}
                    </a>
                );
            } else {
                tokens.push(match[2]);
            }
        } else if (match[4] !== undefined) {
            tokens.push(
                <code
                    key={`${keyPrefix}-code-${partIdx++}`}
                    className="px-1.5 py-0.5 rounded-md bg-neutral-100 border border-neutral-200/80 font-mono text-[0.86em] text-neutral-900"
                >
                    {match[4]}
                </code>
            );
        } else if (match[5] !== undefined || match[6] !== undefined) {
            tokens.push(
                <strong key={`${keyPrefix}-b-${partIdx++}`} className="font-bold text-neutral-900">
                    {match[5] ?? match[6]}
                </strong>
            );
        } else if (match[7] !== undefined) {
            tokens.push(
                <em key={`${keyPrefix}-i-${partIdx++}`} className="italic">
                    {match[7]}
                </em>
            );
        }

        lastIndex = pattern.lastIndex;
    }

    if (lastIndex < text.length) {
        tokens.push(text.slice(lastIndex));
    }

    return tokens.length > 0 ? tokens : [text];
}

export function stripMarkdownToPlainText(markdown: string): string {
    if (!markdown) return '';
    return markdown
        .replace(/```[\s\S]*?```/g, ' ')
        .replace(/`([^`]+)`/g, '$1')
        .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        .replace(/^#{1,6}\s+/gm, '')
        .replace(/^>\s?/gm, '')
        .replace(/^[-*+]\s+/gm, '')
        .replace(/^\d+\.\s+/gm, '')
        .replace(/(\*\*|__|\*|_)/g, '')
        .replace(/\s+/g, ' ')
        .trim();
}

export function MarkdownContent({ content, className }: MarkdownContentProps) {
    if (!content || !content.trim()) return null;

    const lines = content.replace(/\r\n/g, '\n').split('\n');
    const blocks: React.ReactNode[] = [];
    let i = 0;
    let blockKey = 0;

    while (i < lines.length) {
        const line = lines[i];
        const trimmed = line.trim();

        if (!trimmed) {
            i += 1;
            continue;
        }

        if (trimmed.startsWith('```')) {
            const lang = trimmed.slice(3).trim();
            const codeLines: string[] = [];
            i += 1;
            while (i < lines.length && !lines[i].trim().startsWith('```')) {
                codeLines.push(lines[i]);
                i += 1;
            }
            if (i < lines.length) i += 1;
            blocks.push(
                <div
                    key={`blk-${blockKey++}`}
                    className="rounded-xl border border-neutral-200 bg-neutral-900 text-neutral-100 overflow-x-auto my-2"
                >
                    {lang && (
                        <div className="px-3.5 py-1.5 border-b border-neutral-800 text-[10px] font-mono uppercase tracking-wider text-neutral-400">
                            {lang}
                        </div>
                    )}
                    <pre className="p-3.5 text-xs font-mono leading-relaxed whitespace-pre">
                        <code>{codeLines.join('\n')}</code>
                    </pre>
                </div>
            );
            continue;
        }

        if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
            blocks.push(<hr key={`blk-${blockKey++}`} className="border-neutral-200 my-3" />);
            i += 1;
            continue;
        }

        const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
        if (headingMatch) {
            const level = headingMatch[1].length;
            const headingText = headingMatch[2];
            const k = `blk-${blockKey++}`;
            if (level === 1) {
                blocks.push(
                    <h2 key={k} className="text-base sm:text-lg font-extrabold text-neutral-900 tracking-tight pt-2 first:pt-0">
                        {renderInline(headingText, k)}
                    </h2>
                );
            } else if (level === 2) {
                blocks.push(
                    <h3 key={k} className="text-sm sm:text-base font-bold text-neutral-900 tracking-tight pt-1.5 first:pt-0">
                        {renderInline(headingText, k)}
                    </h3>
                );
            } else {
                blocks.push(
                    <h4 key={k} className="text-xs sm:text-sm font-bold text-neutral-800 pt-1 first:pt-0">
                        {renderInline(headingText, k)}
                    </h4>
                );
            }
            i += 1;
            continue;
        }

        if (trimmed.startsWith('>')) {
            const quoteLines: string[] = [];
            while (i < lines.length && lines[i].trim().startsWith('>')) {
                quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
                i += 1;
            }
            const k = `blk-${blockKey++}`;
            blocks.push(
                <blockquote
                    key={k}
                    className="pl-3.5 py-1 border-l-2 border-neutral-300 text-neutral-600 italic space-y-1"
                >
                    {quoteLines.map((ql, qi) => (
                        <p key={`${k}-q-${qi}`}>{renderInline(ql, `${k}-q-${qi}`)}</p>
                    ))}
                </blockquote>
            );
            continue;
        }

        if (/^[-*+]\s+/.test(trimmed)) {
            const listItems: string[] = [];
            while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
                listItems.push(lines[i].trim().replace(/^[-*+]\s+/, ''));
                i += 1;
            }
            const k = `blk-${blockKey++}`;
            blocks.push(
                <ul key={k} className="list-disc pl-5 space-y-1 text-neutral-700">
                    {listItems.map((li, liIdx) => (
                        <li key={`${k}-li-${liIdx}`} className="leading-relaxed">
                            {renderInline(li, `${k}-li-${liIdx}`)}
                        </li>
                    ))}
                </ul>
            );
            continue;
        }

        if (/^\d+\.\s+/.test(trimmed)) {
            const listItems: string[] = [];
            while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
                listItems.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
                i += 1;
            }
            const k = `blk-${blockKey++}`;
            blocks.push(
                <ol key={k} className="list-decimal pl-5 space-y-1 text-neutral-700">
                    {listItems.map((li, liIdx) => (
                        <li key={`${k}-ol-${liIdx}`} className="leading-relaxed">
                            {renderInline(li, `${k}-ol-${liIdx}`)}
                        </li>
                    ))}
                </ol>
            );
            continue;
        }

        const paraLines: string[] = [];
        while (i < lines.length) {
            const cur = lines[i].trim();
            if (
                !cur ||
                cur.startsWith('```') ||
                /^(#{1,3})\s+/.test(cur) ||
                cur.startsWith('>') ||
                /^[-*+]\s+/.test(cur) ||
                /^\d+\.\s+/.test(cur) ||
                /^(-{3,}|\*{3,})$/.test(cur)
            ) {
                break;
            }
            paraLines.push(lines[i]);
            i += 1;
        }

        const k = `blk-${blockKey++}`;
        blocks.push(
            <p key={k} className="leading-relaxed text-neutral-700 whitespace-pre-line">
                {renderInline(paraLines.join('\n'), k)}
            </p>
        );
    }

    return (
        <div className={clsx('text-sm sm:text-[15px] space-y-2.5 break-words', className)}>
            {blocks}
        </div>
    );
}
