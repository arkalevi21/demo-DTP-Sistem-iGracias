'use client';

import React, { RefObject, useEffect, useRef } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import clsx from 'clsx';
import {
    CheckCircle2,
    ChevronDown,
    ChevronUp,
    CornerDownRight,
    ExternalLink,
    Eye,
    Figma,
    FileText,
    Github,
    Heart,
    Layers,
    Loader2,
    Maximize2,
    MessageCircle,
    Trash2,
    X,
} from 'lucide-react';
import { AppUserDTO, Project, ProjectComment } from '@/types';
import { getSafeAvatarUrl, getSafeImageUrl, shouldBypassImageOptimization } from '@/utils/imageHelper';
import { getSafeExternalUrl } from '@/utils/urlHelper';

export interface ReplyTarget {
    id: string;
    author: string;
}

function formatRelativeTime(dateString?: string): string {
    if (!dateString) return 'Baru saja';
    try {
        const date = new Date(dateString);
        if (isNaN(date.getTime())) return dateString;
        const now = new Date();
        const diffInSec = Math.floor((now.getTime() - date.getTime()) / 1000);
        if (diffInSec < 60) return 'Baru saja';
        if (diffInSec < 3600) return `${Math.floor(diffInSec / 60)}m`;
        if (diffInSec < 86400) return `${Math.floor(diffInSec / 3600)}j`;
        if (diffInSec < 604800) return `${Math.floor(diffInSec / 86400)}h`;
        return date.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
    } catch {
        return dateString;
    }
}

function formatPublishDate(dateString?: string): string {
    if (!dateString) return '';
    try {
        const date = new Date(dateString);
        if (isNaN(date.getTime())) return '';
        return date.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
    } catch {
        return '';
    }
}

function groupComments(list: ProjectComment[]) {
    const rootComments: { parent: ProjectComment; replies: ProjectComment[] }[] = [];
    const unparentedReplies: ProjectComment[] = [];

    for (const c of list) {
        if (c.text.startsWith('@')) {
            const afterAt = c.text.slice(1).toLowerCase();
            // Cocokkan nama lengkap penulis (termasuk multi-kata seperti "@Arka Levi ...") sebelum fallback ke kata pertama
            const exactMultiWordParent = rootComments.find((rc) => {
                const fullAuthor = rc.parent.author.trim().toLowerCase();
                if (fullAuthor && (afterAt === fullAuthor || afterAt.startsWith(`${fullAuthor} `))) {
                    return true;
                }
                return rc.replies.some((r) => {
                    const replyAuthor = r.author.trim().toLowerCase();
                    return replyAuthor && (afterAt === replyAuthor || afterAt.startsWith(`${replyAuthor} `));
                });
            });

            if (exactMultiWordParent) {
                exactMultiWordParent.replies.push(c);
                continue;
            }

            const mentionMatch = c.text.match(/^@([^\s]+)/);
            if (mentionMatch) {
                const mentionedName = mentionMatch[1].toLowerCase().replace(/[^a-z0-9]/g, '');
                const parent = rootComments.find((rc) => {
                    const parentName = rc.parent.author.toLowerCase().replace(/[^a-z0-9]/g, '');
                    const hasMatchingReply = rc.replies.some((r) =>
                        r.author.toLowerCase().replace(/[^a-z0-9]/g, '').includes(mentionedName)
                    );
                    return parentName.includes(mentionedName) || mentionedName.includes(parentName) || hasMatchingReply;
                });

                if (parent) {
                    parent.replies.push(c);
                } else {
                    unparentedReplies.push(c);
                }
                continue;
            }
        }
        rootComments.push({ parent: c, replies: [] });
    }

    return { rootComments, unparentedReplies };
}

interface GalleryCommentsModalProps {
    project: Project | null;
    currentUser: AppUserDTO | null;
    currentUserId: string;
    isAdmin: boolean;
    isIndustryMentor: boolean;
    isInternalMentor: boolean;
    projectComments: Record<string, ProjectComment[]>;
    likedProjects: Record<string, boolean>;
    projectLikes: Record<string, number>;
    heartPopId: string | null;
    expandedThreads: Record<string, boolean>;
    replyingTo: ReplyTarget | null;
    newComment: string;
    setNewComment: (value: string) => void;
    isSubmittingComment: boolean;
    deletingCommentId: string | null;
    mobileInputRef: RefObject<HTMLInputElement | null>;
    desktopInputRef: RefObject<HTMLInputElement | null>;
    isOwner: (project: Project) => boolean;
    onClose: () => void;
    onDoubleTapLike: (projectId: string | number) => void;
    onToggleLike: (projectId: string | number) => void;
    onOpenLightbox: (img: { url: string; title: string }) => void;
    onToggleThread: (parentKey: string) => void;
    onStartReply: (comment: ProjectComment) => void;
    onCancelReply: () => void;
    onDeleteComment: (commentId: string) => void;
    onAddComment: (e: React.FormEvent) => void;
}

/**
 * Modal detail karya dan thread komentar (Bottom Sheet mobile & 2-Column Split desktop).
 */
export function GalleryCommentsModal({
    project,
    currentUser,
    currentUserId,
    isAdmin,
    isIndustryMentor,
    isInternalMentor,
    projectComments,
    likedProjects,
    projectLikes,
    heartPopId,
    expandedThreads,
    replyingTo,
    newComment,
    setNewComment,
    isSubmittingComment,
    deletingCommentId,
    mobileInputRef,
    desktopInputRef,
    isOwner,
    onClose,
    onDoubleTapLike,
    onToggleLike,
    onOpenLightbox,
    onToggleThread,
    onStartReply,
    onCancelReply,
    onDeleteComment,
    onAddComment,
}: GalleryCommentsModalProps) {
    const mobileInputOverlayRef = useRef<HTMLDivElement>(null);
    const mobileInputBarRef = useRef<HTMLDivElement>(null);
    const mobileSheetCardRef = useRef<HTMLDivElement>(null);
    const mobileScrollRef = useRef<HTMLDivElement>(null);
    const desktopScrollRef = useRef<HTMLDivElement>(null);
    const baseHeightRef = useRef<number>(0);
    const syncViewportFnRef = useRef<(() => void) | null>(null);
    const transitionRafRef = useRef<number>(0);

    const projectId = project?.id;
    const activeCommentsCount = project ? (projectComments[String(project.id)] || []).length : 0;
    const prevCommentsCountRef = useRef<number>(activeCommentsCount);

    const pumpViewportSync = () => {
        if (typeof window === 'undefined' || window.innerWidth >= 640) return;
        if (transitionRafRef.current) cancelAnimationFrame(transitionRafRef.current);
        const start = performance.now();
        const step = () => {
            syncViewportFnRef.current?.();
            if (performance.now() - start < 400) {
                transitionRafRef.current = requestAnimationFrame(step);
            } else {
                transitionRafRef.current = 0;
            }
        };
        syncViewportFnRef.current?.();
        transitionRafRef.current = requestAnimationFrame(step);
    };

    useEffect(() => {
        if (!projectId || typeof window === 'undefined') return;
        const initialH = window.visualViewport ? Math.round(window.visualViewport.height) : window.innerHeight;
        baseHeightRef.current = initialH;
        prevCommentsCountRef.current = activeCommentsCount;

        const fixedTopPx = Math.round(initialH * 0.14);
        const fixedCardHeightPx = initialH - fixedTopPx;

        // Animasi masuk sheet + input bar sekali saat modal dibuka
        let clearTransitionTimer: number | undefined;
        let isEntering = true;
        const card = mobileSheetCardRef.current;
        const inputOverlay = mobileInputOverlayRef.current;
        if (card && window.innerWidth < 640) {
            card.style.top = `${fixedTopPx}px`;
            card.style.height = `${fixedCardHeightPx}px`;
            card.style.transform = 'translate3d(0, 100%, 0)';
            card.style.transition = 'transform 240ms cubic-bezier(0.32, 0.72, 0, 1)';
            if (inputOverlay) {
                inputOverlay.style.transform = 'translate3d(0, 100%, 0)';
                inputOverlay.style.transition = 'transform 240ms cubic-bezier(0.32, 0.72, 0, 1)';
            }
            requestAnimationFrame(() => {
                requestAnimationFrame(() => {
                    if (mobileSheetCardRef.current) {
                        mobileSheetCardRef.current.style.transform = 'translate3d(0, 0, 0)';
                    }
                    if (mobileInputOverlayRef.current) {
                        mobileInputOverlayRef.current.style.transform = 'translate3d(0, 0, 0)';
                    }
                });
            });
            clearTransitionTimer = window.setTimeout(() => {
                isEntering = false;
                if (mobileSheetCardRef.current) {
                    mobileSheetCardRef.current.style.transition = '';
                    mobileSheetCardRef.current.style.transform = '';
                }
                if (mobileInputOverlayRef.current) {
                    mobileInputOverlayRef.current.style.transition = '';
                    mobileInputOverlayRef.current.style.transform = '';
                }
                syncViewportFnRef.current?.();
            }, 260);
        } else {
            isEntering = false;
        }

        const vv = window.visualViewport;
        const syncViewport = () => {
            const sheetCard = mobileSheetCardRef.current;
            const inputWrap = mobileInputOverlayRef.current;
            const scrollEl = mobileScrollRef.current;
            if (!sheetCard || !inputWrap || window.innerWidth >= 640) return;

            const vh = vv ? Math.round(vv.height) : window.innerHeight;
            const offsetTop = vv ? Math.max(0, Math.round(vv.offsetTop)) : 0;

            if (window.scrollY !== 0) {
                window.scrollTo(0, 0);
            }

            // Gunakan GPU translate3d agar modal tetap diam di posisi & tinggi fixed tanpa reflow top
            sheetCard.style.top = `${fixedTopPx}px`;
            sheetCard.style.height = `${fixedCardHeightPx}px`;
            if (!isEntering) {
                sheetCard.style.transform = offsetTop > 0 ? `translate3d(0, ${offsetTop}px, 0)` : '';
                inputWrap.style.transform = offsetTop > 0 ? `translate3d(0, ${offsetTop}px, 0)` : '';
            }

            // Hanya section input komentar yang bergerak mengikuti tinggi area di atas keyboard
            inputWrap.style.height = `${vh}px`;

            if (scrollEl) {
                const keyboardHeight = Math.max(0, baseHeightRef.current - vh);
                const inputH = mobileInputBarRef.current?.offsetHeight || 64;
                scrollEl.style.paddingBottom = `${keyboardHeight + inputH + 16}px`;
            }
        };

        syncViewportFnRef.current = syncViewport;
        syncViewport();
        if (!vv) {
            return () => {
                syncViewportFnRef.current = null;
                if (clearTransitionTimer) window.clearTimeout(clearTransitionTimer);
                if (transitionRafRef.current) cancelAnimationFrame(transitionRafRef.current);
            };
        }
        vv.addEventListener('resize', syncViewport);
        vv.addEventListener('scroll', syncViewport);
        return () => {
            syncViewportFnRef.current = null;
            if (clearTransitionTimer) window.clearTimeout(clearTransitionTimer);
            if (transitionRafRef.current) cancelAnimationFrame(transitionRafRef.current);
            vv.removeEventListener('resize', syncViewport);
            vv.removeEventListener('scroll', syncViewport);
        };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [projectId]);

    // Auto-scroll ke komentar terbaru saat komentar baru berhasil ditambahkan
    useEffect(() => {
        if (!project) return;
        if (activeCommentsCount > prevCommentsCountRef.current) {
            const target = typeof window !== 'undefined' && window.innerWidth >= 640
                ? desktopScrollRef.current
                : mobileScrollRef.current;
            if (target) {
                requestAnimationFrame(() => {
                    target.scrollTo({ top: target.scrollHeight, behavior: 'smooth' });
                });
            }
        }
        prevCommentsCountRef.current = activeCommentsCount;
    }, [project, activeCommentsCount]);

    if (!project) return null;

    const activeIdStr = String(project.id);
    const activeCommentsList = projectComments[activeIdStr] || [];
    const activeIsLiked = likedProjects[activeIdStr] || false;
    const activeLikesCount = projectLikes[activeIdStr] ?? project.likes ?? 0;
    const activeModalImgUrl = getSafeImageUrl(project.image);
    const activeAuthorAvatarUrl = getSafeAvatarUrl(project.studentAvatar, project.student);
    const activeAuthorIsCreator = isOwner(project);
    const activeAuthorProfileHref = project.studentId
        ? activeAuthorIsCreator
            ? '/portfolio'
            : `/portfolio/${project.studentId}`
        : null;
    const currentUserAvatarUrl = getSafeAvatarUrl(
        currentUser?.foto_profil || currentUser?.avatar,
        currentUser?.nama_lengkap || currentUser?.name || 'User'
    );
    const activePrimaryLink = project.links.demo || project.links.link_karya || '';
    const activeIsDriveOrDoc = /drive\.google\.com|docs\.google\.com|\.pdf$/i.test(activePrimaryLink);
    const activeGithubLink =
        project.links.github && project.links.github !== activePrimaryLink
            ? project.links.github
            : null;
    const activeFigmaLink =
        project.links.figma && project.links.figma !== activePrimaryLink
            ? project.links.figma
            : null;

    const renderCommentItem = (c: ProjectComment, isReply: boolean = false) => {
        const role = String(c.role || '').toLowerCase();
        const isOfficialReview = Boolean(c.isOfficial) || [
            'admin',
            'pengajar_internal',
            'pengajar_industri',
            'internal_mentor',
            'industry_mentor',
            'teacher',
            'guru',
        ].includes(role);

        const isIndustry = role === 'pengajar_industri' || role === 'industry_mentor';
        const roleLabel = isIndustry
            ? 'Mentor Industri'
            : role === 'admin'
            ? 'Admin DTP'
            : 'Pengajar Internal';

        const isOwnComment =
            currentUser &&
            ((c.userId && String(c.userId) === currentUserId) ||
                String(c.author).toLowerCase() ===
                    String(currentUser.nama_lengkap || currentUser.name || '').toLowerCase());
        const canDelete = isOwnComment || isAdmin;

        const mentionMatch = c.text.match(/^@([^\s]+)/);
        const mentionedUser = mentionMatch ? mentionMatch[1] : null;
        const textWithoutMention = mentionedUser ? c.text.slice(mentionedUser.length + 1).trim() : c.text;
        const commentAvatarUrl = getSafeAvatarUrl(c.avatar, c.author);
        const commentProfileHref = !isOfficialReview && c.userId
            ? String(c.userId) === currentUserId
                ? '/portfolio'
                : `/portfolio/${c.userId}`
            : null;

        return (
            <div
                key={c.id || c.id_komentar}
                className={clsx(
                    'group flex items-start gap-2.5 text-[13px] transition-colors rounded-xl p-2',
                    isReply ? 'bg-neutral-50/50 hover:bg-neutral-50/80' : 'hover:bg-neutral-50/70'
                )}
            >
                {commentProfileHref ? (
                    <Link
                        href={commentProfileHref}
                        onClick={() => onClose()}
                        className={clsx(
                            'rounded-full overflow-hidden bg-neutral-100 relative shrink-0 mt-0.5 border border-neutral-200 hover:opacity-85 transition-opacity',
                            isReply ? 'w-6 h-6' : 'w-7 h-7'
                        )}
                        title={`Lihat profil ${c.author}`}
                    >
                        <Image
                            src={commentAvatarUrl}
                            alt={c.author}
                            fill
                            unoptimized={shouldBypassImageOptimization(commentAvatarUrl)}
                            className="object-cover"
                        />
                    </Link>
                ) : (
                    <div
                        className={clsx(
                            'rounded-full overflow-hidden bg-neutral-100 relative shrink-0 mt-0.5 border border-neutral-200',
                            isReply ? 'w-6 h-6' : 'w-7 h-7'
                        )}
                    >
                        <Image
                            src={commentAvatarUrl}
                            alt={c.author}
                            fill
                            unoptimized={shouldBypassImageOptimization(commentAvatarUrl)}
                            className="object-cover"
                        />
                    </div>
                )}

                <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                        {commentProfileHref ? (
                            <Link
                                href={commentProfileHref}
                                onClick={() => onClose()}
                                className="font-bold text-neutral-900 hover:text-[#D6001C] transition-colors"
                            >
                                {c.author}
                            </Link>
                        ) : (
                            <span className="font-bold text-neutral-900">
                                {c.author}
                            </span>
                        )}

                        {isOfficialReview && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-neutral-900 text-white">
                                <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                                <span>{roleLabel}</span>
                            </span>
                        )}

                        <span className="text-[11px] text-neutral-400 font-mono ml-auto">
                            {formatRelativeTime(c.timestamp)}
                        </span>
                    </div>

                    <p className="text-neutral-700 leading-relaxed break-words">
                        {mentionedUser && (
                            <span className="font-semibold text-[#D6001C] mr-1">
                                @{mentionedUser}
                            </span>
                        )}
                        {textWithoutMention}
                    </p>

                    <div className="flex items-center gap-3 pt-0.5 text-xs text-neutral-400">
                        <button
                            type="button"
                            onClick={() => onStartReply(c)}
                            className="font-semibold text-neutral-500 hover:text-neutral-900 transition-colors cursor-pointer flex items-center gap-1"
                        >
                            <CornerDownRight className="w-3.5 h-3.5" />
                            <span>Balas</span>
                        </button>

                        {canDelete && (
                            <button
                                type="button"
                                onClick={() => onDeleteComment(String(c.id_komentar || c.id))}
                                disabled={deletingCommentId === String(c.id_komentar || c.id)}
                                className="text-neutral-400 hover:text-[#D6001C] transition-colors cursor-pointer opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
                                title="Hapus komentar"
                            >
                                <Trash2 className="w-3.5 h-3.5" />
                            </button>
                        )}
                    </div>
                </div>
            </div>
        );
    };

    const renderCommentThread = () => {
        if (activeCommentsList.length === 0) {
            return (
                <div className="text-center py-10">
                    <p className="text-neutral-500 text-[13px]">
                        Belum ada komentar untuk karya ini. Jadilah yang pertama memberikan masukan.
                    </p>
                </div>
            );
        }
        const { rootComments, unparentedReplies } = groupComments(activeCommentsList);
        return (
            <div className="space-y-3">
                {rootComments.map((item) => (
                    <div key={item.parent.id || item.parent.id_komentar} className="space-y-1.5">
                        {renderCommentItem(item.parent, false)}
                        {item.replies.length > 0 && (() => {
                            const parentKey = String(item.parent.id || item.parent.id_komentar);
                            const isExpanded = Boolean(expandedThreads[parentKey]);
                            return (
                                <div className="ml-6 sm:ml-8 pl-2.5 sm:pl-3 border-l-2 border-neutral-200/90 space-y-1.5 mt-1">
                                    <button
                                        type="button"
                                        onClick={() => onToggleThread(parentKey)}
                                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-500 hover:text-neutral-900 transition-colors py-0.5 cursor-pointer select-none"
                                    >
                                        <span className="w-3.5 h-[1.5px] bg-neutral-300 inline-block" />
                                        {isExpanded ? (
                                            <>
                                                <ChevronUp className="w-3 h-3 text-neutral-400" />
                                                <span>Sembunyikan balasan</span>
                                            </>
                                        ) : (
                                            <>
                                                <ChevronDown className="w-3 h-3 text-neutral-400" />
                                                <span>Lihat {item.replies.length} balasan</span>
                                            </>
                                        )}
                                    </button>
                                    {isExpanded && (
                                        <div className="space-y-1.5 pt-0.5 animate-in fade-in duration-150">
                                            {item.replies.map((reply) => renderCommentItem(reply, true))}
                                        </div>
                                    )}
                                </div>
                            );
                        })()}
                    </div>
                ))}
                {unparentedReplies.map((reply) => (
                    <div key={reply.id || reply.id_komentar} className="ml-6 sm:ml-8 pl-2.5 sm:pl-3 border-l-2 border-neutral-200/90">
                        {renderCommentItem(reply, true)}
                    </div>
                ))}
            </div>
        );
    };

    const commentPlaceholder = replyingTo
        ? `Tulis balasan untuk @${replyingTo.author}...`
        : isIndustryMentor
        ? 'Tulis evaluasi teknis industri...'
        : isInternalMentor
        ? 'Tulis arahan pengajar...'
        : 'Tambahkan komentar...';

    return (
        <>
            {/* A. Mobile View (< sm): Static Backdrop + Fixed-Height Sheet + Keyboard-Pinned Input */}
            <div className="sm:hidden fixed inset-0 z-50">
                {/* Backdrop statis */}
                <div
                    className="fixed inset-0 z-0 bg-black/60 touch-none cursor-pointer"
                    onClick={onClose}
                />

                {/* Modal Sheet dengan Tinggi & Posisi Atas Tetap (Tidak Ikut Bergerak) */}
                <div
                    ref={mobileSheetCardRef}
                    className="fixed inset-x-0 z-10 w-full bg-white rounded-t-3xl flex flex-col overflow-hidden shadow-2xl transform-gpu overscroll-none"
                    style={{ top: '14vh', height: '86vh' }}
                    onClick={(e) => e.stopPropagation()}
                >
                    {/* Drag Handle Bar */}
                    <div className="w-10 h-1 bg-neutral-300 rounded-full mx-auto my-2 shrink-0" />

                    {/* Sheet Header (Pinned Top - ala Instagram) */}
                    <div className="flex items-center justify-between px-4 pb-2.5 pt-0.5 border-b border-neutral-100 shrink-0">
                        <div className="flex items-center gap-2 min-w-0">
                            <h3 className="text-sm font-bold text-neutral-900">
                                Komentar
                            </h3>
                            <span className="text-xs font-mono font-semibold text-neutral-500">
                                {activeCommentsList.length}
                            </span>
                        </div>

                        <button
                            type="button"
                            onClick={onClose}
                            className="w-9 h-9 rounded-full hover:bg-neutral-100 text-neutral-500 hover:text-neutral-900 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                            title="Tutup komentar"
                        >
                            <X className="w-4.5 h-4.5" />
                        </button>
                    </div>

                    {/* Scrollable Caption + Comments Thread (Hanya area ini yang scrollable) */}
                    <div
                        ref={mobileScrollRef}
                        className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 space-y-3"
                        style={{ paddingBottom: '80px' }}
                    >
                        {/* Caption Karya Pembuat (seperti caption post di atas komentar Instagram) */}
                        <div className="flex items-start gap-2.5 pb-3 border-b border-neutral-100">
                            {activeAuthorProfileHref ? (
                                <Link
                                    href={activeAuthorProfileHref}
                                    onClick={() => onClose()}
                                    className="w-8 h-8 rounded-full overflow-hidden bg-neutral-100 relative shrink-0 mt-0.5 ring-1 ring-neutral-200 hover:opacity-85 transition-opacity"
                                >
                                    <Image
                                        src={activeAuthorAvatarUrl}
                                        alt={project.student}
                                        fill
                                        unoptimized={shouldBypassImageOptimization(activeAuthorAvatarUrl)}
                                        className="object-cover"
                                    />
                                </Link>
                            ) : (
                                <div className="w-8 h-8 rounded-full overflow-hidden bg-neutral-100 relative shrink-0 mt-0.5 ring-1 ring-neutral-200">
                                    <Image
                                        src={activeAuthorAvatarUrl}
                                        alt={project.student}
                                        fill
                                        unoptimized={shouldBypassImageOptimization(activeAuthorAvatarUrl)}
                                        className="object-cover"
                                    />
                                </div>
                            )}
                            <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                    {activeAuthorProfileHref ? (
                                        <Link
                                            href={activeAuthorProfileHref}
                                            onClick={() => onClose()}
                                            className="text-[13px] font-bold text-neutral-900 hover:text-[#D6001C] transition-colors"
                                        >
                                            {project.student}
                                        </Link>
                                    ) : (
                                        <span className="text-[13px] font-bold text-neutral-900">
                                            {project.student}
                                        </span>
                                    )}
                                    <span className="text-[11px] font-mono text-neutral-500">
                                        {project.class}
                                    </span>
                                </div>
                                <p className="text-[13px] font-bold text-neutral-900 leading-snug">
                                    {project.title}
                                </p>
                                {project.description && (
                                    <p className="text-[13px] text-neutral-700 leading-relaxed whitespace-pre-line">
                                        {project.description}
                                    </p>
                                )}
                                {project.tags && project.tags.length > 0 && (
                                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                                        {project.tags.map((tag) => (
                                            <span key={tag} className="text-xs font-mono text-neutral-500">
                                                #{tag}
                                            </span>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>

                        {renderCommentThread()}
                    </div>
                </div>

                {/* Section Input Komentar Fixed Terpisah: Hanya bagian ini yang naik di atas keyboard */}
                <div
                    ref={mobileInputOverlayRef}
                    className="fixed inset-x-0 top-0 z-20 flex flex-col justify-end pointer-events-none"
                    style={{ height: '100dvh' }}
                >
                    <div
                        ref={mobileInputBarRef}
                        className="pointer-events-auto border-t border-neutral-200/80 bg-white px-3 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgba(0,0,0,0.06)]"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {replyingTo && (
                            <div className="flex items-center justify-between bg-neutral-100 px-3 py-1.5 rounded-lg mb-2 text-xs text-neutral-600 animate-in fade-in duration-150">
                                <div className="flex items-center gap-1.5 truncate">
                                    <CornerDownRight className="w-3.5 h-3.5 text-neutral-400" />
                                    <span>Membalas <strong className="text-neutral-900">@{replyingTo.author}</strong></span>
                                </div>
                                <button
                                    type="button"
                                    onClick={onCancelReply}
                                    className="text-neutral-400 hover:text-neutral-800 transition-colors p-0.5 cursor-pointer"
                                    title="Batal membalas"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>
                            </div>
                        )}

                        <form onSubmit={onAddComment} className="flex items-center gap-2">
                            <div className="w-8 h-8 rounded-full overflow-hidden bg-neutral-200 relative shrink-0">
                                <Image
                                    src={currentUserAvatarUrl}
                                    alt="Profil"
                                    fill
                                    unoptimized={shouldBypassImageOptimization(currentUserAvatarUrl)}
                                    className="object-cover"
                                />
                            </div>

                            <input
                                ref={mobileInputRef}
                                type="text"
                                placeholder={commentPlaceholder}
                                value={newComment}
                                onFocus={pumpViewportSync}
                                onBlur={pumpViewportSync}
                                onChange={(e) => setNewComment(e.target.value)}
                                className="flex-1 bg-white border border-neutral-200 rounded-full px-3.5 py-2 text-base text-neutral-900 placeholder-neutral-400 focus:outline-none focus:border-[#D6001C] transition-colors"
                            />

                            <button
                                type="submit"
                                disabled={isSubmittingComment || !newComment.trim()}
                                className="text-[13px] font-bold text-[#D6001C] hover:text-[#A30015] disabled:opacity-30 disabled:hover:text-[#D6001C] transition-colors px-2.5 py-1.5 cursor-pointer shrink-0"
                            >
                                {isSubmittingComment ? (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                    'Kirim'
                                )}
                            </button>
                        </form>
                    </div>
                </div>
            </div>

            {/* B. Desktop View (>= sm): Instagram Desktop 2-Column Split Modal */}
            <div className="hidden sm:flex fixed inset-0 z-50 items-center justify-center p-4 lg:p-6 animate-in fade-in duration-200">
                {/* Dark Backdrop */}
                <div
                    className="fixed inset-0 bg-black/75 backdrop-blur-xs cursor-pointer"
                    onClick={onClose}
                />

                {/* Split Modal Container */}
                <div
                    className="relative z-10 w-full max-w-5xl lg:max-w-6xl h-[86vh] max-h-[780px] bg-white rounded-3xl shadow-2xl overflow-hidden flex flex-row border border-neutral-200/90 animate-in zoom-in-95 duration-200"
                    onClick={(e) => e.stopPropagation()}
                >
                    {/* Left Column: Media Canvas (60%) */}
                    <div className="w-[58%] lg:w-[62%] bg-neutral-950 relative flex items-center justify-center overflow-hidden select-none group">
                        {activeModalImgUrl ? (
                            <div
                                className="relative w-full h-full flex items-center justify-center cursor-pointer"
                                onClick={() => onDoubleTapLike(project.id)}
                            >
                                <Image
                                    src={activeModalImgUrl}
                                    alt={project.title}
                                    fill
                                    unoptimized={shouldBypassImageOptimization(activeModalImgUrl)}
                                    className="object-contain"
                                    sizes="(max-width: 1200px) 60vw, 800px"
                                />

                                {/* Zoom / Lightbox Trigger */}
                                <button
                                    type="button"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        onOpenLightbox({ url: activeModalImgUrl, title: project.title });
                                    }}
                                    className="absolute top-4 left-4 p-2 rounded-full bg-black/60 hover:bg-black/80 text-white backdrop-blur-xs border border-white/10 transition-transform active:scale-90 cursor-pointer z-20"
                                    title="Perbesar gambar"
                                >
                                    <Maximize2 className="w-4 h-4" />
                                </button>

                                {/* Double Tap Floating Heart */}
                                {heartPopId === activeIdStr && (
                                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-30 animate-in zoom-in-50 fade-in duration-200">
                                        <div className="w-20 h-20 rounded-full bg-white/20 backdrop-blur-xs flex items-center justify-center shadow-xl">
                                            <Heart className="w-12 h-12 text-white fill-white drop-shadow-md" />
                                        </div>
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div className="w-full h-full flex flex-col items-center justify-center text-neutral-500 gap-2 p-6 text-center">
                                <Layers className="w-12 h-12 text-neutral-600" />
                                <span className="text-xs font-mono text-neutral-400">Dokumentasi Karya Siswa</span>
                            </div>
                        )}

                        {/* Bottom Floating Bar on Media: Technical Links & Subject */}
                        <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-4 flex items-center justify-between gap-3 z-20">
                            <div className="flex flex-wrap items-center gap-2">
                                {getSafeExternalUrl(activePrimaryLink) && (
                                    <a
                                        href={getSafeExternalUrl(activePrimaryLink)!}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1.5 h-7 px-3 bg-[#D6001C] hover:bg-[#A30015] active:scale-95 text-white text-xs font-semibold rounded-full shadow-2xs transition-all"
                                    >
                                        {activeIsDriveOrDoc ? <FileText className="w-3.5 h-3.5" /> : <ExternalLink className="w-3.5 h-3.5" />}
                                        <span>{activeIsDriveOrDoc ? 'Dokumen' : 'Live Demo'}</span>
                                    </a>
                                )}
                                {getSafeExternalUrl(activeGithubLink) && (
                                    <a
                                        href={getSafeExternalUrl(activeGithubLink)!}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1.5 h-7 px-3 bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-semibold rounded-full border border-neutral-700 transition-all"
                                    >
                                        <Github className="w-3.5 h-3.5" />
                                        <span>GitHub</span>
                                    </a>
                                )}
                                {getSafeExternalUrl(activeFigmaLink) && (
                                    <a
                                        href={getSafeExternalUrl(activeFigmaLink)!}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1.5 h-7 px-3 bg-white/90 hover:bg-white text-neutral-800 text-xs font-semibold rounded-full transition-all"
                                    >
                                        <Figma className="w-3.5 h-3.5" />
                                        <span>Figma</span>
                                    </a>
                                )}
                            </div>

                            {project.subject && (
                                <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-white/20 backdrop-blur-xs text-white border border-white/20">
                                    {project.subject}
                                </span>
                            )}
                        </div>
                    </div>

                    {/* Right Column: Review & Comments Sidebar (40%) */}
                    <div className="w-[42%] lg:w-[38%] bg-white flex flex-col h-full border-l border-neutral-200/90">
                        {/* Header: Student Info & Close Button */}
                        <div className="p-4 border-b border-neutral-100 flex items-center justify-between gap-3 shrink-0">
                            {activeAuthorProfileHref ? (
                                <Link
                                    href={activeAuthorProfileHref}
                                    onClick={() => onClose()}
                                    className="flex items-center gap-2.5 min-w-0 group/modalauthor"
                                >
                                    <div className="w-9 h-9 rounded-full overflow-hidden bg-neutral-100 relative shrink-0 ring-1 ring-neutral-200">
                                        <Image
                                            src={activeAuthorAvatarUrl}
                                            alt={project.student}
                                            fill
                                            unoptimized={shouldBypassImageOptimization(activeAuthorAvatarUrl)}
                                            className="object-cover"
                                        />
                                    </div>
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-1.5">
                                            <span className="font-bold text-neutral-900 group-hover/modalauthor:text-[#D6001C] transition-colors text-[13px] truncate">
                                                {project.student}
                                            </span>
                                            {activeAuthorIsCreator && (
                                                <span className="px-1.5 py-0.5 rounded-full text-[11px] font-semibold bg-white border border-red-300 text-[#D6001C]">
                                                    Anda
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-xs text-neutral-500 font-mono truncate">
                                            {project.class} • SMK Telkom Sidoarjo
                                        </p>
                                    </div>
                                </Link>
                            ) : (
                                <div className="flex items-center gap-2.5 min-w-0">
                                    <div className="w-9 h-9 rounded-full overflow-hidden bg-neutral-100 relative shrink-0 ring-1 ring-neutral-200">
                                        <Image
                                            src={activeAuthorAvatarUrl}
                                            alt={project.student}
                                            fill
                                            unoptimized={shouldBypassImageOptimization(activeAuthorAvatarUrl)}
                                            className="object-cover"
                                        />
                                    </div>
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-1.5">
                                            <span className="font-bold text-neutral-900 text-[13px] truncate">
                                                {project.student}
                                            </span>
                                            {activeAuthorIsCreator && (
                                                <span className="px-1.5 py-0.5 rounded-full text-[11px] font-semibold bg-white border border-red-300 text-[#D6001C]">
                                                    Anda
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-xs text-neutral-500 font-mono truncate">
                                            {project.class} • SMK Telkom Sidoarjo
                                        </p>
                                    </div>
                                </div>
                            )}

                            <button
                                type="button"
                                onClick={onClose}
                                className="w-8 h-8 rounded-full hover:bg-neutral-100 text-neutral-500 hover:text-neutral-900 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                                title="Tutup dialog"
                            >
                                <X className="w-4.5 h-4.5" />
                            </button>
                        </div>

                        {/* Scrollable Body: Description + Comments Thread */}
                        <div
                            ref={desktopScrollRef}
                            className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 space-y-4"
                        >
                            {/* Project Header Info */}
                            <div className="space-y-1.5 pb-3 border-b border-neutral-100">
                                <h3 className="font-bold text-neutral-900 text-base leading-snug">
                                    {project.title}
                                </h3>
                                {project.description && (
                                    <p className="text-[13px] text-neutral-600 leading-relaxed whitespace-pre-line">
                                        {project.description}
                                    </p>
                                )}
                                {project.tags && project.tags.length > 0 && (
                                    <div className="flex flex-wrap gap-1.5 pt-1">
                                        {project.tags.map((tag) => (
                                            <span key={tag} className="text-xs font-mono text-neutral-500">
                                                #{tag}
                                            </span>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* Comments & Review Thread */}
                            {renderCommentThread()}
                        </div>

                        {/* Sticky Footer: Action Bar + Comment Form */}
                        <div className="p-3.5 border-t border-neutral-100 bg-white shrink-0 space-y-2.5">
                            {/* Actions Row */}
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                    <button
                                        type="button"
                                        onClick={() => onToggleLike(project.id)}
                                        className="text-neutral-800 hover:text-[#D6001C] transition-transform active:scale-75 cursor-pointer"
                                        title="Sukai karya"
                                    >
                                        <Heart
                                            className={clsx(
                                                'w-5 h-5 transition-colors',
                                                activeIsLiked ? 'fill-[#D6001C] text-[#D6001C]' : 'text-neutral-800'
                                            )}
                                        />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            desktopInputRef.current?.focus();
                                        }}
                                        className="text-neutral-800 hover:text-neutral-900 transition-transform active:scale-75 cursor-pointer flex items-center gap-1"
                                        title="Beri komentar"
                                    >
                                        <MessageCircle className="w-5 h-5" />
                                        {activeCommentsList.length > 0 && (
                                            <span className="text-xs font-mono font-semibold text-neutral-700">
                                                {activeCommentsList.length}
                                            </span>
                                        )}
                                    </button>
                                </div>

                                <div className="inline-flex items-center gap-1 text-xs font-mono text-neutral-400">
                                    <Eye className="w-3.5 h-3.5" />
                                    <span>{project.views || 0} tayangan</span>
                                </div>
                            </div>

                            {/* Likes count & Date */}
                            <div className="space-y-0.5">
                                <p className="text-[13px] font-bold text-neutral-900">
                                    {activeLikesCount > 0 ? `${activeLikesCount} suka` : 'Belum ada suka'}
                                </p>
                                {project.createdAt && (
                                    <p className="text-[11px] text-neutral-400 font-mono">
                                        {formatPublishDate(project.createdAt)}
                                    </p>
                                )}
                            </div>

                            {/* Replying Banner */}
                            {replyingTo && (
                                <div className="flex items-center justify-between bg-neutral-100 px-3 py-1.5 rounded-lg text-xs text-neutral-600 animate-in fade-in duration-150">
                                    <div className="flex items-center gap-1.5 truncate">
                                        <CornerDownRight className="w-3.5 h-3.5 text-neutral-400" />
                                        <span>Membalas <strong className="text-neutral-900">@{replyingTo.author}</strong></span>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={onCancelReply}
                                        className="text-neutral-400 hover:text-neutral-800 transition-colors p-0.5 cursor-pointer"
                                        title="Batal membalas"
                                    >
                                        <X className="w-3.5 h-3.5" />
                                    </button>
                                </div>
                            )}

                            {/* Comment Input */}
                            <form onSubmit={onAddComment} className="flex items-center gap-2 pt-1 border-t border-neutral-100">
                                <div className="w-7 h-7 rounded-full overflow-hidden bg-neutral-200 relative shrink-0">
                                    <Image
                                        src={currentUserAvatarUrl}
                                        alt="Profil"
                                        fill
                                        unoptimized={shouldBypassImageOptimization(currentUserAvatarUrl)}
                                        className="object-cover"
                                    />
                                </div>
                                <input
                                    ref={desktopInputRef}
                                    type="text"
                                    placeholder={commentPlaceholder}
                                    value={newComment}
                                    onChange={(e) => setNewComment(e.target.value)}
                                    className="flex-1 bg-white border border-neutral-200 rounded-full px-3.5 py-2 text-[13px] text-neutral-900 placeholder-neutral-400 focus:outline-none focus:border-[#D6001C] transition-colors"
                                />
                                <button
                                    type="submit"
                                    disabled={isSubmittingComment || !newComment.trim()}
                                    className="text-[13px] font-bold text-[#D6001C] hover:text-[#A30015] disabled:opacity-30 disabled:hover:text-[#D6001C] transition-colors px-2.5 py-1 cursor-pointer shrink-0"
                                >
                                    {isSubmittingComment ? (
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                    ) : (
                                        'Kirim'
                                    )}
                                </button>
                            </form>
                        </div>
                    </div>
                </div>
            </div>
        </>
    );
}
