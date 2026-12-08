'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import clsx from 'clsx';
import {
    ExternalLink,
    Eye,
    Figma,
    FileText,
    Github,
    Heart,
    Layers,
    Maximize2,
    MessageCircle,
} from 'lucide-react';
import { Project, ProjectComment } from '@/types';
import { getSafeAvatarUrl, getSafeImageUrl, shouldBypassImageOptimization } from '@/utils/imageHelper';
import { getSafeExternalUrl } from '@/utils/urlHelper';

const GALLERY_PAGE_SIZE = 12;

interface GalleryFeedGridProps {
    filteredProjects: Project[];
    likedProjects: Record<string, boolean>;
    projectLikes: Record<string, number>;
    projectComments: Record<string, ProjectComment[]>;
    heartPopId: string | null;
    isOwner: (project: Project) => boolean;
    onDoubleTapLike: (projectId: string | number) => void;
    onToggleLike: (projectId: string | number) => void;
    onOpenCommentsModal: (project: Project) => void;
    onOpenLightbox: (img: { url: string; title: string }) => void;
}

/**
 * Tampilan Feed Instagram (mobile) dan Grid 3-kolom (desktop) untuk Galeri Karya Siswa.
 */
export function GalleryFeedGrid({
    filteredProjects,
    likedProjects,
    projectLikes,
    projectComments,
    heartPopId,
    isOwner,
    onDoubleTapLike,
    onToggleLike,
    onOpenCommentsModal,
    onOpenLightbox,
}: GalleryFeedGridProps) {
    const filterKey = `${filteredProjects.length}:${filteredProjects[0]?.id || ''}`;
    const [pagination, setPagination] = useState<{ key: string; limit: number }>({
        key: '',
        limit: GALLERY_PAGE_SIZE,
    });
    const visibleLimit = pagination.key === filterKey ? pagination.limit : GALLERY_PAGE_SIZE;
    const visibleProjects = filteredProjects.slice(0, visibleLimit);
    const remainingProjects = Math.max(0, filteredProjects.length - visibleProjects.length);

    return (
        <>
            {/* 1. Mobile Feed (< sm): Full-Bleed Edge-to-Edge Instagram Feed */}
            <div className="sm:hidden -mx-3.5 flex flex-col gap-0 divide-y-8 divide-neutral-100">
                {visibleProjects.map((project) => {
                    const idStr = String(project.id);
                    const isLiked = likedProjects[idStr] || false;
                    const currentLikes = projectLikes[idStr] ?? project.likes ?? 0;
                    const userIsCreator = isOwner(project);
                    const authorAvatarUrl = getSafeAvatarUrl(project.studentAvatar, project.student);
                    const profileHref = project.studentId
                        ? userIsCreator
                            ? '/portfolio'
                            : `/portfolio/${project.studentId}`
                        : null;
                    const imgUrl = getSafeImageUrl(project.image);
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

                    return (
                        <article
                            key={project.id}
                            className="bg-white flex flex-col justify-between overflow-hidden pb-3"
                        >
                            <div>
                                {/* Creator Row Header */}
                                <div className="p-3 flex items-center justify-between gap-2.5 border-b border-neutral-100/70">
                                    {profileHref ? (
                                        <Link
                                            href={profileHref}
                                            className="flex items-center gap-2.5 min-w-0 group/author"
                                        >
                                            <div className="w-8 h-8 rounded-full overflow-hidden bg-neutral-100 relative shrink-0 ring-1 ring-neutral-200">
                                                <Image
                                                    src={authorAvatarUrl}
                                                    alt={project.student}
                                                    fill
                                                    unoptimized={shouldBypassImageOptimization(authorAvatarUrl)}
                                                    className="object-cover"
                                                />
                                            </div>
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-1.5">
                                                    <span className="font-bold text-neutral-900 group-hover/author:text-[#D6001C] transition-colors text-[13px] truncate">
                                                        {project.student}
                                                    </span>
                                                    {userIsCreator && (
                                                        <span className="px-1.5 py-0.5 rounded-full text-[11px] font-semibold bg-white border border-red-300 text-[#D6001C]">
                                                            Anda
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="text-[11px] text-neutral-500 font-mono truncate">
                                                    {project.class} • SMK Telkom Sidoarjo
                                                </p>
                                            </div>
                                        </Link>
                                    ) : (
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <div className="w-8 h-8 rounded-full overflow-hidden bg-neutral-100 relative shrink-0 ring-1 ring-neutral-200">
                                                <Image
                                                    src={authorAvatarUrl}
                                                    alt={project.student}
                                                    fill
                                                    unoptimized={shouldBypassImageOptimization(authorAvatarUrl)}
                                                    className="object-cover"
                                                />
                                            </div>
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-1.5">
                                                    <span className="font-bold text-neutral-900 text-[13px] truncate">
                                                        {project.student}
                                                    </span>
                                                    {userIsCreator && (
                                                        <span className="px-1.5 py-0.5 rounded-full text-[11px] font-semibold bg-white border border-red-300 text-[#D6001C]">
                                                            Anda
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="text-[11px] text-neutral-500 font-mono truncate">
                                                    {project.class} • SMK Telkom Sidoarjo
                                                </p>
                                            </div>
                                        </div>
                                    )}

                                    {project.subject && (
                                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-neutral-100 text-neutral-700 border border-neutral-200/60 shrink-0">
                                            {project.subject}
                                        </span>
                                    )}
                                </div>

                                {/* Media Canvas (Double Tap to Like) */}
                                <div
                                    className="relative aspect-video w-full bg-neutral-950 flex items-center justify-center overflow-hidden cursor-pointer select-none"
                                    onClick={() => onDoubleTapLike(project.id)}
                                >
                                    {imgUrl ? (
                                        <Image
                                            src={imgUrl}
                                            alt={project.title}
                                            fill
                                            sizes="100vw"
                                            loading="lazy"
                                            unoptimized={shouldBypassImageOptimization(imgUrl)}
                                            className="object-contain"
                                        />
                                    ) : (
                                        <div className="w-full h-full flex flex-col items-center justify-center text-neutral-500 gap-1.5 bg-neutral-900">
                                            <Layers className="w-7 h-7 text-neutral-600" />
                                            <span className="text-[10px] font-mono text-neutral-400">Dokumentasi Karya</span>
                                        </div>
                                    )}

                                    {/* Lightbox Trigger */}
                                    {imgUrl && (
                                        <button
                                            type="button"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                onOpenLightbox({ url: imgUrl, title: project.title });
                                            }}
                                            className="absolute top-2.5 right-2.5 p-1.5 rounded-full bg-black/60 hover:bg-black/80 text-white backdrop-blur-xs border border-white/10 transition-transform active:scale-90 cursor-pointer"
                                            title="Perbesar gambar"
                                        >
                                            <Maximize2 className="w-3.5 h-3.5" />
                                        </button>
                                    )}

                                    {/* Double Tap Floating Heart */}
                                    {heartPopId === idStr && (
                                        <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-20 animate-in zoom-in-50 fade-in duration-200">
                                            <div className="w-16 h-16 rounded-full bg-white/20 backdrop-blur-xs flex items-center justify-center shadow-lg">
                                                <Heart className="w-10 h-10 text-white fill-white drop-shadow-md" />
                                            </div>
                                        </div>
                                    )}
                                </div>

                                {/* Action Bar (Directly below photo) */}
                                <div className="px-3.5 pt-2.5 pb-1 flex items-center justify-between gap-2">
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
                                                    isLiked ? 'fill-[#D6001C] text-[#D6001C]' : 'text-neutral-800'
                                                )}
                                            />
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() => onOpenCommentsModal(project)}
                                            className="text-neutral-800 hover:text-neutral-900 transition-transform active:scale-75 cursor-pointer flex items-center gap-1.5"
                                            title="Komentar karya"
                                        >
                                            <MessageCircle className="w-5 h-5" />
                                            {commentsList.length > 0 && (
                                                <span className="text-[13px] font-mono font-semibold text-neutral-700">
                                                    {commentsList.length}
                                                </span>
                                            )}
                                        </button>
                                    </div>

                                    <div className="inline-flex items-center gap-1 text-xs font-mono text-neutral-400">
                                        <Eye className="w-3.5 h-3.5" />
                                        <span>{project.views || 0}</span>
                                    </div>
                                </div>

                                {/* Likes Count */}
                                <div className="px-3.5 pb-1 text-[13px] font-bold text-neutral-900">
                                    {currentLikes > 0 ? (
                                        <span>{currentLikes} suka</span>
                                    ) : (
                                        <span className="text-neutral-400 font-normal">Belum ada suka</span>
                                    )}
                                </div>

                                {/* Caption Body: Title, Description, Tags, Links */}
                                <div className="px-3.5 pb-2.5 space-y-1.5">
                                    <h3 className="font-bold text-neutral-900 text-[15px] sm:text-sm tracking-tight leading-snug">
                                        {project.title}
                                    </h3>

                                    {project.description && (
                                        <p className="text-[13px] sm:text-xs text-neutral-600 line-clamp-2 leading-relaxed">
                                            {project.description}
                                        </p>
                                    )}

                                    {project.tags && project.tags.length > 0 && (
                                        <div className="flex flex-wrap gap-1.5 pt-0.5">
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

                                    <div className="flex flex-wrap items-center gap-2 pt-1.5">
                                        {getSafeExternalUrl(primaryLink) && (
                                            <a
                                                href={getSafeExternalUrl(primaryLink)!}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center gap-1.5 h-7 px-3 bg-[#D6001C] hover:bg-[#A30015] active:scale-95 text-white text-xs font-semibold rounded-full shadow-2xs transition-all"
                                            >
                                                {isDriveOrDoc ? <FileText className="w-3.5 h-3.5" /> : <ExternalLink className="w-3.5 h-3.5" />}
                                                <span>{isDriveOrDoc ? 'Dokumen' : 'Demo'}</span>
                                            </a>
                                        )}

                                        {getSafeExternalUrl(githubLink) && (
                                            <a
                                                href={getSafeExternalUrl(githubLink)!}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center gap-1.5 h-7 px-3 bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-semibold rounded-full transition-all"
                                            >
                                                <Github className="w-3.5 h-3.5" />
                                                <span>GitHub</span>
                                            </a>
                                        )}

                                        {getSafeExternalUrl(figmaLink) && (
                                            <a
                                                href={getSafeExternalUrl(figmaLink)!}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center gap-1.5 h-7 px-3 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 text-xs font-semibold rounded-full transition-all"
                                            >
                                                <Figma className="w-3.5 h-3.5" />
                                                <span>Figma</span>
                                            </a>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* Footer: Quick trigger to open Mobile Bottom Sheet Modal */}
                            <div className="px-3.5 py-2.5 border-t border-neutral-100/70 bg-white flex items-center justify-between">
                                <button
                                    type="button"
                                    onClick={() => onOpenCommentsModal(project)}
                                    className="text-xs text-neutral-500 hover:text-neutral-900 font-medium cursor-pointer transition-colors"
                                >
                                    {commentsList.length > 0 ? (
                                        `Lihat ${commentsList.length} komentar`
                                    ) : (
                                        'Tulis komentar pertama...'
                                    )}
                                </button>

                                <button
                                    type="button"
                                    onClick={() => onOpenCommentsModal(project)}
                                    className="w-8 h-8 rounded-full hover:bg-neutral-200/70 text-neutral-500 hover:text-neutral-800 flex items-center justify-center transition-colors cursor-pointer"
                                    title="Buka komentar"
                                >
                                    <MessageCircle className="w-4 h-4" />
                                </button>
                            </div>
                        </article>
                    );
                })}
            </div>

            {/* 2. Desktop Grid (>= sm): Instagram Explore / Profile 3-Column Square Grid */}
            <div className="hidden sm:grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4 lg:gap-5">
                {visibleProjects.map((project) => {
                    const idStr = String(project.id);
                    const isLiked = likedProjects[idStr] || false;
                    const currentLikes = projectLikes[idStr] ?? project.likes ?? 0;
                    const userIsCreator = isOwner(project);
                    const authorAvatarUrl = getSafeAvatarUrl(project.studentAvatar, project.student);
                    const profileHref = project.studentId
                        ? userIsCreator
                            ? '/portfolio'
                            : `/portfolio/${project.studentId}`
                        : null;
                    const imgUrl = getSafeImageUrl(project.image);
                    const commentsList = projectComments[idStr] || project.comments || [];

                    return (
                        <div
                            key={project.id}
                            onClick={() => onOpenCommentsModal(project)}
                            className="group relative aspect-square rounded-2xl overflow-hidden bg-neutral-900 cursor-pointer border border-neutral-200/80 shadow-2xs hover:shadow-md transition-all duration-200 select-none"
                        >
                            {/* Media Image */}
                            {imgUrl ? (
                                <Image
                                    src={imgUrl}
                                    alt={project.title}
                                    fill
                                    sizes="(max-width: 1024px) 50vw, 33vw"
                                    loading="lazy"
                                    unoptimized={shouldBypassImageOptimization(imgUrl)}
                                    className="object-cover group-hover:scale-105 transition-transform duration-300"
                                />
                            ) : (
                                <div className="w-full h-full flex flex-col items-center justify-center text-neutral-500 gap-2 p-4 text-center bg-neutral-900">
                                    <Layers className="w-8 h-8 text-neutral-600" />
                                    <span className="text-xs font-semibold text-neutral-300 line-clamp-2">{project.title}</span>
                                </div>
                            )}

                            {/* Top-Right Badge: Subject */}
                            {project.subject && (
                                <div className="absolute top-2.5 right-2.5 z-10">
                                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-black/65 backdrop-blur-xs text-white border border-white/10">
                                        {project.subject}
                                    </span>
                                </div>
                            )}

                            {/* Hover Overlay: Instagram Explore Style */}
                            <div className="absolute inset-0 bg-black/65 opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex flex-col justify-between p-4 text-white z-20 backdrop-blur-2xs">
                                {/* Top: Student Creator Info */}
                                {profileHref ? (
                                    <Link
                                        href={profileHref}
                                        onClick={(e) => e.stopPropagation()}
                                        className="flex items-center gap-2 min-w-0 hover:opacity-90 transition-opacity"
                                    >
                                        <div className="w-7 h-7 rounded-full overflow-hidden bg-neutral-200 relative shrink-0 ring-1 ring-white/60">
                                            <Image
                                                src={authorAvatarUrl}
                                                alt={project.student}
                                                fill
                                                unoptimized={shouldBypassImageOptimization(authorAvatarUrl)}
                                                className="object-cover"
                                            />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <p className="text-[13px] font-bold text-white truncate underline-offset-2 hover:underline">{project.student}</p>
                                            <p className="text-[11px] text-neutral-300 font-mono truncate">{project.class}</p>
                                        </div>
                                    </Link>
                                ) : (
                                    <div className="flex items-center gap-2 min-w-0">
                                        <div className="w-7 h-7 rounded-full overflow-hidden bg-neutral-200 relative shrink-0 ring-1 ring-white/60">
                                            <Image
                                                src={authorAvatarUrl}
                                                alt={project.student}
                                                fill
                                                unoptimized={shouldBypassImageOptimization(authorAvatarUrl)}
                                                className="object-cover"
                                            />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <p className="text-[13px] font-bold text-white truncate">{project.student}</p>
                                            <p className="text-[11px] text-neutral-300 font-mono truncate">{project.class}</p>
                                        </div>
                                    </div>
                                )}

                                {/* Center: Heart & Comment Stats */}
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

                                {/* Bottom: Project Title & Tags */}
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
