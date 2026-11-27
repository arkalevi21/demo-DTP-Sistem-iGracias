'use client';

import { useState, useEffect, useMemo, useRef, Suspense } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import {
    Heart,
    Eye,
    Search,
    X,
    FolderKanban,
    RotateCcw,
    Sparkles,
    ArrowLeft,
    MessageCircle,
    ExternalLink,
    FileText,
    Github,
    Figma,
    Maximize2,
    Loader2,
    CheckCircle2,
    CornerDownRight,
    ChevronDown,
    ChevronUp,
    Trash2,
    Layers,
} from 'lucide-react';
import clsx from 'clsx';
import { galleryService } from '@/services/galleryService';
import { authService, authStorage } from '@/services/authService';
import { useSidebar } from '@/components/SidebarContext';
import { Project, ProjectComment, AppUserDTO } from '@/types';
import { getSafeImageUrl, getSafeAvatarUrl } from '@/utils/imageHelper';

const ALL_CLASSES = ['Semua Kelas', 'XI DTP 1', 'XI DTP 2', 'XI DTP 3'];

interface CategoryConfig {
    id: string;
    label: string;
    keywords?: string[];
}

const CATEGORIES: CategoryConfig[] = [
    { id: 'all', label: 'Semua Bidang' },
    {
        id: 'fiber',
        label: 'Fiber Optic & FTTH',
        keywords: ['fiber', 'optic', 'ftth', 'otb', 'otdr', 'splicer', 'splicing', 'drop core', 'pigtail', 'cleaver', 'vfl', 'opm', 'redaman', 'kabel optik']
    },
    {
        id: 'network',
        label: 'Network & Server',
        keywords: ['mikrotik', 'cisco', 'router', 'switch', 'vlan', 'pppoe', 'routing', 'packet tracer', 'server', 'linux', 'winbox', 'monitoring jaringan', 'bandwidth']
    },
    {
        id: 'software',
        label: 'Software & Web',
        keywords: ['web', 'react', 'next', 'tailwind', 'laravel', 'vue', 'mobile', 'flutter', 'dart', 'javascript', 'typescript', 'api', 'mysql', 'fullstack', 'frontend', 'backend']
    },
    {
        id: 'iot',
        label: 'IoT & Embedded',
        keywords: ['iot', 'mqtt', 'arduino', 'esp32', 'sensor', 'embedded', 'raspberry']
    },
    {
        id: 'uiux',
        label: 'UI/UX Design',
        keywords: ['figma', 'ui/ux', 'design', 'wireframe', 'prototype', 'user interface']
    }
];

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
        const mentionMatch = c.text.match(/^@([^\s]+)/);
        if (mentionMatch) {
            const mentionedName = mentionMatch[1].toLowerCase().replace(/[^a-z0-9]/g, '');
            const parent = rootComments.find(rc => {
                const parentName = rc.parent.author.toLowerCase().replace(/[^a-z0-9]/g, '');
                const hasMatchingReply = rc.replies.some(r => r.author.toLowerCase().replace(/[^a-z0-9]/g, '').includes(mentionedName));
                return parentName.includes(mentionedName) || mentionedName.includes(parentName) || hasMatchingReply;
            });

            if (parent) {
                parent.replies.push(c);
            } else {
                unparentedReplies.push(c);
            }
        } else {
            rootComments.push({ parent: c, replies: [] });
        }
    }

    return { rootComments, unparentedReplies };
}

interface ReplyTarget {
    id: string;
    author: string;
}

function GallerySkeleton() {
    return (
        <div>
            {/* Mobile Skeleton (Feed) */}
            <div className="sm:hidden -mx-3.5 flex flex-col gap-0 divide-y-8 divide-neutral-100">
                {[1, 2, 3].map(i => (
                    <div key={i} className="bg-white flex flex-col justify-between animate-pulse pb-3">
                        <div className="p-3.5 flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-full bg-neutral-200" />
                            <div className="space-y-1">
                                <div className="h-3.5 w-24 bg-neutral-200 rounded" />
                                <div className="h-2.5 w-32 bg-neutral-100 rounded" />
                            </div>
                        </div>
                        <div className="aspect-video w-full bg-neutral-100" />
                        <div className="p-3.5 space-y-2">
                            <div className="h-4 w-1/2 bg-neutral-200 rounded" />
                            <div className="h-3 w-full bg-neutral-100 rounded" />
                        </div>
                    </div>
                ))}
            </div>

            {/* Desktop Skeleton (3-Column Square Grid) */}
            <div className="hidden sm:grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4 lg:gap-5">
                {[1, 2, 3, 4, 5, 6].map(i => (
                    <div
                        key={i}
                        className="aspect-square rounded-2xl bg-neutral-100 border border-neutral-200/60 animate-pulse"
                    />
                ))}
            </div>
        </div>
    );
}

function GalleryContent() {
    const searchParams = useSearchParams();
    useRouter();
    const { userRole } = useSidebar();

    const [projects, setProjects] = useState<Project[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [currentUser, setCurrentUser] = useState<AppUserDTO | null>(null);

    // Filters
    const [classFilter, setClassFilter] = useState('Semua Kelas');
    const [activeCategory, setActiveCategory] = useState('all');
    const [searchQuery, setSearchQuery] = useState('');

    // Likes state
    const [likedProjects, setLikedProjects] = useState<Record<string, boolean>>({});
    const [projectLikes, setProjectLikes] = useState<Record<string, number>>({});
    const [heartPopId, setHeartPopId] = useState<string | null>(null);

    // Lightbox state
    const [lightboxImage, setLightboxImage] = useState<{ url: string; title: string } | null>(null);

    // Bottom Sheet Comments Modal state
    const [activeCommentProject, setActiveCommentProject] = useState<Project | null>(null);
    const [projectComments, setProjectComments] = useState<Record<string, ProjectComment[]>>({});
    const [newComment, setNewComment] = useState('');
    const [replyingTo, setReplyingTo] = useState<ReplyTarget | null>(null);
    const [isSubmittingComment, setIsSubmittingComment] = useState(false);
    const [deletingCommentId, setDeletingCommentId] = useState<string | null>(null);
    const [expandedThreads, setExpandedThreads] = useState<Record<string, boolean>>({});

    const mobileInputRef = useRef<HTMLInputElement>(null);
    const desktopInputRef = useRef<HTMLInputElement>(null);
    const lastTapRef = useRef<Record<string, number>>({});

    const focusCommentInput = () => {
        setTimeout(() => {
            if (typeof window !== 'undefined' && window.innerWidth >= 640) {
                desktopInputRef.current?.focus();
            } else {
                mobileInputRef.current?.focus();
            }
        }, 150);
    };

    const effectiveUser = currentUser || authStorage.getUser();
    const currentRole = String(effectiveUser?.role || userRole || '').toLowerCase();
    const isIndustryMentor = currentRole === 'industry_mentor' || currentRole === 'pengajar_industri';
    const isInternalMentor = currentRole === 'internal_mentor' || currentRole === 'pengajar_internal';
    const isAdmin = currentRole === 'admin';
    const currentUserId = String(effectiveUser?.id_user || effectiveUser?.id || '');

    useEffect(() => {
        let isMounted = true;
        Promise.all([
            galleryService.getAll(),
            authService.getCurrentUser()
        ]).then(([data, user]) => {
            if (isMounted) {
                const list = data || [];
                setProjects(list);
                if (user) setCurrentUser(user);

                const initialLikes: Record<string, number> = {};
                const initialComments: Record<string, ProjectComment[]> = {};

                list.forEach(p => {
                    const idStr = String(p.id);
                    initialLikes[idStr] = p.likes;
                    if (p.comments && Array.isArray(p.comments)) {
                        initialComments[idStr] = p.comments;
                    }
                });

                setProjectLikes(initialLikes);
                setProjectComments(initialComments);
                setIsLoading(false);

                // Auto-open modal if ?project=id exists in URL
                const targetProjectId = searchParams.get('project');
                if (targetProjectId) {
                    const found = list.find(p => String(p.id) === String(targetProjectId));
                    if (found) {
                        setActiveCommentProject(found);
                    }
                }
            }
        }).catch(() => {
            if (isMounted) setIsLoading(false);
        });

        return () => { isMounted = false; };
    }, [searchParams]);

    // Lock body scroll when modal is open
    useEffect(() => {
        if (activeCommentProject) {
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = 'unset';
        }
        return () => {
            document.body.style.overflow = 'unset';
        };
    }, [activeCommentProject]);

    // Escape key to close modal or lightbox
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                if (lightboxImage) {
                    setLightboxImage(null);
                } else if (activeCommentProject) {
                    handleCloseCommentsModal();
                }
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [activeCommentProject, lightboxImage]);

    const toggleLike = async (projectId: string | number) => {
        const idStr = String(projectId);
        const isCurrentlyLiked = likedProjects[idStr];

        setLikedProjects(prev => ({ ...prev, [idStr]: !isCurrentlyLiked }));
        setProjectLikes(prev => ({
            ...prev,
            [idStr]: (prev[idStr] || 0) + (isCurrentlyLiked ? -1 : 1)
        }));

        try {
            await galleryService.toggleLike(projectId);
        } catch {
            setLikedProjects(prev => ({ ...prev, [idStr]: isCurrentlyLiked }));
            setProjectLikes(prev => ({
                ...prev,
                [idStr]: (prev[idStr] || 0) + (isCurrentlyLiked ? 1 : -1)
            }));
        }
    };

    const handleDoubleTapLike = (projectId: string | number) => {
        const idStr = String(projectId);
        const now = Date.now();
        const last = lastTapRef.current[idStr] || 0;
        if (now - last < 300) {
            if (!likedProjects[idStr]) {
                toggleLike(projectId);
            }
            setHeartPopId(idStr);
            setTimeout(() => setHeartPopId(null), 800);
        }
        lastTapRef.current[idStr] = now;
    };

    const handleOpenCommentsModal = (project: Project) => {
        setActiveCommentProject(project);
        setNewComment('');
        setReplyingTo(null);
        if (typeof window !== 'undefined') {
            window.history.replaceState(null, '', `/gallery?project=${project.id}`);
        }
        focusCommentInput();
    };

    const handleCloseCommentsModal = () => {
        setActiveCommentProject(null);
        setNewComment('');
        setReplyingTo(null);
        if (typeof window !== 'undefined') {
            window.history.replaceState(null, '', '/gallery');
        }
    };

    const toggleThread = (parentId: string) => {
        setExpandedThreads(prev => ({
            ...prev,
            [parentId]: !prev[parentId]
        }));
    };

    const handleStartReply = (comment: ProjectComment) => {
        setReplyingTo({
            id: comment.id,
            author: comment.author,
        });
        setExpandedThreads(prev => ({
            ...prev,
            [comment.id]: true
        }));
        setNewComment(`@${comment.author} `);
        focusCommentInput();
    };

    const handleCancelReply = () => {
        setReplyingTo(null);
        setNewComment('');
    };

    const handleAddComment = async (e?: React.FormEvent) => {
        if (e) e.preventDefault();
        if (!newComment.trim() || !activeCommentProject || isSubmittingComment) return;
        const textToSubmit = newComment.trim();
        const projectIdStr = String(activeCommentProject.id);
        setIsSubmittingComment(true);

        try {
            const added = await galleryService.addKomentar(activeCommentProject.id, textToSubmit);
            const user = currentUser || authStorage.getUser();
            const isTeacher = isIndustryMentor || isInternalMentor || isAdmin;
            const teacherSubject = user?.subject || activeCommentProject.subject || 'DTP';
            const authorName = user?.nama_lengkap || user?.name || (isIndustryMentor ? 'Mentor Industri' : (isInternalMentor ? 'Pengajar Internal' : 'Siswa DTP'));
            const assignedRole = added.role || user?.role || userRole;

            const c: ProjectComment = {
                id: String(added.id || Date.now()),
                id_komentar: String(added.id_komentar || added.id || ''),
                author: added.author || authorName,
                avatar: added.avatar || user?.foto_profil || '',
                text: textToSubmit,
                timestamp: new Date().toISOString(),
                isOfficial: isTeacher,
                subject: teacherSubject,
                role: assignedRole,
                userId: String(user?.id_user || user?.id || ''),
            };

            setProjectComments(prev => ({
                ...prev,
                [projectIdStr]: [...(prev[projectIdStr] || []), c]
            }));

            if (replyingTo?.id) {
                setExpandedThreads(prev => ({
                    ...prev,
                    [replyingTo.id]: true
                }));
            }

            setNewComment('');
            setReplyingTo(null);
        } catch {
            // ignore
        } finally {
            setIsSubmittingComment(false);
        }
    };

    const handleDeleteComment = async (commentId: string) => {
        if (!confirm('Hapus komentar ini?')) return;
        if (!activeCommentProject) return;
        const projectIdStr = String(activeCommentProject.id);
        setDeletingCommentId(commentId);
        try {
            await galleryService.deleteKomentar(commentId);
            setProjectComments(prev => ({
                ...prev,
                [projectIdStr]: (prev[projectIdStr] || []).filter(c => c.id !== commentId && c.id_komentar !== commentId)
            }));
        } catch {
            setProjectComments(prev => ({
                ...prev,
                [projectIdStr]: (prev[projectIdStr] || []).filter(c => c.id !== commentId && c.id_komentar !== commentId)
            }));
        } finally {
            setDeletingCommentId(null);
        }
    };

    const isOwner = (project: Project) => {
        if (!currentUser) return false;
        return (
            String(project.studentId) === String(currentUser.id_user || currentUser.id) ||
            String(project.student).toLowerCase() === String(currentUser.nama_lengkap || currentUser.name).toLowerCase()
        );
    };

    const filteredProjects = useMemo(() => {
        return projects.filter(project => {
            if (classFilter !== 'Semua Kelas' && project.class !== classFilter) return false;

            if (activeCategory !== 'all') {
                const targetCat = CATEGORIES.find(c => c.id === activeCategory);
                if (targetCat?.keywords) {
                    const projectText = [
                        project.title,
                        project.description,
                        project.subject,
                        ...(project.tags || [])
                    ].join(' ').toLowerCase();

                    const matchesCat = targetCat.keywords.some(kw => projectText.includes(kw.toLowerCase()));
                    if (!matchesCat) return false;
                }
            }

            if (searchQuery.trim()) {
                const q = searchQuery.toLowerCase().trim();
                const projectText = [
                    project.title,
                    project.description,
                    project.student,
                    project.class,
                    ...(project.tags || [])
                ].join(' ').toLowerCase();

                if (!projectText.includes(q)) return false;
            }

            return true;
        });
    }, [projects, classFilter, activeCategory, searchQuery]);

    const totalLikes = useMemo(() => {
        return projects.reduce((acc, p) => acc + (projectLikes[String(p.id)] ?? p.likes ?? 0), 0);
    }, [projects, projectLikes]);

    const handleResetFilters = () => {
        setClassFilter('Semua Kelas');
        setActiveCategory('all');
        setSearchQuery('');
    };

    const hasActiveFilters = classFilter !== 'Semua Kelas' || activeCategory !== 'all' || searchQuery.trim().length > 0;

    const renderCommentItem = (c: ProjectComment, isReply: boolean = false) => {
        const role = String(c.role || '').toLowerCase();
        const isOfficialReview = Boolean(c.isOfficial) || [
            'admin',
            'pengajar_internal',
            'pengajar_industri',
            'internal_mentor',
            'industry_mentor',
            'teacher',
            'guru'
        ].includes(role);

        const isIndustry = role === 'pengajar_industri' || role === 'industry_mentor';
        const roleLabel = isIndustry
            ? 'Mentor Industri'
            : role === 'admin'
            ? 'Admin DTP'
            : 'Pengajar Internal';

        const isOwnComment = currentUser && (
            (c.userId && String(c.userId) === currentUserId) ||
            String(c.author).toLowerCase() === String(currentUser.nama_lengkap || currentUser.name || '').toLowerCase()
        );
        const canDelete = isOwnComment || isAdmin;

        const mentionMatch = c.text.match(/^@([^\s]+)/);
        const mentionedUser = mentionMatch ? mentionMatch[1] : null;
        const textWithoutMention = mentionedUser ? c.text.slice(mentionedUser.length + 1).trim() : c.text;

        return (
            <div
                key={c.id || c.id_komentar}
                className={clsx(
                    "group flex items-start gap-2.5 text-xs transition-colors rounded-xl p-2",
                    isReply ? "bg-neutral-50/50 hover:bg-neutral-50/80" : "hover:bg-neutral-50/70"
                )}
            >
                <div
                    className={clsx(
                        "rounded-full overflow-hidden bg-neutral-100 relative shrink-0 mt-0.5 border border-neutral-200",
                        isReply ? "w-6 h-6" : "w-7 h-7"
                    )}
                >
                    <Image
                        src={getSafeAvatarUrl(c.avatar, c.author)}
                        alt={c.author}
                        fill
                        className="object-cover"
                    />
                </div>

                <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-neutral-900">
                            {c.author}
                        </span>

                        {isOfficialReview && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[9px] font-bold bg-neutral-900 text-white">
                                <CheckCircle2 className="w-2.5 h-2.5 text-emerald-400" />
                                <span>{roleLabel}</span>
                            </span>
                        )}

                        <span className="text-[10px] text-neutral-400 font-mono ml-auto">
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

                    <div className="flex items-center gap-3 pt-0.5 text-[11px] text-neutral-400">
                        <button
                            type="button"
                            onClick={() => handleStartReply(c)}
                            className="font-semibold text-neutral-500 hover:text-neutral-900 transition-colors cursor-pointer flex items-center gap-1"
                        >
                            <CornerDownRight className="w-3 h-3" />
                            <span>Balas</span>
                        </button>

                        {canDelete && (
                            <button
                                type="button"
                                onClick={() => handleDeleteComment(String(c.id_komentar || c.id))}
                                disabled={deletingCommentId === String(c.id_komentar || c.id)}
                                className="text-neutral-400 hover:text-red-600 transition-colors cursor-pointer opacity-0 group-hover:opacity-100"
                                title="Hapus komentar"
                            >
                                <Trash2 className="w-3 h-3" />
                            </button>
                        )}
                    </div>
                </div>
            </div>
        );
    };

    const activeCommentsList = activeCommentProject
        ? (projectComments[String(activeCommentProject.id)] || [])
        : [];

    const activeIdStr = activeCommentProject ? String(activeCommentProject.id) : '';
    const activeIsLiked = activeCommentProject ? (likedProjects[activeIdStr] || false) : false;
    const activeLikesCount = activeCommentProject ? (projectLikes[activeIdStr] ?? activeCommentProject.likes ?? 0) : 0;
    const activeModalImgUrl = activeCommentProject ? getSafeImageUrl(activeCommentProject.image) : '';
    const activePrimaryLink = activeCommentProject ? (activeCommentProject.links.demo || activeCommentProject.links.link_karya || '') : '';
    const activeIsDriveOrDoc = /drive\.google\.com|docs\.google\.com|\.pdf$/i.test(activePrimaryLink);
    const activeGithubLink = activeCommentProject && activeCommentProject.links.github && activeCommentProject.links.github !== activePrimaryLink ? activeCommentProject.links.github : null;
    const activeFigmaLink = activeCommentProject && activeCommentProject.links.figma && activeCommentProject.links.figma !== activePrimaryLink ? activeCommentProject.links.figma : null;

    const renderCommentThread = () => {
        if (activeCommentsList.length === 0) {
            return (
                <div className="text-center py-10">
                    <p className="text-neutral-400 text-xs">
                        Belum ada komentar untuk karya ini. Jadilah yang pertama memberikan masukan.
                    </p>
                </div>
            );
        }
        const { rootComments, unparentedReplies } = groupComments(activeCommentsList);
        return (
            <div className="space-y-3">
                {rootComments.map(item => (
                    <div key={item.parent.id || item.parent.id_komentar} className="space-y-1.5">
                        {renderCommentItem(item.parent, false)}
                        {item.replies.length > 0 && (() => {
                            const parentKey = String(item.parent.id || item.parent.id_komentar);
                            const isExpanded = Boolean(expandedThreads[parentKey]);
                            return (
                                <div className="ml-6 sm:ml-8 pl-2.5 sm:pl-3 border-l-2 border-neutral-200/90 space-y-1.5 mt-1">
                                    <button
                                        type="button"
                                        onClick={() => toggleThread(parentKey)}
                                        className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-neutral-500 hover:text-neutral-900 transition-colors py-0.5 cursor-pointer select-none"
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
                                            {item.replies.map(reply => renderCommentItem(reply, true))}
                                        </div>
                                    )}
                                </div>
                            );
                        })()}
                    </div>
                ))}
                {unparentedReplies.map(reply => (
                    <div key={reply.id || reply.id_komentar} className="ml-6 sm:ml-8 pl-2.5 sm:pl-3 border-l-2 border-neutral-200/90">
                        {renderCommentItem(reply, true)}
                    </div>
                ))}
            </div>
        );
    };

    return (
        <div className="w-full max-w-[1680px] mx-auto space-y-4 pb-12">
            {/* Mobile Native Header */}
            <div className="flex sm:hidden items-center justify-between min-h-[44px] gap-2 pb-2 border-b border-neutral-100">
                {userRole === 'student' && (
                    <Link
                        href="/"
                        className="w-9 h-9 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-neutral-700 flex items-center justify-center transition-colors active:scale-95 shrink-0 cursor-pointer"
                        title="Kembali ke Dashboard"
                    >
                        <ArrowLeft className="w-4.5 h-4.5" />
                    </Link>
                )}

                <div className={clsx("flex-1 min-w-0", userRole === 'student' ? "text-center" : "text-left")}>
                    <h1 className="text-sm font-bold text-neutral-900 tracking-tight truncate">
                        Galeri Karya Siswa
                    </h1>
                    <p className="text-[10px] text-neutral-500 font-mono truncate">
                        {projects.length} Karya Terdaftar
                    </p>
                </div>

                {userRole === 'student' && (
                    <Link
                        href="/portfolio"
                        className="w-9 h-9 rounded-xl bg-white border border-neutral-200/90 text-neutral-700 flex items-center justify-center transition-colors active:scale-95 shrink-0 shadow-2xs"
                        title="Portofolio Saya"
                    >
                        <FolderKanban className="w-4 h-4 text-neutral-600" />
                    </Link>
                )}
            </div>

            {/* Desktop Header */}
            <div className="hidden sm:flex flex-row sm:items-center justify-between gap-3 pt-1">
                <div>
                    <h1 className="text-xl sm:text-2xl font-bold text-neutral-900 tracking-tight">
                        Galeri Karya Siswa
                    </h1>
                    <p className="text-xs text-neutral-500 mt-0.5">
                        Katalog proyek kejuruan dan portofolio teknologi siswa Digital Talent Program
                    </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                    <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-neutral-200/90 text-xs font-semibold text-neutral-800 shadow-2xs">
                        <span className="font-mono font-bold">{projects.length}</span>
                        <span className="text-neutral-500 font-medium">Karya</span>
                        {totalLikes > 0 && (
                            <>
                                <span className="text-neutral-300">•</span>
                                <span className="inline-flex items-center gap-1 text-neutral-600 font-mono">
                                    <Heart className="w-3 h-3 text-[#D6001C] fill-[#D6001C]" />
                                    <span>{totalLikes}</span>
                                </span>
                            </>
                        )}
                    </div>

                    <Link
                        href="/portfolio"
                        className="inline-flex items-center gap-1.5 h-8.5 px-3 bg-white hover:bg-neutral-50 border border-neutral-200/90 text-xs font-semibold text-neutral-700 rounded-xl shadow-2xs transition-colors cursor-pointer"
                        title="Buka Portofolio Pribadi"
                    >
                        <FolderKanban className="w-3.5 h-3.5 text-neutral-500" />
                        <span>Portofolio Saya</span>
                    </Link>
                </div>
            </div>

            {/* Filter Toolbar */}
            <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-2.5 pt-1">
                <div className="relative w-full lg:w-72 shrink-0">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-neutral-400" />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={e => setSearchQuery(e.target.value)}
                        placeholder="Cari karya, siswa, teknologi..."
                        className="w-full h-8 pl-8 pr-7 bg-white border border-neutral-200/90 rounded-xl text-xs text-neutral-800 placeholder-neutral-400 focus:border-[#D6001C] focus:outline-none transition-colors shadow-2xs"
                    />
                    {searchQuery && (
                        <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 cursor-pointer"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>
                    )}
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between lg:justify-end gap-2 overflow-hidden flex-1">
                    <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none py-0.5">
                        {CATEGORIES.map(cat => {
                            const isActive = activeCategory === cat.id;
                            return (
                                <button
                                    key={cat.id}
                                    type="button"
                                    onClick={() => setActiveCategory(cat.id)}
                                    className={clsx(
                                        "h-8 px-3 rounded-xl text-xs font-semibold whitespace-nowrap transition-all border cursor-pointer",
                                        isActive
                                            ? "bg-neutral-900 text-white border-neutral-900 shadow-2xs"
                                            : "bg-white text-neutral-600 border-neutral-200/90 hover:bg-neutral-50 hover:text-neutral-900 shadow-2xs"
                                    )}
                                >
                                    {cat.label}
                                </button>
                            );
                        })}
                    </div>

                    <select
                        value={classFilter}
                        onChange={e => setClassFilter(e.target.value)}
                        className="h-8 px-3 bg-white border border-neutral-200/90 rounded-xl text-xs font-semibold text-neutral-700 outline-none focus:border-[#D6001C] cursor-pointer shadow-2xs shrink-0 self-start sm:self-auto"
                    >
                        {ALL_CLASSES.map(cls => (
                            <option key={cls} value={cls}>{cls}</option>
                        ))}
                    </select>
                </div>
            </div>

            {/* Gallery Feed / Grid Area */}
            {isLoading ? (
                <GallerySkeleton />
            ) : filteredProjects.length === 0 ? (
                <div className="py-16 text-center border border-dashed border-neutral-200 rounded-2xl bg-white p-6 space-y-3">
                    <div className="w-10 h-10 rounded-full bg-neutral-100 flex items-center justify-center mx-auto text-neutral-400">
                        <Sparkles className="w-5 h-5 stroke-1" />
                    </div>
                    <div>
                        <p className="text-xs sm:text-sm font-bold text-neutral-800">
                            Tidak Ada Karya yang Sesuai
                        </p>
                        <p className="text-[11px] text-neutral-500 max-w-sm mx-auto mt-0.5">
                            {hasActiveFilters
                                ? 'Tidak ditemukan karya dengan kriteria pencarian atau filter yang dipilih.'
                                : 'Belum ada karya portofolio yang dipublikasikan di galeri sekolah.'}
                        </p>
                    </div>
                    {hasActiveFilters && (
                        <button
                            type="button"
                            onClick={handleResetFilters}
                            className="inline-flex items-center gap-1.5 h-8 px-3.5 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 text-xs font-semibold rounded-xl transition-colors cursor-pointer"
                        >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Reset Filter & Pencarian</span>
                        </button>
                    )}
                </div>
            ) : (
                <>
                    {/* 1. Mobile Feed (< sm): Full-Bleed Edge-to-Edge Instagram Feed */}
                    <div className="sm:hidden -mx-3.5 flex flex-col gap-0 divide-y-8 divide-neutral-100">
                        {filteredProjects.map(project => {
                            const idStr = String(project.id);
                            const isLiked = likedProjects[idStr] || false;
                            const currentLikes = projectLikes[idStr] ?? project.likes ?? 0;
                            const userIsCreator = isOwner(project);
                            const imgUrl = getSafeImageUrl(project.image);
                            const commentsList = projectComments[idStr] || project.comments || [];
                            const primaryLink = project.links.demo || project.links.link_karya || '';
                            const isDriveOrDoc = /drive\.google\.com|docs\.google\.com|\.pdf$/i.test(primaryLink);
                            const githubLink = project.links.github && project.links.github !== primaryLink ? project.links.github : null;
                            const figmaLink = project.links.figma && project.links.figma !== primaryLink ? project.links.figma : null;

                            return (
                                <article
                                    key={project.id}
                                    className="bg-white flex flex-col justify-between overflow-hidden pb-3"
                                >
                                    <div>
                                        {/* Creator Row Header */}
                                        <div className="p-3 flex items-center justify-between gap-2.5 border-b border-neutral-100/70">
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                <div className="w-8 h-8 rounded-full overflow-hidden bg-neutral-100 relative shrink-0 ring-1 ring-neutral-200">
                                                    <Image
                                                        src={getSafeAvatarUrl(undefined, project.student)}
                                                        alt={project.student}
                                                        fill
                                                        className="object-cover"
                                                    />
                                                </div>
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-1.5">
                                                        <span className="font-bold text-neutral-900 text-xs truncate">
                                                            {project.student}
                                                        </span>
                                                        {userIsCreator && (
                                                            <span className="px-1.5 py-0.2 rounded text-[9px] font-semibold bg-red-50 text-[#D6001C]">
                                                                Anda
                                                            </span>
                                                        )}
                                                    </div>
                                                    <p className="text-[10px] text-neutral-500 font-mono truncate">
                                                        {project.class} • SMK Telkom Sidoarjo
                                                    </p>
                                                </div>
                                            </div>

                                            {project.subject && (
                                                <span className="px-2 py-0.5 rounded-full text-[9px] font-semibold bg-neutral-100 text-neutral-600 border border-neutral-200/60 shrink-0">
                                                    {project.subject}
                                                </span>
                                            )}
                                        </div>

                                        {/* Media Canvas (Double Tap to Like) */}
                                        <div
                                            className="relative aspect-video w-full bg-neutral-950 flex items-center justify-center overflow-hidden cursor-pointer select-none"
                                            onClick={() => handleDoubleTapLike(project.id)}
                                        >
                                            {imgUrl ? (
                                                <Image
                                                    src={imgUrl}
                                                    alt={project.title}
                                                    fill
                                                    sizes="100vw"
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
                                                        setLightboxImage({ url: imgUrl, title: project.title });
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
                                                    onClick={() => toggleLike(project.id)}
                                                    className="text-neutral-800 hover:text-[#D6001C] transition-transform active:scale-75 cursor-pointer"
                                                    title="Sukai karya"
                                                >
                                                    <Heart
                                                        className={clsx(
                                                            "w-5 h-5 transition-colors",
                                                            isLiked ? "fill-[#D6001C] text-[#D6001C]" : "text-neutral-800"
                                                        )}
                                                    />
                                                </button>

                                                <button
                                                    type="button"
                                                    onClick={() => handleOpenCommentsModal(project)}
                                                    className="text-neutral-800 hover:text-neutral-900 transition-transform active:scale-75 cursor-pointer flex items-center gap-1"
                                                    title="Komentar karya"
                                                >
                                                    <MessageCircle className="w-5 h-5" />
                                                    {commentsList.length > 0 && (
                                                        <span className="text-xs font-mono font-semibold text-neutral-700">
                                                            {commentsList.length}
                                                        </span>
                                                    )}
                                                </button>
                                            </div>

                                            <div className="inline-flex items-center gap-1 text-[11px] font-mono text-neutral-400">
                                                <Eye className="w-3.5 h-3.5" />
                                                <span>{project.views || 0}</span>
                                            </div>
                                        </div>

                                        {/* Likes Count */}
                                        <div className="px-3.5 pb-1 text-xs font-bold text-neutral-900">
                                            {currentLikes > 0 ? (
                                                <span>{currentLikes} suka</span>
                                            ) : (
                                                <span className="text-neutral-400 font-normal">Belum ada suka</span>
                                            )}
                                        </div>

                                        {/* Caption Body: Title, Description, Tags, Links */}
                                        <div className="px-3.5 pb-2 space-y-1.5">
                                            <h3 className="font-bold text-neutral-900 text-xs sm:text-sm tracking-tight leading-snug">
                                                {project.title}
                                            </h3>

                                            {project.description && (
                                                <p className="text-[11px] sm:text-xs text-neutral-600 line-clamp-2 leading-relaxed">
                                                    {project.description}
                                                </p>
                                            )}

                                            {project.tags && project.tags.length > 0 && (
                                                <div className="flex flex-wrap gap-1 pt-0.5">
                                                    {project.tags.map(tag => (
                                                        <span
                                                            key={tag}
                                                            className="text-[10px] font-mono text-neutral-500"
                                                        >
                                                            #{tag}
                                                        </span>
                                                    ))}
                                                </div>
                                            )}

                                            <div className="flex flex-wrap items-center gap-1.5 pt-1.5">
                                                {primaryLink && (
                                                    <a
                                                        href={primaryLink}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="inline-flex items-center gap-1 h-6 px-2.5 bg-[#D6001C] hover:bg-[#A30015] active:scale-95 text-white text-[10px] font-semibold rounded-full shadow-2xs transition-all"
                                                    >
                                                        {isDriveOrDoc ? <FileText className="w-3 h-3" /> : <ExternalLink className="w-3 h-3" />}
                                                        <span>{isDriveOrDoc ? 'Dokumen' : 'Demo'}</span>
                                                    </a>
                                                )}

                                                {githubLink && (
                                                    <a
                                                        href={githubLink}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="inline-flex items-center gap-1 h-6 px-2.5 bg-neutral-900 hover:bg-neutral-800 text-white text-[10px] font-semibold rounded-full transition-all"
                                                    >
                                                        <Github className="w-3 h-3" />
                                                        <span>GitHub</span>
                                                    </a>
                                                )}

                                                {figmaLink && (
                                                    <a
                                                        href={figmaLink}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="inline-flex items-center gap-1 h-6 px-2.5 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 text-[10px] font-semibold rounded-full transition-all"
                                                    >
                                                        <Figma className="w-3 h-3" />
                                                        <span>Figma</span>
                                                    </a>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    {/* Footer: Quick trigger to open Mobile Bottom Sheet Modal */}
                                    <div className="px-3.5 py-2 border-t border-neutral-100/70 bg-white flex items-center justify-between">
                                        <button
                                            type="button"
                                            onClick={() => handleOpenCommentsModal(project)}
                                            className="text-[11px] text-neutral-500 hover:text-neutral-900 font-medium cursor-pointer transition-colors"
                                        >
                                            {commentsList.length > 0 ? (
                                                `Lihat ${commentsList.length} komentar`
                                            ) : (
                                                'Tulis komentar pertama...'
                                            )}
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() => handleOpenCommentsModal(project)}
                                            className="w-6 h-6 rounded-full hover:bg-neutral-200/70 text-neutral-400 hover:text-neutral-700 flex items-center justify-center transition-colors cursor-pointer"
                                            title="Buka komentar"
                                        >
                                            <MessageCircle className="w-3.5 h-3.5" />
                                        </button>
                                    </div>
                                </article>
                            );
                        })}
                    </div>

                    {/* 2. Desktop Grid (>= sm): Instagram Explore / Profile 3-Column Square Grid */}
                    <div className="hidden sm:grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4 lg:gap-5">
                        {filteredProjects.map(project => {
                            const idStr = String(project.id);
                            const isLiked = likedProjects[idStr] || false;
                            const currentLikes = projectLikes[idStr] ?? project.likes ?? 0;
                            const imgUrl = getSafeImageUrl(project.image);
                            const commentsList = projectComments[idStr] || project.comments || [];

                            return (
                                <div
                                    key={project.id}
                                    onClick={() => handleOpenCommentsModal(project)}
                                    className="group relative aspect-square rounded-2xl overflow-hidden bg-neutral-900 cursor-pointer border border-neutral-200/80 shadow-2xs hover:shadow-md transition-all duration-200 select-none"
                                >
                                    {/* Media Image */}
                                    {imgUrl ? (
                                        <Image
                                            src={imgUrl}
                                            alt={project.title}
                                            fill
                                            sizes="(max-width: 1024px) 50vw, 33vw"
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
                                            <span className="px-2 py-0.5 rounded-full text-[9px] font-semibold bg-black/60 backdrop-blur-xs text-white border border-white/10">
                                                {project.subject}
                                            </span>
                                        </div>
                                    )}

                                    {/* Hover Overlay: Instagram Explore Style */}
                                    <div className="absolute inset-0 bg-black/65 opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex flex-col justify-between p-4 text-white z-20 backdrop-blur-2xs">
                                        {/* Top: Student Creator Info */}
                                        <div className="flex items-center gap-2 min-w-0">
                                            <div className="w-6 h-6 rounded-full overflow-hidden bg-neutral-200 relative shrink-0 ring-1 ring-white/60">
                                                <Image
                                                    src={getSafeAvatarUrl(undefined, project.student)}
                                                    alt={project.student}
                                                    fill
                                                    className="object-cover"
                                                />
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <p className="text-xs font-bold text-white truncate">{project.student}</p>
                                                <p className="text-[10px] text-neutral-300 font-mono truncate">{project.class}</p>
                                            </div>
                                        </div>

                                        {/* Center: Heart & Comment Stats */}
                                        <div className="flex items-center justify-center gap-6 py-2">
                                            <div className="flex items-center gap-1.5 font-bold text-sm text-white drop-shadow-sm">
                                                <Heart className={clsx("w-5 h-5", isLiked ? "text-[#D6001C] fill-[#D6001C]" : "text-white fill-white")} />
                                                <span>{currentLikes}</span>
                                            </div>
                                            <div className="flex items-center gap-1.5 font-bold text-sm text-white drop-shadow-sm">
                                                <MessageCircle className="w-5 h-5 text-white fill-white" />
                                                <span>{commentsList.length}</span>
                                            </div>
                                        </div>

                                        {/* Bottom: Project Title & Tags */}
                                        <div className="space-y-0.5">
                                            <h4 className="text-xs font-bold text-white line-clamp-1 drop-shadow-sm">
                                                {project.title}
                                            </h4>
                                            {project.tags && project.tags.length > 0 && (
                                                <p className="text-[10px] text-neutral-300 font-mono truncate">
                                                    {project.tags.map(t => `#${t}`).join(' ')}
                                                </p>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </>
            )}

            {/* Modal Komentar & Bedah Karya */}
            {activeCommentProject && (
                <>
                    {/* A. Mobile View (< sm): Elevated Bottom Sheet Modal (h-[88vh] max-h-[92vh]) */}
                    <div className="sm:hidden fixed inset-0 z-50 flex flex-col justify-end animate-in fade-in duration-200">
                        <div
                            className="fixed inset-0 bg-black/60 backdrop-blur-2xs cursor-pointer"
                            onClick={handleCloseCommentsModal}
                        />

                        <div
                            className="relative z-10 w-full bg-white rounded-t-3xl h-[88vh] max-h-[92vh] flex flex-col shadow-2xl animate-in slide-in-from-bottom duration-300"
                            onClick={e => e.stopPropagation()}
                        >
                            {/* Drag Handle Bar */}
                            <div className="w-12 h-1.5 bg-neutral-300 rounded-full mx-auto my-2.5 shrink-0" />

                            {/* Sheet Header */}
                            <div className="flex items-center justify-between px-4 pb-3 pt-0.5 border-b border-neutral-100 shrink-0">
                                <div className="flex items-center gap-2.5 min-w-0 pr-2">
                                    <div className="w-8 h-8 rounded-full overflow-hidden bg-neutral-100 relative shrink-0 ring-1 ring-neutral-200">
                                        <Image
                                            src={getSafeAvatarUrl(undefined, activeCommentProject.student)}
                                            alt={activeCommentProject.student}
                                            fill
                                            className="object-cover"
                                        />
                                    </div>
                                    <div className="min-w-0">
                                        <h3 className="text-xs font-bold text-neutral-900 truncate">
                                            {activeCommentProject.title}
                                        </h3>
                                        <p className="text-[10px] text-neutral-500 font-mono truncate">
                                            Karya {activeCommentProject.student} • {activeCommentProject.class}
                                        </p>
                                    </div>
                                </div>

                                <button
                                    type="button"
                                    onClick={handleCloseCommentsModal}
                                    className="w-8 h-8 rounded-full hover:bg-neutral-100 text-neutral-500 hover:text-neutral-900 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                                    title="Tutup komentar"
                                >
                                    <X className="w-4.5 h-4.5" />
                                </button>
                            </div>

                            {/* Scrollable Comments Thread */}
                            <div className="flex-1 overflow-y-auto p-4 space-y-3">
                                {renderCommentThread()}
                            </div>

                            {/* Form Input Komentar di Mobile */}
                            <div className="border-t border-neutral-100 bg-neutral-50/80 p-3 shrink-0">
                                {replyingTo && (
                                    <div className="flex items-center justify-between bg-neutral-100 px-3 py-1.5 rounded-lg mb-2 text-xs text-neutral-600 animate-in fade-in duration-150">
                                        <div className="flex items-center gap-1.5 truncate">
                                            <CornerDownRight className="w-3.5 h-3.5 text-neutral-400" />
                                            <span>Membalas <strong className="text-neutral-900">@{replyingTo.author}</strong></span>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={handleCancelReply}
                                            className="text-neutral-400 hover:text-neutral-800 transition-colors p-0.5 cursor-pointer"
                                            title="Batal membalas"
                                        >
                                            <X className="w-3.5 h-3.5" />
                                        </button>
                                    </div>
                                )}

                                <form onSubmit={handleAddComment} className="flex items-center gap-2">
                                    <div className="w-8 h-8 rounded-full overflow-hidden bg-neutral-200 relative shrink-0">
                                        <Image
                                            src={getSafeAvatarUrl(currentUser?.foto_profil, currentUser?.nama_lengkap || 'User')}
                                            alt="Profil"
                                            fill
                                            className="object-cover"
                                        />
                                    </div>

                                    <input
                                        ref={mobileInputRef}
                                        type="text"
                                        placeholder={
                                            replyingTo
                                                ? `Tulis balasan untuk @${replyingTo.author}...`
                                                : isIndustryMentor
                                                ? "Tulis evaluasi teknis industri..."
                                                : isInternalMentor
                                                ? "Tulis arahan pengajar..."
                                                : "Tambahkan komentar..."
                                        }
                                        value={newComment}
                                        onChange={e => setNewComment(e.target.value)}
                                        className="flex-1 bg-white border border-neutral-200 rounded-full px-3.5 py-1.5 text-xs text-neutral-900 placeholder-neutral-400 focus:outline-none focus:border-[#D6001C] transition-colors"
                                    />

                                    <button
                                        type="submit"
                                        disabled={isSubmittingComment || !newComment.trim()}
                                        className="text-xs font-bold text-[#D6001C] hover:text-[#A30015] disabled:opacity-30 disabled:hover:text-[#D6001C] transition-colors px-2 py-1 cursor-pointer shrink-0"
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
                            onClick={handleCloseCommentsModal}
                        />

                        {/* Split Modal Container */}
                        <div
                            className="relative z-10 w-full max-w-5xl lg:max-w-6xl h-[86vh] max-h-[780px] bg-white rounded-3xl shadow-2xl overflow-hidden flex flex-row border border-neutral-200/90 animate-in zoom-in-95 duration-200"
                            onClick={e => e.stopPropagation()}
                        >
                            {/* Left Column: Media Canvas (60%) */}
                            <div className="w-[58%] lg:w-[62%] bg-neutral-950 relative flex items-center justify-center overflow-hidden select-none group">
                                {activeModalImgUrl ? (
                                    <div
                                        className="relative w-full h-full flex items-center justify-center cursor-pointer"
                                        onClick={() => handleDoubleTapLike(activeCommentProject.id)}
                                    >
                                        <Image
                                            src={activeModalImgUrl}
                                            alt={activeCommentProject.title}
                                            fill
                                            className="object-contain"
                                            sizes="(max-width: 1200px) 60vw, 800px"
                                        />

                                        {/* Zoom / Lightbox Trigger */}
                                        <button
                                            type="button"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setLightboxImage({ url: activeModalImgUrl, title: activeCommentProject.title });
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
                                        {activePrimaryLink && (
                                            <a
                                                href={activePrimaryLink}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center gap-1.5 h-7 px-3 bg-[#D6001C] hover:bg-[#A30015] active:scale-95 text-white text-xs font-semibold rounded-full shadow-2xs transition-all"
                                            >
                                                {activeIsDriveOrDoc ? <FileText className="w-3.5 h-3.5" /> : <ExternalLink className="w-3.5 h-3.5" />}
                                                <span>{activeIsDriveOrDoc ? 'Dokumen' : 'Live Demo'}</span>
                                            </a>
                                        )}
                                        {activeGithubLink && (
                                            <a
                                                href={activeGithubLink}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center gap-1.5 h-7 px-3 bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-semibold rounded-full border border-neutral-700 transition-all"
                                            >
                                                <Github className="w-3.5 h-3.5" />
                                                <span>GitHub</span>
                                            </a>
                                        )}
                                        {activeFigmaLink && (
                                            <a
                                                href={activeFigmaLink}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center gap-1.5 h-7 px-3 bg-white/90 hover:bg-white text-neutral-800 text-xs font-semibold rounded-full transition-all"
                                            >
                                                <Figma className="w-3.5 h-3.5" />
                                                <span>Figma</span>
                                            </a>
                                        )}
                                    </div>

                                    {activeCommentProject.subject && (
                                        <span className="px-2.5 py-1 rounded-full text-[10px] font-semibold bg-white/20 backdrop-blur-xs text-white border border-white/20">
                                            {activeCommentProject.subject}
                                        </span>
                                    )}
                                </div>
                            </div>

                            {/* Right Column: Review & Comments Sidebar (40%) */}
                            <div className="w-[42%] lg:w-[38%] bg-white flex flex-col h-full border-l border-neutral-200/90">
                                {/* Header: Student Info & Close Button */}
                                <div className="p-4 border-b border-neutral-100 flex items-center justify-between gap-3 shrink-0">
                                    <div className="flex items-center gap-2.5 min-w-0">
                                        <div className="w-9 h-9 rounded-full overflow-hidden bg-neutral-100 relative shrink-0 ring-1 ring-neutral-200">
                                            <Image
                                                src={getSafeAvatarUrl(undefined, activeCommentProject.student)}
                                                alt={activeCommentProject.student}
                                                fill
                                                className="object-cover"
                                            />
                                        </div>
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-1.5">
                                                <span className="font-bold text-neutral-900 text-xs truncate">
                                                    {activeCommentProject.student}
                                                </span>
                                                {isOwner(activeCommentProject) && (
                                                    <span className="px-1.5 py-0.2 rounded text-[9px] font-semibold bg-red-50 text-[#D6001C]">
                                                        Anda
                                                    </span>
                                                )}
                                            </div>
                                            <p className="text-[10px] text-neutral-500 font-mono truncate">
                                                {activeCommentProject.class} • SMK Telkom Sidoarjo
                                            </p>
                                        </div>
                                    </div>

                                    <button
                                        type="button"
                                        onClick={handleCloseCommentsModal}
                                        className="w-8 h-8 rounded-full hover:bg-neutral-100 text-neutral-500 hover:text-neutral-900 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                                        title="Tutup dialog"
                                    >
                                        <X className="w-4.5 h-4.5" />
                                    </button>
                                </div>

                                {/* Scrollable Body: Description + Comments Thread */}
                                <div className="flex-1 overflow-y-auto p-4 space-y-4">
                                    {/* Project Header Info */}
                                    <div className="space-y-1.5 pb-3 border-b border-neutral-100">
                                        <h3 className="font-bold text-neutral-900 text-sm leading-snug">
                                            {activeCommentProject.title}
                                        </h3>
                                        {activeCommentProject.description && (
                                            <p className="text-xs text-neutral-600 leading-relaxed whitespace-pre-line">
                                                {activeCommentProject.description}
                                            </p>
                                        )}
                                        {activeCommentProject.tags && activeCommentProject.tags.length > 0 && (
                                            <div className="flex flex-wrap gap-1 pt-1">
                                                {activeCommentProject.tags.map(tag => (
                                                    <span key={tag} className="text-[10px] font-mono text-neutral-500">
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
                                                onClick={() => toggleLike(activeCommentProject.id)}
                                                className="text-neutral-800 hover:text-[#D6001C] transition-transform active:scale-75 cursor-pointer"
                                                title="Sukai karya"
                                            >
                                                <Heart
                                                    className={clsx(
                                                        "w-5 h-5 transition-colors",
                                                        activeIsLiked ? "fill-[#D6001C] text-[#D6001C]" : "text-neutral-800"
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

                                        <div className="inline-flex items-center gap-1 text-[11px] font-mono text-neutral-400">
                                            <Eye className="w-3.5 h-3.5" />
                                            <span>{activeCommentProject.views || 0} tayangan</span>
                                        </div>
                                    </div>

                                    {/* Likes count & Date */}
                                    <div className="space-y-0.5">
                                        <p className="text-xs font-bold text-neutral-900">
                                            {activeLikesCount > 0 ? `${activeLikesCount} suka` : 'Belum ada suka'}
                                        </p>
                                        {activeCommentProject.createdAt && (
                                            <p className="text-[10px] text-neutral-400 font-mono">
                                                {formatPublishDate(activeCommentProject.createdAt)}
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
                                                onClick={handleCancelReply}
                                                className="text-neutral-400 hover:text-neutral-800 transition-colors p-0.5 cursor-pointer"
                                                title="Batal membalas"
                                            >
                                                <X className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                    )}

                                    {/* Comment Input */}
                                    <form onSubmit={handleAddComment} className="flex items-center gap-2 pt-1 border-t border-neutral-100">
                                        <div className="w-7 h-7 rounded-full overflow-hidden bg-neutral-200 relative shrink-0">
                                            <Image
                                                src={getSafeAvatarUrl(currentUser?.foto_profil, currentUser?.nama_lengkap || 'User')}
                                                alt="Profil"
                                                fill
                                                className="object-cover"
                                            />
                                        </div>
                                        <input
                                            ref={desktopInputRef}
                                            type="text"
                                            placeholder={
                                                replyingTo
                                                    ? `Tulis balasan untuk @${replyingTo.author}...`
                                                    : isIndustryMentor
                                                    ? "Tulis evaluasi teknis industri..."
                                                    : isInternalMentor
                                                    ? "Tulis arahan pengajar..."
                                                    : "Tambahkan komentar..."
                                            }
                                            value={newComment}
                                            onChange={e => setNewComment(e.target.value)}
                                            className="flex-1 bg-white border border-neutral-200 rounded-full px-3.5 py-1.5 text-xs text-neutral-900 placeholder-neutral-400 focus:outline-none focus:border-[#D6001C] transition-colors"
                                        />
                                        <button
                                            type="submit"
                                            disabled={isSubmittingComment || !newComment.trim()}
                                            className="text-xs font-bold text-[#D6001C] hover:text-[#A30015] disabled:opacity-30 disabled:hover:text-[#D6001C] transition-colors px-2 py-1 cursor-pointer shrink-0"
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
            )}

            {/* Lightbox Modal untuk Pratinjau Gambar Penuh */}
            {lightboxImage && (
                <div
                    className="fixed inset-0 z-50 bg-black/95 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-200"
                    onClick={() => setLightboxImage(null)}
                >
                    <button
                        type="button"
                        onClick={() => setLightboxImage(null)}
                        className="absolute top-4 right-4 p-2 text-white/80 hover:text-white rounded-full bg-white/10 hover:bg-white/20 transition-colors cursor-pointer"
                        title="Tutup pratinjau"
                    >
                        <X className="w-5 h-5" />
                    </button>
                    <div
                        className="relative max-w-6xl max-h-[88vh] w-full h-[82vh]"
                        onClick={e => e.stopPropagation()}
                    >
                        <Image
                            src={lightboxImage.url}
                            alt={lightboxImage.title}
                            fill
                            className="object-contain"
                        />
                    </div>
                </div>
            )}
        </div>
    );
}

export default function GalleryPage() {
    return (
        <Suspense fallback={<GallerySkeleton />}>
            <GalleryContent />
        </Suspense>
    );
}
