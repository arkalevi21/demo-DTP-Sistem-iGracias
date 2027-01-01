'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import clsx from 'clsx';
import {
    Check,
    ExternalLink,
    Figma,
    FileText,
    Github,
    Heart,
    Layers,
    Maximize2,
    MessageCircle,
    Play,
    X,
} from 'lucide-react';
import { PortfolioMediaItem, Project, ProjectComment } from '@/types';
import { formatRelativeUploadTime } from '@/utils/dateHelpers';
import { getSafeImageUrl, shouldBypassImageOptimization } from '@/utils/imageHelper';
import { getSafeExternalUrl } from '@/utils/urlHelper';
import { SafeAvatar } from '@/components/ui/SafeAvatar';
import { MediaCarousel } from './MediaCarousel';

const GALLERY_PAGE_SIZE = 12;
const DESCRIPTION_TRUNCATE_LIMIT = 95;

function getPreviewCaption(text: string): { preview: string; isTruncated: boolean } {
    const clean = text.trim();
    if (clean.length <= DESCRIPTION_TRUNCATE_LIMIT && !clean.includes('\n')) {
        return { preview: clean, isTruncated: false };
    }
    const singleLine = clean.replace(/\s+/g, ' ');
    if (singleLine.length <= DESCRIPTION_TRUNCATE_LIMIT) {
        return { preview: singleLine, isTruncated: false };
    }
    const slice = singleLine.slice(0, DESCRIPTION_TRUNCATE_LIMIT);
    const lastSpace = slice.lastIndexOf(' ');
    const cut = lastSpace > 60 ? slice.slice(0, lastSpace) : slice;
    return { preview: cut.trimEnd(), isTruncated: true };
}

interface GalleryFeedGridProps {
    filteredProjects: Project[];
    likedProjects: Record<string, boolean>;
    projectLikes: Record<string, number>;
    projectComments: Record<string, ProjectComment[]>;
    heartPopId: string | null;
    isAdmin?: boolean;
    moderatingId?: string | null;
    isOwner: (project: Project) => boolean;
    onDoubleTapLike: (projectId: string | number) => void;
    onToggleLike: (projectId: string | number) => void;
    onOpenCommentsModal: (project: Project) => void;
    onOpenLightbox: (img: { url: string; title: string }) => void;
    onModerateProject?: (project: Project, decision: 'approved' | 'rejected') => void;
}

export function GalleryFeedGrid({
    filteredProjects,
    likedProjects,
    projectLikes,
    projectComments,
    heartPopId,
    isAdmin = false,
    moderatingId = null,
    isOwner,
    onDoubleTapLike,
    onToggleLike,
    onOpenCommentsModal,
    onOpenLightbox,
    onModerateProject,
}: GalleryFeedGridProps) {
    const filterKey = `${filteredProjects.length}:${filteredProjects[0]?.id || ''}`;
    const [pagination, setPagination] = useState<{ key: string; limit: number }>({
        key: '',
        limit: GALLERY_PAGE_SIZE,
    });
    const [expandedDescIds, setExpandedDescIds] = useState<Record<string, boolean>>({});
    const visibleLimit = pagination.key === filterKey ? pagination.limit : GALLERY_PAGE_SIZE;
    const visibleProjects = filteredProjects.slice(0, visibleLimit);
    const remainingProjects = Math.max(0, filteredProjects.length - visibleProjects.length);

    return (
        <>
            <div className="sm:hidden -mx-3.5 flex flex-col gap-0 divide-y divide-neutral-200/80 border-y border-neutral-200/80">
                {visibleProjects.map((project) => {
                    const idStr = String(project.id);
                    const isLiked = likedProjects[idStr] || false;
                    const currentLikes = projectLikes[idStr] ?? project.likes ?? 0;
                    const userIsCreator = isOwner(project);
                    const profileHref = project.studentId
                        ? userIsCreator
                            ? '/portfolio'
                            : `/portfolio/${project.studentId}`
                        : null;
                    const imgUrl = getSafeImageUrl(project.image);
                    const mediaItems: PortfolioMediaItem[] =
                        project.media && project.media.length > 0
                            ? project.media
                            : imgUrl
                            ? [{ type: 'image', url: imgUrl }]
                            : [];
                    const firstIsImage = mediaItems[0]?.type === 'image';
                    const isModBusy = moderatingId === idStr;
                    const commentsList = projectComments[idStr] || project.comments || [];
                    const primaryLink = project.links.demo || project.links.link_karya || '';
                    const isDriveOrDoc = /drive\.google\.com|docs\.google\.com|\.pdf$/i.test(primaryLink);
                    const githubLink =
                        project.links.github && project.links.github !== primaryLink
                            ? project.links.github
                            : null;
                    const figmaLink =
                        project.links.figma && project.links.figma !== primaryLink
                            ? project.links.figma
                            : null;
                    const uploadedLabel = formatRelativeUploadTime(project.createdAt);
                    const isDescExpanded = Boolean(expandedDescIds[idStr]);
                    const { preview: descPreview, isTruncated: isDescTruncated } = getPreviewCaption(
                        project.description || ''
                    );

                    return (
                        <article
                            key={project.id}
                            className="bg-white flex flex-col justify-between overflow-hidden pb-3.5"
                        >
                            <div>
                                <div className="px-3.5 py-2.5 flex items-center justify-between gap-2.5">
                                    {profileHref ? (
                                        <Link
                                            href={profileHref}
                                            className="flex items-center gap-2.5 min-w-0 group/author"
                                        >
                                            <div className="w-8 h-8 rounded-full overflow-hidden bg-neutral-100 relative shrink-0 ring-1 ring-neutral-200">
                                                <SafeAvatar src={project.studentAvatar} name={project.student} sizes="32px" />
                                            </div>
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-1.5 min-w-0">
                                                    <span className="font-bold text-neutral-900 group-hover/author:text-[#D6001C] transition-colors text-[13px] truncate">
                                                        {project.student}
                                                    </span>
                                                    {userIsCreator && (
                                                        <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-white border border-red-300 text-[#D6001C] shrink-0 whitespace-nowrap">
                                                            Anda
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="text-[11px] text-neutral-500 truncate">
                                                    {project.class}
                                                    {project.subject ? ` · ${project.subject}` : ''}
                                                </p>
                                            </div>
                                        </Link>
                                    ) : (
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <div className="w-8 h-8 rounded-full overflow-hidden bg-neutral-100 relative shrink-0 ring-1 ring-neutral-200">
                                                <SafeAvatar src={project.studentAvatar} name={project.student} sizes="32px" />
                                            </div>
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-1.5 min-w-0">
                                                    <span className="font-bold text-neutral-900 text-[13px] truncate">
                                                        {project.student}
                                                    </span>
                                                    {userIsCreator && (
                                                        <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-white border border-red-300 text-[#D6001C] shrink-0 whitespace-nowrap">
                                                            Anda
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="text-[11px] text-neutral-500 truncate">
                                                    {project.class}
                                                    {project.subject ? ` · ${project.subject}` : ''}
                                                </p>
                                            </div>
                                        </div>
                                    )}
                                </div>

                                <MediaCarousel
                                    items={mediaItems}
                                    title={project.title}
                                    aspectClass="aspect-[4/3] w-full bg-neutral-100"
                                    objectFit="cover"
                                    onDoubleTapLike={!project.status || project.status === 'approved' ? () => onDoubleTapLike(project.id) : undefined}
                                    overlayTopRight={
                                        firstIsImage && imgUrl ? (
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    onOpenLightbox({ url: imgUrl, title: project.title });
                                                }}
                                                className="absolute top-2.5 right-2.5 z-10 p-1.5 rounded-full bg-black/60 hover:bg-black/80 text-white backdrop-blur-xs border border-white/10 transition-transform active:scale-90 cursor-pointer"
                                                title="Perbesar gambar"
                                            >
                                                <Maximize2 className="w-3.5 h-3.5" />
                                            </button>
                                        ) : null
                                    }
                                    overlayCenter={
                                        heartPopId === idStr ? (
                                            <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-20 animate-in zoom-in-50 fade-in duration-200">
                                                <Heart className="w-16 h-16 text-[#D6001C] fill-[#D6001C] drop-shadow-md" />
                                            </div>
                                        ) : null
                                    }
                                />

                                {isAdmin && project.status && project.status !== 'approved' && (
                                    <div
                                        className={clsx(
                                            'px-3.5 py-2.5 bg-white border-b border-neutral-200/80 border-l-4 flex items-center justify-between gap-2',
                                            project.status === 'pending' ? 'border-l-amber-500' : 'border-l-[#D6001C]'
                                        )}
                                    >
                                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-neutral-900">
                                            <span
                                                className={clsx(
                                                    'w-2 h-2 rounded-full shrink-0',
                                                    project.status === 'pending' ? 'bg-amber-500' : 'bg-[#D6001C]'
                                                )}
                                            />
                                            <span>
                                                {project.status === 'pending' ? 'Menunggu Persetujuan Admin' : 'Ditolak'}
                                            </span>
                                        </span>
                                        {onModerateProject && (
                                            <div className="flex items-center gap-1.5">
                                                <button
                                                    type="button"
                                                    disabled={isModBusy}
                                                    onClick={() => onModerateProject(project, 'approved')}
                                                    className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-neutral-900 hover:bg-black text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                                                >
                                                    <Check className="w-3 h-3" />
                                                    <span>Setujui</span>
                                                </button>
                                                {project.status === 'pending' && (
                                                    <button
                                                        type="button"
                                                        disabled={isModBusy}
                                                        onClick={() => onModerateProject(project, 'rejected')}
                                                        className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg border border-neutral-300 bg-white hover:border-[#D6001C] text-[#D6001C] text-[11px] font-bold cursor-pointer disabled:opacity-50"
                                                    >
                                                        <X className="w-3 h-3" />
                                                        <span>Tolak</span>
                                                    </button>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                )}

                                <div className="px-3.5 pt-2.5 pb-1.5 flex items-center justify-between gap-2">
                                    {(!project.status || project.status === 'approved') ? (
                                        <div className="flex items-center gap-3.5">
                                            <button
                                                type="button"
                                                onClick={() => onToggleLike(project.id)}
                                                className="text-neutral-900 hover:text-[#D6001C] transition-transform active:scale-75 cursor-pointer flex items-center gap-1"
                                                title="Sukai karya"
                                            >
                                                <Heart
                                                    className={clsx(
                                                        'w-6 h-6 transition-colors',
                                                        isLiked ? 'fill-[#D6001C] text-[#D6001C]' : 'text-neutral-900'
                                                    )}
                                                />
                                            </button>

                                            <button
                                                type="button"
                                                onClick={() => onOpenCommentsModal(project)}
                                                className="text-neutral-900 hover:text-neutral-700 transition-transform active:scale-75 cursor-pointer flex items-center gap-1.5"
                                                title="Komentar karya"
                                            >
                                                <MessageCircle className="w-6 h-6" />
                                                {commentsList.length > 0 && (
                                                    <span className="text-[13px] font-semibold text-neutral-800">
                                                        {commentsList.length}
                                                    </span>
                                                )}
                                            </button>
                                        </div>
                                    ) : (
                                        <button
                                            type="button"
                                            onClick={() => onOpenCommentsModal(project)}
                                            className="text-xs font-semibold text-neutral-600 hover:text-neutral-900 cursor-pointer"
                                        >
                                            Lihat detail karya
                                        </button>
                                    )}

                                    <div className="flex items-center gap-1.5 shrink-0">
                                        {getSafeExternalUrl(primaryLink) && (
                                            <a
                                                href={getSafeExternalUrl(primaryLink)!}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center gap-1 h-7 px-2.5 bg-[#D6001C] hover:bg-[#A30015] active:scale-95 text-white text-[11px] font-semibold rounded-full transition-all"
                                            >
                                                {isDriveOrDoc ? <FileText className="w-3 h-3" /> : <ExternalLink className="w-3 h-3" />}
                                                <span>{isDriveOrDoc ? 'Dokumen' : 'Demo'}</span>
                                            </a>
                                        )}

                                        {getSafeExternalUrl(githubLink) && (
                                            <a
                                                href={getSafeExternalUrl(githubLink)!}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center gap-1 h-7 px-2.5 bg-neutral-900 hover:bg-neutral-800 text-white text-[11px] font-semibold rounded-full transition-all"
                                            >
                                                <Github className="w-3 h-3" />
                                                <span>GitHub</span>
                                            </a>
                                        )}

                                        {getSafeExternalUrl(figmaLink) && (
                                            <a
                                                href={getSafeExternalUrl(figmaLink)!}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center gap-1 h-7 px-2.5 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 text-[11px] font-semibold rounded-full transition-all"
                                            >
                                                <Figma className="w-3 h-3" />
                                                <span>Figma</span>
                                            </a>
                                        )}
                                    </div>
                                </div>

                                <div className="px-3.5 pb-1 text-[13px] font-bold text-neutral-900">
                                    {currentLikes > 0 ? (
                                        <span>{currentLikes} suka</span>
                                    ) : (
                                        <span className="text-neutral-400 font-normal">Belum ada suka</span>
                                    )}
                                </div>

                                <div className="px-3.5 space-y-1">
                                    <div className="text-[13px] text-neutral-800 leading-snug">
                                        <span className="font-bold text-neutral-900 mr-1.5">{project.title}</span>
                                        {project.description && (
                                            <>
                                                <span className="text-neutral-700 whitespace-pre-line">
                                                    {isDescExpanded || !isDescTruncated ? project.description : `${descPreview}...`}
                                                </span>
                                                {isDescTruncated && (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setExpandedDescIds((prev) => ({
                                                                ...prev,
                                                                [idStr]: !prev[idStr],
                                                            }))
                                                        }
                                                        className="ml-1 text-neutral-500 hover:text-neutral-800 font-medium cursor-pointer"
                                                    >
                                                        {isDescExpanded ? 'sembunyikan' : 'selengkapnya'}
                                                    </button>
                                                )}
                                            </>
                                        )}
                                    </div>

                                    {project.tags && project.tags.length > 0 && (
                                        <div className="flex flex-wrap gap-x-1.5 gap-y-0.5 pt-0.5">
                                            {project.tags.map((tag) => (
                                                <span
                                                    key={tag}
                                                    className="text-xs font-mono text-neutral-500"
                                                >
                                                    #{tag}
                                                </span>
                                            ))}
                                        </div>
                                    )}

                                    {uploadedLabel && (
                                        <p className="text-[11px] text-neutral-400 font-medium pt-0.5">
                                            {uploadedLabel}
                                        </p>
                                    )}
                                </div>
                            </div>
                        </article>
                    );
                })}
            </div>

            <div className="hidden sm:grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4 lg:gap-5">
                {visibleProjects.map((project) => {
                    const idStr = String(project.id);
                    const isLiked = likedProjects[idStr] || false;
                    const currentLikes = projectLikes[idStr] ?? project.likes ?? 0;
                    const userIsCreator = isOwner(project);
                    const profileHref = project.studentId
                        ? userIsCreator
                            ? '/portfolio'
                            : `/portfolio/${project.studentId}`
                        : null;
                    const imgUrl = getSafeImageUrl(project.image);
                    const mediaItems: PortfolioMediaItem[] =
                        project.media && project.media.length > 0
                            ? project.media
                            : imgUrl
                            ? [{ type: 'image', url: imgUrl }]
                            : [];
                    const firstMedia = mediaItems[0];
                    const firstMediaUrl = firstMedia?.url ? getSafeImageUrl(firstMedia.url) : imgUrl;
                    const commentsList = projectComments[idStr] || project.comments || [];

                    return (
                        <div
                            key={project.id}
                            onClick={() => onOpenCommentsModal(project)}
                            className="group relative aspect-square rounded-2xl overflow-hidden bg-neutral-900 cursor-pointer border border-neutral-200/80 shadow-2xs hover:shadow-md transition-all duration-200 select-none"
                        >
                            {firstMedia?.type === 'video' && firstMediaUrl ? (
                                <video
                                    src={firstMediaUrl}
                                    muted
                                    playsInline
                                    preload="metadata"
                                    className="w-full h-full object-cover"
                                />
                            ) : firstMediaUrl ? (
                                <Image
                                    src={firstMediaUrl}
                                    alt={project.title}
                                    fill
                                    sizes="(max-width: 1024px) 50vw, 33vw"
                                    loading="lazy"
                                    unoptimized={shouldBypassImageOptimization(firstMediaUrl)}
                                    className="object-cover group-hover:scale-105 transition-transform duration-300"
                                />
                            ) : (
                                <div className="w-full h-full flex flex-col items-center justify-center text-neutral-500 gap-2 p-4 text-center bg-neutral-900">
                                    <Layers className="w-8 h-8 text-neutral-600" />
                                    <span className="text-xs font-semibold text-neutral-300 line-clamp-2">{project.title}</span>
                                </div>
                            )}

                            <div className="absolute top-2.5 left-2.5 z-10 flex items-center gap-1.5">
                                {isAdmin && project.status && project.status !== 'approved' && (
                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-white/95 text-neutral-900 border border-neutral-200 shadow-2xs">
                                        <span
                                            className={clsx(
                                                'w-1.5 h-1.5 rounded-full',
                                                project.status === 'pending' ? 'bg-amber-500' : 'bg-[#D6001C]'
                                            )}
                                        />
                                        <span>{project.status === 'pending' ? 'Menunggu' : 'Ditolak'}</span>
                                    </span>
                                )}
                                {(mediaItems.length > 1 || firstMedia?.type === 'video') && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-black/65 backdrop-blur-xs text-white border border-white/10">
                                        {firstMedia?.type === 'video' ? <Play className="w-2.5 h-2.5 fill-white" /> : <Layers className="w-2.5 h-2.5" />}
                                        {mediaItems.length > 1 && <span>1/{mediaItems.length}</span>}
                                    </span>
                                )}
                            </div>

                            {project.subject && (
                                <div className="absolute top-2.5 right-2.5 z-10">
                                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-black/65 backdrop-blur-xs text-white border border-white/10">
                                        {project.subject}
                                    </span>
                                </div>
                            )}

                            <div className="absolute inset-0 bg-black/65 opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex flex-col justify-between p-4 text-white z-20 backdrop-blur-2xs">
                                {profileHref ? (
                                    <Link
                                        href={profileHref}
                                        onClick={(e) => e.stopPropagation()}
                                        className="flex items-center gap-2 min-w-0 hover:opacity-90 transition-opacity"
                                    >
                                        <div className="w-7 h-7 rounded-full overflow-hidden bg-neutral-200 relative shrink-0 ring-1 ring-white/60">
                                            <SafeAvatar src={project.studentAvatar} name={project.student} sizes="28px" />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <p className="text-[13px] font-bold text-white truncate underline-offset-2 hover:underline">{project.student}</p>
                                            <p className="text-[11px] text-neutral-300 font-mono truncate">{project.class}</p>
                                        </div>
                                    </Link>
                                ) : (
                                    <div className="flex items-center gap-2 min-w-0">
                                        <div className="w-7 h-7 rounded-full overflow-hidden bg-neutral-200 relative shrink-0 ring-1 ring-white/60">
                                            <SafeAvatar src={project.studentAvatar} name={project.student} sizes="28px" />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <p className="text-[13px] font-bold text-white truncate">{project.student}</p>
                                            <p className="text-[11px] text-neutral-300 font-mono truncate">{project.class}</p>
                                        </div>
                                    </div>
                                )}

                                <div className="flex items-center justify-center gap-6 py-2">
                                    <div className="flex items-center gap-1.5 font-bold text-sm text-white drop-shadow-sm">
                                        <Heart className={clsx('w-5 h-5', isLiked ? 'text-[#D6001C] fill-[#D6001C]' : 'text-white fill-white')} />
                                        <span>{currentLikes}</span>
                                    </div>
                                    <div className="flex items-center gap-1.5 font-bold text-sm text-white drop-shadow-sm">
                                        <MessageCircle className="w-5 h-5 text-white fill-white" />
                                        <span>{commentsList.length}</span>
                                    </div>
                                </div>

                                <div className="space-y-0.5">
                                    <h4 className="text-[13px] font-bold text-white line-clamp-1 drop-shadow-sm">
                                        {project.title}
                                    </h4>
                                    {project.tags && project.tags.length > 0 && (
                                        <p className="text-[11px] text-neutral-300 font-mono truncate">
                                            {project.tags.map((t) => `#${t}`).join(' ')}
                                        </p>
                                    )}
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>

            {remainingProjects > 0 && (
                <div className="flex items-center justify-center pt-4">
                    <button
                        type="button"
                        onClick={() =>
                            setPagination({
                                key: filterKey,
                                limit: visibleLimit + GALLERY_PAGE_SIZE,
                            })
                        }
                        className="h-10 sm:h-9 px-5 rounded-xl bg-white border border-neutral-300 hover:border-neutral-900 text-[13px] sm:text-xs font-semibold text-neutral-800 shadow-2xs transition-colors cursor-pointer"
                    >
                        Muat Lebih Banyak Karya ({remainingProjects} tersisa)
                    </button>
                </div>
            )}
        </>
    );
}
