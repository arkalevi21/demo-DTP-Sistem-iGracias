'use client';

import React, { RefObject, useEffect, useRef } from 'react';
import clsx from 'clsx';
import {
    CheckCircle2,
    ChevronDown,
    ChevronUp,
    CornerDownRight,
    ExternalLink,
    Figma,
    FileText,
    Github,
    Heart,
    Loader2,
    Maximize2,
    MessageCircle,
    Trash2,
    X,
} from 'lucide-react';
import { AppUserDTO, PortfolioMediaItem, Project, ProjectComment } from '@/types';
import { formatRelativeUploadTime } from '@/utils/dateHelpers';
import { getSafeImageUrl } from '@/utils/imageHelper';
import { getSafeExternalUrl } from '@/utils/urlHelper';
import { SafeAvatar } from '@/components/ui/SafeAvatar';
import { MediaCarousel } from './MediaCarousel';

export interface ReplyTarget {
    id: string;
    author: string;
    username?: string;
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
    const rootMap = new Map<string, { parent: ProjectComment; replies: ProjectComment[] }>();
    const idToRootKey = new Map<string, string>();
    const unparentedReplies: ProjectComment[] = [];

    for (const c of list) {
        const cid = String(c.id_komentar || c.id);
        const parentId = c.parentId ? String(c.parentId) : null;

        if (parentId) {
            const rootKey = idToRootKey.get(parentId) || parentId;
            const targetBucket = rootMap.get(rootKey);
            if (targetBucket) {
                targetBucket.replies.push(c);
                idToRootKey.set(cid, rootKey);
                continue;
            }
        }

        if (c.text.startsWith('@')) {
            const afterAt = c.text.slice(1).toLowerCase();
            const exactMultiWordParent = rootComments.find((rc) => {
                const fullAuthor = rc.parent.author.trim().toLowerCase();
                const parentUname = (rc.parent.authorUsername || '').trim().toLowerCase();
                if ((fullAuthor && (afterAt === fullAuthor || afterAt.startsWith(`${fullAuthor} `))) ||
                    (parentUname && (afterAt === parentUname || afterAt.startsWith(`${parentUname} `)))) {
                    return true;
                }
                return rc.replies.some((r) => {
                    const replyAuthor = r.author.trim().toLowerCase();
                    const replyUname = (r.authorUsername || '').trim().toLowerCase();
                    return (replyAuthor && (afterAt === replyAuthor || afterAt.startsWith(`${replyAuthor} `))) ||
                        (replyUname && (afterAt === replyUname || afterAt.startsWith(`${replyUname} `)));
                });
            });

            if (exactMultiWordParent) {
                exactMultiWordParent.replies.push(c);
                const rKey = String(exactMultiWordParent.parent.id_komentar || exactMultiWordParent.parent.id);
                idToRootKey.set(cid, rKey);
                continue;
            }

            const mentionMatch = c.text.match(/^@([^\s]+)/);
            if (mentionMatch) {
                const mentionedName = mentionMatch[1].toLowerCase().replace(/[^a-z0-9]/g, '');
                const parent = rootComments.find((rc) => {
                    const parentName = rc.parent.author.toLowerCase().replace(/[^a-z0-9]/g, '');
                    const parentUname = (rc.parent.authorUsername || '').toLowerCase().replace(/[^a-z0-9]/g, '');
                    const hasMatchingReply = rc.replies.some((r) => {
                        const rn = r.author.toLowerCase().replace(/[^a-z0-9]/g, '');
                        const ru = (r.authorUsername || '').toLowerCase().replace(/[^a-z0-9]/g, '');
                        return rn.includes(mentionedName) || (ru && ru === mentionedName);
                    });
                    return (
                        (parentName && (parentName.includes(mentionedName) || mentionedName.includes(parentName))) ||
                        (parentUname && parentUname === mentionedName) ||
                        hasMatchingReply
                    );
                });

                if (parent) {
                    parent.replies.push(c);
                    const rKey = String(parent.parent.id_komentar || parent.parent.id);
                    idToRootKey.set(cid, rKey);
                } else {
                    unparentedReplies.push(c);
                }
                continue;
            }
        }

        const bucket = { parent: c, replies: [] as ProjectComment[] };
        rootComments.push(bucket);
        rootMap.set(cid, bucket);
        idToRootKey.set(cid, cid);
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
    moderatingId?: string | null;
    onModerateProject?: (project: Project, decision: 'approved' | 'rejected') => void;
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
    onNavigateProfile: (href: string) => void;
    onDoubleTapLike: (projectId: string | number) => void;
    onToggleLike: (projectId: string | number) => void;
    onOpenLightbox: (img: { url: string; title: string }) => void;
    onToggleThread: (parentKey: string) => void;
    onStartReply: (comment: ProjectComment) => void;
    onCancelReply: () => void;
    onDeleteComment: (commentId: string) => void;
    onAddComment: (e: React.FormEvent) => void;
}

export function GalleryCommentsModal({
    project,
    currentUser,
    currentUserId,
    isAdmin,
    isIndustryMentor,
    isInternalMentor,
    moderatingId = null,
    onModerateProject,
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
    onNavigateProfile,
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

            sheetCard.style.top = `${fixedTopPx}px`;
            sheetCard.style.height = `${fixedCardHeightPx}px`;
            if (!isEntering) {
                sheetCard.style.transform = offsetTop > 0 ? `translate3d(0, ${offsetTop}px, 0)` : '';
                inputWrap.style.transform = offsetTop > 0 ? `translate3d(0, ${offsetTop}px, 0)` : '';
            }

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
    /* eslint-disable-next-line react-hooks/exhaustive-deps */
    }, [projectId]);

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
    const modalMediaItems: PortfolioMediaItem[] =
        project.media && project.media.length > 0
            ? project.media
            : activeModalImgUrl
            ? [{ type: 'image', url: activeModalImgUrl }]
            : [];
    const firstModalIsImage = modalMediaItems[0]?.type === 'image';
    const activeAuthorIsCreator = isOwner(project);
    const activeAuthorProfileHref = project.studentId
        ? activeAuthorIsCreator
            ? '/portfolio'
            : `/portfolio/${project.studentId}`
        : null;
    const currentUserAvatarSrc = currentUser?.foto_profil || currentUser?.avatar;
    const currentUserAvatarName = currentUser?.nama_lengkap || currentUser?.name || 'User';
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
            : 'Guru Internal';

        const isOwnComment =
            currentUser &&
            ((c.userId && String(c.userId) === currentUserId) ||
                String(c.author).toLowerCase() ===
                    String(currentUser.nama_lengkap || currentUser.name || '').toLowerCase());
        const canDelete = isOwnComment || isAdmin;

        const mentionMatch = c.text.match(/^@([^\s]+)/);
        const mentionedUser = mentionMatch ? mentionMatch[1] : null;
        const textWithoutMention = mentionedUser ? c.text.slice(mentionedUser.length + 1).trim() : c.text;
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
                    <button
                        type="button"
                        onClick={() => onNavigateProfile(commentProfileHref)}
                        className={clsx(
                            'rounded-full overflow-hidden bg-neutral-100 relative shrink-0 mt-0.5 border border-neutral-200 hover:opacity-85 transition-opacity cursor-pointer',
                            isReply ? 'w-6 h-6' : 'w-7 h-7'
                        )}
                        title={`Lihat profil ${c.author}`}
                    >
                        <SafeAvatar src={c.avatar} name={c.author} sizes="32px" />
                    </button>
                ) : (
                    <div
                        className={clsx(
                            'rounded-full overflow-hidden bg-neutral-100 relative shrink-0 mt-0.5 border border-neutral-200',
                            isReply ? 'w-6 h-6' : 'w-7 h-7'
                        )}
                    >
                        <SafeAvatar src={c.avatar} name={c.author} sizes="32px" />
                    </div>
                )}

                <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                        {commentProfileHref ? (
                            <button
                                type="button"
                                onClick={() => onNavigateProfile(commentProfileHref)}
                                className="font-bold text-neutral-900 hover:text-[#D6001C] transition-colors cursor-pointer text-left"
                            >
                                {c.author}
                            </button>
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
                                className={clsx(
                                    'text-neutral-400 hover:text-[#D6001C] transition-colors cursor-pointer inline-flex items-center gap-1',
                                    isAdmin && !isOwnComment ? 'opacity-100' : 'opacity-100 sm:opacity-0 sm:group-hover:opacity-100'
                                )}
                                title="Hapus komentar"
                            >
                                <Trash2 className="w-3.5 h-3.5" />
                                {isAdmin && !isOwnComment && <span className="text-[11px] font-medium">Hapus</span>}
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
                        Belum ada komentar.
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
        ? `Tulis balasan untuk @${replyingTo.username || replyingTo.author}...`
        : isIndustryMentor
        ? 'Tulis evaluasi teknis industri...'
        : isInternalMentor
        ? 'Tulis arahan pengajar...'
        : 'Tambahkan komentar...';

    return (
        <>
            <div className="sm:hidden fixed inset-0 z-50">
                <div
                    className="fixed inset-0 z-0 bg-black/60 touch-none cursor-pointer"
                    onClick={onClose}
                />

                <div
                    ref={mobileSheetCardRef}
                    className="fixed inset-x-0 z-10 w-full bg-white rounded-t-2xl flex flex-col overflow-hidden shadow-2xl transform-gpu overscroll-none"
                    style={{ top: '14vh', height: '86vh' }}
                    onClick={(e) => e.stopPropagation()}
                >
                    <div className="flex items-center justify-between px-4 py-2.5 border-b border-neutral-100 shrink-0">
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

                    <div
                        ref={mobileScrollRef}
                        className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden touch-pan-y overscroll-contain overscroll-x-none p-4 space-y-3"
                        style={{ paddingBottom: !project.status || project.status === 'approved' ? '80px' : '24px' }}
                    >
                        <div className="pb-3 border-b border-neutral-100 space-y-1.5">
                            {activeAuthorProfileHref ? (
                                <button
                                    type="button"
                                    onClick={() => onNavigateProfile(activeAuthorProfileHref)}
                                    className="flex items-center gap-2.5 text-left w-full group/mobileauthor cursor-pointer"
                                    title={`Lihat portofolio ${project.student}`}
                                >
                                    <div className="w-8 h-8 rounded-full overflow-hidden bg-neutral-100 relative shrink-0 ring-1 ring-neutral-200">
                                        <SafeAvatar src={project.studentAvatar} name={project.student} sizes="32px" />
                                    </div>
                                    <div className="min-w-0 flex-1 flex items-center gap-1.5 flex-wrap">
                                        <span className="text-[13px] font-bold text-neutral-900 group-hover/mobileauthor:text-[#D6001C] transition-colors">
                                            {project.student}
                                        </span>
                                        <span className="text-[11px] font-mono text-neutral-500">
                                            {project.class}
                                        </span>
                                    </div>
                                </button>
                            ) : (
                                <div className="flex items-center gap-2.5">
                                    <div className="w-8 h-8 rounded-full overflow-hidden bg-neutral-100 relative shrink-0 ring-1 ring-neutral-200">
                                        <SafeAvatar src={project.studentAvatar} name={project.student} sizes="32px" />
                                    </div>
                                    <div className="min-w-0 flex-1 flex items-center gap-1.5 flex-wrap">
                                        <span className="text-[13px] font-bold text-neutral-900">
                                            {project.student}
                                        </span>
                                        <span className="text-[11px] font-mono text-neutral-500">
                                            {project.class}
                                        </span>
                                    </div>
                                </div>
                            )}
                            <div className="pl-10.5 space-y-1">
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

                {(!project.status || project.status === 'approved') && (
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
                                        <span>Membalas <strong className="text-neutral-900">@{replyingTo.username || replyingTo.author}</strong></span>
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

                            <form onSubmit={onAddComment} noValidate className="flex items-center gap-2">
                                <div className="w-8 h-8 rounded-full overflow-hidden bg-neutral-200 relative shrink-0">
                                    <SafeAvatar src={currentUserAvatarSrc} name={currentUserAvatarName} alt="Profil" sizes="32px" />
                                </div>

                                <input
                                    ref={mobileInputRef}
                                    type="text"
                                    maxLength={500}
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
                )}
            </div>

            <div className="hidden sm:flex fixed inset-0 z-50 items-center justify-center p-4 lg:p-6 animate-in fade-in duration-200">
                <div
                    className="fixed inset-0 bg-black/75 backdrop-blur-xs cursor-pointer"
                    onClick={onClose}
                />

                <div
                    className="relative z-10 w-full max-w-5xl lg:max-w-6xl h-[86vh] max-h-[780px] bg-white rounded-3xl shadow-2xl overflow-hidden flex flex-row border border-neutral-200/90 animate-in zoom-in-95 duration-200"
                    onClick={(e) => e.stopPropagation()}
                >
                    <div className="w-[58%] lg:w-[62%] bg-neutral-950 relative flex items-center justify-center overflow-hidden select-none group">
                        <MediaCarousel
                            items={modalMediaItems}
                            title={project.title}
                            aspectClass="w-full h-full"
                            objectFit="contain"
                            onDoubleTapLike={!project.status || project.status === 'approved' ? () => onDoubleTapLike(project.id) : undefined}
                            overlayTopRight={
                                firstModalIsImage && activeModalImgUrl ? (
                                    <button
                                        type="button"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            onOpenLightbox({ url: activeModalImgUrl, title: project.title });
                                        }}
                                        className="absolute top-3 right-3 z-20 p-2 rounded-full bg-black/60 hover:bg-black/80 text-white backdrop-blur-xs border border-white/10 transition-transform active:scale-90 cursor-pointer"
                                        title="Perbesar gambar"
                                    >
                                        <Maximize2 className="w-4 h-4" />
                                    </button>
                                ) : null
                            }
                            overlayCenter={
                                heartPopId === activeIdStr ? (
                                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-30 animate-in zoom-in-50 fade-in duration-200">
                                        <Heart className="w-16 h-16 text-[#D6001C] fill-[#D6001C] drop-shadow-md" />
                                    </div>
                                ) : null
                            }
                        />
                    </div>

                    <div className="w-[42%] lg:w-[38%] bg-white flex flex-col h-full border-l border-neutral-200/90">
                        <div className="p-4 border-b border-neutral-100 flex items-center justify-between gap-3 shrink-0">
                            {activeAuthorProfileHref ? (
                                <button
                                    type="button"
                                    onClick={() => onNavigateProfile(activeAuthorProfileHref)}
                                    className="flex items-center gap-2.5 min-w-0 group/modalauthor text-left cursor-pointer"
                                    title={`Lihat portofolio ${project.student}`}
                                >
                                    <div className="w-9 h-9 rounded-full overflow-hidden bg-neutral-100 relative shrink-0 ring-1 ring-neutral-200">
                                        <SafeAvatar src={project.studentAvatar} name={project.student} sizes="36px" />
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
                                </button>
                            ) : (
                                <div className="flex items-center gap-2.5 min-w-0">
                                    <div className="w-9 h-9 rounded-full overflow-hidden bg-neutral-100 relative shrink-0 ring-1 ring-neutral-200">
                                        <SafeAvatar src={project.studentAvatar} name={project.student} sizes="36px" />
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

                        <div
                            ref={desktopScrollRef}
                            className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 space-y-4"
                        >
                            {isAdmin && project.status && (
                                <div className="p-3 rounded-xl border border-neutral-200 bg-white space-y-2">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-neutral-900">
                                            <span
                                                className={clsx(
                                                    'w-2 h-2 rounded-full shrink-0',
                                                    project.status === 'approved'
                                                        ? 'bg-emerald-600'
                                                        : project.status === 'pending'
                                                        ? 'bg-amber-500'
                                                        : 'bg-[#D6001C]'
                                                )}
                                            />
                                            <span>
                                                {project.status === 'approved'
                                                    ? 'Disetujui & Tayang'
                                                    : project.status === 'pending'
                                                    ? 'Menunggu Persetujuan Admin'
                                                    : 'Ditolak Admin'}
                                            </span>
                                        </span>
                                        {onModerateProject && (
                                            <div className="flex items-center gap-1.5">
                                                {project.status !== 'approved' && (
                                                    <button
                                                        type="button"
                                                        disabled={moderatingId === activeIdStr}
                                                        onClick={() => onModerateProject(project, 'approved')}
                                                        className="h-7 px-2.5 rounded-lg bg-neutral-900 hover:bg-black text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                                                    >
                                                        Setujui
                                                    </button>
                                                )}
                                                {project.status !== 'rejected' && (
                                                    <button
                                                        type="button"
                                                        disabled={moderatingId === activeIdStr}
                                                        onClick={() => onModerateProject(project, 'rejected')}
                                                        className="h-7 px-2.5 rounded-lg border border-neutral-300 bg-white hover:border-[#D6001C] text-[#D6001C] text-[11px] font-bold cursor-pointer disabled:opacity-50"
                                                    >
                                                        Tolak
                                                    </button>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                    {project.catatanAdmin && (
                                        <p className="text-[11px] text-neutral-600 leading-snug">
                                            Catatan: {project.catatanAdmin}
                                        </p>
                                    )}
                                </div>
                            )}

                            <div className="space-y-1.5 pb-3 border-b border-neutral-100">
                                {project.subject && (
                                    <span className="inline-block px-2 py-0.5 rounded-md bg-neutral-100 border border-neutral-200 text-[11px] font-semibold text-neutral-700">
                                        {project.subject}
                                    </span>
                                )}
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
                                {(getSafeExternalUrl(activePrimaryLink) || getSafeExternalUrl(activeGithubLink) || getSafeExternalUrl(activeFigmaLink)) && (
                                    <div className="flex flex-wrap items-center gap-1.5 pt-2">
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
                                                className="inline-flex items-center gap-1.5 h-7 px-3 bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-semibold rounded-full transition-all"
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
                                                className="inline-flex items-center gap-1.5 h-7 px-3 bg-neutral-100 hover:bg-neutral-200 text-neutral-800 text-xs font-semibold rounded-full transition-all"
                                            >
                                                <Figma className="w-3.5 h-3.5" />
                                                <span>Figma</span>
                                            </a>
                                        )}
                                    </div>
                                )}
                            </div>

                            {renderCommentThread()}
                        </div>

                        <div className="p-3.5 border-t border-neutral-100 bg-white shrink-0 space-y-2.5">
                            {(!project.status || project.status === 'approved') ? (
                                <>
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
                                    </div>

                                    <div className="space-y-0.5">
                                        <p className="text-[13px] font-bold text-neutral-900">
                                            {activeLikesCount > 0 ? `${activeLikesCount} suka` : 'Belum ada suka'}
                                        </p>
                                        {project.createdAt && (
                                            <p className="text-[11px] text-neutral-400">
                                                {formatRelativeUploadTime(project.createdAt) || formatPublishDate(project.createdAt)}
                                            </p>
                                        )}
                                    </div>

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

                                    <form onSubmit={onAddComment} noValidate className="flex items-center gap-2 pt-1 border-t border-neutral-100">
                                        <div className="w-7 h-7 rounded-full overflow-hidden bg-neutral-200 relative shrink-0">
                                            <SafeAvatar src={currentUserAvatarSrc} name={currentUserAvatarName} alt="Profil" sizes="28px" />
                                        </div>
                                        <input
                                            ref={desktopInputRef}
                                            type="text"
                                            maxLength={500}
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
                                </>
                            ) : (
                                <p className="text-xs text-neutral-500">
                                    Suka dan komentar aktif setelah karya disetujui Admin.
                                </p>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </>
    );
}
