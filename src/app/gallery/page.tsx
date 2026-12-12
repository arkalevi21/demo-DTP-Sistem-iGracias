'use client';

import { useState, useEffect, useMemo, useRef, Suspense } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import {
    Search,
    X,
    FolderKanban,
    RotateCcw,
    Sparkles,
    Loader2,
    Trash2,
} from 'lucide-react';
import clsx from 'clsx';
import { galleryService } from '@/services/galleryService';
import { subjectService } from '@/services/subjectService';
import { authService, authStorage } from '@/services/authService';
import { useSidebar } from '@/components/SidebarContext';
import { Project, ProjectComment, AppUserDTO, SubjectDTO } from '@/types';
import { Modal } from '@/components/ui/Modal';
import { Toast, FormNotice } from '@/components/ui/Toast';
import { GalleryFeedGrid } from '@/components/features/gallery/GalleryFeedGrid';
import { GalleryCommentsModal, ReplyTarget } from '@/components/features/gallery/GalleryCommentsModal';

interface BidangFilterOption {
    id: string;
    label: string;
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

function getLikedStorageKey(uid: string): string {
    return `dtp_gallery_liked_${uid || 'guest'}`;
}

function readStoredLikes(uid: string): Record<string, boolean> {
    if (typeof window === 'undefined') return {};
    try {
        const raw = localStorage.getItem(getLikedStorageKey(uid));
        if (!raw) return {};
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
        return {};
    }
}

function writeStoredLikes(uid: string, map: Record<string, boolean>) {
    if (typeof window === 'undefined') return;
    try {
        localStorage.setItem(getLikedStorageKey(uid), JSON.stringify(map));
    } catch {
        // ignore storage quota errors
    }
}

function GalleryContent() {
    const searchParams = useSearchParams();
    const router = useRouter();
    const { userRole } = useSidebar();

    const [projects, setProjects] = useState<Project[]>([]);
    const [subjects, setSubjects] = useState<SubjectDTO[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [currentUser, setCurrentUser] = useState<AppUserDTO | null>(null);

    // Filters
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
    const [commentDeleteModal, setCommentDeleteModal] = useState<{
        isOpen: boolean;
        commentId: string | null;
    }>({ isOpen: false, commentId: null });
    const [expandedThreads, setExpandedThreads] = useState<Record<string, boolean>>({});
    const [galleryError, setGalleryError] = useState<string | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const errorTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const showGalleryError = (msg: string) => {
        if (errorTimerRef.current) clearTimeout(errorTimerRef.current);
        setGalleryError(msg);
        errorTimerRef.current = setTimeout(() => setGalleryError(null), 3500);
    };

    useEffect(() => {
        return () => {
            if (errorTimerRef.current) clearTimeout(errorTimerRef.current);
        };
    }, []);

    const mobileInputRef = useRef<HTMLInputElement>(null);
    const desktopInputRef = useRef<HTMLInputElement>(null);
    const lastTapRef = useRef<Record<string, number>>({});
    const likeInFlightRef = useRef<Set<string>>(new Set());

    const focusCommentInput = (focusMobile: boolean = false) => {
        setTimeout(() => {
            if (typeof window === 'undefined') return;
            if (window.innerWidth >= 640) {
                desktopInputRef.current?.focus();
            } else if (focusMobile) {
                mobileInputRef.current?.focus();
            }
        }, 120);
    };

    const effectiveUser = currentUser || authStorage.getUser();
    const currentRole = String(effectiveUser?.role || userRole || '').toLowerCase();
    const isIndustryMentor = currentRole === 'industry_mentor' || currentRole === 'pengajar_industri';
    const isInternalMentor = currentRole === 'internal_mentor' || currentRole === 'pengajar_internal';
    const isAdmin = currentRole === 'admin';
    const currentUserId = String(effectiveUser?.id_user || effectiveUser?.id || '');

    useEffect(() => {
        let isMounted = true;
        const cachedUser = authStorage.getUser();
        const cachedUid = String(cachedUser?.id_user || cachedUser?.id || '');

        Promise.all([
            galleryService.getAll(undefined, cachedUid),
            subjectService.getAll().catch(() => []),
            authService.getCurrentUser().catch(() => cachedUser),
        ]).then(async ([data, subjectList, user]) => {
            if (!isMounted) return;
            const subjectMap = new Map<string, string>();
            (subjectList || []).forEach((s) => {
                if (s.id && s.name) subjectMap.set(String(s.id), s.name);
            });
            const list = (data || []).map((p) => {
                if (p.studentBidangId && (!p.subject || p.subject === 'Bidang Keahlian')) {
                    const matchedName = subjectMap.get(String(p.studentBidangId));
                    if (matchedName) return { ...p, subject: matchedName };
                }
                return p;
            });
            setProjects(list);
            setSubjects(subjectList || []);
            if (user) setCurrentUser(user);

            const resolvedUid = String(
                user?.id_user ||
                    user?.id ||
                    authStorage.getUser()?.id_user ||
                    authStorage.getUser()?.id ||
                    ''
            );
            const storedLikedMap = readStoredLikes(resolvedUid);

            const initialLikes: Record<string, number> = {};
            const initialLikedMap: Record<string, boolean> = {};
            const initialComments: Record<string, ProjectComment[]> = {};
            const unknownLikeIds: (string | number)[] = [];

            list.forEach((p) => {
                const idStr = String(p.id);
                initialLikes[idStr] = p.likes;

                let resolvedLiked: boolean | undefined =
                    typeof p.isLiked === 'boolean' ? p.isLiked : undefined;
                if (
                    resolvedLiked === undefined &&
                    p.likedUserIds &&
                    p.likedUserIds.length > 0 &&
                    resolvedUid
                ) {
                    resolvedLiked = p.likedUserIds.includes(resolvedUid);
                }

                if (typeof resolvedLiked === 'boolean') {
                    if (resolvedLiked) initialLikedMap[idStr] = true;
                } else {
                    if (storedLikedMap[idStr] && p.likes > 0) {
                        initialLikedMap[idStr] = true;
                    }
                    if (p.likes > 0) {
                        unknownLikeIds.push(p.id);
                    }
                }

                if (p.comments && Array.isArray(p.comments)) {
                    initialComments[idStr] = p.comments;
                }
            });

            writeStoredLikes(resolvedUid, initialLikedMap);
            setLikedProjects(initialLikedMap);
            setProjectLikes(initialLikes);
            setProjectComments(initialComments);
            setIsLoading(false);

            // Jika endpoint daftar tidak menyertakan flag per-user (is_liked / likes[]), hidrasi dari detail portofolio agar status like sinkron lintas perangkat
            if (unknownLikeIds.length > 0 && resolvedUid) {
                try {
                    const details = await Promise.all(
                        unknownLikeIds.slice(0, 12).map((pid) =>
                            galleryService.getById(pid, resolvedUid).catch(() => null)
                        )
                    );
                    if (!isMounted) return;

                    let hasAnyServerFlag = false;
                    const syncedLikedMap = { ...initialLikedMap };
                    const syncedLikesCount = { ...initialLikes };

                    details.forEach((detail) => {
                        if (!detail) return;
                        const idStr = String(detail.id);
                        syncedLikesCount[idStr] = detail.likes;
                        if (typeof detail.isLiked === 'boolean') {
                            hasAnyServerFlag = true;
                            if (detail.isLiked) {
                                syncedLikedMap[idStr] = true;
                            } else {
                                delete syncedLikedMap[idStr];
                            }
                        } else if (
                            detail.likedUserIds &&
                            detail.likedUserIds.length > 0
                        ) {
                            hasAnyServerFlag = true;
                            if (detail.likedUserIds.includes(resolvedUid)) {
                                syncedLikedMap[idStr] = true;
                            } else {
                                delete syncedLikedMap[idStr];
                            }
                        }
                    });

                    if (hasAnyServerFlag) {
                        writeStoredLikes(resolvedUid, syncedLikedMap);
                        setLikedProjects(syncedLikedMap);
                        setProjectLikes(syncedLikesCount);
                    }
                } catch {
                    // abaikan kegagalan hidrasi opsional
                }
            }
        }).catch(() => {
            if (isMounted) {
                setLoadError('Gagal memuat daftar karya dari server. Periksa koneksi Anda lalu muat ulang.');
                setIsLoading(false);
            }
        });

        return () => { isMounted = false; };
    }, []);

    useEffect(() => {
        if (projects.length === 0) return;
        const targetProjectId = searchParams.get('project');
        if (targetProjectId) {
            const found = projects.find(p => String(p.id) === String(targetProjectId));
            if (found) {
                setActiveCommentProject(found);
            }
        }
    }, [searchParams, projects]);

    // Lock background scroll completely when modal is open (iOS Safari position:fixed pattern)
    useEffect(() => {
        if (!activeCommentProject || typeof window === 'undefined') return;

        const scrollY = window.scrollY;
        const html = document.documentElement;
        const body = document.body;
        const prevStyle = {
            htmlOverscroll: html.style.overscrollBehavior,
            htmlOverflow: html.style.overflow,
            htmlHeight: html.style.height,
            position: body.style.position,
            top: body.style.top,
            left: body.style.left,
            right: body.style.right,
            width: body.style.width,
            overflow: body.style.overflow,
        };

        body.style.position = 'fixed';
        body.style.top = `-${scrollY}px`;
        body.style.left = '0';
        body.style.right = '0';
        body.style.width = '100%';
        body.style.overflow = 'hidden';
        html.style.overscrollBehavior = 'none';
        html.style.overflow = 'hidden';
        html.style.height = '100%';

        return () => {
            html.style.overscrollBehavior = prevStyle.htmlOverscroll;
            html.style.overflow = prevStyle.htmlOverflow;
            html.style.height = prevStyle.htmlHeight;
            body.style.position = prevStyle.position;
            body.style.top = prevStyle.top;
            body.style.left = prevStyle.left;
            body.style.right = prevStyle.right;
            body.style.width = prevStyle.width;
            body.style.overflow = prevStyle.overflow;
            window.scrollTo({ top: scrollY, behavior: 'instant' as ScrollBehavior });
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
        if (likeInFlightRef.current.has(idStr)) return;
        likeInFlightRef.current.add(idStr);

        const isCurrentlyLiked = Boolean(likedProjects[idStr]);
        const prevCount = projectLikes[idStr] ?? projects.find((p) => String(p.id) === idStr)?.likes ?? 0;
        const optimisticLiked = !isCurrentlyLiked;
        const optimisticCount = Math.max(0, prevCount + (isCurrentlyLiked ? -1 : 1));

        setLikedProjects((prev) => {
            const updated = { ...prev };
            if (optimisticLiked) updated[idStr] = true;
            else delete updated[idStr];
            writeStoredLikes(currentUserId, updated);
            return updated;
        });
        setProjectLikes((prev) => ({
            ...prev,
            [idStr]: optimisticCount,
        }));

        try {
            const res = await galleryService.toggleLike(projectId);
            const finalCount = typeof res.totalLikes === 'number' ? res.totalLikes : optimisticCount;
            const finalLiked = typeof res.isLiked === 'boolean' ? res.isLiked : optimisticLiked;

            setProjectLikes((prev) => ({ ...prev, [idStr]: finalCount }));
            setLikedProjects((prev) => {
                const updated = { ...prev };
                if (finalLiked) updated[idStr] = true;
                else delete updated[idStr];
                writeStoredLikes(currentUserId, updated);
                return updated;
            });
            setProjects((prev) =>
                prev.map((p) =>
                    String(p.id) === idStr ? { ...p, likes: finalCount, isLiked: finalLiked } : p
                )
            );
        } catch {
            setLikedProjects((prev) => {
                const reverted = { ...prev };
                if (isCurrentlyLiked) reverted[idStr] = true;
                else delete reverted[idStr];
                writeStoredLikes(currentUserId, reverted);
                return reverted;
            });
            setProjectLikes((prev) => ({
                ...prev,
                [idStr]: prevCount,
            }));
            showGalleryError('Gagal memperbarui tanda suka. Periksa koneksi Anda.');
        } finally {
            likeInFlightRef.current.delete(idStr);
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
        focusCommentInput(false);
    };

    const handleCloseCommentsModal = () => {
        mobileInputRef.current?.blur();
        desktopInputRef.current?.blur();
        setActiveCommentProject(null);
        setNewComment('');
        setReplyingTo(null);
        if (typeof window !== 'undefined') {
            window.history.replaceState(null, '', '/gallery');
        }
    };

    const handleNavigateProfileFromModal = (href: string) => {
        mobileInputRef.current?.blur();
        desktopInputRef.current?.blur();
        setActiveCommentProject(null);
        setNewComment('');
        setReplyingTo(null);
        router.push(href);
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
        focusCommentInput(true);
    };

    const handleCancelReply = () => {
        setReplyingTo(null);
        setNewComment('');
    };

    const handleAddComment = async (e?: React.FormEvent) => {
        if (e) e.preventDefault();
        if (!activeCommentProject || isSubmittingComment) return;
        const textToSubmit = newComment.trim();
        if (!textToSubmit) {
            showGalleryError('Tuliskan komentar terlebih dahulu sebelum mengirim.');
            return;
        }
        if (textToSubmit.length > 500) {
            showGalleryError('Komentar maksimal 500 karakter.');
            return;
        }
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
            showGalleryError('Gagal mengirim komentar. Silakan coba lagi.');
        } finally {
            setIsSubmittingComment(false);
        }
    };

    const handleDeleteComment = (commentId: string) => {
        setCommentDeleteModal({ isOpen: true, commentId });
    };

    const handleConfirmDeleteComment = async () => {
        const commentId = commentDeleteModal.commentId;
        if (!commentId || !activeCommentProject) return;
        const projectIdStr = String(activeCommentProject.id);
        setDeletingCommentId(commentId);
        try {
            await galleryService.deleteKomentar(commentId);
            setProjectComments(prev => ({
                ...prev,
                [projectIdStr]: (prev[projectIdStr] || []).filter(c => c.id !== commentId && c.id_komentar !== commentId)
            }));
        } catch {
            showGalleryError('Gagal menghapus komentar dari server.');
        } finally {
            setDeletingCommentId(null);
            setCommentDeleteModal({ isOpen: false, commentId: null });
        }
    };

    const isOwner = (project: Project) => {
        if (!currentUser) return false;
        return (
            String(project.studentId) === String(currentUser.id_user || currentUser.id) ||
            String(project.student).toLowerCase() === String(currentUser.nama_lengkap || currentUser.name).toLowerCase()
        );
    };

    const bidangOptions = useMemo<BidangFilterOption[]>(() => {
        const seen = new Map<string, string>();
        subjects.forEach((s) => {
            const name = s.name?.trim();
            if (name && !seen.has(name.toLowerCase())) {
                seen.set(name.toLowerCase(), name);
            }
        });
        const sorted = Array.from(seen.values()).sort((a, b) => a.localeCompare(b, 'id'));
        return [
            { id: 'all', label: 'Semua Bidang' },
            ...sorted.map((name) => ({ id: name, label: name })),
        ];
    }, [subjects]);

    const filteredProjects = useMemo(() => {
        return projects.filter(project => {
            if (activeCategory !== 'all') {
                const target = activeCategory.toLowerCase();
                const projBidang = (project.subject || project.category || '').trim().toLowerCase();
                if (projBidang !== target) return false;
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
    }, [projects, activeCategory, searchQuery]);

    const handleResetFilters = () => {
        setActiveCategory('all');
        setSearchQuery('');
    };

    const hasActiveFilters = activeCategory !== 'all' || searchQuery.trim().length > 0;

    return (
        <div className="w-full max-w-[1680px] mx-auto space-y-4 pb-12">
            <Toast
                message={galleryError}
                variant="error"
                onClose={() => setGalleryError(null)}
            />
            {loadError && (
                <FormNotice variant="error" onClose={() => setLoadError(null)}>
                    {loadError}
                </FormNotice>
            )}
            {/* Desktop Header (pada mobile judul & tombol kembali tampil di TopHeader app bar) */}
            <div className="hidden md:flex flex-row sm:items-center justify-between gap-3 pt-1">
                <div>
                    <h1 className="text-xl sm:text-2xl font-bold text-neutral-900 tracking-tight">
                        Galeri Karya Siswa
                    </h1>
                    <p className="text-xs text-neutral-500 mt-0.5">
                        Katalog proyek kejuruan dan portofolio teknologi siswa Digital Talent Program
                    </p>
                </div>

                {currentRole === 'student' && (
                    <div className="flex items-center gap-2 shrink-0">
                        <Link
                            href="/portfolio"
                            className="inline-flex items-center gap-1.5 h-8.5 px-3 bg-white hover:bg-neutral-50 border border-neutral-200/90 text-xs font-semibold text-neutral-700 rounded-xl shadow-2xs transition-colors cursor-pointer"
                            title="Buka Portofolio Pribadi"
                        >
                            <FolderKanban className="w-3.5 h-3.5 text-neutral-500" />
                            <span>Portofolio Saya</span>
                        </Link>
                    </div>
                )}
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
                        className="w-full h-10 sm:h-9 pl-8 pr-8 bg-white border border-neutral-200/90 rounded-xl text-base sm:text-xs text-neutral-800 placeholder-neutral-400 focus:border-[#D6001C] focus:outline-none transition-colors shadow-2xs"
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

                <div className="flex items-center justify-between lg:justify-end gap-2 overflow-hidden flex-1">
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
                        {bidangOptions.map(cat => {
                            const isActive = activeCategory === cat.id;
                            return (
                                <button
                                    key={cat.id}
                                    type="button"
                                    onClick={() => setActiveCategory(cat.id)}
                                    className={clsx(
                                        "h-9 sm:h-8 px-3.5 sm:px-3 rounded-xl text-[13px] sm:text-xs font-semibold whitespace-nowrap transition-all border cursor-pointer",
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
                <GalleryFeedGrid
                    filteredProjects={filteredProjects}
                    likedProjects={likedProjects}
                    projectLikes={projectLikes}
                    projectComments={projectComments}
                    heartPopId={heartPopId}
                    isOwner={isOwner}
                    onDoubleTapLike={handleDoubleTapLike}
                    onToggleLike={toggleLike}
                    onOpenCommentsModal={handleOpenCommentsModal}
                    onOpenLightbox={setLightboxImage}
                />
            )}

            {/* Modal Komentar & Bedah Karya */}
            <GalleryCommentsModal
                project={activeCommentProject}
                currentUser={currentUser}
                currentUserId={currentUserId}
                isAdmin={isAdmin}
                isIndustryMentor={isIndustryMentor}
                isInternalMentor={isInternalMentor}
                projectComments={projectComments}
                likedProjects={likedProjects}
                projectLikes={projectLikes}
                heartPopId={heartPopId}
                expandedThreads={expandedThreads}
                replyingTo={replyingTo}
                newComment={newComment}
                setNewComment={setNewComment}
                isSubmittingComment={isSubmittingComment}
                deletingCommentId={deletingCommentId}
                mobileInputRef={mobileInputRef}
                desktopInputRef={desktopInputRef}
                isOwner={isOwner}
                onClose={handleCloseCommentsModal}
                onNavigateProfile={handleNavigateProfileFromModal}
                onDoubleTapLike={handleDoubleTapLike}
                onToggleLike={toggleLike}
                onOpenLightbox={setLightboxImage}
                onToggleThread={toggleThread}
                onStartReply={handleStartReply}
                onCancelReply={handleCancelReply}
                onDeleteComment={handleDeleteComment}
                onAddComment={handleAddComment}
            />

            {/* Modal Konfirmasi Hapus Komentar */}
            <Modal
                isOpen={commentDeleteModal.isOpen}
                onClose={() => {
                    if (!deletingCommentId) setCommentDeleteModal({ isOpen: false, commentId: null });
                }}
                title="Hapus Komentar?"
                size="sm"
                footer={
                    <>
                        <button
                            type="button"
                            disabled={Boolean(deletingCommentId)}
                            onClick={() => setCommentDeleteModal({ isOpen: false, commentId: null })}
                            className="h-9 px-4 rounded-xl text-xs font-semibold text-neutral-700 bg-neutral-100 hover:bg-neutral-200 transition-colors cursor-pointer disabled:opacity-50"
                        >
                            Batal
                        </button>
                        <button
                            type="button"
                            disabled={Boolean(deletingCommentId)}
                            onClick={handleConfirmDeleteComment}
                            className="h-9 px-4 rounded-xl text-xs font-bold text-white bg-[#D6001C] hover:bg-[#A30015] transition-colors cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50"
                        >
                            {deletingCommentId && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                            <span>{deletingCommentId ? 'Menghapus...' : 'Hapus'}</span>
                        </button>
                    </>
                }
            >
                <div className="flex items-start gap-3">
                    <div className="h-9 w-9 rounded-xl bg-neutral-100 border border-neutral-200 text-[#D6001C] flex items-center justify-center shrink-0">
                        <Trash2 className="w-4 h-4" />
                    </div>
                    <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed pt-0.5">
                        Komentar yang dihapus tidak dapat dikembalikan. Lanjutkan menghapus komentar ini?
                    </p>
                </div>
            </Modal>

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
