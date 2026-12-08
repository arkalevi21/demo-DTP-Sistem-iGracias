'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import {
    ArrowLeft,
    Camera,
    CheckCircle2,
    ExternalLink,
    Figma,
    FolderKanban,
    Github,
    Heart,
    Image as ImageIcon,
    Layers,
    Loader2,
    MessageCircle,
    Share2,
    X,
} from 'lucide-react';
import clsx from 'clsx';
import { authService, authStorage } from '@/services/authService';
import { studentService } from '@/services/studentService';
import { galleryService } from '@/services/galleryService';
import { subjectService } from '@/services/subjectService';
import { AppUserDTO, Project, SubjectDTO } from '@/types';
import {
    getSafeAvatarUrl,
    getSafeImageUrl,
    shouldBypassImageOptimization,
} from '@/utils/imageHelper';
import { getSafeExternalUrl } from '@/utils/urlHelper';

interface ViewedProfile {
    id: string;
    name: string;
    className: string;
    subject: string;
    bio: string;
    avatar: string;
    skills: string[];
}

export default function PortfolioPublicPage() {
    const params = useParams();
    const id = String(params.id || '');

    const [profile, setProfile] = useState<ViewedProfile | null>(null);
    const [projects, setProjects] = useState<Project[]>([]);
    const [currentUser, setCurrentUser] = useState<AppUserDTO | null>(null);
    const [selectedProject, setSelectedProject] = useState<Project | null>(null);
    const [likedMap, setLikedMap] = useState<Record<string, boolean>>({});
    const [likesCountMap, setLikesCountMap] = useState<Record<string, number>>({});
    const [isLoading, setIsLoading] = useState(true);
    const [toastMessage, setToastMessage] = useState<string | null>(null);
    const likeInFlightRef = useRef<Set<string>>(new Set());

    const showToast = (msg: string) => {
        setToastMessage(msg);
        setTimeout(() => setToastMessage(null), 3200);
    };

    useEffect(() => {
        let isMounted = true;
        if (!id) {
            setIsLoading(false);
            return;
        }

        const cachedViewer = authStorage.getUser();
        const cachedUid = String(cachedViewer?.id_user || cachedViewer?.id || '');
        const cachedRole = String(cachedViewer?.role || '').toLowerCase();
        const canFetchUsersEndpoint =
            cachedRole === 'admin' ||
            cachedRole === 'internal_mentor' ||
            cachedRole === 'pengajar_internal' ||
            cachedRole === 'industry_mentor' ||
            cachedRole === 'pengajar_industri';

        Promise.all([
            authService.getCurrentUser().catch(() => cachedViewer),
            galleryService.getAll(undefined, cachedUid),
            subjectService.getAll().catch(() => [] as SubjectDTO[]),
            canFetchUsersEndpoint ? studentService.getById(id).catch(() => null) : Promise.resolve(null),
        ])
            .then(([viewer, allProjects, subjects, sData]) => {
                if (!isMounted) return;
                if (viewer) setCurrentUser(viewer);

                const subjectMap = new Map<string, string>();
                (subjects || []).forEach((sub) => {
                    if (sub.id && sub.name) subjectMap.set(String(sub.id), sub.name);
                });

                const userProjects = (allProjects || [])
                    .filter((p) => String(p.studentId) === id)
                    .map((p) => {
                        if (p.studentBidangId && (!p.subject || p.subject === 'Bidang Keahlian')) {
                            const matched = subjectMap.get(String(p.studentBidangId));
                            if (matched) return { ...p, subject: matched };
                        }
                        return p;
                    });

                const initLiked: Record<string, boolean> = {};
                const initCount: Record<string, number> = {};
                userProjects.forEach((p) => {
                    const pid = String(p.id);
                    initCount[pid] = p.likes || 0;
                    if (p.isLiked) initLiked[pid] = true;
                });
                setLikedMap(initLiked);
                setLikesCountMap(initCount);
                setProjects(userProjects);

                const firstProj = userProjects[0];
                const viewerUid = String(viewer?.id_user || viewer?.id || cachedUid);
                const isViewingSelf = viewerUid && viewerUid === id;

                if (sData || firstProj || isViewingSelf) {
                    const resolvedSubject =
                        sData?.subject ||
                        (firstProj?.studentBidangId ? subjectMap.get(String(firstProj.studentBidangId)) : '') ||
                        (firstProj?.subject && firstProj.subject !== 'Bidang Keahlian' ? firstProj.subject : '') ||
                        (isViewingSelf
                            ? viewer?.subject || viewer?.bidang_kompetensi?.nama_bidang || viewer?.bidang?.nama_bidang || ''
                            : '');

                    const resolvedName =
                        sData?.name ||
                        firstProj?.student ||
                        (isViewingSelf ? viewer?.nama_lengkap || viewer?.name : '') ||
                        'Siswa DTP';

                    const resolvedClass =
                        sData?.class ||
                        firstProj?.class ||
                        (isViewingSelf ? viewer?.class || viewer?.kelas : '') ||
                        'XI DTP';

                    const resolvedAvatar =
                        sData?.foto_profil ||
                        sData?.avatar ||
                        firstProj?.studentAvatar ||
                        (isViewingSelf ? viewer?.foto_profil || viewer?.avatar : '') ||
                        '';

                    const resolvedSkills =
                        firstProj?.studentSkills ??
                        (isViewingSelf && Array.isArray(viewer?.skills) ? viewer.skills : []);

                    setProfile({
                        id,
                        name: resolvedName,
                        className: resolvedClass,
                        subject: resolvedSubject,
                        bio:
                            (isViewingSelf ? viewer?.bio : '') ||
                            `Peserta program Digital Talent SMK Telkom Sidoarjo${resolvedSubject ? ` peminatan ${resolvedSubject}` : ''}.`,
                        avatar: resolvedAvatar,
                        skills: resolvedSkills || [],
                    });
                } else {
                    setProfile(null);
                }
            })
            .finally(() => {
                if (isMounted) setIsLoading(false);
            });

        return () => {
            isMounted = false;
        };
    }, [id]);

    const totalLikes = useMemo(() => {
        return projects.reduce((sum, p) => sum + (likesCountMap[String(p.id)] ?? p.likes ?? 0), 0);
    }, [projects, likesCountMap]);

    const handleToggleLike = async (project: Project) => {
        const pid = String(project.id);
        if (likeInFlightRef.current.has(pid)) return;
        likeInFlightRef.current.add(pid);

        const prevLiked = Boolean(likedMap[pid]);
        const prevCount = likesCountMap[pid] ?? project.likes ?? 0;
        const nextLiked = !prevLiked;
        const nextCount = Math.max(0, prevCount + (prevLiked ? -1 : 1));

        setLikedMap((prev) => ({ ...prev, [pid]: nextLiked }));
        setLikesCountMap((prev) => ({ ...prev, [pid]: nextCount }));

        try {
            const res = await galleryService.toggleLike(project.id);
            if (typeof res.isLiked === 'boolean') {
                setLikedMap((prev) => ({ ...prev, [pid]: res.isLiked! }));
            }
            if (typeof res.totalLikes === 'number') {
                setLikesCountMap((prev) => ({ ...prev, [pid]: res.totalLikes! }));
            }
        } catch {
            setLikedMap((prev) => ({ ...prev, [pid]: prevLiked }));
            setLikesCountMap((prev) => ({ ...prev, [pid]: prevCount }));
            showToast('Gagal memperbarui status suka.');
        } finally {
            likeInFlightRef.current.delete(pid);
        }
    };

    const handleShareProfile = () => {
        if (typeof window !== 'undefined' && navigator.clipboard) {
            void navigator.clipboard.writeText(window.location.href);
            showToast('Tautan profil portofolio berhasil disalin.');
        }
    };

    if (isLoading) {
        return (
            <div className="w-full py-24 flex flex-col items-center justify-center gap-2">
                <Loader2 className="w-6 h-6 text-[#D6001C] animate-spin" />
                <p className="text-xs text-neutral-500 font-medium">Memuat profil dan portofolio siswa...</p>
            </div>
        );
    }

    if (!profile) {
        return (
            <div className="w-full max-w-[1680px] mx-auto py-20 text-center space-y-3">
                <h2 className="text-base font-bold text-neutral-900">Portofolio Tidak Ditemukan</h2>
                <p className="text-xs text-neutral-500">
                    Data portofolio siswa ini tidak ditemukan atau belum mempublikasikan karya.
                </p>
                <Link
                    href="/gallery"
                    className="inline-flex items-center gap-1.5 h-8 px-3.5 bg-neutral-900 text-white text-xs font-semibold rounded-xl hover:bg-neutral-800 transition-colors"
                >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Kembali ke Galeri Karya</span>
                </Link>
            </div>
        );
    }

    const avatarUrl = getSafeAvatarUrl(profile.avatar, profile.name);
    const viewerId = String(currentUser?.id_user || currentUser?.id || '');
    const viewerRole = String(currentUser?.role || '').toLowerCase();
    const isOwnStudentProfile = Boolean(viewerId && viewerId === id && (viewerRole === 'student' || viewerRole === 'siswa'));

    return (
        <div className="w-full pb-16 space-y-4">
            {/* Toast Notification */}
            {toastMessage && (
                <div className="fixed bottom-22 left-4 right-4 sm:left-auto sm:right-6 md:bottom-6 z-50 bg-neutral-900 text-white text-xs font-semibold px-4 py-2.5 rounded-xl shadow-xl border border-neutral-700 animate-in fade-in duration-200 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>{toastMessage}</span>
                </div>
            )}

            {/* Back Navigation */}
            <div className="pt-1 flex items-center justify-between gap-2">
                <Link
                    href="/gallery"
                    className="inline-flex items-center gap-1.5 text-xs text-neutral-500 hover:text-neutral-900 font-medium transition-colors cursor-pointer"
                >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Kembali ke Galeri Karya</span>
                </Link>
            </div>

            {/* Profile Header (Desktop & Mobile) - Persis seperti Portofolio Saya */}
            <div className="-mx-3.5 sm:-mx-6 lg:-mx-7 2xl:-mx-9 px-3.5 sm:px-6 lg:px-7 2xl:px-9 pt-2 sm:pt-4 pb-4 border-b border-neutral-200/80 space-y-4">
                {/* Desktop Profile Header */}
                <div className="hidden sm:flex items-start gap-8 md:gap-10">
                    <div className="shrink-0 relative">
                        <div className="w-28 h-28 md:w-32 md:h-32 rounded-full overflow-hidden bg-neutral-100 border border-neutral-200/90 shadow-2xs relative">
                            <Image
                                src={avatarUrl}
                                alt={profile.name}
                                fill
                                unoptimized={shouldBypassImageOptimization(avatarUrl)}
                                className="object-cover"
                            />
                        </div>
                    </div>

                    <div className="flex-1 min-w-0 space-y-3.5">
                        {/* Baris 1: Nama di Kiri, Tombol Aksi di Kanan */}
                        <div className="flex items-start justify-between gap-4">
                            <div>
                                <h1 className="text-xl md:text-2xl font-bold text-neutral-900 tracking-tight truncate">
                                    {profile.name}
                                </h1>
                                <p className="text-xs font-medium text-neutral-600 mt-1 flex items-center gap-1.5 flex-wrap">
                                    <span>{profile.className}</span>
                                    {profile.subject && (
                                        <>
                                            <span className="text-neutral-300">·</span>
                                            <span>{profile.subject}</span>
                                        </>
                                    )}
                                </p>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                                {isOwnStudentProfile && (
                                    <Link
                                        href="/portfolio"
                                        className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-bold bg-[#D6001C] hover:bg-[#A30015] text-white shadow-2xs transition-colors"
                                    >
                                        <FolderKanban className="w-3.5 h-3.5" />
                                        <span>Kelola Portofolio</span>
                                    </Link>
                                )}
                                <button
                                    type="button"
                                    onClick={handleShareProfile}
                                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-semibold bg-neutral-100 hover:bg-neutral-200 text-neutral-800 border border-neutral-200/80 transition-colors cursor-pointer"
                                >
                                    <Share2 className="w-3.5 h-3.5" />
                                    <span>Bagikan Profil</span>
                                </button>
                            </div>
                        </div>

                        {/* Baris 2: Statistik Karya, Suka & Keahlian */}
                        <div className="flex items-center gap-8 text-sm">
                            <div>
                                <span className="font-bold text-neutral-900 mr-1.5">{projects.length}</span>
                                <span className="text-neutral-600">karya</span>
                            </div>
                            <div>
                                <span className="font-bold text-neutral-900 mr-1.5">{totalLikes}</span>
                                <span className="text-neutral-600">suka</span>
                            </div>
                            <div>
                                <span className="font-bold text-neutral-900 mr-1.5">{profile.skills.length}</span>
                                <span className="text-neutral-600">keahlian</span>
                            </div>
                        </div>

                        {/* Baris 3: Bio & Daftar Keahlian */}
                        <div className="space-y-1.5">
                            <p className="text-xs font-bold text-neutral-900">{profile.name}</p>
                            <p className="text-xs text-neutral-600 leading-relaxed max-w-2xl">
                                {profile.bio}
                            </p>

                            {profile.skills.length > 0 && (
                                <div className="flex items-center gap-1.5 flex-wrap pt-1">
                                    <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-400 mr-1">
                                        Keahlian:
                                    </span>
                                    {profile.skills.map((s) => (
                                        <span
                                            key={s}
                                            className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-neutral-100 text-neutral-800 border border-neutral-200"
                                        >
                                            {s}
                                        </span>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Mobile Profile Header */}
                <div className="sm:hidden space-y-3 pb-2">
                    <div className="flex items-center gap-4">
                        <div className="w-16 h-16 rounded-full overflow-hidden bg-neutral-100 border border-neutral-200 shrink-0 relative">
                            <Image
                                src={avatarUrl}
                                alt={profile.name}
                                fill
                                unoptimized={shouldBypassImageOptimization(avatarUrl)}
                                className="object-cover"
                            />
                        </div>

                        <div className="flex-1 grid grid-cols-3 text-center">
                            <div>
                                <p className="text-base font-bold text-neutral-900 leading-tight">{projects.length}</p>
                                <p className="text-[11px] text-neutral-500">Karya</p>
                            </div>
                            <div>
                                <p className="text-base font-bold text-neutral-900 leading-tight">{totalLikes}</p>
                                <p className="text-[11px] text-neutral-500">Suka</p>
                            </div>
                            <div>
                                <p className="text-base font-bold text-neutral-900 leading-tight">{profile.skills.length}</p>
                                <p className="text-[11px] text-neutral-500">Keahlian</p>
                            </div>
                        </div>
                    </div>

                    <div className="space-y-1">
                        <span className="text-xs font-bold text-neutral-900 block">{profile.name}</span>
                        <p className="text-xs font-medium text-neutral-600 flex items-center gap-1.5 flex-wrap">
                            <span>{profile.className}</span>
                            {profile.subject && (
                                <>
                                    <span className="text-neutral-300">·</span>
                                    <span>{profile.subject}</span>
                                </>
                            )}
                        </p>
                        <p className="text-xs text-neutral-600 leading-relaxed pt-0.5">
                            {profile.bio}
                        </p>

                        {profile.skills.length > 0 && (
                            <div className="flex items-center gap-1.5 flex-wrap pt-1.5">
                                {profile.skills.map((s) => (
                                    <span
                                        key={s}
                                        className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-neutral-100 text-neutral-700 border border-neutral-200"
                                    >
                                        {s}
                                    </span>
                                ))}
                            </div>
                        )}
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                        <button
                            type="button"
                            onClick={handleShareProfile}
                            className="flex-1 h-8 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-neutral-900 font-semibold text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer border border-neutral-200"
                        >
                            <Share2 className="w-3.5 h-3.5" />
                            <span>Bagikan Profil</span>
                        </button>
                        {isOwnStudentProfile && (
                            <Link
                                href="/portfolio"
                                className="flex-1 h-8 rounded-xl bg-[#D6001C] hover:bg-[#A30015] text-white font-bold text-xs transition-colors flex items-center justify-center gap-1.5 shadow-2xs"
                            >
                                <FolderKanban className="w-3.5 h-3.5" />
                                <span>Kelola Karya</span>
                            </Link>
                        )}
                    </div>
                </div>
            </div>

            {/* Header Judul Bagian Postingan */}
            <div className="flex items-center justify-between pt-1">
                <div className="flex items-center gap-2">
                    <h2 className="text-xs sm:text-sm font-bold text-neutral-900 uppercase tracking-wider">
                        Postingan Karya
                    </h2>
                    <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded-none bg-neutral-100 text-neutral-600">
                        {projects.length}
                    </span>
                </div>
            </div>

            {/* Section Card Karya: Edge-to-Edge persis seperti Portofolio Saya */}
            <div className="-mx-3.5 sm:-mx-6 lg:-mx-7 2xl:-mx-9 px-0">
                {projects.length === 0 ? (
                    <div className="text-center py-20 px-4 border border-dashed border-neutral-200 rounded-none bg-white space-y-3 mx-3.5 sm:mx-6 lg:mx-7 2xl:mx-9">
                        <div className="w-12 h-12 rounded-none bg-neutral-100 flex items-center justify-center mx-auto text-neutral-400">
                            <Camera className="w-6 h-6 stroke-1" />
                        </div>
                        <h3 className="text-sm font-bold text-neutral-800">
                            Belum Ada Postingan Karya
                        </h3>
                        <p className="text-xs text-neutral-500 max-w-sm mx-auto">
                            Siswa ini belum mempublikasikan karya ke etalase portofolio DTP.
                        </p>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-0">
                        {projects.map((project) => {
                            const imgUrl = getSafeImageUrl(project.image);
                            const hasImage = !!imgUrl && imgUrl.trim().length > 0;
                            const count = likesCountMap[String(project.id)] ?? project.likes ?? 0;

                            return (
                                <div
                                    key={project.id}
                                    onClick={() => setSelectedProject(project)}
                                    className="group relative aspect-video w-full bg-neutral-100 overflow-hidden cursor-pointer rounded-none border border-neutral-200/90 transition-all hover:z-10 hover:border-neutral-400"
                                >
                                    {hasImage ? (
                                        <Image
                                            src={imgUrl}
                                            alt={project.title}
                                            fill
                                            unoptimized={shouldBypassImageOptimization(imgUrl)}
                                            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                                            className="object-cover group-hover:scale-105 transition-transform duration-300"
                                        />
                                    ) : (
                                        <div className="w-full h-full flex flex-col items-center justify-center text-neutral-400 gap-1 p-2 text-center bg-neutral-50">
                                            <ImageIcon className="w-6 h-6 stroke-1" />
                                            <span className="text-[10px] font-mono text-neutral-500 line-clamp-1">
                                                {project.title}
                                            </span>
                                        </div>
                                    )}

                                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent flex flex-col justify-end p-3.5 text-white">
                                        <div className="flex items-center justify-between gap-2">
                                            <h4 className="text-xs sm:text-sm font-bold truncate drop-shadow">
                                                {project.title}
                                            </h4>
                                            <div className="inline-flex items-center gap-1 text-xs font-mono drop-shadow shrink-0">
                                                <Heart className="w-3.5 h-3.5 fill-[#D6001C] text-[#D6001C]" />
                                                <span>{count}</span>
                                            </div>
                                        </div>
                                        {project.tags && project.tags.length > 0 && (
                                            <div className="flex items-center gap-1 mt-1 overflow-hidden">
                                                {project.tags.slice(0, 3).map((tag) => (
                                                    <span
                                                        key={tag}
                                                        className="text-[9px] sm:text-[10px] font-mono bg-white/20 backdrop-blur-2xs px-1.5 py-0.5 rounded-none"
                                                    >
                                                        {tag}
                                                    </span>
                                                ))}
                                                {project.tags.length > 3 && (
                                                    <span className="text-[9px] font-mono bg-white/20 px-1 py-0.5 rounded-none">
                                                        +{project.tags.length - 3}
                                                    </span>
                                                )}
                                            </div>
                                        )}
                                    </div>

                                    <div className="hidden sm:flex absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity duration-200 items-center justify-center gap-5 text-white font-bold text-sm">
                                        <div className="inline-flex items-center gap-1.5 drop-shadow">
                                            <Heart className="w-4.5 h-4.5 fill-white text-white" />
                                            <span>{count} Suka</span>
                                        </div>
                                        {project.tags && project.tags.length > 0 && (
                                            <div className="inline-flex items-center gap-1.5 drop-shadow text-xs">
                                                <Layers className="w-4 h-4" />
                                                <span>{project.tags.length} Tag</span>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Modal Detail Postingan */}
            {selectedProject && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-6 bg-black/80 backdrop-blur-xs animate-in fade-in duration-200"
                    onClick={() => setSelectedProject(null)}
                >
                    <div
                        className="bg-white rounded-2xl sm:rounded-3xl max-w-4xl w-full max-h-[92vh] sm:max-h-[85vh] overflow-hidden shadow-2xl flex flex-col md:flex-row border border-neutral-200/80"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="relative md:w-3/5 bg-neutral-950 flex items-center justify-center min-h-[200px] md:min-h-[460px]">
                            {getSafeImageUrl(selectedProject.image) ? (
                                <Image
                                    src={getSafeImageUrl(selectedProject.image)}
                                    alt={selectedProject.title}
                                    fill
                                    unoptimized={shouldBypassImageOptimization(getSafeImageUrl(selectedProject.image))}
                                    className="object-contain"
                                />
                            ) : (
                                <div className="flex flex-col items-center justify-center text-neutral-500 gap-2 p-6">
                                    <ImageIcon className="w-12 h-12 stroke-1" />
                                    <p className="text-xs font-mono">Dokumentasi Karya</p>
                                </div>
                            )}
                        </div>

                        <div className="md:w-2/5 flex flex-col justify-between bg-white p-4 sm:p-5 overflow-y-auto">
                            <div className="space-y-4">
                                <div className="flex items-center justify-between pb-3 border-b border-neutral-100">
                                    <div className="flex items-center gap-2.5 min-w-0">
                                        <div className="w-9 h-9 rounded-full overflow-hidden bg-neutral-100 shrink-0 relative border border-neutral-200">
                                            <Image
                                                src={avatarUrl}
                                                alt={profile.name}
                                                fill
                                                unoptimized={shouldBypassImageOptimization(avatarUrl)}
                                                className="object-cover"
                                            />
                                        </div>
                                        <div className="min-w-0">
                                            <p className="text-xs font-bold text-neutral-900 truncate">{profile.name}</p>
                                            <p className="text-[10px] text-neutral-500 font-mono">{profile.className}</p>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setSelectedProject(null)}
                                        className="p-1.5 rounded-full text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 transition-colors cursor-pointer"
                                    >
                                        <X className="w-5 h-5" />
                                    </button>
                                </div>

                                <div className="space-y-2">
                                    <h3 className="text-sm sm:text-base font-bold text-neutral-900 leading-snug">
                                        {selectedProject.title}
                                    </h3>
                                    {selectedProject.description && (
                                        <p className="text-xs text-neutral-600 leading-relaxed whitespace-pre-line">
                                            {selectedProject.description}
                                        </p>
                                    )}
                                </div>

                                {selectedProject.tags && selectedProject.tags.length > 0 && (
                                    <div>
                                        <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider mb-1.5">
                                            Teknologi Digunakan
                                        </p>
                                        <div className="flex flex-wrap gap-1.5">
                                            {selectedProject.tags.map((t) => (
                                                <span
                                                    key={t}
                                                    className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-neutral-100 text-neutral-700"
                                                >
                                                    {t}
                                                </span>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                <div className="space-y-2 pt-2 border-t border-neutral-100">
                                    <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider">
                                        Tautan Proyek
                                    </p>
                                    <div className="flex flex-col gap-1.5">
                                        {(() => {
                                            const rawDemo =
                                                selectedProject.links?.demo ||
                                                (selectedProject.links?.link_karya &&
                                                !selectedProject.links.link_karya.toLowerCase().includes('github.com')
                                                    ? selectedProject.links.link_karya
                                                    : '');
                                            const rawGithub =
                                                selectedProject.links?.github ||
                                                (selectedProject.links?.link_karya &&
                                                selectedProject.links.link_karya.toLowerCase().includes('github.com')
                                                    ? selectedProject.links.link_karya
                                                    : '');
                                            const demoUrl = getSafeExternalUrl(rawDemo);
                                            const githubUrl = getSafeExternalUrl(rawGithub);
                                            return (
                                                <>
                                                    {demoUrl && (
                                                        <a
                                                            href={demoUrl}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="inline-flex items-center justify-between px-3 py-2.5 rounded-xl bg-neutral-50 hover:bg-neutral-100 border border-neutral-200/80 text-xs font-semibold text-neutral-800 transition-colors"
                                                        >
                                                            <span className="inline-flex items-center gap-2">
                                                                <ExternalLink className="w-3.5 h-3.5 text-[#D6001C]" />
                                                                <span>Live Demo / Berkas Portofolio</span>
                                                            </span>
                                                            <ExternalLink className="w-3 h-3 text-neutral-400" />
                                                        </a>
                                                    )}
                                                    {githubUrl && githubUrl !== demoUrl && (
                                                        <a
                                                            href={githubUrl}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="inline-flex items-center justify-between px-3 py-2.5 rounded-xl bg-neutral-50 hover:bg-neutral-100 border border-neutral-200/80 text-xs font-semibold text-neutral-800 transition-colors"
                                                        >
                                                            <span className="inline-flex items-center gap-2">
                                                                <Github className="w-3.5 h-3.5 text-neutral-900" />
                                                                <span>Repositori GitHub</span>
                                                            </span>
                                                            <ExternalLink className="w-3 h-3 text-neutral-400" />
                                                        </a>
                                                    )}
                                                </>
                                            );
                                        })()}
                                        {getSafeExternalUrl(selectedProject.links?.figma) && (
                                            <a
                                                href={getSafeExternalUrl(selectedProject.links?.figma)!}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center justify-between px-3 py-2.5 rounded-xl bg-neutral-50 hover:bg-neutral-100 border border-neutral-200/80 text-xs font-semibold text-neutral-800 transition-colors"
                                            >
                                                <span className="inline-flex items-center gap-2">
                                                    <Figma className="w-3.5 h-3.5 text-purple-600" />
                                                    <span>Desain Figma</span>
                                                </span>
                                                <ExternalLink className="w-3 h-3 text-neutral-400" />
                                            </a>
                                        )}
                                    </div>
                                </div>
                            </div>

                            <div className="pt-4 mt-4 border-t border-neutral-100 space-y-3">
                                <div className="flex items-center justify-between text-xs">
                                    <button
                                        type="button"
                                        onClick={() => handleToggleLike(selectedProject)}
                                        className="inline-flex items-center gap-1.5 font-bold text-neutral-800 hover:text-[#D6001C] transition-colors cursor-pointer"
                                    >
                                        <Heart
                                            className={clsx(
                                                'w-4 h-4 transition-colors',
                                                likedMap[String(selectedProject.id)]
                                                    ? 'text-[#D6001C] fill-[#D6001C]'
                                                    : 'text-neutral-500'
                                            )}
                                        />
                                        <span>
                                            {likesCountMap[String(selectedProject.id)] ?? selectedProject.likes ?? 0} Suka
                                        </span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            if (typeof navigator !== 'undefined' && navigator.clipboard) {
                                                const shareUrl = `${window.location.origin}/gallery?project=${selectedProject.id}`;
                                                void navigator.clipboard.writeText(shareUrl);
                                                showToast('Tautan karya berhasil disalin.');
                                            }
                                        }}
                                        className="inline-flex items-center gap-1 text-xs text-neutral-500 hover:text-neutral-900 font-semibold cursor-pointer"
                                    >
                                        <Share2 className="w-3.5 h-3.5" />
                                        <span>Bagikan</span>
                                    </button>
                                </div>

                                <Link
                                    href={`/gallery?project=${selectedProject.id}`}
                                    className="w-full inline-flex items-center justify-center gap-1.5 h-9 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-bold transition-colors"
                                >
                                    <MessageCircle className="w-3.5 h-3.5" />
                                    <span>Buka &amp; Komentari di Galeri</span>
                                </Link>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
