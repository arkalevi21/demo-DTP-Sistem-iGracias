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
    ChevronDown,
    Check,
    Layers,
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
import { shouldBypassImageOptimization } from '@/utils/imageHelper';
import { containsProfanity } from '@/utils/profanityFilter';

interface BidangFilterOption {
    id: string;
    label: string;
}

function GallerySkeleton() {
    return (
        <div>
            <div className="sm:hidden -mx-3.5 flex flex-col gap-0 divide-y divide-neutral-200/80 border-y border-neutral-200/80">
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

    const [activeCategory, setActiveCategory] = useState('all');
    const [searchQuery, setSearchQuery] = useState('');
    const [isBidangFilterOpen, setIsBidangFilterOpen] = useState(false);
    const bidangFilterRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!isBidangFilterOpen) return;
        const handleOutside = (e: MouseEvent) => {
            if (bidangFilterRef.current && !bidangFilterRef.current.contains(e.target as Node)) {
                setIsBidangFilterOpen(false);
            }
        };
        const handleEsc = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setIsBidangFilterOpen(false);
        };
        document.addEventListener('mousedown', handleOutside);
        document.addEventListener('keydown', handleEsc);
        return () => {
            document.removeEventListener('mousedown', handleOutside);
            document.removeEventListener('keydown', handleEsc);
        };
    }, [isBidangFilterOpen]);

    const [likedProjects, setLikedProjects] = useState<Record<string, boolean>>({});
    const [projectLikes, setProjectLikes] = useState<Record<string, number>>({});
    const [heartPopId, setHeartPopId] = useState<string | null>(null);

    const [lightboxImage, setLightboxImage] = useState<{ url: string; title: string } | null>(null);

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
    const [moderationFilter, setModerationFilter] = useState<'approved' | 'pending' | 'rejected'>('approved');
    const [moderatingId, setModeratingId] = useState<string | null>(null);
    const [rejectModal, setRejectModal] = useState<{ isOpen: boolean; project: Project | null; reason: string }>({
        isOpen: false,
        project: null,
        reason: '',
    });
    const [galleryError, setGalleryError] = useState<string | null>(null);
    const [galleryNotice, setGalleryNotice] = useState<string | null>(null);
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
        const cachedRole = String(cachedUser?.role || '').toLowerCase();
        const fetchScope = cachedRole === 'admin' ? 'all' : 'gallery';

        Promise.all([
            galleryService.getAll(undefined, cachedUid, { scope: fetchScope }),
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

    useEffect(() => {
        if (!activeCommentProject || typeof window === 'undefined') return;

        const savedScrollY = window.scrollY;
        const html = document.documentElement;
        const body = document.body;
        const prevStyle = {
            htmlOverscroll: html.style.overscrollBehavior,
            htmlOverflow: html.style.overflow,
            bodyOverflow: body.style.overflow,
            bodyOverscroll: body.style.overscrollBehavior,
        };

        html.style.overscrollBehavior = 'none';
        html.style.overflow = 'hidden';
        body.style.overflow = 'hidden';
        body.style.overscrollBehavior = 'none';

        return () => {
            html.style.overscrollBehavior = prevStyle.htmlOverscroll;
            html.style.overflow = prevStyle.htmlOverflow;
            body.style.overflow = prevStyle.bodyOverflow;
            body.style.overscrollBehavior = prevStyle.bodyOverscroll;
            if (Math.abs(window.scrollY - savedScrollY) > 2) {
                window.scrollTo({ top: savedScrollY, behavior: 'instant' as ScrollBehavior });
            }
        };
    }, [activeCommentProject]);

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
        const targetProject =
            projects.find((p) => String(p.id) === idStr) ||
            (activeCommentProject && String(activeCommentProject.id) === idStr ? activeCommentProject : null);
        if (targetProject?.status && targetProject.status !== 'approved') {
            showGalleryError('Karya harus disetujui Admin terlebih dahulu sebelum dapat disukai.');
            return;
        }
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
        const targetProject =
            projects.find((p) => String(p.id) === idStr) ||
            (activeCommentProject && String(activeCommentProject.id) === idStr ? activeCommentProject : null);
        if (targetProject?.status && targetProject.status !== 'approved') return;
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
        focusCommentInput(false);
    };

    const handleCloseCommentsModal = () => {
        mobileInputRef.current?.blur();
        desktopInputRef.current?.blur();
        setActiveCommentProject(null);
        setNewComment('');
        setReplyingTo(null);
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
        const mentionHandle = comment.authorUsername?.trim() || comment.author.replace(/\s+/g, '');
        setReplyingTo({
            id: comment.id,
            author: comment.author,
            username: mentionHandle,
        });
        setExpandedThreads(prev => ({
            ...prev,
            [comment.id]: true
        }));
        setNewComment(`@${mentionHandle} `);
        focusCommentInput(true);
    };

    const handleCancelReply = () => {
        setReplyingTo(null);
        setNewComment('');
    };

    const handleAddComment = async (e?: React.FormEvent) => {
        if (e) e.preventDefault();
        if (!activeCommentProject || isSubmittingComment) return;
        if (activeCommentProject.status && activeCommentProject.status !== 'approved') {
            showGalleryError('Karya harus disetujui Admin terlebih dahulu sebelum dapat dikomentari.');
            return;
        }
        const textToSubmit = newComment.trim();
        if (!textToSubmit) {
            showGalleryError('Tuliskan komentar terlebih dahulu sebelum mengirim.');
            return;
        }
        if (textToSubmit.length > 500) {
            showGalleryError('Komentar maksimal 500 karakter.');
            return;
        }
        if (containsProfanity(textToSubmit)) {
            showGalleryError('Komentar mengandung kata yang tidak pantas. Harap gunakan bahasa yang sopan.');
            return;
        }
        const projectIdStr = String(activeCommentProject.id);
        setIsSubmittingComment(true);

        try {
            const added = await galleryService.addKomentar(
                activeCommentProject.id,
                textToSubmit,
                replyingTo?.id || null
            );
            const user = currentUser || authStorage.getUser();
            const isTeacher = isIndustryMentor || isInternalMentor || isAdmin;
            const teacherSubject = user?.subject || activeCommentProject.subject || 'DTP';
            const authorName = user?.nama_lengkap || user?.name || (isIndustryMentor ? 'Mentor Industri' : (isInternalMentor ? 'Guru Internal' : 'Siswa DTP'));
            const assignedRole = added.role || user?.role || userRole;

            const c: ProjectComment = {
                id: String(added.id || Date.now()),
                id_komentar: String(added.id_komentar || added.id || ''),
                parentId: added.parent_id || replyingTo?.id || null,
                author: added.author || authorName,
                authorUsername: added.authorUsername || user?.username || '',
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
        } catch (err: unknown) {
            showGalleryError((err instanceof Error ? err.message : '') || 'Gagal mengirim komentar. Silakan coba lagi.');
        } finally {
            setIsSubmittingComment(false);
        }
    };

    const handleModerateProject = async (project: Project, decision: 'approved' | 'rejected') => {
        if (!isAdmin) return;
        if (decision === 'rejected') {
            setRejectModal({ isOpen: true, project, reason: '' });
            return;
        }
        const pid = String(project.id);
        setModeratingId(pid);
        try {
            const updated = await galleryService.moderate(project.id, 'approved');
            setProjects((prev) =>
                prev.map((p) => (String(p.id) === pid ? { ...p, status: 'approved', catatanAdmin: null, ...(updated || {}) } : p))
            );
            setActiveCommentProject((prev) =>
                prev && String(prev.id) === pid ? { ...prev, status: 'approved', catatanAdmin: null } : prev
            );
            setGalleryNotice('Karya disetujui dan dipublikasikan ke Galeri.');
            setTimeout(() => setGalleryNotice(null), 3500);
        } catch (err: unknown) {
            showGalleryError((err instanceof Error ? err.message : '') || 'Gagal menyetujui karya.');
        } finally {
            setModeratingId(null);
        }
    };

    const handleConfirmRejectProject = async () => {
        const target = rejectModal.project;
        const reason = rejectModal.reason.trim();
        if (!target || !reason) {
            showGalleryError('Tuliskan alasan penolakan agar siswa dapat memperbaikinya.');
            return;
        }
        const pid = String(target.id);
        setModeratingId(pid);
        try {
            const updated = await galleryService.moderate(target.id, 'rejected', reason);
            setProjects((prev) =>
                prev.map((p) => (String(p.id) === pid ? { ...p, status: 'rejected', catatanAdmin: reason, ...(updated || {}) } : p))
            );
            setActiveCommentProject((prev) =>
                prev && String(prev.id) === pid ? { ...prev, status: 'rejected', catatanAdmin: reason } : prev
            );
            setRejectModal({ isOpen: false, project: null, reason: '' });
            setGalleryNotice('Karya ditolak dengan catatan perbaikan.');
            setTimeout(() => setGalleryNotice(null), 3500);
        } catch (err: unknown) {
            showGalleryError((err instanceof Error ? err.message : '') || 'Gagal menolak karya.');
        } finally {
            setModeratingId(null);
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

    const moderationCounts = useMemo(() => {
        let approved = 0;
        let pending = 0;
        let rejected = 0;
        projects.forEach((p) => {
            if (p.status === 'pending') pending += 1;
            else if (p.status === 'rejected') rejected += 1;
            else approved += 1;
        });
        return { approved, pending, rejected };
    }, [projects]);

    const filteredProjects = useMemo(() => {
        return projects.filter(project => {
            const pStatus = project.status || 'approved';
            if (isAdmin) {
                if (pStatus !== moderationFilter) return false;
            } else if (pStatus !== 'approved') {
                return false;
            }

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
    }, [projects, activeCategory, searchQuery, isAdmin, moderationFilter]);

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
            <Toast
                message={galleryNotice}
                variant="success"
                onClose={() => setGalleryNotice(null)}
            />
            {loadError && (
                <FormNotice variant="error" onClose={() => setLoadError(null)}>
                    {loadError}
                </FormNotice>
            )}
            <div className="hidden md:flex lg:hidden flex-row sm:items-center justify-between gap-3 pt-1">
                <div>
                    <h1 className="text-xl sm:text-2xl font-bold text-neutral-900 tracking-tight">
                        Galeri Karya Siswa
                    </h1>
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

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
                <div className="relative flex-1 sm:max-w-sm">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-neutral-400 pointer-events-none" aria-hidden="true" />
                    <input
                        type="text"
                        name="gallerySearch"
                        autoComplete="off"
                        aria-label="Cari karya, siswa, atau teknologi"
                        value={searchQuery}
                        onChange={e => setSearchQuery(e.target.value)}
                        placeholder="Cari karya, siswa, teknologi…"
                        className="w-full h-10 sm:h-9 pl-8.5 pr-8 bg-white border border-neutral-200/90 rounded-xl text-base sm:text-xs text-neutral-800 placeholder-neutral-400 focus:border-[#D6001C] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D6001C]/30 transition-colors shadow-2xs"
                    />
                    {searchQuery && (
                        <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            aria-label="Bersihkan pencarian"
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 cursor-pointer"
                        >
                            <X className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                    )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                    <div className="relative flex-1 sm:flex-initial" ref={bidangFilterRef}>
                        <button
                            type="button"
                            onClick={() => setIsBidangFilterOpen((prev) => !prev)}
                            aria-expanded={isBidangFilterOpen}
                            className={clsx(
                                'w-full sm:w-auto h-10 sm:h-9 px-3 rounded-xl border text-xs font-semibold inline-flex items-center justify-between sm:justify-start gap-2 transition-colors cursor-pointer shadow-2xs',
                                activeCategory !== 'all'
                                    ? 'bg-neutral-900 text-white border-neutral-900'
                                    : 'bg-white text-neutral-700 border-neutral-200/90 hover:bg-neutral-50 hover:border-neutral-300'
                            )}
                        >
                            <span className="inline-flex items-center gap-1.5 min-w-0">
                                <Layers className={clsx('w-3.5 h-3.5 shrink-0', activeCategory !== 'all' ? 'text-white/80' : 'text-neutral-400')} aria-hidden="true" />
                                <span className="truncate max-w-[200px]">
                                    {bidangOptions.find((b) => b.id === activeCategory)?.label || 'Semua Bidang'}
                                </span>
                            </span>
                            <ChevronDown
                                className={clsx(
                                    'w-3.5 h-3.5 shrink-0 transition-transform duration-150',
                                    isBidangFilterOpen && 'rotate-180',
                                    activeCategory !== 'all' ? 'text-white/80' : 'text-neutral-400'
                                )}
                                aria-hidden="true"
                            />
                        </button>

                        {isBidangFilterOpen && (
                            <div className="absolute left-0 sm:left-auto sm:right-0 top-full mt-1.5 w-full sm:w-64 max-h-72 overflow-y-auto overscroll-contain bg-white border border-neutral-200 rounded-xl shadow-lg py-1 z-40">
                                <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-neutral-400 border-b border-neutral-100">
                                    Filter Bidang Keahlian
                                </div>
                                {bidangOptions.map((cat) => {
                                    const isSelected = activeCategory === cat.id;
                                    return (
                                        <button
                                            key={cat.id}
                                            type="button"
                                            onClick={() => {
                                                setActiveCategory(cat.id);
                                                setIsBidangFilterOpen(false);
                                            }}
                                            className={clsx(
                                                'w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 hover:bg-neutral-50 transition-colors cursor-pointer',
                                                isSelected ? 'text-[#D6001C] font-semibold bg-neutral-100' : 'text-neutral-700'
                                            )}
                                        >
                                            <span className="truncate">{cat.label}</span>
                                            {isSelected && <Check className="w-3.5 h-3.5 text-[#D6001C] shrink-0" aria-hidden="true" />}
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {hasActiveFilters && (
                        <button
                            type="button"
                            onClick={handleResetFilters}
                            className="h-10 sm:h-9 px-3 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-700 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                            title="Reset filter"
                        >
                            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                            <span className="hidden sm:inline">Reset</span>
                        </button>
                    )}
                    {currentRole === 'student' && (
                        <Link
                            href="/portfolio"
                            className="hidden lg:inline-flex items-center gap-1.5 h-9 px-3 bg-white hover:bg-neutral-50 border border-neutral-200/90 text-xs font-semibold text-neutral-700 rounded-xl shadow-2xs transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                            title="Buka Portofolio Pribadi"
                        >
                            <FolderKanban className="w-3.5 h-3.5 text-neutral-500" />
                            <span>Portofolio Saya</span>
                        </Link>
                    )}
                </div>
            </div>

            {isAdmin && (
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                    {(
                        [
                            { key: 'approved' as const, label: 'Tayang di Galeri', count: moderationCounts.approved },
                            { key: 'pending' as const, label: 'Menunggu Persetujuan', count: moderationCounts.pending },
                            { key: 'rejected' as const, label: 'Ditolak', count: moderationCounts.rejected },
                        ] as const
                    ).map((tab) => {
                        const active = moderationFilter === tab.key;
                        return (
                            <button
                                key={tab.key}
                                type="button"
                                onClick={() => setModerationFilter(tab.key)}
                                className={clsx(
                                    'inline-flex items-center gap-1.5 h-8.5 px-3 rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer',
                                    active
                                        ? 'bg-neutral-900 text-white border-neutral-900'
                                        : 'bg-white text-neutral-700 border-neutral-200 hover:bg-neutral-50'
                                )}
                            >
                                <span>{tab.label}</span>
                                <span
                                    className={clsx(
                                        'text-[10px] font-mono font-bold px-1.5 py-0.2 rounded-full',
                                        active
                                            ? 'bg-white/20 text-white'
                                            : tab.key === 'pending' && tab.count > 0
                                            ? 'bg-[#D6001C] text-white'
                                            : 'bg-neutral-100 text-neutral-600'
                                    )}
                                >
                                    {tab.count}
                                </span>
                            </button>
                        );
                    })}
                </div>
            )}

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
                                ? 'Tidak ada karya yang cocok.'
                                : 'Belum ada karya dipublikasikan.'}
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
                    isAdmin={isAdmin}
                    moderatingId={moderatingId}
                    isOwner={isOwner}
                    onDoubleTapLike={handleDoubleTapLike}
                    onToggleLike={toggleLike}
                    onOpenCommentsModal={handleOpenCommentsModal}
                    onOpenLightbox={setLightboxImage}
                    onModerateProject={handleModerateProject}
                />
            )}

            <GalleryCommentsModal
                project={activeCommentProject}
                currentUser={currentUser}
                currentUserId={currentUserId}
                isAdmin={isAdmin}
                isIndustryMentor={isIndustryMentor}
                isInternalMentor={isInternalMentor}
                moderatingId={moderatingId}
                onModerateProject={handleModerateProject}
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
                        Hapus komentar ini?
                    </p>
                </div>
            </Modal>

            <Modal
                isOpen={rejectModal.isOpen}
                onClose={() => {
                    if (!moderatingId) setRejectModal({ isOpen: false, project: null, reason: '' });
                }}
                title="Tolak Publikasi Karya?"
                size="sm"
                footer={
                    <>
                        <button
                            type="button"
                            disabled={Boolean(moderatingId)}
                            onClick={() => setRejectModal({ isOpen: false, project: null, reason: '' })}
                            className="h-9 px-4 rounded-xl text-xs font-semibold text-neutral-700 bg-neutral-100 hover:bg-neutral-200 transition-colors cursor-pointer disabled:opacity-50"
                        >
                            Batal
                        </button>
                        <button
                            type="button"
                            disabled={Boolean(moderatingId) || !rejectModal.reason.trim()}
                            onClick={handleConfirmRejectProject}
                            className="h-9 px-4 rounded-xl text-xs font-bold text-white bg-[#D6001C] hover:bg-[#A30015] transition-colors cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50"
                        >
                            {moderatingId && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                            <span>Tolak Karya</span>
                        </button>
                    </>
                }
            >
                <div className="space-y-3">
                    <p className="text-xs text-neutral-600 leading-relaxed">
                        Berikan alasan penolakan untuk karya <strong className="text-neutral-900">{rejectModal.project?.title}</strong> agar siswa dapat memperbaikinya.
                    </p>
                    <textarea
                        rows={3}
                        maxLength={500}
                        value={rejectModal.reason}
                        onChange={(e) => setRejectModal((prev) => ({ ...prev, reason: e.target.value }))}
                        placeholder="Contoh: Mohon ganti foto atau lengkapi deskripsi proyek yang jelas."
                        className="w-full p-3 rounded-xl border border-neutral-200 text-xs text-neutral-900 focus:outline-none focus:border-[#D6001C] resize-none"
                    />
                </div>
            </Modal>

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
                        aria-label="Tutup pratinjau"
                    >
                        <X className="w-5 h-5" aria-hidden="true" />
                    </button>
                    <div
                        className="relative max-w-6xl max-h-[88vh] w-full h-[82vh]"
                        onClick={e => e.stopPropagation()}
                    >
                        <Image
                            src={lightboxImage.url}
                            alt={lightboxImage.title}
                            fill
                            unoptimized={shouldBypassImageOptimization(lightboxImage.url)}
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
